-- Staff accounts: people sign up as patients; an administrator then sets their role and status here.
-- Direct writes to user_profiles stay revoked. Everything goes through this audited function.
create or replace function private.admin_set_user_access(
  p_user_id uuid,
  p_role text,
  p_status text,
  p_display_name text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.user_profiles;
  v_other_admins integer;
  v_actor text;
begin
  if not private.has_role(array['admin']) then
    raise exception 'Only administrators can change user access' using errcode = '42501';
  end if;
  if p_role not in ('admin','dentist','hygienist','receptionist','patient') then
    raise exception 'Unknown role' using errcode = '22023';
  end if;
  if p_status not in ('active','pending','disabled') then
    raise exception 'Unknown account status' using errcode = '22023';
  end if;

  select * into v_target from public.user_profiles where id = p_user_id for update;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;

  if p_user_id = (select auth.uid()) and (p_role <> 'admin' or p_status <> 'active') then
    raise exception 'You cannot remove your own administrator access' using errcode = '22023';
  end if;
  if v_target.role = 'admin' and v_target.account_status = 'active' and (p_role <> 'admin' or p_status <> 'active') then
    select count(*) into v_other_admins
    from public.user_profiles
    where role = 'admin' and account_status = 'active' and id <> p_user_id;
    if v_other_admins = 0 then
      raise exception 'At least one active administrator must remain' using errcode = '22023';
    end if;
  end if;

  update public.user_profiles
     set role = p_role,
         account_status = p_status,
         display_name = coalesce(nullif(btrim(p_display_name), ''), display_name),
         updated_at = now()
   where id = p_user_id;

  select display_name into v_actor from public.user_profiles where id = (select auth.uid());
  insert into public.audit_events(id, actor_id, actor, action, target, detail)
  values (
    'AUD-' || gen_random_uuid()::text,
    (select auth.uid()),
    coalesce(nullif(v_actor, ''), 'Administrator'),
    'User access changed',
    v_target.email,
    'role ' || v_target.role || ' -> ' || p_role || ', status ' || v_target.account_status || ' -> ' || p_status
  );
end;
$$;

create or replace function public.admin_set_user_access(
  p_user_id uuid,
  p_role text,
  p_status text,
  p_display_name text default null
) returns void
language sql
set search_path = ''
as $$ select private.admin_set_user_access(p_user_id, p_role, p_status, p_display_name) $$;

-- Lets the app record when someone last used it (only ever their own row).
create or replace function private.touch_last_active() returns void
language sql
security definer
set search_path = ''
as $$ update public.user_profiles set last_active_at = now() where id = (select auth.uid()) $$;

create or replace function public.touch_last_active() returns void
language sql
set search_path = ''
as $$ select private.touch_last_active() $$;

revoke execute on function private.admin_set_user_access(uuid, text, text, text) from public, anon;
revoke execute on function public.admin_set_user_access(uuid, text, text, text) from public, anon;
revoke execute on function private.touch_last_active() from public, anon;
revoke execute on function public.touch_last_active() from public, anon;
grant execute on function private.admin_set_user_access(uuid, text, text, text) to authenticated;
grant execute on function public.admin_set_user_access(uuid, text, text, text) to authenticated;
grant execute on function private.touch_last_active() to authenticated;
grant execute on function public.touch_last_active() to authenticated;
