-- Clinic settings are maintained by the staff who run the practice day to day
-- (admin, dentist and receptionist). Restricting inserts/updates to admins made
-- saving Settings fail with "new row violates row-level security policy for table
-- practice_settings" for clinicians and reception staff. Keep writes limited to
-- those three staff roles, with no DELETE grant and no overlapping SELECT policy.
drop policy if exists "practice_settings_insert_admin" on public.practice_settings;
drop policy if exists "practice_settings_update_admin" on public.practice_settings;

create policy "practice_settings_insert_staff" on public.practice_settings
for insert to authenticated
with check (private.has_role(array['admin','dentist','receptionist']));

create policy "practice_settings_update_staff" on public.practice_settings
for update to authenticated
using (private.has_role(array['admin','dentist','receptionist']))
with check (private.has_role(array['admin','dentist','receptionist']));
