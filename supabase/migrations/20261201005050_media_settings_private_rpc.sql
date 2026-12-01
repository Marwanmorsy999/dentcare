-- Follow-up hardening: clinical imaging metadata, settings, account linking,
-- server-generated invoice numbers, stricter invoice line validation, and private RPC implementations.

create table if not exists public.patient_images (
  id text primary key,
  patient_slug text not null references public.patients(slug) on delete cascade,
  storage_path text not null unique,
  original_name text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 20971520),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists patient_images_patient_created_idx
  on public.patient_images(patient_slug, created_at desc);
alter table public.patient_images enable row level security;
drop policy if exists "patient_images_read_authorized" on public.patient_images;
create policy "patient_images_read_authorized" on public.patient_images
for select to authenticated
using (private.can_access_patient(patient_slug));
drop policy if exists "patient_images_insert_clinical" on public.patient_images;
create policy "patient_images_insert_clinical" on public.patient_images
for insert to authenticated
with check (private.can_manage_clinical() and private.can_access_clinical(patient_slug));
drop policy if exists "patient_images_update_clinical" on public.patient_images;
create policy "patient_images_update_clinical" on public.patient_images
for update to authenticated
using (private.can_manage_clinical() and private.can_access_clinical(patient_slug))
with check (private.can_manage_clinical() and private.can_access_clinical(patient_slug));
drop policy if exists "patient_images_delete_admin" on public.patient_images;
create policy "patient_images_delete_admin" on public.patient_images
for delete to authenticated
using (private.has_role(array['admin']));
grant select, insert, update, delete on public.patient_images to authenticated;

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

create table if not exists public.admin_settings (
  id boolean primary key default true check (id = true),
  data jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.admin_settings enable row level security;
drop policy if exists "admin_settings_read_admin" on public.admin_settings;
create policy "admin_settings_read_admin" on public.admin_settings
for select to authenticated using (private.has_role(array['admin']));
drop policy if exists "admin_settings_write_admin" on public.admin_settings;
create policy "admin_settings_write_admin" on public.admin_settings
for all to authenticated
using (private.has_role(array['admin']))
with check (private.has_role(array['admin']));
grant select, insert, update on public.admin_settings to authenticated;

-- Link a patient record created after their portal account exists.
create or replace function private.link_patient_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.portal_user_id is null and new.email is not null and btrim(new.email) <> '' then
    select u.id into new.portal_user_id
    from auth.users u
    where lower(u.email) = lower(new.email)
    order by u.created_at asc
    limit 1;
  end if;
  return new;
end;
$$;
drop trigger if exists patients_link_account on public.patients;
create trigger patients_link_account
before insert or update of email on public.patients
for each row execute function private.link_patient_account();
grant execute on function private.link_patient_account() to authenticated;

-- Avoid invoice-number collisions across concurrent users.
create sequence if not exists public.invoice_number_seq start with 1 increment by 1;


-- Move sensitive SECURITY DEFINER implementations out of the exposed public API schema.
alter function public.create_invoice(text,text,text,numeric,jsonb) set schema private;
alter function public.record_invoice_payment(text,text,numeric,text,text,timestamptz,text) set schema private;
alter function public.void_invoice(text) set schema private;
alter function public.append_audit_event(text,text,text,text) set schema private;

create or replace function private.create_invoice(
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
  v_number text;
begin
  if not private.can_manage_billing() then
    raise exception 'Not authorized to issue invoices' using errcode = '42501';
  end if;
  if not private.can_access_patient(p_patient_slug) then
    raise exception 'Patient not found or not accessible' using errcode = '42501';
  end if;
  if jsonb_typeof(p_data -> 'lines') <> 'array' or jsonb_array_length(p_data -> 'lines') = 0 then
    raise exception 'Invoice lines are required' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_data -> 'lines') as line
    where coalesce(btrim(line ->> 'description'),'') = ''
       or coalesce((line ->> 'quantity')::numeric,0) <= 0
       or coalesce((line ->> 'unitPrice')::numeric,-1) < 0
  ) then
    raise exception 'Invoice line items are invalid' using errcode = '22023';
  end if;
  select coalesce(sum((line ->> 'quantity')::numeric * (line ->> 'unitPrice')::numeric), 0)
    into v_subtotal
  from jsonb_array_elements(p_data -> 'lines') as line;
  v_discount := coalesce((p_data ->> 'discount')::numeric, 0);
  v_total := v_subtotal - v_discount;
  if v_discount < 0 or v_discount > v_subtotal or v_total < 0 then
    raise exception 'Invalid invoice discount or total' using errcode = '22023';
  end if;
  if abs(v_total - p_amount) > 0.01 then
    raise exception 'Invoice total failed server-side validation' using errcode = '22023';
  end if;
  v_number := format('DC-%s-%s', to_char(current_date, 'YYYY'), lpad(nextval('public.invoice_number_seq')::text, 5, '0'));
  insert into public.invoices (id, number, patient_slug, amount, status, currency, due_at, data, created_by)
  values (
    p_id, v_number, p_patient_slug, v_total, 'Issued',
    coalesce(nullif(p_data ->> 'currency',''), 'EGP'),
    nullif(p_data ->> 'dueAt','')::date,
    p_data || jsonb_build_object('subtotal',v_subtotal,'discount',v_discount,'total',v_total,'status','Issued','number',v_number),
    (select auth.uid())
  )
  returning * into v_invoice;
  return to_jsonb(v_invoice);
end;
$$;
grant execute on function private.create_invoice(text,text,text,numeric,jsonb) to authenticated;
grant execute on function private.record_invoice_payment(text,text,numeric,text,text,timestamptz,text) to authenticated;
grant execute on function private.void_invoice(text) to authenticated;
grant execute on function private.append_audit_event(text,text,text,text) to authenticated;
revoke all on function private.create_invoice(text,text,text,numeric,jsonb) from public, anon;
revoke all on function private.record_invoice_payment(text,text,numeric,text,text,timestamptz,text) from public, anon;
revoke all on function private.void_invoice(text) from public, anon;
revoke all on function private.append_audit_event(text,text,text,text) from public, anon;

create or replace function public.create_invoice(
  p_id text, p_number text, p_patient_slug text, p_amount numeric, p_data jsonb
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select private.create_invoice(p_id,p_number,p_patient_slug,p_amount,p_data) $$;

create or replace function public.record_invoice_payment(
  p_id text, p_invoice_id text, p_amount numeric, p_method text,
  p_reference text default '', p_received_at timestamptz default now(), p_notes text default ''
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select private.record_invoice_payment(p_id,p_invoice_id,p_amount,p_method,p_reference,p_received_at,p_notes) $$;

create or replace function public.void_invoice(p_invoice_id text)
returns void
language sql
security invoker
set search_path = ''
as $$ select private.void_invoice(p_invoice_id) $$;

create or replace function public.append_audit_event(
  p_id text, p_action text, p_target text, p_detail text default ''
)
returns void
language sql
security invoker
set search_path = ''
as $$ select private.append_audit_event(p_id,p_action,p_target,p_detail) $$;

revoke all on function public.create_invoice(text,text,text,numeric,jsonb) from public, anon;
revoke all on function public.record_invoice_payment(text,text,numeric,text,text,timestamptz,text) from public, anon;
revoke all on function public.void_invoice(text) from public, anon;
revoke all on function public.append_audit_event(text,text,text,text) from public, anon;
grant execute on function public.create_invoice(text,text,text,numeric,jsonb) to authenticated;
grant execute on function public.record_invoice_payment(text,text,numeric,text,text,timestamptz,text) to authenticated;
grant execute on function public.void_invoice(text) to authenticated;
grant execute on function public.append_audit_event(text,text,text,text) to authenticated;
