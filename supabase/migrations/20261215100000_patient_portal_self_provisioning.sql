-- Keep Google/OAuth profile names consistent with email/password registrations.
-- Supabase Google identities typically provide full_name/name rather than display_name.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved_name text;
begin
  resolved_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    ''
  );

  insert into public.user_profiles (id, email, display_name, role, account_status)
  values (
    new.id,
    lower(new.email),
    resolved_name,
    'patient',
    case when new.email_confirmed_at is not null then 'active' else 'pending' end
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = case
          when excluded.display_name <> '' then excluded.display_name
          else public.user_profiles.display_name
        end;

  -- Never link an existing clinic record until the account email is verified.
  if new.email_confirmed_at is not null then
    update public.patients
       set portal_user_id = new.id
     where lower(email) = lower(new.email)
       and populated = false
       and portal_user_id is null;
  end if;

  return new;
end;
$$;

-- A patient who registers independently needs an own patient row for the portal.
-- The function is only callable by an authenticated active patient and uses the
-- verified email claim from auth.users; it cannot assign staff roles or link demo data.
create or replace function private.ensure_patient_portal_record()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  verified_email text;
  display_name text;
  existing_slug text;
  existing_owner uuid;
  generated_id text;
  generated_slug text;
begin
  if actor_id is null or private.current_role() <> 'patient' then
    raise exception 'Only an authenticated patient account can create its own portal record.'
      using errcode = '42501';
  end if;

  select lower(u.email),
         coalesce(
           nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
           nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
           nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
           split_part(u.email, '@', 1)
         )
    into verified_email, display_name
    from auth.users u
   where u.id = actor_id
     and u.email_confirmed_at is not null;

  if verified_email is null or verified_email = '' then
    raise exception 'Verify your email address before opening the patient portal.'
      using errcode = '42501';
  end if;

  select p.slug, p.portal_user_id
    into existing_slug, existing_owner
    from public.patients p
   where p.populated = false
     and (p.portal_user_id = actor_id or lower(p.email) = verified_email)
   order by case when p.portal_user_id = actor_id then 0 else 1 end
   limit 1;

  if existing_slug is not null then
    if existing_owner is not null and existing_owner <> actor_id then
      raise exception 'This patient record is already linked to another account.'
        using errcode = '23505';
    end if;

    if existing_owner is null then
      update public.patients
         set portal_user_id = actor_id
       where slug = existing_slug
         and portal_user_id is null;
      if not found then
        raise exception 'The patient record could not be linked to this account.'
          using errcode = '23505';
      end if;
    end if;

    return existing_slug;
  end if;

  generated_id := 'DC-AUTO-' || upper(substr(replace(actor_id::text, '-', ''), 1, 8));
  generated_slug := 'portal-' || replace(actor_id::text, '-', '');

  insert into public.patients (
    id, slug, name, full_name, initials, dob, age, gender, clinician,
    last_visit, next_appointment, status, address, email, phone, national_id,
    registered_on, registered_by, populated, portal_user_id
  ) values (
    generated_id,
    generated_slug,
    display_name,
    display_name,
    upper(left(split_part(display_name, ' ', 1), 1) ||
          left(regexp_replace(display_name, '^.*\s', ''), 1)),
    null,
    null,
    null,
    'Not yet assigned',
    'Not recorded',
    'None booked',
    'Active',
    null,
    verified_email,
    null,
    null,
    to_char(current_date, 'DD Mon YYYY'),
    'Patient self-registration',
    false,
    actor_id
  )
  on conflict (portal_user_id) do update
    set email = excluded.email
  returning slug into existing_slug;

  return existing_slug;
end;
$$;

revoke all on function private.ensure_patient_portal_record() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.ensure_patient_portal_record() to authenticated;

-- Public PostgREST wrapper is SECURITY INVOKER. The privileged work is isolated
-- in the private-schema function, which checks auth.uid() and patient role itself.
create or replace function public.ensure_patient_portal_record()
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.ensure_patient_portal_record()
$$;

revoke all on function public.ensure_patient_portal_record() from public, anon;
grant execute on function public.ensure_patient_portal_record() to authenticated;


-- Keep sample patients permanently separate from identity auto-linking.
create or replace function private.link_patient_on_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    update public.user_profiles
       set account_status = 'active',
           email = lower(new.email),
           updated_at = now()
     where id = new.id
       and account_status = 'pending';

    -- A patient account may claim its own matching patient record. Staff
    -- invitations must never claim patient records merely because emails match.
    if exists (
      select 1 from public.user_profiles p
       where p.id = new.id and p.role = 'patient'
    ) then
      update public.patients
         set portal_user_id = new.id
       where lower(email) = lower(new.email)
         and populated = false
         and portal_user_id is null;
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.link_patient_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.populated and new.portal_user_id is null and new.email is not null and btrim(new.email) <> '' then
    select u.id into new.portal_user_id
      from auth.users u
     where lower(u.email) = lower(new.email)
       and u.email_confirmed_at is not null
       and exists (
         select 1 from public.user_profiles p
          where p.id = u.id and p.role = 'patient'
       )
     order by u.created_at asc
     limit 1;
  end if;
  return new;
end;
$$;

revoke execute on function private.link_patient_on_email_confirmed() from public, anon, authenticated;
revoke execute on function private.link_patient_account() from public, anon, authenticated;
