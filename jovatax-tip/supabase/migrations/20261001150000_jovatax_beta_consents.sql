create table if not exists public.jovatax_beta_consents (
  user_id uuid not null references auth.users (id) on delete cascade,
  consent_type text not null check (consent_type in ('private_beta_nda')),
  version text not null,
  accepted_at timestamptz not null default now(),
  revoked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  primary key (user_id, consent_type, version)
);

create index if not exists jovatax_beta_consents_user_idx on public.jovatax_beta_consents (user_id);

alter table public.jovatax_beta_consents enable row level security;
create policy jovatax_beta_consents_own on public.jovatax_beta_consents for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
