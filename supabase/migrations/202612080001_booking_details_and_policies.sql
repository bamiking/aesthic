alter table public.appointments
  add column if not exists reference_image_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('appointment-references', 'appointment-references', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop function if exists public.create_appointment(uuid, timestamptz, text, text, text, text, text);

create function public.create_appointment(
  p_service_id uuid,
  p_starts_at timestamptz,
  p_full_name text,
  p_phone text,
  p_email text,
  p_notes text,
  p_manage_token_hash text,
  p_policies_accepted boolean,
  p_reference_image_path text
)
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz, service_name text, duration_minutes integer, price_ngn numeric)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_service public.services%rowtype;
  v_customer_id uuid;
  v_appointment_id uuid;
  v_staff_id uuid;
  v_end_at timestamptz;
begin
  if length(trim(p_full_name)) not between 2 and 120
    or length(trim(p_phone)) not between 7 and 32
    or length(trim(coalesce(p_email, ''))) not between 3 and 254
    or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(coalesce(p_notes, '')) > 1000
    or p_manage_token_hash !~ '^[a-f0-9]{64}$'
    or p_policies_accepted is not true
    or (p_reference_image_path is not null and p_reference_image_path !~ '^[a-f0-9-]{36}\.(jpg|png|webp)$') then
    raise exception using errcode = '22023', message = 'invalid_booking_details';
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and is_active;

  if not found or v_service.duration_minutes is null then
    raise exception using errcode = '22023', message = 'service_unavailable';
  end if;

  v_end_at := p_starts_at + make_interval(mins => v_service.duration_minutes);

  if p_starts_at <= now() then
    raise exception using errcode = '22023', message = 'appointment_must_be_in_future';
  end if;

  insert into public.customers (full_name, phone, email)
  values (trim(p_full_name), trim(p_phone), trim(p_email))
  on conflict (phone) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        updated_at = now()
  returning id into v_customer_id;

  for v_staff_id in
    select st.id
    from public.staff st
    where st.is_active
      and public.validate_appointment_window(st.id, p_starts_at, v_service.duration_minutes)
    order by st.created_at, st.id
  loop
    begin
      insert into public.appointments (
        service_id, staff_id, customer_id, starts_at, ends_at,
        duration_minutes, price_ngn, notes, manage_token_hash, reference_image_path
      )
      values (
        v_service.id, v_staff_id, v_customer_id, p_starts_at, v_end_at,
        v_service.duration_minutes, v_service.price_ngn, coalesce(trim(p_notes), ''),
        p_manage_token_hash, p_reference_image_path
      )
      returning id into v_appointment_id;

      return query
      select v_appointment_id, p_starts_at, v_end_at, v_service.name,
        v_service.duration_minutes, v_service.price_ngn;
      return;
    exception when exclusion_violation then
      null;
    end;
  end loop;

  raise exception using errcode = '23P01', message = 'slot_no_longer_available';
end;
$$;

revoke all on function public.create_appointment(uuid, timestamptz, text, text, text, text, text, boolean, text) from public;
grant execute on function public.create_appointment(uuid, timestamptz, text, text, text, text, text, boolean, text) to anon, authenticated;
