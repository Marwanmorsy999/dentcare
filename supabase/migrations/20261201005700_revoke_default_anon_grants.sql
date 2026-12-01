-- Supabase projects may have broad default table grants for anon.
-- RLS is necessary, but public Data API privileges should also be least-privilege.
revoke all on schema public from anon;
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;

grant usage on schema public to authenticated;
grant select on public.user_profiles, public.admin_users, public.patients,
  public.patient_medical_data, public.appointments, public.clinical_notes,
  public.dental_charts, public.prescriptions, public.treatment_plans,
  public.invoices, public.payments, public.practice_settings,
  public.admin_settings, public.audit_events, public.patient_images
to authenticated;

grant insert, update, delete on public.patients, public.patient_medical_data,
  public.appointments, public.clinical_notes, public.dental_charts,
  public.prescriptions, public.treatment_plans, public.patient_images
to authenticated;
grant insert, update on public.practice_settings, public.admin_settings to authenticated;
revoke delete on public.admin_settings from authenticated;
revoke insert, update, delete on public.invoices, public.payments, public.audit_events, public.user_profiles, public.admin_users from authenticated;
grant execute on function public.create_invoice(text,text,text,numeric,jsonb) to authenticated;
grant execute on function public.record_invoice_payment(text,text,numeric,text,text,timestamptz,text) to authenticated;
grant execute on function public.void_invoice(text) to authenticated;
grant execute on function public.append_audit_event(text,text,text,text) to authenticated;
