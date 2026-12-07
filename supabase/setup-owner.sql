-- Create the owner account first in Supabase Authentication > Users.
-- Replace the email below with that exact account email, then run this once.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb,
    updated_at = now()
where email = '';

do $$
begin
  if not exists (
    select 1 from auth.users
    where email = 'bamiking55@gmail.com'
      and raw_app_meta_data ->> 'role' = 'admin'
  ) then
    raise exception 'bamiking55@gmail.com';
  end if;
end;
$$;
