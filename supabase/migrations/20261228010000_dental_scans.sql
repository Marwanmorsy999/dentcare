insert into storage.buckets (id, name, public, file_size_limit) values ('dental-scans', 'dental-scans', false, 52428800) on conflict (id) do nothing;
create policy scans_read on storage.objects for select to authenticated using (bucket_id = 'dental-scans' and private.has_role(array['admin','dentist','hygienist']));
create policy scans_add on storage.objects for insert to authenticated with check (bucket_id = 'dental-scans' and private.has_role(array['admin','dentist','hygienist']));
create table public.patient_scans (patient_slug text not null references public.patients(slug) on delete cascade, name text not null, created_at timestamptz not null default now(), primary key (patient_slug, name));
alter table public.patient_scans enable row level security;
create policy clinical_all on public.patient_scans for all to authenticated using (private.has_role(array['admin','dentist','hygienist'])) with check (private.has_role(array['admin','dentist','hygienist']));
grant select, insert on public.patient_scans to authenticated;
