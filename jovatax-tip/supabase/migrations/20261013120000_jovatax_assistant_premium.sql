-- Jovatax — Assistant Premium mémoire + Mollie idempotence + plan serveur
-- Mémoire conversationnelle ≠ données comptables officielles.

-- ---------------------------------------------------------------------------
-- Mollie payment ledger (webhook idempotency)
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_mollie_payments (
  payment_id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null,
  amount_value text,
  currency text default 'EUR',
  processed_at timestamptz not null default now(),
  raw_status text
);

create index if not exists jovatax_mollie_payments_user_idx
  on public.jovatax_mollie_payments (user_id);

alter table public.jovatax_mollie_payments enable row level security;

drop policy if exists jovatax_mollie_payments_select on public.jovatax_mollie_payments;
create policy jovatax_mollie_payments_select on public.jovatax_mollie_payments
  for select using (auth.uid() = user_id);
-- Writes: service role only (webhook). No insert/update for authenticated.

revoke all on public.jovatax_mollie_payments from anon;
grant select on public.jovatax_mollie_payments to authenticated;

-- ---------------------------------------------------------------------------
-- Assistant threads / messages / memory (per-user, RLS)
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_assistant_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jovatax_assistant_threads_user_idx
  on public.jovatax_assistant_threads (user_id, updated_at desc);

create table if not exists public.jovatax_assistant_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.jovatax_assistant_threads (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_assistant_messages_thread_idx
  on public.jovatax_assistant_messages (thread_id, created_at);
create index if not exists jovatax_assistant_messages_user_idx
  on public.jovatax_assistant_messages (user_id);

-- Memory = préférences + faits confirmés + décisions — PAS un ledger fiscal
create table if not exists public.jovatax_assistant_memory (
  user_id uuid primary key references auth.users (id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  confirmed_facts jsonb not null default '{}'::jsonb,
  decisions jsonb not null default '[]'::jsonb,
  disclaimer text not null default 'Mémoire assistant ≠ données comptables officielles ni déclaration.',
  updated_at timestamptz not null default now()
);

alter table public.jovatax_assistant_threads enable row level security;
alter table public.jovatax_assistant_messages enable row level security;
alter table public.jovatax_assistant_memory enable row level security;

drop policy if exists jovatax_assistant_threads_all on public.jovatax_assistant_threads;
create policy jovatax_assistant_threads_all on public.jovatax_assistant_threads
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists jovatax_assistant_messages_all on public.jovatax_assistant_messages;
create policy jovatax_assistant_messages_all on public.jovatax_assistant_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists jovatax_assistant_memory_all on public.jovatax_assistant_memory;
create policy jovatax_assistant_memory_all on public.jovatax_assistant_memory
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.jovatax_assistant_threads from anon;
revoke all on public.jovatax_assistant_messages from anon;
revoke all on public.jovatax_assistant_memory from anon;
grant select, insert, update, delete on public.jovatax_assistant_threads to authenticated;
grant select, insert, update, delete on public.jovatax_assistant_messages to authenticated;
grant select, insert, update, delete on public.jovatax_assistant_memory to authenticated;

-- ---------------------------------------------------------------------------
-- Server-side effective plan (Premium only via mollie|admin)
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_effective_plan(p_uid uuid default auth.uid())
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r record;
  eff text;
begin
  if p_uid is null then
    return jsonb_build_object('plan', 'essentiel', 'source', 'anonymous', 'premium', false);
  end if;
  if p_uid is distinct from auth.uid() and auth.uid() is not null then
    -- authenticated callers may only query themselves
    if auth.role() <> 'service_role' then
      raise exception 'forbidden';
    end if;
  end if;
  select plan, plan_source into r from public.jovatax_profiles where user_id = p_uid;
  if not found then
    return jsonb_build_object('plan', 'essentiel', 'source', 'default', 'premium', false);
  end if;
  eff := case
    when r.plan = 'premium' and r.plan_source in ('mollie', 'admin') then 'premium'
    else 'essentiel'
  end;
  return jsonb_build_object(
    'plan', eff,
    'source', coalesce(r.plan_source, 'default'),
    'premium', eff = 'premium'
  );
end;
$$;

revoke all on function public.jovatax_effective_plan(uuid) from public;
revoke all on function public.jovatax_effective_plan(uuid) from anon;
grant execute on function public.jovatax_effective_plan(uuid) to authenticated;
grant execute on function public.jovatax_effective_plan(uuid) to service_role;

-- Feature gate helper for Premium assistant autonomy
create or replace function public.jovatax_can_use_premium_assistant(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((public.jovatax_effective_plan(p_uid)->>'premium')::boolean, false);
$$;

revoke all on function public.jovatax_can_use_premium_assistant(uuid) from public;
revoke all on function public.jovatax_can_use_premium_assistant(uuid) from anon;
grant execute on function public.jovatax_can_use_premium_assistant(uuid) to authenticated;
