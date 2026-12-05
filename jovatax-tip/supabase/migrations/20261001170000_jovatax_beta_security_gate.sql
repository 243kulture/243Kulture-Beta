-- Jovatax Beta Security Gate : lecture métier + stockage + RPC + privacy (sans toucher Auth global)

create or replace function public.jovatax_assert_business_gate()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.jovatax_legal_compliant(auth.uid());
$$;

comment on function public.jovatax_assert_business_gate() is
  'Vrai si l''utilisateur courant satisfait invitation bêta + consentements légaux à jour.';

grant execute on function public.jovatax_assert_business_gate() to authenticated;

revoke execute on function public.jovatax_legal_compliant(uuid) from authenticated;
revoke execute on function public.jovatax_legal_compliant(uuid) from anon;

-- Profils : lecture réservée aux comptes conformes
drop policy if exists jovatax_profiles_select on public.jovatax_profiles;
create policy jovatax_profiles_select on public.jovatax_profiles for select
  using (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));

-- Données métier : lecture propriétaire sous gate (policies comptable inchangées)
drop policy if exists jovatax_invoices_select on public.jovatax_invoices;
create policy jovatax_invoices_select on public.jovatax_invoices for select
  using (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));

drop policy if exists jovatax_expenses_select on public.jovatax_expenses;
create policy jovatax_expenses_select on public.jovatax_expenses for select
  using (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));

drop policy if exists jovatax_documents_select on public.jovatax_documents;
create policy jovatax_documents_select on public.jovatax_documents for select
  using (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));

drop policy if exists jovatax_subscriptions_select on public.jovatax_subscriptions;
create policy jovatax_subscriptions_select on public.jovatax_subscriptions for select
  using (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));

-- Écritures suppression : gate sur delete métier (évite purge sans accès bêta)
drop policy if exists jovatax_invoices_delete on public.jovatax_invoices;
create policy jovatax_invoices_delete on public.jovatax_invoices for delete
  using (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));

drop policy if exists jovatax_expenses_delete on public.jovatax_expenses;
create policy jovatax_expenses_delete on public.jovatax_expenses for delete
  using (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));

drop policy if exists jovatax_documents_delete on public.jovatax_documents;
create policy jovatax_documents_delete on public.jovatax_documents for delete
  using (auth.uid() = user_id and public.jovatax_legal_compliant(auth.uid()));

-- Grants comptable : création côté client sous gate
drop policy if exists jovatax_grants_client_insert on public.jovatax_accountant_grants;
create policy jovatax_grants_client_insert on public.jovatax_accountant_grants for insert
  with check (auth.uid() = client_user_id and public.jovatax_legal_compliant(auth.uid()));

-- Privacy : export sous gate ; suppression de compte toujours possible (RGPD)
drop policy if exists jovatax_privacy_own on public.jovatax_privacy_requests;
create policy jovatax_privacy_select on public.jovatax_privacy_requests for select
  using (auth.uid() = user_id);
create policy jovatax_privacy_insert on public.jovatax_privacy_requests for insert
  with check (
    auth.uid() = user_id
    and (
      kind = 'delete_account'
      or public.jovatax_legal_compliant(auth.uid())
    )
  );
create policy jovatax_privacy_update on public.jovatax_privacy_requests for update
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Stockage fichiers Jovatax
drop policy if exists jovatax_storage_select on storage.objects;
drop policy if exists jovatax_storage_insert on storage.objects;
drop policy if exists jovatax_storage_update on storage.objects;
drop policy if exists jovatax_storage_delete on storage.objects;

create policy jovatax_storage_select on storage.objects for select
  using (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.jovatax_legal_compliant(auth.uid())
  );

create policy jovatax_storage_insert on storage.objects for insert
  with check (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.jovatax_legal_compliant(auth.uid())
  );

create policy jovatax_storage_update on storage.objects for update
  using (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.jovatax_legal_compliant(auth.uid())
  )
  with check (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.jovatax_legal_compliant(auth.uid())
  );

create policy jovatax_storage_delete on storage.objects for delete
  using (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.jovatax_legal_compliant(auth.uid())
  );
