create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create table if not exists public.business_settings (
  id integer primary key default 1 check (id = 1),
  business_name text not null default 'Aesthetics by Kel',
  location text not null default 'Akure, Ondo State, Nigeria',
  time_zone text not null default 'Africa/Lagos',
  slot_interval_minutes integer not null default 30 check (slot_interval_minutes between 5 and 180),
  updated_at timestamptz not null default now()
);

insert into public.business_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('LASH EXTENSIONS', 'MANICURE', 'PEDICURE')),
  name text not null,
  description text not null default '',
  price_ngn numeric(10, 2) check (price_ngn is null or price_ngn >= 0),
  duration_minutes integer check (duration_minutes is null or duration_minutes between 5 and 720),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category, name)
);

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.availability (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  weekday integer not null check (weekday between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  check (closes_at > opens_at),
  unique (staff_id, weekday)
);

create table if not exists public.blocked_periods (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid references public.staff(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (phone)
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id),
  staff_id uuid not null references public.staff(id),
  customer_id uuid not null references public.customers(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 5 and 720),
  price_ngn numeric(10, 2),
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'cancelled')),
  notes text not null default '',
  manage_token_hash text not null,
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

alter table public.appointments
  add constraint appointments_no_staff_overlap
  exclude using gist (
    staff_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
  where (status in ('pending', 'confirmed'));

create index if not exists appointments_starts_at_idx on public.appointments (starts_at);
create index if not exists appointments_customer_idx on public.appointments (customer_id);

create table if not exists public.appointment_history (
  id bigint generated always as identity primary key,
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  action text not null,
  old_status text,
  new_status text,
  old_starts_at timestamptz,
  new_starts_at timestamptz,
  changed_at timestamptz not null default now()
);

create table if not exists public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  storage_path text,
  category text not null check (category in ('LASH EXTENSIONS', 'MANICURE', 'PEDICURE')),
  alt_text text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.services (category, name) values
  ('LASH EXTENSIONS', 'Classic lashes'),
  ('LASH EXTENSIONS', 'Hybrid lashes'),
  ('LASH EXTENSIONS', 'Volume lashes'),
  ('LASH EXTENSIONS', 'Lash refills'),
  ('MANICURE', 'Basic manicure'),
  ('MANICURE', 'Gel manicure'),
  ('MANICURE', 'Nail art'),
  ('MANICURE', 'Nail grooming'),
  ('PEDICURE', 'Basic pedicure'),
  ('PEDICURE', 'Spa pedicure'),
  ('PEDICURE', 'Foot exfoliation'),
  ('PEDICURE', 'Nail polishing')
on conflict do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', false);
$$;

create or replace function public.validate_appointment_window(
  p_staff_id uuid,
  p_starts_at timestamptz,
  p_duration_minutes integer
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_timezone text;
  v_weekday integer;
  v_start_local timestamp;
  v_end_local timestamp;
  v_slot_interval integer;
begin
  select time_zone, slot_interval_minutes into v_timezone, v_slot_interval
  from public.business_settings where id = 1;
  v_start_local := p_starts_at at time zone v_timezone;
  v_end_local := (p_starts_at + make_interval(mins => p_duration_minutes)) at time zone v_timezone;
  v_weekday := extract(dow from v_start_local)::integer;

  if v_start_local::date <> v_end_local::date
    or extract(second from v_start_local) <> 0 then
    return false;
  end if;

  if not exists (
    select 1
    from public.availability a
    join public.staff s on s.id = a.staff_id and s.is_active
    where a.staff_id = p_staff_id
      and a.weekday = v_weekday
      and v_start_local::time >= a.opens_at
      and v_end_local::time <= a.closes_at
      and mod(
        floor(extract(epoch from (v_start_local::time - a.opens_at)) / 60)::integer,
        v_slot_interval
      ) = 0
  ) then
    return false;
  end if;

  return not exists (
    select 1
    from public.blocked_periods b
    where (b.staff_id is null or b.staff_id = p_staff_id)
      and tstzrange(b.starts_at, b.ends_at, '[)')
        && tstzrange(p_starts_at, p_starts_at + make_interval(mins => p_duration_minutes), '[)')
  );
end;
$$;

create or replace function public.get_available_slots(p_service_id uuid, p_date date)
returns table (starts_at timestamptz, available_staff integer)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_duration integer;
  v_interval integer;
  v_timezone text;
begin
  select s.duration_minutes into v_duration
  from public.services s
  where s.id = p_service_id and s.is_active;

  if v_duration is null then
    return;
  end if;

  select b.slot_interval_minutes, b.time_zone
    into v_interval, v_timezone
  from public.business_settings b where b.id = 1;

  return query
  select candidate.starts_at, count(*)::integer
  from public.staff st
  join public.availability a on a.staff_id = st.id
  cross join lateral generate_series(
    (p_date + a.opens_at) at time zone v_timezone,
    ((p_date + a.closes_at) at time zone v_timezone) - make_interval(mins => v_duration),
    make_interval(mins => v_interval)
  ) as candidate(starts_at)
  where st.is_active
    and a.weekday = extract(dow from p_date)::integer
    and candidate.starts_at > now()
    and public.validate_appointment_window(st.id, candidate.starts_at, v_duration)
    and not exists (
      select 1 from public.appointments ap
      where ap.staff_id = st.id
        and ap.status in ('pending', 'confirmed')
        and tstzrange(ap.starts_at, ap.ends_at, '[)')
          && tstzrange(candidate.starts_at, candidate.starts_at + make_interval(mins => v_duration), '[)')
    )
  group by candidate.starts_at
  order by candidate.starts_at;
end;
$$;

create or replace function public.get_admin_booking_totals()
returns table (today integer, this_week integer, this_month integer)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_timezone text;
  v_local_now timestamp;
  v_today_start timestamptz;
  v_today_end timestamptz;
  v_week_start timestamptz;
  v_week_end timestamptz;
  v_month_start timestamptz;
  v_month_end timestamptz;
begin
  if not public.is_admin() then
    raise exception using errcode = '42501', message = 'admin_required';
  end if;

  select time_zone into v_timezone from public.business_settings where id = 1;
  v_local_now := now() at time zone v_timezone;
  v_today_start := date_trunc('day', v_local_now) at time zone v_timezone;
  v_today_end := (date_trunc('day', v_local_now) + interval '1 day') at time zone v_timezone;
  v_week_start := date_trunc('week', v_local_now) at time zone v_timezone;
  v_week_end := (date_trunc('week', v_local_now) + interval '1 week') at time zone v_timezone;
  v_month_start := date_trunc('month', v_local_now) at time zone v_timezone;
  v_month_end := (date_trunc('month', v_local_now) + interval '1 month') at time zone v_timezone;

  return query
  select
    count(*) filter (where a.starts_at >= v_today_start and a.starts_at < v_today_end)::integer,
    count(*) filter (where a.starts_at >= v_week_start and a.starts_at < v_week_end)::integer,
    count(*) filter (where a.starts_at >= v_month_start and a.starts_at < v_month_end)::integer
  from public.appointments a
  where a.status in ('pending', 'confirmed');
end;
$$;

create or replace function public.create_appointment(
  p_service_id uuid,
  p_starts_at timestamptz,
  p_full_name text,
  p_phone text,
  p_email text,
  p_notes text,
  p_manage_token_hash text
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
    or length(coalesce(p_email, '')) > 254
    or length(coalesce(p_notes, '')) > 1000
    or p_manage_token_hash !~ '^[a-f0-9]{64}$' then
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
  values (trim(p_full_name), trim(p_phone), nullif(trim(p_email), ''))
  on conflict (phone) do update
    set full_name = excluded.full_name,
        email = coalesce(excluded.email, customers.email),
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
        duration_minutes, price_ngn, notes, manage_token_hash
      )
      values (
        v_service.id, v_staff_id, v_customer_id, p_starts_at, v_end_at,
        v_service.duration_minutes, v_service.price_ngn, coalesce(trim(p_notes), ''), p_manage_token_hash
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

create or replace function public.cancel_appointment(p_appointment_id uuid, p_manage_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer;
begin
  update public.appointments
  set status = 'cancelled', updated_at = now()
  where id = p_appointment_id
    and manage_token_hash = p_manage_token_hash
    and status in ('pending', 'confirmed');
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

create or replace function public.reschedule_appointment(
  p_appointment_id uuid,
  p_manage_token_hash text,
  p_new_starts_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_appointment public.appointments%rowtype;
begin
  select * into v_appointment
  from public.appointments
  where id = p_appointment_id
    and manage_token_hash = p_manage_token_hash
    and status in ('pending', 'confirmed')
  for update;

  if not found then
    return false;
  end if;

  if p_new_starts_at <= now()
    or not public.validate_appointment_window(v_appointment.staff_id, p_new_starts_at, v_appointment.duration_minutes) then
    raise exception using errcode = '22023', message = 'slot_no_longer_available';
  end if;

  update public.appointments
  set starts_at = p_new_starts_at,
      ends_at = p_new_starts_at + make_interval(mins => v_appointment.duration_minutes),
      updated_at = now()
  where id = v_appointment.id;
  return true;
exception when exclusion_violation then
  raise exception using errcode = '23P01', message = 'slot_no_longer_available';
end;
$$;

create or replace function public.admin_reschedule_appointment(
  p_appointment_id uuid,
  p_staff_id uuid,
  p_new_starts_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_appointment public.appointments%rowtype;
begin
  if not public.is_admin() then
    raise exception using errcode = '42501', message = 'admin_required';
  end if;

  select * into v_appointment from public.appointments
  where id = p_appointment_id and status in ('pending', 'confirmed')
  for update;

  if not found then return false; end if;

  if p_new_starts_at <= now()
    or not public.validate_appointment_window(p_staff_id, p_new_starts_at, v_appointment.duration_minutes) then
    raise exception using errcode = '22023', message = 'slot_no_longer_available';
  end if;

  update public.appointments
  set staff_id = p_staff_id,
      starts_at = p_new_starts_at,
      ends_at = p_new_starts_at + make_interval(mins => v_appointment.duration_minutes),
      updated_at = now()
  where id = v_appointment.id;
  return true;
exception when exclusion_violation then
  raise exception using errcode = '23P01', message = 'slot_no_longer_available';
end;
$$;

create or replace function public.write_appointment_history()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if TG_OP = 'INSERT' then
    insert into public.appointment_history (appointment_id, action, new_status, new_starts_at)
    values (new.id, 'created', new.status, new.starts_at);
  elsif old.status is distinct from new.status or old.starts_at is distinct from new.starts_at then
    insert into public.appointment_history (
      appointment_id, action, old_status, new_status, old_starts_at, new_starts_at
    ) values (
      new.id,
      case when old.status is distinct from new.status then 'status_changed' else 'rescheduled' end,
      old.status, new.status, old.starts_at, new.starts_at
    );
  end if;
  return new;
end;
$$;

revoke all on function public.validate_appointment_window(uuid, timestamptz, integer) from public, anon, authenticated;

drop trigger if exists appointments_history on public.appointments;
create trigger appointments_history
after insert or update on public.appointments
for each row execute function public.write_appointment_history();

alter table public.business_settings enable row level security;
alter table public.services enable row level security;
alter table public.staff enable row level security;
alter table public.availability enable row level security;
alter table public.blocked_periods enable row level security;
alter table public.customers enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_history enable row level security;
alter table public.gallery_items enable row level security;

create policy "Public can read active services" on public.services
for select to anon, authenticated using (is_active);
create policy "Admins can manage services" on public.services
for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Admins can manage business settings" on public.business_settings
for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins can manage staff" on public.staff
for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins can manage availability" on public.availability
for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins can manage blocked periods" on public.blocked_periods
for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins can read customers" on public.customers
for select to authenticated using (public.is_admin());
create policy "Admins can manage appointments" on public.appointments
for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins can read appointment history" on public.appointment_history
for select to authenticated using (public.is_admin());
create policy "Public can read gallery" on public.gallery_items
for select to anon, authenticated using (is_active);
create policy "Admins can manage gallery" on public.gallery_items
for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on table public.services, public.gallery_items to anon, authenticated;
grant all privileges on table
  public.business_settings,
  public.services,
  public.staff,
  public.availability,
  public.blocked_periods,
  public.customers,
  public.appointments,
  public.appointment_history,
  public.gallery_items
to service_role;

revoke all on function public.create_appointment(uuid, timestamptz, text, text, text, text, text) from public;
grant execute on function public.create_appointment(uuid, timestamptz, text, text, text, text, text) to anon, authenticated;
revoke all on function public.get_available_slots(uuid, date) from public;
grant execute on function public.get_available_slots(uuid, date) to anon, authenticated;
revoke all on function public.get_admin_booking_totals() from public, anon;
grant execute on function public.get_admin_booking_totals() to authenticated;
revoke all on function public.cancel_appointment(uuid, text) from public;
grant execute on function public.cancel_appointment(uuid, text) to anon, authenticated;
revoke all on function public.reschedule_appointment(uuid, text, timestamptz) from public;
grant execute on function public.reschedule_appointment(uuid, text, timestamptz) to anon, authenticated;
revoke all on function public.admin_reschedule_appointment(uuid, uuid, timestamptz) from public;
grant execute on function public.admin_reschedule_appointment(uuid, uuid, timestamptz) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('salon-gallery', 'salon-gallery', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Public can view salon gallery files" on storage.objects
for select to anon, authenticated using (bucket_id = 'salon-gallery');
create policy "Admins can upload salon gallery files" on storage.objects
for insert to authenticated with check (bucket_id = 'salon-gallery' and public.is_admin());
create policy "Admins can update salon gallery files" on storage.objects
for update to authenticated using (bucket_id = 'salon-gallery' and public.is_admin())
with check (bucket_id = 'salon-gallery' and public.is_admin());
create policy "Admins can delete salon gallery files" on storage.objects
for delete to authenticated using (bucket_id = 'salon-gallery' and public.is_admin());
