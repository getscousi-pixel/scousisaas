-- Phase 10: Customer Auth, Organization Memberships, WooCommerce Billing & Per-Platform Apify Keywords

alter table public.organizations
  add column if not exists platform_keywords jsonb not null default '{}'::jsonb,
  add column if not exists auto_posting_enabled boolean not null default true,
  add column if not exists billing_email text,
  add column if not exists woocommerce_order_id text,
  add column if not exists woocommerce_subscription_id text;

update public.organizations
set
  auto_posting_enabled = (plan <> 'starter'),
  platform_keywords = case
    when slug = 'mediqo-health' and platform_keywords = '{}'::jsonb then '{
      "reddit": ["AI scribe Australia", "RACGP accreditation", "MBS billing"],
      "x": ["Heidi vs Lyrebird", "ambient scribe", "AI scribe Australia"],
      "linkedin": ["clinical documentation", "AI scribe Australia", "practice manager software"],
      "facebook": ["practice manager software", "AI receptionist", "RACGP accreditation"],
      "instagram": ["#clinicalnotes", "#generalpractice", "#australiangp"],
      "youtube": ["ambient clinical scribe", "Best Practice medical software"]
    }'::jsonb
    else platform_keywords
  end;

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists organization_members_user_idx on public.organization_members(user_id);
create index if not exists organization_members_email_idx on public.organization_members(email);

alter table public.organization_members enable row level security;

drop policy if exists "users read own memberships" on public.organization_members;
create policy "users read own memberships"
  on public.organization_members for select to authenticated
  using (user_id = auth.uid());
