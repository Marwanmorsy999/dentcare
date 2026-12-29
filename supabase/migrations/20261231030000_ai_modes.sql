-- Allow the new AI modes in the audit table: scan reading and plan drafting.
alter table public.ai_audit drop constraint if exists ai_audit_mode_check;
alter table public.ai_audit add constraint ai_audit_mode_check
  check (mode in ('assistant','advisor','read_scan','draft_plan'));
