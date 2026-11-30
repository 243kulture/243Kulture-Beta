-- Redeem invite atomique (évite ACTIVE sans beta_members — bug Edge non-transactionnel)

create extension if not exists pgcrypto;

create or replace function public.jovatax_redeem_invitation(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  uemail text;
  th text;
  inv public.jovatax_beta_invitations%rowtype;
  role_txt text;
begin
  if uid is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  if p_token is null or length(trim(p_token)) < 8 then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;

  select email into uemail from auth.users where id = uid;
  if uemail is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;

  if exists (select 1 from public.jovatax_beta_members where user_id = uid) then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_MEMBER');
  end if;

  th := encode(digest(trim(p_token), 'sha256'), 'hex');

  select * into inv
  from public.jovatax_beta_invitations
  where token_hash = th
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  if inv.status = 'DISABLED' or inv.revoked_at is not null then
    return jsonb_build_object('ok', false, 'error', 'DISABLED');
  end if;
  if inv.status = 'ACTIVE' or inv.redeemed_by is not null then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_USED');
  end if;
  if inv.status is distinct from 'INVITED' then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  if inv.expires_at < now() then
    return jsonb_build_object('ok', false, 'error', 'EXPIRED');
  end if;
  if lower(trim(inv.email)) is distinct from lower(trim(uemail)) then
    return jsonb_build_object('ok', false, 'error', 'EMAIL_MISMATCH');
  end if;

  role_txt := case when inv.role = 'admin' then 'admin' else 'tester' end;

  insert into public.jovatax_beta_members (user_id, invitation_id, role)
  values (uid, inv.id, role_txt);

  update public.jovatax_beta_invitations
  set redeemed_by = uid,
      redeemed_at = now(),
      status = 'ACTIVE'
  where id = inv.id
    and status = 'INVITED'
    and redeemed_by is null;

  if not found then
    raise exception 'REDEEM_RACE';
  end if;

  return jsonb_build_object('ok', true, 'invitationId', inv.id, 'role', role_txt);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_MEMBER');
end;
$$;

revoke all on function public.jovatax_redeem_invitation(text) from public, anon;
grant execute on function public.jovatax_redeem_invitation(text) to authenticated;

-- Répare invitations ACTIVE orphelines (redeemées sans membre)
insert into public.jovatax_beta_members (user_id, invitation_id, role)
select i.redeemed_by, i.id, case when i.role = 'admin' then 'admin' else 'tester' end
from public.jovatax_beta_invitations i
where i.status = 'ACTIVE'
  and i.redeemed_by is not null
  and not exists (
    select 1 from public.jovatax_beta_members m where m.user_id = i.redeemed_by
  )
on conflict (user_id) do nothing;
