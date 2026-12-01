-- DentCare backend foundation: identity, least-privilege RLS, clinical data,
-- storage, appointments, audit, and atomic financial operations.
create extension if not exists btree_gist with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  role text not null default 'patient'
    check (role in ('admin','dentist','hygienist','receptionist','patient')),
  account_status text not null default 'active'
    check (account_status in ('active','pending','disabled')),
  last_active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function private.current_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.user_profiles p
  where p.id = (select auth.uid())
    and p.account_status = 'active'
$$;

create or replace function private.has_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_role() = any(allowed_roles), false)
$$;

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id, email, display_name, role, account_status)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    'patient',
    'active'
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = case when excluded.display_name <> '' then excluded.display_name else public.user_profiles.display_name end;

  update public.patients
     set portal_user_id = new.id
   where lower(email) = lower(new.email)
     and portal_user_id is null;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_dentcare on auth.users;
create trigger on_auth_user_created_dentcare
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

create table if not exists public.patients (
  id text primary key,
  slug text not null unique,
  name text not null,
  full_name text not null,
  initials text,
  dob text,
  age integer,
  gender text,
  clinician text,
  last_visit text,
  next_appointment text,
  status text not null default 'Active' check (status in ('Active','Inactive')),
  address text,
  email text,
  phone text,
  national_id text,
  registered_on text,
  registered_by text,
  populated boolean not null default false,
  portal_user_id uuid unique references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists patients_portal_user_id_idx on public.patients(portal_user_id);
create index if not exists patients_name_idx on public.patients(lower(name));
create unique index if not exists patients_email_unique_idx on public.patients(lower(email)) where email is not null and email <> '';

create or replace function private.can_access_patient(patient_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.has_role(array['admin','dentist','hygienist','receptionist'])
    or exists (
      select 1 from public.patients p
      where p.slug = patient_slug and p.portal_user_id = (select auth.uid())
    )
$$;

create or replace function private.can_access_clinical(patient_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.has_role(array['admin','dentist','hygienist'])
    or exists (
      select 1 from public.patients p
      where p.slug = patient_slug and p.portal_user_id = (select auth.uid())
    )
$$;

create or replace function private.can_manage_clinical()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(array['admin','dentist','hygienist'])
$$;

create or replace function private.can_manage_billing()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(array['admin','dentist','receptionist'])
$$;


create table if not exists public.patient_medical_data (
  patient_slug text primary key references public.patients(slug) on delete cascade,
  allergies jsonb not null default '[]'::jsonb check (jsonb_typeof(allergies) = 'array'),
  medical_history text not null default '',
  alerts text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id text primary key,
  patient_slug text references public.patients(slug) on delete restrict,
  patient_name text not null,
  clinician text not null,
  date date not null,
  time time not null,
  duration integer not null default 30 check (duration between 5 and 480),
  reason text not null default '',
  status text not null default 'Scheduled'
    check (status in ('Requested','Scheduled','Confirmed','Completed','Cancelled','Declined')),
  location text,
  notes text,
  source text not null default 'staff' check (source in ('staff','patient')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists appointments_date_time_idx on public.appointments(date,time);
create index if not exists appointments_patient_slug_idx on public.appointments(patient_slug);
alter table public.appointments
  drop constraint if exists appointments_no_clinician_overlap;
alter table public.appointments
  add constraint appointments_no_clinician_overlap
  exclude using gist (
    (lower(clinician)) with =,
    (tsrange(date + time, date + time + make_interval(mins => duration), '[)')) with &&
  )
  where (status in ('Scheduled','Confirmed'));

create table if not exists public.clinical_notes (
  id text primary key,
  patient_slug text not null references public.patients(slug) on delete cascade,
  date text not null,
  clinician text not null,
  title text not null,
  tag text,
  tone text,
  findings text not null,
  plan text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists clinical_notes_patient_date_idx on public.clinical_notes(patient_slug,created_at desc);

create table if not exists public.dental_charts (
  patient_slug text primary key references public.patients(slug) on delete cascade,
  chart_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.prescriptions (
  id text primary key,
  patient_slug text references public.patients(slug) on delete set null,
  patient_name text not null,
  medication text not null,
  dosage text not null,
  frequency text,
  duration text,
  notes text,
  clinician text,
  date text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists prescriptions_patient_slug_idx on public.prescriptions(patient_slug);

create table if not exists public.treatment_plans (
  id text primary key,
  patient_slug text not null references public.patients(slug) on delete cascade,
  title text not null,
  total numeric(12,2) not null default 0 check (total >= 0),
  status text not null default 'Draft' check (status in ('Draft','Proposed','Accepted','Declined','Completed')),
  data jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists treatment_plans_patient_idx on public.treatment_plans(patient_slug);

create table if not exists public.invoices (
  id text primary key,
  number text not null unique,
  patient_slug text not null references public.patients(slug) on delete restrict,
  amount numeric(12,2) not null check (amount >= 0),
  status text not null default 'Issued' check (status in ('Draft','Issued','Partially paid','Paid','Void')),
  reference text,
  currency text not null default 'EGP',
  due_at date,
  data jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists invoices_patient_idx on public.invoices(patient_slug);
create index if not exists invoices_created_at_idx on public.invoices(created_at desc);

create table if not exists public.payments (
  id text primary key,
  invoice_id text not null references public.invoices(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('Cash','Card','Bank transfer','Wallet','Other')),
  reference text,
  received_at timestamptz not null default now(),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists payments_invoice_id_idx on public.payments(invoice_id);
create index if not exists payments_received_at_idx on public.payments(received_at desc);

create table if not exists public.practice_settings (
  id boolean primary key default true check (id = true),
  data jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_events (
  id text primary key,
  actor_id uuid references auth.users(id) on delete set null,
  actor text not null,
  action text not null,
  target text not null,
  detail text not null default '',
  at timestamptz not null default now()
);
create index if not exists audit_events_at_idx on public.audit_events(at desc);

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists patients_touch_updated_at on public.patients;
create trigger patients_touch_updated_at before update on public.patients
for each row execute function private.touch_updated_at();
drop trigger if exists invoices_touch_updated_at on public.invoices;
create trigger invoices_touch_updated_at before update on public.invoices
for each row execute function private.touch_updated_at();
drop trigger if exists treatment_plans_touch_updated_at on public.treatment_plans;
create trigger treatment_plans_touch_updated_at before update on public.treatment_plans
for each row execute function private.touch_updated_at();

alter table public.user_profiles enable row level security;
alter table public.patients enable row level security;
alter table public.patient_medical_data enable row level security;
alter table public.appointments enable row level security;
alter table public.clinical_notes enable row level security;
alter table public.dental_charts enable row level security;
alter table public.prescriptions enable row level security;
alter table public.treatment_plans enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.practice_settings enable row level security;
alter table public.audit_events enable row level security;

drop policy if exists "profiles_read_self_or_admin" on public.user_profiles;
create policy "profiles_read_self_or_admin" on public.user_profiles
for select to authenticated
using (id = (select auth.uid()) or private.has_role(array['admin']));

drop policy if exists "patients_read_staff_or_owner" on public.patients;
create policy "patients_read_staff_or_owner" on public.patients
for select to authenticated
using (
  private.has_role(array['admin','dentist','hygienist','receptionist'])
  or portal_user_id = (select auth.uid())
);
drop policy if exists "patients_insert_staff" on public.patients;
create policy "patients_insert_staff" on public.patients
for insert to authenticated
with check (private.has_role(array['admin','dentist','receptionist']));
drop policy if exists "patients_update_staff" on public.patients;
create policy "patients_update_staff" on public.patients
for update to authenticated
using (private.has_role(array['admin','dentist','receptionist']))
with check (private.has_role(array['admin','dentist','receptionist']));
drop policy if exists "patients_delete_admin" on public.patients;
create policy "patients_delete_admin" on public.patients
for delete to authenticated
using (private.has_role(array['admin']));

drop policy if exists "medical_data_read_clinical_or_owner" on public.patient_medical_data;
create policy "medical_data_read_clinical_or_owner" on public.patient_medical_data
for select to authenticated
using (private.can_access_clinical(patient_slug));
drop policy if exists "medical_data_write_clinical" on public.patient_medical_data;
create policy "medical_data_write_clinical" on public.patient_medical_data
for all to authenticated
using (private.has_role(array['admin','dentist','hygienist']))
with check (private.has_role(array['admin','dentist','hygienist']));

drop policy if exists "appointments_read_staff_or_owner" on public.appointments;
create policy "appointments_read_staff_or_owner" on public.appointments
for select to authenticated
using (
  private.has_role(array['admin','dentist','hygienist','receptionist'])
  or (patient_slug is not null and private.can_access_patient(patient_slug))
);
drop policy if exists "appointments_insert_staff_or_request" on public.appointments;
create policy "appointments_insert_staff_or_request" on public.appointments
for insert to authenticated
with check (
  private.has_role(array['admin','dentist','hygienist','receptionist'])
  or (
    patient_slug is not null
    and private.has_role(array['patient'])
    and private.can_access_patient(patient_slug)
    and status = 'Requested'
    and source = 'patient'
  )
);
drop policy if exists "appointments_update_staff" on public.appointments;
create policy "appointments_update_staff" on public.appointments
for update to authenticated
using (private.has_role(array['admin','dentist','hygienist','receptionist']))
with check (private.has_role(array['admin','dentist','hygienist','receptionist']));
drop policy if exists "appointments_delete_staff" on public.appointments;
create policy "appointments_delete_staff" on public.appointments
for delete to authenticated
using (private.has_role(array['admin','dentist','receptionist']));

drop policy if exists "clinical_notes_read_authorized" on public.clinical_notes;
create policy "clinical_notes_read_authorized" on public.clinical_notes
for select to authenticated using (private.can_access_clinical(patient_slug));
drop policy if exists "clinical_notes_write_clinical" on public.clinical_notes;
create policy "clinical_notes_write_clinical" on public.clinical_notes
for all to authenticated
using (private.has_role(array['admin','dentist','hygienist']))
with check (private.has_role(array['admin','dentist','hygienist']));

drop policy if exists "dental_charts_read_authorized" on public.dental_charts;
create policy "dental_charts_read_authorized" on public.dental_charts
for select to authenticated using (private.can_access_clinical(patient_slug));
drop policy if exists "dental_charts_write_clinical" on public.dental_charts;
create policy "dental_charts_write_clinical" on public.dental_charts
for all to authenticated
using (private.has_role(array['admin','dentist','hygienist']))
with check (private.has_role(array['admin','dentist','hygienist']));

drop policy if exists "prescriptions_read_authorized" on public.prescriptions;
create policy "prescriptions_read_authorized" on public.prescriptions
for select to authenticated
using (
  private.has_role(array['admin','dentist','hygienist'])
  or (patient_slug is not null and private.can_access_clinical(patient_slug))
);
drop policy if exists "prescriptions_write_clinical" on public.prescriptions;
create policy "prescriptions_write_clinical" on public.prescriptions
for all to authenticated
using (private.has_role(array['admin','dentist']))
with check (private.has_role(array['admin','dentist']));

drop policy if exists "treatment_plans_read_authorized" on public.treatment_plans;
create policy "treatment_plans_read_authorized" on public.treatment_plans
for select to authenticated using (private.can_access_patient(patient_slug));
drop policy if exists "treatment_plans_write_clinical" on public.treatment_plans;
create policy "treatment_plans_write_clinical" on public.treatment_plans
for all to authenticated
using (private.has_role(array['admin','dentist']))
with check (private.has_role(array['admin','dentist']));

drop policy if exists "invoices_read_authorized" on public.invoices;
create policy "invoices_read_authorized" on public.invoices
for select to authenticated
using (private.can_access_patient(patient_slug) and private.has_role(array['admin','dentist','receptionist','patient']));
drop policy if exists "payments_read_authorized" on public.payments;
create policy "payments_read_authorized" on public.payments
for select to authenticated
using (
  private.has_role(array['admin','dentist','receptionist'])
  or exists (select 1 from public.invoices i where i.id = invoice_id and private.can_access_patient(i.patient_slug))
);

drop policy if exists "practice_settings_read_staff" on public.practice_settings;
create policy "practice_settings_read_staff" on public.practice_settings
for select to authenticated using (private.has_role(array['admin','dentist','hygienist','receptionist']));
drop policy if exists "practice_settings_write_admin" on public.practice_settings;
create policy "practice_settings_write_admin" on public.practice_settings
for all to authenticated
using (private.has_role(array['admin']))
with check (private.has_role(array['admin']));

drop policy if exists "audit_events_read_admin" on public.audit_events;
create policy "audit_events_read_admin" on public.audit_events
for select to authenticated using (private.has_role(array['admin']));

-- Atomic invoice issuance: totals are recalculated by Postgres from the supplied lines.
create or replace function public.create_invoice(
  p_id text,
  p_number text,
  p_patient_slug text,
  p_amount numeric,
  p_data jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subtotal numeric(12,2);
  v_discount numeric(12,2);
  v_total numeric(12,2);
  v_invoice public.invoices;
begin
  if not private.can_manage_billing() then
    raise exception 'Not authorized to issue invoices' using errcode = '42501';
  end if;
  if not private.can_access_patient(p_patient_slug) then
    raise exception 'Patient not found or not accessible' using errcode = '42501';
  end if;
  if jsonb_typeof(p_data -> 'lines') <> 'array' then
    raise exception 'Invoice lines are required' using errcode = '22023';
  end if;
  select coalesce(sum((line ->> 'quantity')::numeric * (line ->> 'unitPrice')::numeric), 0)
    into v_subtotal
  from jsonb_array_elements(p_data -> 'lines') line
  where coalesce(line ->> 'description','') <> ''
    and (line ->> 'quantity')::numeric > 0
    and (line ->> 'unitPrice')::numeric >= 0;
  v_discount := coalesce((p_data ->> 'discount')::numeric, 0);
  v_total := v_subtotal - v_discount;
  if v_discount < 0 or v_discount > v_subtotal or v_total < 0 then
    raise exception 'Invalid invoice discount or total' using errcode = '22023';
  end if;
  if abs(v_total - p_amount) > 0.01 then
    raise exception 'Invoice total failed server-side validation' using errcode = '22023';
  end if;
  insert into public.invoices (id, number, patient_slug, amount, status, currency, due_at, data, created_by)
  values (
    p_id, p_number, p_patient_slug, v_total, 'Issued',
    coalesce(nullif(p_data ->> 'currency',''), 'EGP'),
    nullif(p_data ->> 'dueAt','')::date,
    p_data || jsonb_build_object('subtotal',v_subtotal,'discount',v_discount,'total',v_total,'status','Issued'),
    (select auth.uid())
  )
  returning * into v_invoice;
  return to_jsonb(v_invoice);
end;
$$;

-- Invoice row locking prevents two concurrent payments from overpaying a balance.
create or replace function public.record_invoice_payment(
  p_id text,
  p_invoice_id text,
  p_amount numeric,
  p_method text,
  p_reference text default '',
  p_received_at timestamptz default now(),
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.invoices;
  v_paid numeric(12,2);
  v_balance numeric(12,2);
  v_status text;
  v_payment public.payments;
begin
  if not private.can_manage_billing() then
    raise exception 'Not authorized to record payments' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be positive' using errcode = '22023';
  end if;
  if p_method not in ('Cash','Card','Bank transfer','Wallet','Other') then
    raise exception 'Unsupported payment method' using errcode = '22023';
  end if;
  select * into v_invoice from public.invoices where id = p_invoice_id for update;
  if not found or v_invoice.status in ('Draft','Void') then
    raise exception 'Invoice cannot accept payments' using errcode = '22023';
  end if;
  select coalesce(sum(amount),0) into v_paid from public.payments where invoice_id = p_invoice_id;
  v_balance := v_invoice.amount - v_paid;
  if p_amount > v_balance then
    raise exception 'Payment exceeds outstanding invoice balance' using errcode = '22023';
  end if;
  insert into public.payments (id, invoice_id, amount, method, reference, received_at, notes, created_by)
  values (p_id, p_invoice_id, p_amount, p_method, nullif(p_reference,''), coalesce(p_received_at,now()), coalesce(p_notes,''), (select auth.uid()))
  returning * into v_payment;
  v_paid := v_paid + p_amount;
  v_balance := v_invoice.amount - v_paid;
  v_status := case when v_balance <= 0.005 then 'Paid' else 'Partially paid' end;
  update public.invoices
     set status = v_status,
         data = jsonb_set(data, '{status}', to_jsonb(v_status), true)
   where id = p_invoice_id;
  return jsonb_build_object('payment',to_jsonb(v_payment),'status',v_status,'paid',v_paid,'balance',greatest(v_balance,0));
end;
$$;

create or replace function public.void_invoice(p_invoice_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role(array['admin']) then
    raise exception 'Only administrators can void invoices' using errcode = '42501';
  end if;
  if exists (select 1 from public.payments where invoice_id = p_invoice_id) then
    raise exception 'Refund or reverse payments before voiding this invoice' using errcode = '22023';
  end if;
  update public.invoices
     set status = 'Void',
         data = jsonb_set(data, '{status}', '"Void"'::jsonb, true)
   where id = p_invoice_id and status <> 'Void';
  if not found then
    raise exception 'Invoice not found or already void' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.append_audit_event(
  p_id text,
  p_action text,
  p_target text,
  p_detail text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_name text;
begin
  if not private.has_role(array['admin']) then
    raise exception 'Not authorized to write administrative audit events' using errcode = '42501';
  end if;
  select display_name into v_name from public.user_profiles where id = (select auth.uid());
  insert into public.audit_events(id,actor_id,actor,action,target,detail)
  values(p_id,(select auth.uid()),coalesce(v_name,'Administrator'),p_action,p_target,coalesce(p_detail,''));
end;
$$;

create or replace view public.admin_users
with (security_invoker = true)
as
select
  id::text as id,
  display_name as name,
  email,
  role,
  case role
    when 'admin' then 'Administration'
    when 'dentist' then 'Clinical'
    when 'hygienist' then 'Clinical'
    when 'receptionist' then 'Operations'
    else 'Own information'
  end as access,
  case account_status
    when 'active' then 'Active'
    when 'disabled' then 'Disabled'
    else 'Pending'
  end as status,
  true as secure_sign_in,
  coalesce(last_active_at::text,'Not signed in yet') as last_active
from public.user_profiles;

-- Private imaging bucket: users can read files only for patients visible to them;
-- only clinical staff can upload or delete clinical images.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('dental-imaging','dental-imaging',false,20971520,array['image/jpeg','image/png','image/webp','application/dicom'])
on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "dental_imaging_read_authorized" on storage.objects;
create policy "dental_imaging_read_authorized" on storage.objects
for select to authenticated
using (
  bucket_id = 'dental-imaging'
  and private.can_access_patient((storage.foldername(name))[1])
);
drop policy if exists "dental_imaging_upload_clinical" on storage.objects;
create policy "dental_imaging_upload_clinical" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'dental-imaging'
  and private.can_manage_clinical()
  and private.can_access_clinical((storage.foldername(name))[1])
);
drop policy if exists "dental_imaging_update_clinical" on storage.objects;
create policy "dental_imaging_update_clinical" on storage.objects
for update to authenticated
using (
  bucket_id = 'dental-imaging'
  and private.can_manage_clinical()
  and private.can_access_clinical((storage.foldername(name))[1])
)
with check (
  bucket_id = 'dental-imaging'
  and private.can_manage_clinical()
  and private.can_access_clinical((storage.foldername(name))[1])
);
drop policy if exists "dental_imaging_delete_admin" on storage.objects;
create policy "dental_imaging_delete_admin" on storage.objects
for delete to authenticated
using (bucket_id = 'dental-imaging' and private.has_role(array['admin']));

-- Explicit least-privilege Data API grants. RLS remains the row-level boundary.
grant usage on schema public to authenticated;
grant select on public.user_profiles, public.admin_users, public.patients,
  public.patient_medical_data, public.appointments, public.clinical_notes,
  public.dental_charts, public.prescriptions, public.treatment_plans,
  public.invoices, public.payments, public.practice_settings, public.audit_events
to authenticated;
grant insert, update, delete on public.patients, public.patient_medical_data,
  public.appointments, public.clinical_notes, public.dental_charts,
  public.prescriptions, public.treatment_plans to authenticated;
grant insert, update on public.practice_settings to authenticated;
revoke insert, update, delete on public.invoices, public.payments, public.audit_events, public.user_profiles from anon, authenticated;
revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;

revoke all on function public.create_invoice(text,text,text,numeric,jsonb) from public, anon;
revoke all on function public.record_invoice_payment(text,text,numeric,text,text,timestamptz,text) from public, anon;
revoke all on function public.void_invoice(text) from public, anon;
revoke all on function public.append_audit_event(text,text,text,text) from public, anon;
grant execute on function public.create_invoice(text,text,text,numeric,jsonb) to authenticated;
grant execute on function public.record_invoice_payment(text,text,numeric,text,text,timestamptz,text) to authenticated;
grant execute on function public.void_invoice(text) to authenticated;
grant execute on function public.append_audit_event(text,text,text,text) to authenticated;

revoke all on all functions in schema private from public, anon;
grant execute on function private.current_role() to authenticated;
grant execute on function private.has_role(text[]) to authenticated;
grant execute on function private.can_access_patient(text) to authenticated;
grant execute on function private.can_access_clinical(text) to authenticated;
grant execute on function private.can_manage_clinical() to authenticated;
grant execute on function private.can_manage_billing() to authenticated;

-- Supabase's preinstalled event-trigger helper should not be callable via the Data API.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
