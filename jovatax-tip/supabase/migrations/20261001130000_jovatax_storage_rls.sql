-- Storage bucket + policies (isolation par préfixe user_id)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'jovatax-files',
  'jovatax-files',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy jovatax_storage_select on storage.objects for select
  using (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy jovatax_storage_insert on storage.objects for insert
  with check (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy jovatax_storage_update on storage.objects for update
  using (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy jovatax_storage_delete on storage.objects for delete
  using (
    bucket_id = 'jovatax-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Lecture comptable (grant actif)
create policy jovatax_invoices_accountant_select on public.jovatax_invoices for select
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.jovatax_accountant_grants g
      where g.client_user_id = jovatax_invoices.user_id
        and g.accountant_user_id = auth.uid()
        and g.status = 'active'
    )
  );

create policy jovatax_expenses_accountant_select on public.jovatax_expenses for select
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.jovatax_accountant_grants g
      where g.client_user_id = jovatax_expenses.user_id
        and g.accountant_user_id = auth.uid()
        and g.status = 'active'
    )
  );

create policy jovatax_documents_accountant_select on public.jovatax_documents for select
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.jovatax_accountant_grants g
      where g.client_user_id = jovatax_documents.user_id
        and g.accountant_user_id = auth.uid()
        and g.status = 'active'
    )
  );

create table if not exists public.jovatax_privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('export', 'delete_account')),
  status text not null default 'pending' check (status in ('pending', 'processing', 'done')),
  created_at timestamptz not null default now()
);

alter table public.jovatax_privacy_requests enable row level security;
create policy jovatax_privacy_own on public.jovatax_privacy_requests for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
