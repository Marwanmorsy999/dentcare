-- Prevent patient portal clients from retrieving internal draft/declined
-- treatment plans through direct PostgREST queries.
drop policy if exists "treatment_plans_read_authorized" on public.treatment_plans;
create policy "treatment_plans_read_authorized" on public.treatment_plans
for select to authenticated
using (
  private.has_role(array['admin','dentist','hygienist'])
  or (
    status in ('Proposed','Accepted','Completed')
    and exists (
      select 1
      from public.patients p
      where p.slug = treatment_plans.patient_slug
        and p.portal_user_id = (select auth.uid())
    )
  )
);

-- Serialize invoice voiding with record_invoice_payment(), which locks the
-- same invoice row. Whichever transaction locks first determines the outcome:
-- either payment commits and void is rejected, or void commits and payment sees
-- a Void invoice and is rejected.
create or replace function private.void_invoice(p_invoice_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.invoices;
begin
  if not private.has_role(array['admin']) then
    raise exception 'Only administrators can void invoices' using errcode = '42501';
  end if;

  select * into v_invoice
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;
  if v_invoice.status = 'Void' then
    raise exception 'Invoice is already void' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.payments where invoice_id = p_invoice_id) then
    raise exception 'Refund or reverse payments before voiding this invoice' using errcode = '22023';
  end if;

  update public.invoices
     set status = 'Void',
         data = jsonb_set(data, '{status}', '"Void"'::jsonb, true)
   where id = p_invoice_id;
end;
$$;
