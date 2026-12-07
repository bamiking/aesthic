alter table public.services
  drop constraint if exists services_category_check,
  add constraint services_category_check
    check (category in ('LASH EXTENSIONS', 'MANICURE', 'PEDICURE', 'TATTOO'));

alter table public.gallery_items
  drop constraint if exists gallery_items_category_check,
  add constraint gallery_items_category_check
    check (category in ('LASH EXTENSIONS', 'MANICURE', 'PEDICURE', 'TATTOO'));
