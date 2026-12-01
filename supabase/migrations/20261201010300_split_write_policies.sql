-- Avoid permissive SELECT policy overlap from FOR ALL write policies.
-- Clinical notes are append-only. Charts and medical data can be inserted/updated,
-- while treatment plans can only be created by clinicians. Administrative settings
-- are upserted but not deleted through the browser API.

drop policy if exists "medical_data_write_clinical" on public.patient_medical_data;
create policy "medical_data_insert_clinical" on public.patient_medical_data
for insert to authenticated
with check (private.has_role(array['admin','dentist','hygienist']));
create policy "medical_data_update_clinical" on public.patient_medical_data
for update to authenticated
using (private.has_role(array['admin','dentist','hygienist']))
with check (private.has_role(array['admin','dentist','hygienist']));
revoke delete on public.patient_medical_data from authenticated;

drop policy if exists "clinical_notes_write_clinical" on public.clinical_notes;
create policy "clinical_notes_insert_clinical" on public.clinical_notes
for insert to authenticated
with check (private.has_role(array['admin','dentist','hygienist']));
revoke update, delete on public.clinical_notes from authenticated;

drop policy if exists "dental_charts_write_clinical" on public.dental_charts;
create policy "dental_charts_insert_clinical" on public.dental_charts
for insert to authenticated
with check (private.has_role(array['admin','dentist','hygienist']));
create policy "dental_charts_update_clinical" on public.dental_charts
for update to authenticated
using (private.has_role(array['admin','dentist','hygienist']))
with check (private.has_role(array['admin','dentist','hygienist']));
revoke delete on public.dental_charts from authenticated;

drop policy if exists "prescriptions_write_clinical" on public.prescriptions;
create policy "prescriptions_insert_clinical" on public.prescriptions
for insert to authenticated
with check (private.has_role(array['admin','dentist']));
create policy "prescriptions_delete_clinical" on public.prescriptions
for delete to authenticated
using (private.has_role(array['admin','dentist']));
revoke update on public.prescriptions from authenticated;

drop policy if exists "treatment_plans_write_clinical" on public.treatment_plans;
create policy "treatment_plans_insert_clinical" on public.treatment_plans
for insert to authenticated
with check (private.has_role(array['admin','dentist']));
revoke update, delete on public.treatment_plans from authenticated;

drop policy if exists "practice_settings_write_admin" on public.practice_settings;
create policy "practice_settings_insert_admin" on public.practice_settings
for insert to authenticated
with check (private.has_role(array['admin']));
create policy "practice_settings_update_admin" on public.practice_settings
for update to authenticated
using (private.has_role(array['admin']))
with check (private.has_role(array['admin']));
revoke delete on public.practice_settings from authenticated;

drop policy if exists "admin_settings_write_admin" on public.admin_settings;
create policy "admin_settings_insert_admin" on public.admin_settings
for insert to authenticated
with check (private.has_role(array['admin']));
create policy "admin_settings_update_admin" on public.admin_settings
for update to authenticated
using (private.has_role(array['admin']))
with check (private.has_role(array['admin']));
revoke delete on public.admin_settings from authenticated;

-- Cover actor/upload foreign keys to keep joins and cleanup performant.
create index if not exists admin_settings_updated_by_idx on public.admin_settings(updated_by);
create index if not exists appointments_created_by_idx on public.appointments(created_by);
create index if not exists audit_events_actor_id_idx on public.audit_events(actor_id);
create index if not exists clinical_notes_created_by_idx on public.clinical_notes(created_by);
create index if not exists invoices_created_by_idx on public.invoices(created_by);
create index if not exists patient_images_uploaded_by_idx on public.patient_images(uploaded_by);
create index if not exists payments_created_by_idx on public.payments(created_by);
create index if not exists practice_settings_updated_by_idx on public.practice_settings(updated_by);
create index if not exists prescriptions_created_by_idx on public.prescriptions(created_by);
create index if not exists treatment_plans_created_by_idx on public.treatment_plans(created_by);
