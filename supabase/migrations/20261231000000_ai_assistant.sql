-- Audit trail and rate-limit source for the AI assistants.
-- Only the AI function (running as the signed-in user) inserts rows; each user can
-- read only their own rows, and administrators can read all rows.
create table if not exists public.ai_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role text not null,
  mode text not null check (mode in ('assistant','advisor')),
  tools text[] not null default '{}',
  fact_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ai_audit_user_created_idx on public.ai_audit(user_id, created_at desc);

alter table public.ai_audit enable row level security;

drop policy if exists "ai_audit_insert_own" on public.ai_audit;
create policy "ai_audit_insert_own" on public.ai_audit
for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "ai_audit_read_own_or_admin" on public.ai_audit;
create policy "ai_audit_read_own_or_admin" on public.ai_audit
for select to authenticated
using (user_id = (select auth.uid()) or private.has_role(array['admin']));

revoke all on public.ai_audit from anon, authenticated;
grant select, insert on public.ai_audit to authenticated;
