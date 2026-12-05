create table if not exists public.jovatax_legal_consents (
  user_id uuid not null references auth.users (id) on delete cascade,
  doc_type text not null check (doc_type in ('cgu', 'privacy')),
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, doc_type, version)
);

alter table public.jovatax_legal_consents enable row level security;
create policy jovatax_legal_consents_own on public.jovatax_legal_consents for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
