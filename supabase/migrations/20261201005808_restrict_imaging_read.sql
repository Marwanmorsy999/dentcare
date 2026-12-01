-- Clinical imaging is a clinical record. Reception staff may see demographics,
-- appointments and invoice data, but not image metadata or image bytes.
drop policy if exists "patient_images_read_authorized" on public.patient_images;
create policy "patient_images_read_authorized" on public.patient_images
for select to authenticated
using (private.can_access_clinical(patient_slug));

drop policy if exists "dental_imaging_read_authorized" on storage.objects;
create policy "dental_imaging_read_authorized" on storage.objects
for select to authenticated
using (
  bucket_id = 'dental-imaging'
  and private.can_access_clinical((storage.foldername(name))[1])
);

-- Trigger functions are callable only by PostgreSQL's trigger execution path.
revoke all on function private.handle_new_auth_user() from public, anon, authenticated;
revoke all on function private.link_patient_account() from public, anon, authenticated;
revoke all on function private.touch_updated_at() from public, anon, authenticated;
