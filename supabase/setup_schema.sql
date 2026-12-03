-- ============================================================
-- MediQo Monitoring Tool - Supabase Schema Setup (Clean Rebuild)
-- Run this in the Supabase SQL Editor:
-- https://supabase.com/dashboard/project/whnllzmvaggtbyatsiwq/sql
-- ============================================================

create extension if not exists pgcrypto;

-- 0. Clean reset of partial tables from previous failed runs
drop table if exists public.events cascade;
drop table if exists public.actions cascade;
drop table if exists public.drafts cascade;
drop table if exists public.classifications cascade;
drop table if exists public.opportunities cascade;
drop table if exists public.community_rules cascade;
drop table if exists public.products cascade;
drop table if exists public.sources cascade;
drop table if exists public.prompt_versions cascade;
drop table if exists public.settings cascade;

-- 1. Sources Table
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  source_type text not null default 'monitoring',
  enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Products Table
create table public.products (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  description text not null default '',
  url text,
  intent_keys text[] not null default '{}',
  priority integer not null default 100,
  active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Opportunities Table
create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources(id) on delete restrict,
  external_id text not null,
  platform text not null,
  community text,
  author text,
  title text,
  content text not null,
  original_url text,
  published_at timestamptz,
  detected_at timestamptz not null default now(),
  matched_filter text,
  status text not null default 'new' check (status in ('new','classified','qualified','ignored','drafted','awaiting_review','approved','rejected','posted','failed')),
  source_analysis jsonb not null default '{}'::jsonb,
  raw_payload jsonb not null default '{}'::jsonb,
  thread_key text,
  is_thread_root boolean not null default true,
  suppression_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, external_id)
);

create index opportunities_status_idx on public.opportunities(status);
create index opportunities_detected_at_idx on public.opportunities(detected_at desc);
create index opportunities_platform_idx on public.opportunities(platform);
create index opportunities_thread_key_idx on public.opportunities(thread_key);

-- 4. Classifications Table
create table public.classifications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null unique references public.opportunities(id) on delete cascade,
  relevance_score smallint not null default 0 check (relevance_score between 0 and 5),
  intent text not null default 'general',
  dialect text not null default 'unknown' check (dialect in ('western','eastern','unknown')),
  commercial_intent smallint not null default 0 check (commercial_intent between 0 and 5),
  recommended_product_key text,
  recommended_product_keys text[] not null default '{}',
  response_mode text not null default 'recommend_only' check (response_mode in ('answer_and_recommend','recommend_only','answer_only','do_not_reply')),
  answer_confidence numeric(4,3) not null default 0,
  should_reply boolean not null default false,
  confidence numeric(4,3) not null default 0 check (confidence between 0 and 1),
  reason text not null default '',
  model text,
  prompt_version text,
  raw_output jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Drafts Table
create table public.drafts (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  version integer not null default 1,
  body text not null,
  model text,
  status text not null default 'generated' check (status in ('generated','edited','approved','rejected','posted')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (opportunity_id, version)
);

create index drafts_opportunity_id_idx on public.drafts(opportunity_id);

-- 6. Actions Table
create table public.actions (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  action_type text not null,
  actor_user_id uuid,
  external_id text,
  external_url text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index actions_opportunity_id_idx on public.actions(opportunity_id);

-- 7. Events Table
create table public.events (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  event_type text not null,
  severity text not null default 'info' check (severity in ('debug','info','warning','error')),
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index events_opportunity_id_idx on public.events(opportunity_id);

-- 8. Community Rules Table
create table public.community_rules (
  id uuid primary key default gen_random_uuid(),
  platform text not null,
  community text not null,
  self_promotion text not null default 'unknown',
  links_allowed boolean,
  disclosure_required boolean,
  rules_text text not null default '',
  notes text not null default '',
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform, community)
);

-- 9. Prompt Versions Table
create table public.prompt_versions (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  version text not null,
  content text not null,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (key, version)
);

-- 10. Settings Table
create table public.settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 11. Row Level Security & Policies
alter table public.sources enable row level security;
alter table public.products enable row level security;
alter table public.opportunities enable row level security;
alter table public.classifications enable row level security;
alter table public.community_rules enable row level security;
alter table public.drafts enable row level security;
alter table public.actions enable row level security;
alter table public.events enable row level security;
alter table public.prompt_versions enable row level security;
alter table public.settings enable row level security;

create policy "allow read sources" on public.sources for select using (true);
create policy "allow read products" on public.products for select using (true);
create policy "allow read opportunities" on public.opportunities for select using (true);
create policy "allow read classifications" on public.classifications for select using (true);
create policy "allow read community rules" on public.community_rules for select using (true);
create policy "allow read drafts" on public.drafts for select using (true);
create policy "allow read actions" on public.actions for select using (true);
create policy "allow read events" on public.events for select using (true);
create policy "allow read settings" on public.settings for select using (true);

-- 12. Seed Default Sources
insert into public.sources (key, name, source_type, enabled, config)
values
  ('syften', 'Syften RSS/Webhook Monitor', 'monitoring', true, '{"platforms":["reddit","x","youtube"]}'::jsonb),
  ('apify', 'Apify Social Scrapers', 'monitoring', true, '{"platforms":["facebook","instagram","x","linkedin"]}'::jsonb),
  ('youtube', 'YouTube Comment Ingest', 'monitoring', true, '{"platforms":["youtube"]}'::jsonb),
  ('facebook', 'Facebook Social Listening', 'monitoring', true, '{"platforms":["facebook"]}'::jsonb),
  ('instagram', 'Instagram Social Listening', 'monitoring', true, '{"platforms":["instagram"]}'::jsonb),
  ('x', 'X (Twitter) Social Listening', 'monitoring', true, '{"platforms":["x"]}'::jsonb),
  ('linkedin', 'LinkedIn Social Listening', 'monitoring', true, '{"platforms":["linkedin"]}'::jsonb),
  ('manual', 'Manual Entry / Webhook', 'manual', true, '{}'::jsonb)
on conflict (key) do update set
  name = excluded.name,
  enabled = excluded.enabled,
  config = excluded.config,
  updated_at = now();

-- 13. Seed MediQo Product
insert into public.products (key, name, description, url, intent_keys, priority, active, metadata)
values
  (
    'ai_receptionist',
    'MediQo AI Practice Manager Assistant',
    'AI-powered practice management, RACGP 5th Edition accreditation guidance, MBS compliance, policy library, and GP clinic automation.',
    'https://mediqo.com.au',
    array['general_practice', 'gp_clinic', 'practice_manager', 'racgp_accreditation', 'mbs_billing', 'medical_receptionist'],
    10,
    true,
    '{"offer":"Book a free MediQo consultation or practice workflow review.","claims":["Tailored specifically for Australian General Practice and RACGP compliance."]}'::jsonb
  )
on conflict (key) do update set
  name = excluded.name,
  description = excluded.description,
  url = excluded.url,
  intent_keys = excluded.intent_keys,
  priority = excluded.priority,
  active = excluded.active,
  metadata = excluded.metadata,
  updated_at = now();

-- 14. Seed Default Settings
insert into public.settings (key, value)
values
  ('brand_voice', '{"text":"Helpful, empathetic, professional, and knowledgeable. Answer questions with clarity and provide helpful solutions."}'::jsonb),
  ('pipeline', '{"qualification_threshold":3,"auto_publish":false,"human_approval_required":true}'::jsonb),
  ('notifications', '{"channel":"dashboard","email":false,"slack":false}'::jsonb),
  ('response_policy', '{"default":"answer_and_recommend","low_answer_confidence":"recommend_only","sensitive":"do_not_reply","no_forced_promotion":true}'::jsonb),
  ('multi_platform_support', '{"platforms":["reddit","youtube","facebook","instagram","x","linkedin"],"extension_posting_enabled":true,"active":true}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();
