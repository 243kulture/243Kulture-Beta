-- Optional email + page context on beta feedback (admin inbox readability)
alter table public.jovatax_beta_feedback
  add column if not exists email text,
  add column if not exists page text;

comment on column public.jovatax_beta_feedback.email is
  'Email snapshot at submit (optional; for admin inbox).';
comment on column public.jovatax_beta_feedback.page is
  'Optional UI page/route context at submit.';

-- Backfill email from auth.users for existing rows
update public.jovatax_beta_feedback f
set email = u.email
from auth.users u
where f.user_id = u.id
  and (f.email is null or f.email = '');
