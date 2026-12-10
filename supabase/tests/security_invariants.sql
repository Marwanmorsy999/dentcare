-- DentCare security invariants. Run with a privileged SQL connection after migrations.
-- This suite checks both Postgres grants and RLS metadata; a green UI build alone
-- is not a security test.

do $$
declare
  t text;
  required_tables text[] := array[
    'user_profiles',
    'patients',
    'patient_medical_data',
    'appointments',
    'clinical_notes',
    'dental_charts',
    'prescriptions',
    'treatment_plans',
    'invoices',
    'payments',
    'practice_settings',
    'admin_settings',
    'audit_events',
    'patient_images',
    'patient_problems',
    'patient_vitals',
    'patient_diagnoses',
    'referrals',
    'patient_investigations',
    'note_cosignatures'
  ];
begin
  foreach t in array required_tables loop
    if not exists (
      select 1
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname = t
        and c.relkind in ('r','p')
        and c.relrowsecurity
    ) then
      raise exception 'RLS is missing or table is missing: public.%', t;
    end if;

    if has_table_privilege('anon', format('public.%I', t), 'SELECT') then
      raise exception 'anon still has SELECT on public.%', t;
    end if;
  end loop;

  if has_schema_privilege('anon', 'public', 'USAGE') then
    raise exception 'anon still has USAGE on public schema';
  end if;

  if has_table_privilege('anon', 'public.admin_users', 'SELECT') then
    raise exception 'anon can query admin_users view';
  end if;

  if has_table_privilege('authenticated', 'public.invoices', 'INSERT')
     or has_table_privilege('authenticated', 'public.invoices', 'UPDATE')
     or has_table_privilege('authenticated', 'public.invoices', 'DELETE') then
    raise exception 'authenticated has direct invoice mutation privileges';
  end if;

  if has_table_privilege('authenticated', 'public.payments', 'INSERT')
     or has_table_privilege('authenticated', 'public.payments', 'UPDATE')
     or has_table_privilege('authenticated', 'public.payments', 'DELETE') then
    raise exception 'authenticated has direct payment mutation privileges';
  end if;

  if has_table_privilege('authenticated', 'public.user_profiles', 'INSERT')
     or has_table_privilege('authenticated', 'public.user_profiles', 'UPDATE')
     or has_table_privilege('authenticated', 'public.user_profiles', 'DELETE') then
    raise exception 'authenticated can directly change identity or role records';
  end if;

  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = any(required_tables)
      and (
        regexp_replace(lower(coalesce(qual, '')), '\s+', '', 'g') = 'true'
        or regexp_replace(lower(coalesce(with_check, '')), '\s+', '', 'g') = 'true'
      )
  ) then
    raise exception 'A blanket TRUE RLS policy exists on an application table';
  end if;

  if exists (
    select tablename
    from pg_policies
    where schemaname = 'public'
      and 'authenticated' = any(roles)
      and cmd in ('SELECT','ALL')
    group by tablename
    having count(*) > 1
  ) then
    raise exception 'A table has overlapping permissive authenticated SELECT policies';
  end if;

  if has_table_privilege('authenticated', 'public.prescriptions', 'DELETE') then
    raise exception 'Prescriptions can be deleted; they must be cancelled with a reason instead';
  end if;

  if has_function_privilege('anon', 'public.clinician_directory()', 'EXECUTE') then
    raise exception 'The doctor directory is callable without signing in';
  end if;

  if has_function_privilege('anon', 'public.log_record_access(text,text)', 'EXECUTE') then
    raise exception 'Record-access logging is callable without signing in';
  end if;

  if has_table_privilege('authenticated', 'public.clinical_notes', 'UPDATE')
     or has_table_privilege('authenticated', 'public.clinical_notes', 'DELETE')
     or has_table_privilege('authenticated', 'public.treatment_plans', 'UPDATE')
     or has_table_privilege('authenticated', 'public.treatment_plans', 'DELETE')
     or has_table_privilege('authenticated', 'public.admin_settings', 'DELETE')
     or has_table_privilege('authenticated', 'public.practice_settings', 'DELETE') then
    raise exception 'Authenticated has unnecessary destructive privileges on protected records';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'treatment_plans'
      and policyname = 'treatment_plans_read_authorized'
      and qual ilike '%status%'
      and qual ilike '%Proposed%'
      and qual ilike '%portal_user_id%'
      and qual ilike '%has_role%'
  ) then
    raise exception 'Treatment plan reads are not limited to clinical roles and published plans for the linked patient';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'patient_images'
      and policyname = 'patient_images_read_authorized'
      and qual ilike '%can_access_clinical%'
  ) then
    raise exception 'Patient image metadata is not protected by clinical access rules';
  end if;

  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.proname <> 'rls_auto_enable'
  ) then
    raise exception 'An exposed SECURITY DEFINER function exists in public';
  end if;

  if has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE') then
    raise exception 'Supabase RLS event trigger helper is executable through the Data API';
  end if;

  if (
    select count(*)
    from pg_trigger tr
    join pg_class c on c.oid = tr.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and not tr.tgisinternal
      and tr.tgname in (
        'audit_patient_demographics',
        'audit_patient_medical_data',
        'audit_appointments',
        'audit_clinical_notes',
        'audit_dental_charts',
        'audit_prescriptions',
        'audit_treatment_plans',
        'audit_invoices',
        'audit_payments',
        'audit_patient_images',
        'audit_practice_settings',
        'audit_admin_settings'
      )
  ) <> 12 then
    raise exception 'Metadata-only audit triggers are missing';
  end if;

  if has_function_privilege('authenticated', 'private.audit_row_change()', 'EXECUTE')
     or has_function_privilege('anon', 'private.audit_row_change()', 'EXECUTE') then
    raise exception 'Audit trigger function is directly callable from client roles';
  end if;

  if pg_get_functiondef('private.void_invoice(text)'::regprocedure) not ilike '%for update%' then
    raise exception 'Invoice voiding does not lock the invoice row against concurrent payments';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'appointments_no_clinician_overlap'
      and conrelid = 'public.appointments'::regclass
  ) then
    raise exception 'Database appointment overlap constraint is missing';
  end if;

  if not exists (
    select 1 from storage.buckets
    where id = 'dental-imaging' and public = false
  ) then
    raise exception 'Dental imaging bucket is missing or public';
  end if;

  if exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public'
      and grantee in ('anon', 'authenticated')
      and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')
  ) then
    raise exception 'Client roles hold TRUNCATE, TRIGGER or REFERENCES on a public table (TRUNCATE bypasses RLS)';
  end if;

  if pg_get_functiondef('private.link_patient_account()'::regprocedure) not ilike '%email_confirmed_at%'
     or pg_get_functiondef('private.handle_new_auth_user()'::regprocedure) not ilike '%email_confirmed_at%' then
    raise exception 'Patient records can be linked to an account whose email address is not verified';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'link_patient_on_email_confirmed' and tgrelid = 'auth.users'::regclass and not tgisinternal
  ) then
    raise exception 'Patient accounts are not linked when the email address is confirmed';
  end if;

  if pg_get_constraintdef((select oid from pg_constraint where conname = 'appointments_status_check')) not ilike '%No-show%' then
    raise exception 'Appointments cannot be marked as no-show';
  end if;
end;
$$;

select 'DentCare security invariants passed' as result;
