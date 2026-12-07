alter table public.appointments
  drop constraint if exists appointments_status_check,
  add constraint appointments_status_check
    check (status in ('pending', 'confirmed', 'cancelled', 'completed'));
