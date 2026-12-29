-- AI readings of dental scans and images. A reading starts as a draft written by the
-- AI, then clinical staff review and confirm it. Patients cannot read drafts.
create table if not exists public.scan_readings (
  id uuid primary key default gen_random_uuid(),
  patient_slug text not null references public.patients(slug) on delete cascade,
  image_id text references public.patient_images(id) on delete set null,
  storage_path text not null,
  image_name text not null default '',
  image_type text not null default '',
  extracted_text text not null default '',
  findings text not null default '',
  status text not null default 'draft' check (status in ('draft','confirmed')),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz
);
create index if not exists scan_readings_patient_idx on public.scan_readings(patient_slug, created_at desc);

alter table public.scan_readings enable row level security;

drop policy if exists "scan_readings_read_clinical" on public.scan_readings;
create policy "scan_readings_read_clinical" on public.scan_readings
for select to authenticated
using (private.has_role(array['admin','dentist','hygienist']) and private.can_access_clinical(patient_slug));

drop policy if exists "scan_readings_insert_clinical" on public.scan_readings;
create policy "scan_readings_insert_clinical" on public.scan_readings
for insert to authenticated
with check (private.has_role(array['admin','dentist','hygienist']) and private.can_access_clinical(patient_slug));

drop policy if exists "scan_readings_update_clinical" on public.scan_readings;
create policy "scan_readings_update_clinical" on public.scan_readings
for update to authenticated
using (private.has_role(array['admin','dentist','hygienist']) and private.can_access_clinical(patient_slug))
with check (private.has_role(array['admin','dentist','hygienist']) and private.can_access_clinical(patient_slug));

revoke all on public.scan_readings from anon, authenticated;
grant select, insert, update on public.scan_readings to authenticated;

drop trigger if exists audit_scan_readings on public.scan_readings;
create trigger audit_scan_readings after insert or update or delete on public.scan_readings
for each row execute function private.audit_row_change();
