-- Peppol Phase 2 — transmissions & événements (RLS par user)

create table if not exists public.jovatax_peppol_transmissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  invoice_id text not null,
  direction text not null check (direction in ('outbound', 'inbound')),
  status text not null,
  ap_provider text,
  ap_message_id text,
  ubl_storage_path text,
  last_error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jovatax_peppol_tx_user_invoice_idx
  on public.jovatax_peppol_transmissions (user_id, invoice_id);

create unique index if not exists jovatax_peppol_tx_outbound_active
  on public.jovatax_peppol_transmissions (user_id, invoice_id, direction)
  where direction = 'outbound' and status in ('submitting', 'submitted', 'delivered');

create table if not exists public.jovatax_peppol_events (
  id uuid primary key default gen_random_uuid(),
  transmission_id uuid not null references public.jovatax_peppol_transmissions (id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_peppol_events_tx_idx on public.jovatax_peppol_events (transmission_id);

alter table public.jovatax_peppol_transmissions enable row level security;
alter table public.jovatax_peppol_events enable row level security;

create policy jovatax_peppol_tx_all on public.jovatax_peppol_transmissions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy jovatax_peppol_events_select on public.jovatax_peppol_events
  for select using (
    exists (
      select 1 from public.jovatax_peppol_transmissions t
      where t.id = transmission_id and t.user_id = auth.uid()
    )
  );

-- Événements insérés uniquement via service role (Edge Functions)
