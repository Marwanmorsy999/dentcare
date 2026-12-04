-- A patient record must only ever be linked to an account whose email address has been verified.
-- Before this, signing up with someone else's email address linked their record immediately.

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id, email, display_name, role, account_status)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    'patient',
    'active'
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = case when excluded.display_name <> '' then excluded.display_name else public.user_profiles.display_name end;

  -- Only link when the address is already verified (for example an OAuth sign-in).
  -- Password sign-ups are linked later, when they confirm their email.
  if new.email_confirmed_at is not null then
    update public.patients
       set portal_user_id = new.id
     where lower(email) = lower(new.email)
       and portal_user_id is null;
  end if;

  return new;
end;
$$;

create or replace function private.link_patient_on_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    update public.patients
       set portal_user_id = new.id
     where lower(email) = lower(new.email)
       and portal_user_id is null;
  end if;
  return new;
end;
$$;

drop trigger if exists link_patient_on_email_confirmed on auth.users;
create trigger link_patient_on_email_confirmed
  after update of email_confirmed_at on auth.users
  for each row execute function private.link_patient_on_email_confirmed();

create or replace function private.link_patient_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.portal_user_id is null and new.email is not null and btrim(new.email) <> '' then
    select u.id into new.portal_user_id
    from auth.users u
    where lower(u.email) = lower(new.email)
      and u.email_confirmed_at is not null
    order by u.created_at asc
    limit 1;
  end if;
  return new;
end;
$$;

revoke execute on function private.link_patient_on_email_confirmed() from public, anon, authenticated;
