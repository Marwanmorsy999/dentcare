-- Record metadata-only audit entries for important data mutations.
-- Clinical contents and personal data are deliberately never copied into the audit log.
create or replace function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_actor_name text;
  v_row jsonb;
  v_target text;
  v_action text;
begin
  v_actor := (select auth.uid());
  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
  else
    v_row := to_jsonb(new);
  end if;

  select display_name into v_actor_name
  from public.user_profiles
  where id = v_actor;

  v_target := coalesce(
    v_row ->> 'id',
    v_row ->> 'slug',
    v_row ->> 'patient_slug',
    v_row ->> 'invoice_id',
    case when v_row ? 'id' then v_row ->> 'id' else 'singleton' end
  );
  v_action := tg_table_name || ' ' || lower(tg_op);

  insert into public.audit_events (id, actor_id, actor, action, target, detail)
  values (
    'AUD-' || gen_random_uuid()::text,
    v_actor,
    coalesce(nullif(v_actor_name,''), case when v_actor is null then 'System' else 'Authenticated user' end),
    v_action,
    v_target,
    'Database record changed; patient and clinical field values are not included.'
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function private.audit_row_change() from public, anon, authenticated;

drop trigger if exists audit_patient_demographics on public.patients;
create trigger audit_patient_demographics after insert or update or delete on public.patients
for each row execute function private.audit_row_change();

drop trigger if exists audit_patient_medical_data on public.patient_medical_data;
create trigger audit_patient_medical_data after insert or update or delete on public.patient_medical_data
for each row execute function private.audit_row_change();

drop trigger if exists audit_appointments on public.appointments;
create trigger audit_appointments after insert or update or delete on public.appointments
for each row execute function private.audit_row_change();

drop trigger if exists audit_clinical_notes on public.clinical_notes;
create trigger audit_clinical_notes after insert or update or delete on public.clinical_notes
for each row execute function private.audit_row_change();

drop trigger if exists audit_dental_charts on public.dental_charts;
create trigger audit_dental_charts after insert or update or delete on public.dental_charts
for each row execute function private.audit_row_change();

drop trigger if exists audit_prescriptions on public.prescriptions;
create trigger audit_prescriptions after insert or update or delete on public.prescriptions
for each row execute function private.audit_row_change();

drop trigger if exists audit_treatment_plans on public.treatment_plans;
create trigger audit_treatment_plans after insert or update or delete on public.treatment_plans
for each row execute function private.audit_row_change();

drop trigger if exists audit_invoices on public.invoices;
create trigger audit_invoices after insert or update or delete on public.invoices
for each row execute function private.audit_row_change();

drop trigger if exists audit_payments on public.payments;
create trigger audit_payments after insert or update or delete on public.payments
for each row execute function private.audit_row_change();

drop trigger if exists audit_patient_images on public.patient_images;
create trigger audit_patient_images after insert or update or delete on public.patient_images
for each row execute function private.audit_row_change();

drop trigger if exists audit_practice_settings on public.practice_settings;
create trigger audit_practice_settings after insert or update or delete on public.practice_settings
for each row execute function private.audit_row_change();

drop trigger if exists audit_admin_settings on public.admin_settings;
create trigger audit_admin_settings after insert or update or delete on public.admin_settings
for each row execute function private.audit_row_change();
