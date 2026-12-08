create table public.note_cosignatures (
  note_id text primary key references public.clinical_notes(id) on delete cascade,
  patient_slug text not null references public.patients(slug) on delete cascade,
  cosigned_by text not null check (length(btrim(cosigned_by)) >= 2),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index note_cosignatures_patient_idx on public.note_cosignatures (patient_slug);
alter table public.note_cosignatures enable row level security;
revoke all on public.note_cosignatures from anon, authenticated;
grant select, insert on public.note_cosignatures to authenticated;
create policy note_cosign_read on public.note_cosignatures for select to authenticated
  using (private.can_access_clinical(patient_slug));
create policy note_cosign_insert on public.note_cosignatures for insert to authenticated
  with check (private.has_role(array['admin','dentist']));
create trigger audit_note_cosignatures after insert or update or delete on public.note_cosignatures
  for each row execute function private.audit_row_change();

create or replace function private.validate_cosign()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clinical_notes n where n.id = new.note_id and n.patient_slug = new.patient_slug) then
    raise exception 'The note does not belong to this patient.';
  end if;
  return new;
end $$;
create trigger note_cosign_validate before insert on public.note_cosignatures
  for each row execute function private.validate_cosign();
