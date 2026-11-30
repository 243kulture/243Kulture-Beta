-- Bêta privée : invitations, conformité légale serveur (RLS)

create table if not exists public.jovatax_legal_required_versions (
  doc_type text primary key check (doc_type in ('cgu', 'privacy', 'beta_nda')),
  version text not null
);

insert into public.jovatax_legal_required_versions (doc_type, version) values
  ('cgu', '0.1'),
  ('privacy', 'stub-0.1'),
  ('beta_nda', 'beta-nda-stub-0.1')
on conflict (doc_type) do update set version = excluded.version;

create table if not exists public.jovatax_app_config (
  key text primary key,
  value jsonb not null
);

insert into public.jovatax_app_config (key, value) values
  ('beta_invite', '{"required": true}'::jsonb)
on conflict (key) do nothing;

create table if not exists public.jovatax_beta_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  redeemed_by uuid references auth.users (id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_beta_invitations_email_idx on public.jovatax_beta_invitations (lower(email));

create table if not exists public.jovatax_beta_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  invitation_id uuid not null references public.jovatax_beta_invitations (id),
  joined_at timestamptz not null default now()
);

alter table public.jovatax_beta_invitations enable row level security;
alter table public.jovatax_beta_members enable row level security;

-- Pas d'accès client direct aux invitations (Edge service role uniquement)
create policy jovatax_beta_members_select_own on public.jovatax_beta_members for select
  using (auth.uid() = user_id);

create or replace function public.jovatax_beta_invite_required()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((value->>'required')::boolean, false)
  from public.jovatax_app_config where key = 'beta_invite';
$$;

create or replace function public.jovatax_legal_compliant(p_uid uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cgu text;
  v_privacy text;
  v_nda text;
begin
  if p_uid is null then return false; end if;
  select version into v_cgu from public.jovatax_legal_required_versions where doc_type = 'cgu';
  select version into v_privacy from public.jovatax_legal_required_versions where doc_type = 'privacy';
  select version into v_nda from public.jovatax_legal_required_versions where doc_type = 'beta_nda';

  if not exists (
    select 1 from public.jovatax_legal_consents
    where user_id = p_uid and doc_type = 'cgu' and version = v_cgu
  ) then return false; end if;

  if not exists (
    select 1 from public.jovatax_legal_consents
    where user_id = p_uid and doc_type = 'privacy' and version = v_privacy
  ) then return false; end if;

  if not exists (
    select 1 from public.jovatax_beta_consents
    where user_id = p_uid and consent_type = 'private_beta_nda' and version = v_nda and revoked_at is null
  ) then return false; end if;

  if public.jovatax_beta_invite_required() and not exists (
    select 1 from public.jovatax_beta_members where user_id = p_uid
  ) then return false; end if;

  return true;
end;
$$;

create or replace function public.jovatax_compliance_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_cgu text;
  v_privacy text;
  v_nda text;
  invite_req boolean;
begin
  if uid is null then
    return jsonb_build_object('authenticated', false);
  end if;
  select version into v_cgu from public.jovatax_legal_required_versions where doc_type = 'cgu';
  select version into v_privacy from public.jovatax_legal_required_versions where doc_type = 'privacy';
  select version into v_nda from public.jovatax_legal_required_versions where doc_type = 'beta_nda';
  invite_req := public.jovatax_beta_invite_required();

  return jsonb_build_object(
    'needsCgu', not exists (select 1 from public.jovatax_legal_consents where user_id = uid and doc_type = 'cgu' and version = v_cgu),
    'needsPrivacy', not exists (select 1 from public.jovatax_legal_consents where user_id = uid and doc_type = 'privacy' and version = v_privacy),
    'needsNda', not exists (select 1 from public.jovatax_beta_consents where user_id = uid and consent_type = 'private_beta_nda' and version = v_nda and revoked_at is null),
    'betaMember', exists (select 1 from public.jovatax_beta_members where user_id = uid),
    'inviteRequired', invite_req,
    'dataWriteAllowed', public.jovatax_legal_compliant(uid)
  );
end;
$$;

grant execute on function public.jovatax_compliance_status() to authenticated;
grant execute on function public.jovatax_legal_compliant(uuid) to authenticated;

-- Renforcer écritures métier : conformité légale + invitation bêta
drop policy if exists jovatax_profiles_insert on public.jovatax_profiles;
drop policy if exists jovatax_profiles_update on public.jovatax_profiles;
create policy jovatax_profiles_insert on public.jovatax_profiles for insert
  with check (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));
create policy jovatax_profiles_update on public.jovatax_profiles for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));

drop policy if exists jovatax_invoices_all on public.jovatax_invoices;
create policy jovatax_invoices_select on public.jovatax_invoices for select using (auth.uid() = user_id);
create policy jovatax_invoices_write on public.jovatax_invoices for insert
  with check (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));
create policy jovatax_invoices_update on public.jovatax_invoices for update
  using (auth.uid() = user_id) with check (public.jovatax_legal_compliant(auth.uid()));
create policy jovatax_invoices_delete on public.jovatax_invoices for delete
  using (auth.uid() = user_id);

drop policy if exists jovatax_expenses_all on public.jovatax_expenses;
create policy jovatax_expenses_select on public.jovatax_expenses for select using (auth.uid() = user_id);
create policy jovatax_expenses_write on public.jovatax_expenses for insert
  with check (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));
create policy jovatax_expenses_update on public.jovatax_expenses for update
  using (auth.uid() = user_id) with check (public.jovatax_legal_compliant(auth.uid()));
create policy jovatax_expenses_delete on public.jovatax_expenses for delete using (auth.uid() = user_id);

drop policy if exists jovatax_documents_all on public.jovatax_documents;
create policy jovatax_documents_select on public.jovatax_documents for select using (auth.uid() = user_id);
create policy jovatax_documents_write on public.jovatax_documents for insert
  with check (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));
create policy jovatax_documents_update on public.jovatax_documents for update
  using (auth.uid() = user_id) with check (public.jovatax_legal_compliant(auth.uid()));
create policy jovatax_documents_delete on public.jovatax_documents for delete using (auth.uid() = user_id);

drop policy if exists jovatax_subscriptions_all on public.jovatax_subscriptions;
create policy jovatax_subscriptions_select on public.jovatax_subscriptions for select using (auth.uid() = user_id);
create policy jovatax_subscriptions_write on public.jovatax_subscriptions for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));
