-- Store per-tenant encrypted OAuth tokens for Buffer-style 1-click posting (YouTube & Reddit)
create table if not exists public.connected_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  platform text not null check (platform in ('youtube', 'reddit')),
  account_id text,
  account_name text,
  account_handle text,
  encrypted_access_token text not null,
  encrypted_refresh_token text,
  token_expires_at timestamptz,
  scopes text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  status text not null default 'connected' check (status in ('connected', 'expired', 'revoked')),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, platform)
);

create index if not exists connected_accounts_org_idx on public.connected_accounts(organization_id);

alter table public.connected_accounts enable row level security;

drop policy if exists "users read own connected accounts" on public.connected_accounts;
create policy "users read own connected accounts"
  on public.connected_accounts for select to authenticated
  using (
    exists (
      select 1
      from public.organization_members m
      where m.organization_id = connected_accounts.organization_id
        and m.user_id = auth.uid()
    )
  );

grant all on table public.connected_accounts to service_role;
grant select on table public.connected_accounts to authenticated;
