create extension if not exists "pgcrypto";

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  phone_raw text not null,
  phone_e164 text not null,
  email text,
  source text not null check (
    source in ('website', 'instagram', 'facebook', 'phone', 'referral')
  ),
  budget numeric(12, 2) check (budget is null or budget >= 0),
  looking_for text,
  status text not null default 'new' check (
    status in ('new', 'contacted', 'qualified', 'closed_won', 'closed_lost')
  ),
  notes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_leads_phone_e164_unique
  on public.leads (phone_e164);

create unique index if not exists idx_leads_email_lower_unique
  on public.leads (lower(email))
  where email is not null;

create index if not exists idx_leads_status_created_at
  on public.leads (status, created_at desc, id desc);

create index if not exists idx_leads_source_created_at
  on public.leads (source, created_at desc, id desc);

create index if not exists idx_leads_created_at_id
  on public.leads (created_at desc, id desc);

alter table public.leads enable row level security;

drop policy if exists "deny_all_public_access" on public.leads;
create policy "deny_all_public_access"
  on public.leads
  for all
  using (false)
  with check (false);
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.leads to service_role;