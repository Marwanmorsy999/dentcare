-- Run once after creating your owner account through /register.
-- Replace the email below with the exact email address used for that Supabase Auth account.
-- This is intentionally a manual owner-only bootstrap; public registration cannot grant roles.
update public.user_profiles p
set role = 'admin',
    account_status = 'active',
    updated_at = now()
from auth.users u
where u.id = p.id
  and lower(u.email) = lower('REPLACE_WITH_OWNER_EMAIL')
  and not exists (
    select 1 from public.user_profiles existing
    where existing.role = 'admin' and existing.account_status = 'active'
  );
