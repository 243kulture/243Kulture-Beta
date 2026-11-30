-- Fix P0 : policies appelaient jovatax_legal_compliant(uuid) alors que EXECUTE
-- était révoqué pour authenticated → permission denied sur toute écriture/lecture métier.
-- Remplace par jovatax_assert_business_gate() (SECURITY DEFINER, EXECUTE granted).

-- Durcir la variante uuid : jamais de sonde cross-user si un jour re-granted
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
  if auth.role() <> 'service_role' and p_uid is distinct from auth.uid() then
    return false;
  end if;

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

revoke all on function public.jovatax_legal_compliant(uuid) from public, anon, authenticated;

-- Profiles
drop policy if exists jovatax_profiles_select on public.jovatax_profiles;
create policy jovatax_profiles_select on public.jovatax_profiles for select
  using (auth.uid() = user_id and public.jovatax_assert_business_gate());

drop policy if exists jovatax_profiles_insert on public.jovatax_profiles;
create policy jovatax_profiles_insert on public.jovatax_profiles for insert
  with check (auth.uid() = user_id and public.jovatax_assert_business_gate());

drop policy if exists jovatax_profiles_update on public.jovatax_profiles;
create policy jovatax_profiles_update on public.jovatax_profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and public.jovatax_assert_business_gate());

-- Invoices
drop policy if exists jovatax_invoices_select on public.jovatax_invoices;
create policy jovatax_invoices_select on public.jovatax_invoices for select
  using (auth.uid() = user_id and public.jovatax_assert_business_gate());
drop policy if exists jovatax_invoices_write on public.jovatax_invoices;
create policy jovatax_invoices_write on public.jovatax_invoices for insert
  with check (auth.uid() = user_id and public.jovatax_assert_business_gate());
drop policy if exists jovatax_invoices_update on public.jovatax_invoices;
create policy jovatax_invoices_update on public.jovatax_invoices for update
  using (auth.uid() = user_id)
  with check (public.jovatax_assert_business_gate());
drop policy if exists jovatax_invoices_delete on public.jovatax_invoices;
create policy jovatax_invoices_delete on public.jovatax_invoices for delete
  using (auth.uid() = user_id and public.jovatax_assert_business_gate());

-- Expenses
drop policy if exists jovatax_expenses_select on public.jovatax_expenses;
create policy jovatax_expenses_select on public.jovatax_expenses for select
  using (auth.uid() = user_id and public.jovatax_assert_business_gate());
drop policy if exists jovatax_expenses_write on public.jovatax_expenses;
create policy jovatax_expenses_write on public.jovatax_expenses for insert
  with check (auth.uid() = user_id and public.jovatax_assert_business_gate());
drop policy if exists jovatax_expenses_update on public.jovatax_expenses;
create policy jovatax_expenses_update on public.jovatax_expenses for update
  using (auth.uid() = user_id)
  with check (public.jovatax_assert_business_gate());
drop policy if exists jovatax_expenses_delete on public.jovatax_expenses;
create policy jovatax_expenses_delete on public.jovatax_expenses for delete
  using (auth.uid() = user_id and public.jovatax_assert_business_gate());

-- Documents
drop policy if exists jovatax_documents_select on public.jovatax_documents;
create policy jovatax_documents_select on public.jovatax_documents for select
  using (auth.uid() = user_id and public.jovatax_assert_business_gate());
drop policy if exists jovatax_documents_write on public.jovatax_documents;
create policy jovatax_documents_write on public.jovatax_documents for insert
  with check (auth.uid() = user_id and public.jovatax_assert_business_gate());
drop policy if exists jovatax_documents_update on public.jovatax_documents;
create policy jovatax_documents_update on public.jovatax_documents for update
  using (auth.uid() = user_id)
  with check (public.jovatax_assert_business_gate());
drop policy if exists jovatax_documents_delete on public.jovatax_documents;
create policy jovatax_documents_delete on public.jovatax_documents for delete
  using (auth.uid() = user_id and public.jovatax_assert_business_gate());

-- Feedback / grants / privacy
drop policy if exists jovatax_beta_feedback_insert on public.jovatax_beta_feedback;
create policy jovatax_beta_feedback_insert on public.jovatax_beta_feedback for insert
  with check (auth.uid() = user_id and public.jovatax_assert_business_gate());

drop policy if exists jovatax_grants_client_insert on public.jovatax_accountant_grants;
create policy jovatax_grants_client_insert on public.jovatax_accountant_grants for insert
  with check (auth.uid() = client_user_id and public.jovatax_assert_business_gate());

drop policy if exists jovatax_privacy_insert on public.jovatax_privacy_requests;
create policy jovatax_privacy_insert on public.jovatax_privacy_requests for insert
  with check (auth.uid() = user_id and ((kind = 'delete_account') or public.jovatax_assert_business_gate()));

-- Storage
drop policy if exists jovatax_storage_select on storage.objects;
create policy jovatax_storage_select on storage.objects for select
  using (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = (auth.uid())::text
    and public.jovatax_assert_business_gate()
  );
drop policy if exists jovatax_storage_insert on storage.objects;
create policy jovatax_storage_insert on storage.objects for insert
  with check (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = (auth.uid())::text
    and public.jovatax_assert_business_gate()
  );
drop policy if exists jovatax_storage_update on storage.objects;
create policy jovatax_storage_update on storage.objects for update
  using (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = (auth.uid())::text
    and public.jovatax_assert_business_gate()
  )
  with check (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = (auth.uid())::text
    and public.jovatax_assert_business_gate()
  );
drop policy if exists jovatax_storage_delete on storage.objects;
create policy jovatax_storage_delete on storage.objects for delete
  using (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = (auth.uid())::text
    and public.jovatax_assert_business_gate()
  );
