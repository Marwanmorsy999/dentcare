-- Billing ledger migration: immutable payment entries linked to invoices.
create table if not exists public.payments (
  id text primary key,
  invoice_id text not null references public.invoices (id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('Cash','Card','Bank transfer','Wallet','Other')),
  reference text,
  received_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists payments_invoice_id_idx on public.payments(invoice_id);
create index if not exists payments_received_at_idx on public.payments(received_at desc);

alter table public.payments enable row level security;
drop policy if exists "Authenticated read payments" on public.payments;
create policy "Authenticated read payments"
  on public.payments for select to authenticated using (true);
drop policy if exists "Authenticated insert payments" on public.payments;
create policy "Authenticated insert payments"
  on public.payments for insert to authenticated with check (true);
