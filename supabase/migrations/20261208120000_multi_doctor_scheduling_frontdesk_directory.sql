-- Front-desk flow: patients can be checked in and taken into the chair.
alter table public.appointments drop constraint appointments_status_check;
alter table public.appointments add constraint appointments_status_check
  check (status in ('Requested','Scheduled','Confirmed','Arrived','In chair','Completed','Cancelled','Declined','No-show'));
alter table public.appointments add column arrived_at timestamptz;

-- A checked-in or in-chair patient still occupies the doctor, so they stay in the overlap rule.
alter table public.appointments drop constraint appointments_no_clinician_overlap;
alter table public.appointments add constraint appointments_no_clinician_overlap
  exclude using gist (
    lower(clinician) with =,
    tsrange((date + "time"), ((date + "time") + make_interval(mins => duration)), '[)') with &&
  ) where (status in ('Scheduled','Confirmed','Arrived','In chair'));

-- A room cannot hold two patients at once either.
alter table public.appointments add constraint appointments_no_room_overlap
  exclude using gist (
    lower(location) with =,
    tsrange((date + "time"), ((date + "time") + make_interval(mins => duration)), '[)') with &&
  ) where (location is not null and status in ('Scheduled','Confirmed','Arrived','In chair'));

-- The arrival time is set by the database, so it cannot be backdated from a browser.
create or replace function private.stamp_arrival()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'Arrived' and old.status is distinct from 'Arrived' then
    new.arrived_at := now();
  end if;
  return new;
end $$;
create trigger appointments_stamp_arrival before update on public.appointments
  for each row execute function private.stamp_arrival();

-- Doctors come from real accounts, so a new dentist appears in every dropdown automatically.
create or replace function private.clinician_directory()
returns table(name text, role text)
language sql stable security definer set search_path = '' as $$
  select p.display_name::text, p.role::text
  from public.user_profiles p
  where private.has_role(array['admin','dentist','hygienist','receptionist'])
    and p.role in ('dentist','hygienist')
    and p.account_status = 'active'
    and btrim(coalesce(p.display_name, '')) <> ''
  order by p.display_name
$$;
revoke execute on function private.clinician_directory() from public, anon;
grant execute on function private.clinician_directory() to authenticated;
create or replace function public.clinician_directory()
returns table(name text, role text)
language sql stable set search_path = '' as $$ select * from private.clinician_directory() $$;
revoke execute on function public.clinician_directory() from public, anon;
grant execute on function public.clinician_directory() to authenticated;

-- Indexes for lists that grow.
create index if not exists patients_clinician_idx on public.patients (lower(clinician));
create index if not exists prescriptions_created_idx on public.prescriptions (created_at desc);
create index if not exists appointments_clinician_date_idx on public.appointments (lower(clinician), date);
