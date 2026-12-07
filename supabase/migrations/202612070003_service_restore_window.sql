alter table public.services
  add column if not exists deleted_at timestamptz;

update public.services
set deleted_at = now()
where is_active = false
  and deleted_at is null;

alter table public.services
  drop constraint if exists services_category_name_key;

create unique index if not exists services_active_category_name_key
  on public.services (category, name)
  where is_active = true;

create index if not exists services_deleted_at_idx
  on public.services (deleted_at)
  where deleted_at is not null;
