-- Who opened a patient record (lecture 2: accountability). SECURITY DEFINER logic lives
-- in private; public is a thin wrapper so no definer function is exposed in public.
create or replace function private.log_record_access(p_slug text, p_area text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := (select auth.uid()); v_name text;
begin
  if v_actor is null then return; end if;
  if not (private.has_role(array['admin','dentist','hygienist','receptionist'])) then return; end if;
  if not exists (select 1 from public.patients where slug = p_slug) then return; end if;
  -- one entry per person per patient per 10 minutes
  if exists (select 1 from public.audit_events
             where actor_id = v_actor and action = 'patient record viewed' and target = p_slug
               and at > now() - interval '10 minutes') then
    return;
  end if;
  select display_name into v_name from public.user_profiles where id = v_actor;
  insert into public.audit_events (id, actor_id, actor, action, target, detail)
  values ('AUD-' || gen_random_uuid()::text, v_actor, coalesce(nullif(v_name,''), 'Authenticated user'),
          'patient record viewed', p_slug, 'Opened: ' || left(coalesce(nullif(btrim(p_area),''),'record'), 60));
end $$;
revoke execute on function private.log_record_access(text, text) from public, anon;
grant execute on function private.log_record_access(text, text) to authenticated;

create or replace function public.log_record_access(p_slug text, p_area text default '')
returns void language sql set search_path = '' as $$ select private.log_record_access(p_slug, p_area) $$;
revoke execute on function public.log_record_access(text, text) from public, anon;
grant execute on function public.log_record_access(text, text) to authenticated;
