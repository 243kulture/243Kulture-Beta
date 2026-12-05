-- Additive: align server jovatax_can_use_feature with JS FEATURE_MIN_PLAN (existing keys only).
-- No pricing / subscription changes. Includes pro_69 + entreprise order + quote_* already in tip JS.
-- Company custom chart writes require EXISTING permission reports_basic (Plus); SELECT keeps data on downgrade.

create or replace function public.jovatax_can_use_feature(p_feature text, p_uid uuid default auth.uid())
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  eff text;
  min_plan text;
  ord int;
  min_ord int;
begin
  eff := coalesce(public.jovatax_effective_plan(p_uid)->>'plan', 'essentiel');
  -- Mirror tip src/billing/planCatalog.js FEATURE_MIN_PLAN — no invented features.
  min_plan := case p_feature
    when 'dashboard_estimate' then 'essentiel'
    when 'jovatax_check' then 'essentiel'
    when 'assistant_basic' then 'essentiel'
    when 'assistant_memory' then 'essentiel'
    when 'advisor_alerts' then 'essentiel'
    when 'isoc_pme_estimate' then 'essentiel'
    when 'quote_create' then 'essentiel'
    when 'quote_simple_accept' then 'essentiel'
    when 'invoice_understanding' then 'standard'
    when 'light_personalization' then 'standard'
    when 'sector_adaptation' then 'standard'
    when 'assistant_premium' then 'standard_plus'
    when 'advisor_full' then 'standard_plus'
    when 'simulations' then 'standard_plus'
    when 'ipp_detail' then 'standard_plus'
    when 'assistant_deep_memory' then 'standard_plus'
    when 'reports_basic' then 'standard_plus'
    when 'quote_canvas_signature' then 'standard_plus'
    when 'budget_analysis' then 'pro_69'
    when 'quote_hash_trail' then 'pro_69'
    when 'quote_convert_invoice' then 'pro_69'
    when 'quote_reminders' then 'pro_69'
    when 'reports_excel_pdf' then 'pro_plus'
    when 'payment_reminders' then 'pro_plus'
    when 'payment_tracking' then 'pro_plus'
    when 'delegation' then 'pro_plus'
    when 'accountant_exchange' then 'pro_plus'
    when 'autonomous_financial' then 'pro_plus'
    when 'light_crm_pipeline' then 'pro_plus'
    else null
  end;
  if min_plan is null then return false; end if;

  ord := case eff
    when 'essentiel' then 0
    when 'standard' then 1
    when 'standard_plus' then 2
    when 'pro_69' then 3
    when 'pro_plus' then 4
    when 'entreprise' then 5
    when 'premium' then 2
    else 0
  end;
  min_ord := case min_plan
    when 'essentiel' then 0
    when 'standard' then 1
    when 'standard_plus' then 2
    when 'pro_69' then 3
    when 'pro_plus' then 4
    when 'entreprise' then 5
    else 99
  end;
  return ord >= min_ord;
end;
$$;

revoke all on function public.jovatax_can_use_feature(text, uuid) from public, anon;
grant execute on function public.jovatax_can_use_feature(text, uuid) to authenticated;
grant execute on function public.jovatax_can_use_feature(text, uuid) to service_role;

-- Company chart: keep rows on downgrade (SELECT owner); mutate only with reports_basic (Plus).
drop policy if exists jovatax_company_chart_owner on public.jovatax_company_chart_accounts;
drop policy if exists jovatax_company_chart_select on public.jovatax_company_chart_accounts;
drop policy if exists jovatax_company_chart_write on public.jovatax_company_chart_accounts;

create policy jovatax_company_chart_select on public.jovatax_company_chart_accounts
  for select to authenticated
  using (company_id = auth.uid());

create policy jovatax_company_chart_write on public.jovatax_company_chart_accounts
  for insert to authenticated
  with check (
    company_id = auth.uid()
    and public.jovatax_can_use_feature('reports_basic', auth.uid())
  );

create policy jovatax_company_chart_update on public.jovatax_company_chart_accounts
  for update to authenticated
  using (company_id = auth.uid() and public.jovatax_can_use_feature('reports_basic', auth.uid()))
  with check (company_id = auth.uid() and public.jovatax_can_use_feature('reports_basic', auth.uid()));

create policy jovatax_company_chart_delete on public.jovatax_company_chart_accounts
  for delete to authenticated
  using (company_id = auth.uid() and public.jovatax_can_use_feature('reports_basic', auth.uid()));

drop policy if exists jovatax_company_chart_audit_owner on public.jovatax_company_chart_audit;
drop policy if exists jovatax_company_chart_audit_select on public.jovatax_company_chart_audit;
drop policy if exists jovatax_company_chart_audit_insert on public.jovatax_company_chart_audit;

create policy jovatax_company_chart_audit_select on public.jovatax_company_chart_audit
  for select to authenticated
  using (company_id = auth.uid());

create policy jovatax_company_chart_audit_insert on public.jovatax_company_chart_audit
  for insert to authenticated
  with check (
    company_id = auth.uid()
    and public.jovatax_can_use_feature('reports_basic', auth.uid())
  );
