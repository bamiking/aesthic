begin;

do $$
declare
  v_staff uuid;
  v_customer uuid;
  v_service uuid;
  v_start timestamptz := now() + interval '30 days';
begin
  insert into public.staff (display_name) values ('Conflict test technician')
  returning id into v_staff;

  insert into public.customers (full_name, phone) values ('Conflict test', '+2340000000000')
  returning id into v_customer;

  insert into public.services (category, name, duration_minutes)
  values ('MANICURE', 'Conflict test service', 60)
  returning id into v_service;

  insert into public.appointments (
    service_id, staff_id, customer_id, starts_at, ends_at,
    duration_minutes, status, manage_token_hash
  ) values (
    v_service, v_staff, v_customer, v_start, v_start + interval '60 minutes',
    60, 'confirmed', repeat('a', 64)
  );

  begin
    insert into public.appointments (
      service_id, staff_id, customer_id, starts_at, ends_at,
      duration_minutes, status, manage_token_hash
    ) values (
      v_service, v_staff, v_customer, v_start + interval '30 minutes',
      v_start + interval '90 minutes', 60, 'confirmed', repeat('b', 64)
    );
    raise exception 'Expected overlapping appointment to violate the technician exclusion constraint.';
  exception when exclusion_violation then
    null;
  end;

  insert into public.appointments (
    service_id, staff_id, customer_id, starts_at, ends_at,
    duration_minutes, status, manage_token_hash
  ) values (
    v_service, v_staff, v_customer, v_start + interval '60 minutes',
    v_start + interval '120 minutes', 60, 'confirmed', repeat('c', 64)
  );
end;
$$;

rollback;
