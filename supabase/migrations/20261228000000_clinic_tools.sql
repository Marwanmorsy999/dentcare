create table public.drugs (name text primary key, drug_class text not null, used_for text not null, caution text not null default '');
create table public.stock_items (id uuid primary key default gen_random_uuid(), name text not null, quantity int not null default 0 check (quantity >= 0), reorder_at int not null default 0);
create table public.lab_orders (id uuid primary key default gen_random_uuid(), patient_slug text not null references public.patients(slug) on delete cascade, work text not null, lab text not null default '', due date, status text not null default 'Sent' check (status in ('Sent','Received','Fitted')), created_at timestamptz not null default now());
alter table public.drugs enable row level security;
alter table public.stock_items enable row level security;
alter table public.lab_orders enable row level security;
create policy staff_read on public.drugs for select to authenticated using (private.has_role(array['admin','dentist','hygienist','receptionist']));
create policy staff_all on public.stock_items for all to authenticated using (private.has_role(array['admin','dentist','hygienist','receptionist'])) with check (private.has_role(array['admin','dentist','hygienist','receptionist']));
create policy staff_all on public.lab_orders for all to authenticated using (private.has_role(array['admin','dentist','hygienist','receptionist'])) with check (private.has_role(array['admin','dentist','hygienist','receptionist']));
grant select on public.drugs to authenticated;
grant select, insert, update on public.stock_items, public.lab_orders to authenticated;
insert into public.drugs values
('amoxicillin','Penicillin antibiotic','Dental infections','Check for penicillin allergy'),
('metronidazole','Antibiotic','Anaerobic infections','No alcohol; raises warfarin effect'),
('clindamycin','Antibiotic','Infections when penicillin cannot be used','Stop and review if diarrhoea'),
('azithromycin','Macrolide antibiotic','Infections when penicillin cannot be used','Heart rhythm interactions'),
('paracetamol','Painkiller','Dental pain','Care with liver disease'),
('ibuprofen','NSAID','Pain and swelling','Bleeding, kidney, stomach and asthma risk'),
('diclofenac','NSAID','Pain and swelling','Bleeding, kidney, heart and stomach risk'),
('aspirin','Antiplatelet / NSAID','Usually taken for the heart','Bleeding risk'),
('chlorhexidine','Antiseptic mouthwash','Gum disease, after surgery','Can stain teeth'),
('lidocaine','Local anaesthetic','Numbing','Dose limit by weight'),
('articaine','Local anaesthetic','Numbing','Dose limit by weight'),
('fluconazole','Antifungal','Oral thrush','Raises warfarin effect'),
('nystatin','Antifungal','Oral thrush',''),
('warfarin','Anticoagulant','Taken by patients for clot prevention','Many interactions; check INR');
insert into public.stock_items (name, quantity, reorder_at) values ('Gloves (boxes)',14,10),('Lidocaine cartridges',40,50),('Composite syringes',9,5),('Impression material',3,4),('Suture packs',22,10);
