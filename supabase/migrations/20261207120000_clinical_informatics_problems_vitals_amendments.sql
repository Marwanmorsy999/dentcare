-- Problem list (problem-oriented medical record) --------------------------
create table public.patient_problems (
  id text primary key,
  patient_slug text not null references public.patients(slug) on delete cascade,
  number integer not null,
  title text not null check (length(btrim(title)) between 2 and 200),
  status text not null default 'active' check (status in ('active','resolved')),
  onset_date text,
  resolved_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (patient_slug, number)
);
create index patient_problems_patient_idx on public.patient_problems (patient_slug);

create or replace function private.assign_problem_number()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select coalesce(max(number), 0) + 1 into new.number
  from public.patient_problems where patient_slug = new.patient_slug;
  return new;
end $$;
create trigger patient_problems_number before insert on public.patient_problems
  for each row execute function private.assign_problem_number();

alter table public.patient_problems enable row level security;
revoke all on public.patient_problems from anon, authenticated;
grant select, insert on public.patient_problems to authenticated;
grant update (status, resolved_at) on public.patient_problems to authenticated;
create policy problems_read on public.patient_problems for select to authenticated
  using (private.can_access_clinical(patient_slug));
create policy problems_insert on public.patient_problems for insert to authenticated
  with check (private.has_role(array['admin','dentist','hygienist']));
create policy problems_update on public.patient_problems for update to authenticated
  using (private.has_role(array['admin','dentist','hygienist']))
  with check (private.has_role(array['admin','dentist','hygienist']));
create trigger audit_patient_problems after insert or update or delete on public.patient_problems
  for each row execute function private.audit_row_change();

-- Vitals -----------------------------------------------------------------
create table public.patient_vitals (
  id text primary key,
  patient_slug text not null references public.patients(slug) on delete cascade,
  recorded_at timestamptz not null default now(),
  systolic integer check (systolic between 50 and 260),
  diastolic integer check (diastolic between 30 and 160),
  pulse integer check (pulse between 25 and 220),
  temperature_c numeric(4,1) check (temperature_c between 30 and 45),
  spo2 integer check (spo2 between 50 and 100),
  weight_kg numeric(5,1) check (weight_kg between 1 and 400),
  recorded_by text not null default '',
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  check (systolic is null or diastolic is null or systolic > diastolic),
  check ((systolic is null) = (diastolic is null)),
  check (num_nonnulls(systolic, pulse, temperature_c, spo2, weight_kg) > 0)
);
create index patient_vitals_patient_idx on public.patient_vitals (patient_slug, recorded_at desc);
alter table public.patient_vitals enable row level security;
revoke all on public.patient_vitals from anon, authenticated;
grant select, insert on public.patient_vitals to authenticated;
create policy vitals_read on public.patient_vitals for select to authenticated
  using (private.can_access_clinical(patient_slug));
create policy vitals_insert on public.patient_vitals for insert to authenticated
  with check (private.has_role(array['admin','dentist','hygienist']));
create trigger audit_patient_vitals after insert or update or delete on public.patient_vitals
  for each row execute function private.audit_row_change();

-- Note amendments and problem links ---------------------------------------
alter table public.clinical_notes
  add column amends_note_id text references public.clinical_notes(id),
  add column amendment_reason text,
  add column problem_id text references public.patient_problems(id);
create index clinical_notes_amends_idx on public.clinical_notes (amends_note_id) where amends_note_id is not null;
create index clinical_notes_problem_idx on public.clinical_notes (problem_id) where problem_id is not null;

create or replace function private.validate_note_links()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.amends_note_id is not null then
    if length(btrim(coalesce(new.amendment_reason, ''))) < 3 then
      raise exception 'A correction must state the reason for the change.';
    end if;
    if not exists (select 1 from public.clinical_notes n
                   where n.id = new.amends_note_id and n.patient_slug = new.patient_slug) then
      raise exception 'The corrected note does not belong to this patient.';
    end if;
  end if;
  if new.problem_id is not null then
    if not exists (select 1 from public.patient_problems p
                   where p.id = new.problem_id and p.patient_slug = new.patient_slug) then
      raise exception 'The problem does not belong to this patient.';
    end if;
  end if;
  return new;
end $$;
create trigger clinical_notes_validate_links before insert on public.clinical_notes
  for each row execute function private.validate_note_links();
