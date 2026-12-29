-- Four roles only: admin, dentist, receptionist, patient.
-- 1. Drug Library is for dentists only.
drop policy if exists staff_read on public.drugs;
create policy dentist_read on public.drugs for select to authenticated using (private.has_role(array['dentist']));

-- 2. Clinical records access helper no longer includes the retired hygienist role.
create or replace function private.can_access_clinical(patient_slug text) returns boolean
language sql stable security definer set search_path to '' as $$
  select
    private.has_role(array['admin','dentist'])
    or exists (
      select 1 from public.patients p
      where p.slug = patient_slug and p.portal_user_id = (select auth.uid())
    )
$$;

-- 3. Bookable clinicians: active dentist accounts only.
create or replace function private.clinician_directory() returns table(name text, role text)
language sql stable security definer set search_path to '' as $$
  select p.display_name::text, p.role::text
  from public.user_profiles p
  where private.has_role(array['admin','dentist','receptionist'])
    and p.role = 'dentist'
    and p.account_status = 'active'
    and btrim(coalesce(p.display_name, '')) <> ''
  order by p.display_name
$$;

-- 4. Hand the retired hygienist's patients and future appointments to Mariam Fathy.
update public.patients set clinician = 'Mariam Fathy' where clinician = 'Hana Mostafa';
update public.appointments set clinician = 'Mariam Fathy'
  where clinician = 'Hana Mostafa' and date >= current_date and status in ('Scheduled', 'Confirmed', 'Requested');
delete from public.user_profiles where role = 'hygienist' and display_name = 'Hana Mostafa';

-- 5. Role list is fixed to four values.
alter table public.user_profiles drop constraint if exists user_profiles_role_check;
alter table public.user_profiles add constraint user_profiles_role_check
  check (role in ('admin','dentist','receptionist','patient'));
