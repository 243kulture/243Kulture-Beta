-- Jovatax — tables isolées du schéma social existant (préfixe jovatax_)

create table if not exists public.jovatax_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  onboarding jsonb not null default '{}'::jsonb,
  fiscal_profile jsonb not null default '{}'::jsonb,
  plan text not null default 'essentiel' check (plan in ('essentiel', 'premium')),
  plan_source text not null default 'default' check (plan_source in ('default', 'demo_toggle', 'mollie', 'admin')),
  cash_start numeric not null default 0,
  demo_samples boolean not null default false,
  comptable jsonb,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.jovatax_invoices (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.jovatax_expenses (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.jovatax_documents (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.jovatax_subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'inactive' check (status in ('inactive', 'active', 'cancelled', 'past_due')),
  mollie_customer_id text,
  mollie_subscription_id text,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.jovatax_accountant_grants (
  id uuid primary key default gen_random_uuid(),
  client_user_id uuid not null references auth.users (id) on delete cascade,
  accountant_user_id uuid references auth.users (id) on delete set null,
  accountant_email text,
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  created_at timestamptz not null default now()
);

create index if not exists jovatax_invoices_user_idx on public.jovatax_invoices (user_id);
create index if not exists jovatax_expenses_user_idx on public.jovatax_expenses (user_id);
create index if not exists jovatax_documents_user_idx on public.jovatax_documents (user_id);
create index if not exists jovatax_grants_client_idx on public.jovatax_accountant_grants (client_user_id);
create index if not exists jovatax_grants_accountant_idx on public.jovatax_accountant_grants (accountant_user_id);

alter table public.jovatax_profiles enable row level security;
alter table public.jovatax_invoices enable row level security;
alter table public.jovatax_expenses enable row level security;
alter table public.jovatax_documents enable row level security;
alter table public.jovatax_subscriptions enable row level security;
alter table public.jovatax_accountant_grants enable row level security;

-- Profiles
create policy jovatax_profiles_select on public.jovatax_profiles for select using (auth.uid() = user_id);
create policy jovatax_profiles_insert on public.jovatax_profiles for insert with check (auth.uid() = user_id);
create policy jovatax_profiles_update on public.jovatax_profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Invoices / expenses / documents — owner only
create policy jovatax_invoices_all on public.jovatax_invoices for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy jovatax_expenses_all on public.jovatax_expenses for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy jovatax_documents_all on public.jovatax_documents for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Subscriptions — read/write own row only (webhooks use service role, not exposed)
create policy jovatax_subscriptions_all on public.jovatax_subscriptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Grants: client sees own; accountant sees grants where linked by user id
create policy jovatax_grants_client on public.jovatax_accountant_grants for select using (auth.uid() = client_user_id);
create policy jovatax_grants_client_insert on public.jovatax_accountant_grants for insert with check (auth.uid() = client_user_id);
create policy jovatax_grants_accountant_select on public.jovatax_accountant_grants for select using (auth.uid() = accountant_user_id);
