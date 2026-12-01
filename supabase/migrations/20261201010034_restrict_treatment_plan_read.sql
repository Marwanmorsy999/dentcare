-- Reception users manage appointments and payments but must not read
-- diagnosis-level procedure plans. Patients only see their own care plans.
drop policy if exists "treatment_plans_read_authorized" on public.treatment_plans;
create policy "treatment_plans_read_authorized" on public.treatment_plans
for select to authenticated
using (private.can_access_clinical(patient_slug));

