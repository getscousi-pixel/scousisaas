-- Phase 3: Scousi Multi-Tenant SaaS Architecture
-- Introduces organizations and strict organization_id tenant scoping across
-- opportunities, products, classifications, drafts, actions, and settings.

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  website text,
  plan text not null default 'starter' check (plan in ('starter', 'growth', 'pro')),
  status text not null default 'trial' check (status in ('trial', 'active')),
  description text not null default '',
  offer text not null default '',
  keywords text[] not null default '{}',
  competitors text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists organizations_status_idx on public.organizations(status);
create index if not exists organizations_slug_idx on public.organizations(slug);

-- Ensure Pilot #1 organization exists for tenant backfills and initial workspace binding.
insert into public.organizations (name, slug, website, plan, status, description, offer, keywords, competitors)
values (
  'MediQo Health',
  'mediqo-health',
  'https://mediqo.health',
  'pro',
  'active',
  'Australian healthcare AI platform for GP, dental, and allied health clinics: Ambient Clinical Scribe, AI Clinic Receptionist, and Practice Manager Compliance Assistant.',
  'Start with a free 14-day clinic trial or complimentary clinic phone audit.',
  array[
    'AI scribe Australia',
    'ambient scribe',
    'clinical documentation',
    'practice manager software',
    'RACGP accreditation',
    'MBS billing',
    'Heidi vs Lyrebird'
  ],
  array['Heidi Health', 'Lyrebird Health']
)
on conflict (slug) do update set
  name = excluded.name,
  website = excluded.website,
  plan = excluded.plan,
  status = excluded.status,
  description = excluded.description,
  offer = excluded.offer,
  keywords = excluded.keywords,
  competitors = excluded.competitors,
  updated_at = now();

-- Remove inherited TunApp development sample rows before enforcing NOT NULL tenant keys.
delete from public.opportunities where external_id = 'manual-test-001' and matched_filter = 'development seed';
delete from public.products where key in ('tun_school', 'translator', 'keyboard', 'verbs', 'dialect_quiz', 'social_network');

-- 1. opportunities
alter table public.opportunities
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

update public.opportunities
set organization_id = (select id from public.organizations where slug = 'mediqo-health' limit 1)
where organization_id is null;

alter table public.opportunities
  alter column organization_id set not null;

alter table public.opportunities
  drop constraint if exists opportunities_source_id_external_id_key;

alter table public.opportunities
  add constraint opportunities_org_source_external_key unique (organization_id, source_id, external_id);

create index if not exists opportunities_org_detected_idx on public.opportunities(organization_id, detected_at desc);
create index if not exists opportunities_org_status_idx on public.opportunities(organization_id, status);

-- 2. products
alter table public.products
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

update public.products
set organization_id = (select id from public.organizations where slug = 'mediqo-health' limit 1)
where organization_id is null;

alter table public.products
  alter column organization_id set not null;

alter table public.products
  drop constraint if exists products_key_key;

alter table public.products
  add constraint products_org_key_unique unique (organization_id, key);

create index if not exists products_org_priority_idx on public.products(organization_id, priority);

-- 3. classifications
alter table public.classifications
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

update public.classifications c
set organization_id = o.organization_id
from public.opportunities o
where c.opportunity_id = o.id
  and c.organization_id is null;

alter table public.classifications
  alter column organization_id set not null;

create index if not exists classifications_org_idx on public.classifications(organization_id);

-- 4. drafts
alter table public.drafts
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

update public.drafts d
set organization_id = o.organization_id
from public.opportunities o
where d.opportunity_id = o.id
  and d.organization_id is null;

alter table public.drafts
  alter column organization_id set not null;

create index if not exists drafts_org_idx on public.drafts(organization_id);

-- 5. actions
alter table public.actions
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

update public.actions a
set organization_id = o.organization_id
from public.opportunities o
where a.opportunity_id = o.id
  and a.organization_id is null;

alter table public.actions
  alter column organization_id set not null;

create index if not exists actions_org_idx on public.actions(organization_id);

-- 6. settings (supports both global master pipeline keys where organization_id is null and tenant-scoped settings)
delete from public.settings where key in ('brand_voice', 'recommendation_rules', 'response_policy');

alter table public.settings
  add column if not exists id uuid default gen_random_uuid();

update public.settings set id = gen_random_uuid() where id is null;

alter table public.settings
  alter column id set not null;

alter table public.settings
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.settings
  drop constraint if exists settings_pkey;

alter table public.settings
  add primary key (id);

alter table public.settings
  add constraint settings_org_key_unique unique nulls not distinct (organization_id, key);

create index if not exists settings_org_key_idx on public.settings(organization_id, key);

-- Tenant-isolation helper & RLS policies
create or replace function public.current_organization_id()
returns uuid
language sql
stable
as $$
  select nullif(
    coalesce(
      auth.jwt() -> 'app_metadata' ->> 'organization_id',
      auth.jwt() ->> 'organization_id'
    ),
    ''
  )::uuid;
$$;

alter table public.organizations enable row level security;

drop policy if exists "authenticated read organizations" on public.organizations;
create policy "tenant read organizations"
  on public.organizations for select to authenticated
  using (id = public.current_organization_id());

drop policy if exists "authenticated read products" on public.products;
create policy "tenant read products"
  on public.products for select to authenticated
  using (organization_id = public.current_organization_id());

drop policy if exists "authenticated read opportunities" on public.opportunities;
create policy "tenant read opportunities"
  on public.opportunities for select to authenticated
  using (organization_id = public.current_organization_id());

drop policy if exists "authenticated read classifications" on public.classifications;
create policy "tenant read classifications"
  on public.classifications for select to authenticated
  using (organization_id = public.current_organization_id());

drop policy if exists "authenticated read drafts" on public.drafts;
create policy "tenant read drafts"
  on public.drafts for select to authenticated
  using (organization_id = public.current_organization_id());

drop policy if exists "authenticated read actions" on public.actions;
create policy "tenant read actions"
  on public.actions for select to authenticated
  using (organization_id = public.current_organization_id());

drop policy if exists "tenant read settings" on public.settings;
create policy "tenant read settings"
  on public.settings for select to authenticated
  using (organization_id is null or organization_id = public.current_organization_id());
