-- Allow inactive status on organizations so cancelled/expired WooCommerce subscriptions stop Apify listening while active/trial accounts stay enabled
alter table public.organizations
  drop constraint if exists organizations_status_check;

alter table public.organizations
  add constraint organizations_status_check
  check (status in ('trial', 'active', 'inactive'));
