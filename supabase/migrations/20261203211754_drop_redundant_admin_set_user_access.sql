-- Staff invitations and role changes go through the manage-staff Edge Function, which also sends the
-- invitation email. A second SQL path with different rules is unnecessary attack surface.
drop function if exists public.admin_set_user_access(uuid, text, text, text);
drop function if exists private.admin_set_user_access(uuid, text, text, text);
