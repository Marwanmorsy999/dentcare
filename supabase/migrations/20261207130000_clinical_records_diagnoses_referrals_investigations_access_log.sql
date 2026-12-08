-- Coded diagnoses ----------------------------------------------------------
create table public.patient_diagnoses (
  id text primary key,
  patient_slug text not null references public.patients(slug) on delete cascade,
  icd_code text not null check (icd_code ~ '^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$'),
  label text not null check (length(btrim(label)) between 2 and 200),
  tooth text check (tooth is null or length(tooth) <= 20),
  status text not null default 'active' check (status in ('active','under review','resolved')),
  identified_on date not null default current_date,
  findings text not null check (length(btrim(findings)) >= 3),
  rationale text,
  clinician text not null default '',
  problem_id text references public.patient_problems(id),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index patient_diagnoses_patient_idx on public.patient_diagnoses (patient_slug, created_at desc);

-- Referrals -------------------------------------------------------------------
create table public.referrals (
  id text primary key,
  patient_slug text not null references public.patients(slug) on delete cascade,
  specialty text not null check (length(btrim(specialty)) >= 2),
  referred_to text not null default '',
  urgency text not null default 'routine' check (urgency in ('routine','urgent','emergency')),
  reason text not null check (length(btrim(reason)) >= 3),
  clinical_summary text not null default '',
  status text not null default 'sent' check (status in ('sent','accepted','completed','cancelled')),
  outcome text,
  referred_by text not null default '',
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status <> 'completed' or length(btrim(coalesce(outcome,''))) >= 3)
);
create index referrals_patient_idx on public.referrals (patient_slug, created_at desc);

-- Radiograph, lab and other test requests with their reports ------------------
create table public.patient_investigations (
  id text primary key,
  patient_slug text not null references public.patients(slug) on delete cascade,
  kind text not null check (kind in ('radiograph','lab','other')),
  name text not null check (length(btrim(name)) >= 2),
  site text check (site is null or length(site) <= 40),
  reason text not null default '',
  urgency text not null default 'routine' check (urgency in ('routine','urgent')),
  status text not null default 'requested' check (status in ('requested','completed','cancelled')),
  result text,
  resulted_at timestamptz,
  resulted_by text,
  requested_by text not null default '',
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status <> 'completed' or length(btrim(coalesce(result,''))) >= 3)
);
create index investigations_patient_idx on public.patient_investigations (patient_slug, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['patient_diagnoses','referrals','patient_investigations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (private.can_access_clinical(patient_slug))', t||'_read', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.audit_row_change()', 'audit_'||t, t);
  end loop;
end $$;

grant update (status) on public.patient_diagnoses to authenticated;
grant update (status, outcome) on public.referrals to authenticated;
grant update (status, result, resulted_at, resulted_by) on public.patient_investigations to authenticated;

create policy patient_diagnoses_insert on public.patient_diagnoses for insert to authenticated
  with check (private.has_role(array['admin','dentist','hygienist']));
create policy patient_diagnoses_update on public.patient_diagnoses for update to authenticated
  using (private.has_role(array['admin','dentist','hygienist'])) with check (private.has_role(array['admin','dentist','hygienist']));
create policy referrals_insert on public.referrals for insert to authenticated
  with check (private.has_role(array['admin','dentist']));
create policy referrals_update on public.referrals for update to authenticated
  using (private.has_role(array['admin','dentist'])) with check (private.has_role(array['admin','dentist']));
create policy patient_investigations_insert on public.patient_investigations for insert to authenticated
  with check (private.has_role(array['admin','dentist','hygienist']));
create policy patient_investigations_update on public.patient_investigations for update to authenticated
  using (private.has_role(array['admin','dentist','hygienist'])) with check (private.has_role(array['admin','dentist','hygienist']));

-- A finished referral or test cannot be reopened or changed again.
create or replace function private.lock_finished_requests()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status in ('completed','cancelled') then
    raise exception 'This record is closed and can no longer be changed.';
  end if;
  return new;
end $$;
create trigger referrals_lock before update on public.referrals for each row execute function private.lock_finished_requests();
create trigger investigations_lock before update on public.patient_investigations for each row execute function private.lock_finished_requests();

-- Prescriptions become permanent: cancel with a reason instead of deleting ---------
drop policy prescriptions_delete_clinical on public.prescriptions;
revoke delete on public.prescriptions from authenticated;
alter table public.prescriptions
  add column cancelled_at timestamptz,
  add column cancelled_by text,
  add column cancel_reason text;
grant update (cancelled_at, cancelled_by, cancel_reason) on public.prescriptions to authenticated;
create policy prescriptions_cancel_clinical on public.prescriptions for update to authenticated
  using (private.has_role(array['admin','dentist'])) with check (private.has_role(array['admin','dentist']));
create or replace function private.validate_rx_cancel()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.cancelled_at is not null then
    raise exception 'This prescription is already cancelled.';
  end if;
  if new.cancelled_at is null or length(btrim(coalesce(new.cancel_reason,''))) < 3 then
    raise exception 'A cancelled prescription must have a time and a reason.';
  end if;
  return new;
end $$;
create trigger prescriptions_cancel_check before update on public.prescriptions
  for each row execute function private.validate_rx_cancel();
