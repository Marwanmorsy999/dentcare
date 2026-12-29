-- Receptionist is operations-only (front desk, appointments, billing, demographics)
-- and must not change clinic-wide configuration. Tighten practice_settings writes
-- back to admin + dentist so the dentist settings page still works, while
-- receptionists can no longer insert/update practice settings. No DELETE grant and
-- no SELECT policy changes (avoids overlapping permissive SELECT policies).
drop policy if exists "practice_settings_insert_staff" on public.practice_settings;
drop policy if exists "practice_settings_update_staff" on public.practice_settings;
drop policy if exists "practice_settings_insert_admin" on public.practice_settings;
drop policy if exists "practice_settings_update_admin" on public.practice_settings;

create policy "practice_settings_insert_admin_dentist" on public.practice_settings
for insert to authenticated
with check (private.has_role(array['admin', 'dentist']));

create policy "practice_settings_update_admin_dentist" on public.practice_settings
for update to authenticated
using (private.has_role(array['admin', 'dentist']))
with check (private.has_role(array['admin', 'dentist']));
