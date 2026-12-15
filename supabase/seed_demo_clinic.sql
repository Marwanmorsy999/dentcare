-- DentCare synthetic clinic seed
-- Run ONLY against a demo/staging Supabase project after all migrations.
-- Every row is fictional and marked patients.populated = true. No Auth users,
-- credentials, service keys, or real diagnostic interpretations are created.
begin;

-- Practice defaults are added only when the project has no settings, so real clinic
-- identity, currency, opening hours, and clinician configuration are never overwritten.
insert into public.practice_settings (id, data)
values (
  true,
  jsonb_build_object(
    'name', 'DentCare Demonstration Clinic',
    'phone', '',
    'email', '',
    'address', 'Cairo, Egypt · demonstration workspace',
    'currency', 'EGP',
    'defaultDuration', 30,
    'clinicians', jsonb_build_array('Dr. Ahmed Hassan', 'Dr. Mariam Saad', 'Dr. Omar Farid'),
    'hours', jsonb_build_object(
      'sun', jsonb_build_object('open', true, 'from', '09:00', 'to', '17:00'),
      'mon', jsonb_build_object('open', true, 'from', '09:00', 'to', '17:00'),
      'tue', jsonb_build_object('open', true, 'from', '09:00', 'to', '17:00'),
      'wed', jsonb_build_object('open', true, 'from', '09:00', 'to', '17:00'),
      'thu', jsonb_build_object('open', true, 'from', '09:00', 'to', '17:00'),
      'fri', jsonb_build_object('open', false, 'from', '09:00', 'to', '17:00'),
      'sat', jsonb_build_object('open', true, 'from', '10:00', 'to', '15:00')
    )
  )
)
on conflict (id) do nothing;

insert into public.patients (
  id, slug, name, full_name, initials, dob, age, gender, clinician,
  last_visit, next_appointment, status, address, email, phone, national_id,
  registered_on, registered_by, populated
) values
  ('DEMO-DC001','demo-sarah-elmasry','Sarah El-Masry','Sarah Youssef El-Masry','SE','18 Jun 1995',31,'Female','Dr. Ahmed Hassan',to_char(current_date - 2,'DD Mon YYYY'),to_char(current_date + 1,'DD Mon YYYY'),'Active','Maadi, Cairo','sarah.elmasry@demo.dentcare.invalid','000-000-0001',null,to_char(current_date - 110,'DD Mon YYYY'),'Demo seed',true),
  ('DEMO-DC002','demo-mina-adel','Mina Adel','Mina Fathy Adel','MA','04 May 1984',42,'Female','Dr. Mariam Saad',to_char(current_date - 6,'DD Mon YYYY'),to_char(current_date + 2,'DD Mon YYYY'),'Active','Heliopolis, Cairo','mina.adel@demo.dentcare.invalid','000-000-0002',null,to_char(current_date - 220,'DD Mon YYYY'),'Demo seed',true),
  ('DEMO-DC003','demo-omar-nabil','Omar Nabil','Omar Hassan Nabil','ON','11 Nov 1999',27,'Male','Dr. Omar Farid',to_char(current_date - 4,'DD Mon YYYY'),'None booked','Active','Nasr City, Cairo','omar.nabil@demo.dentcare.invalid','000-000-0003',null,to_char(current_date - 95,'DD Mon YYYY'),'Demo seed',true),
  ('DEMO-DC004','demo-nour-hassan','Nour Hassan','Nour Ahmed Hassan','NH','20 Feb 2004',22,'Female','Dr. Ahmed Hassan','Not recorded',to_char(current_date + 3,'DD Mon YYYY'),'Active','New Cairo','nour.hassan@demo.dentcare.invalid','000-000-0004',null,to_char(current_date - 20,'DD Mon YYYY'),'Demo seed',true),
  ('DEMO-DC005','demo-laila-ramy','Laila Ramy','Laila Mahmoud Ramy','LR','03 Mar 1990',36,'Female','Dr. Mariam Saad',to_char(current_date - 1,'DD Mon YYYY'),to_char(current_date + 4,'DD Mon YYYY'),'Active','Zamalek, Cairo','laila.ramy@demo.dentcare.invalid','000-000-0005',null,to_char(current_date - 175,'DD Mon YYYY'),'Demo seed',true),
  ('DEMO-DC006','demo-youssef-kamel','Youssef Kamel','Youssef Ali Kamel','YK','12 Dec 1978',48,'Male','Dr. Ahmed Hassan',to_char(current_date - 12,'DD Mon YYYY'),'None booked','Active','Dokki, Giza','youssef.kamel@demo.dentcare.invalid','000-000-0006',null,to_char(current_date - 310,'DD Mon YYYY'),'Demo seed',true),
  ('DEMO-DC007','demo-maya-ibrahim','Maya Ibrahim','Maya Samir Ibrahim','MI','21 Aug 1997',29,'Female','Dr. Omar Farid',to_char(current_date - 8,'DD Mon YYYY'),to_char(current_date + 5,'DD Mon YYYY'),'Active','Sheraton, Cairo','maya.ibrahim@demo.dentcare.invalid','000-000-0007',null,to_char(current_date - 135,'DD Mon YYYY'),'Demo seed',true),
  ('DEMO-DC008','demo-karim-saad','Karim Saad','Karim Tarek Saad','KS','02 Apr 1972',54,'Male','Dr. Mariam Saad',to_char(current_date - 18,'DD Mon YYYY'),'None booked','Active','Giza, Egypt','karim.saad@demo.dentcare.invalid','000-000-0008',null,to_char(current_date - 365,'DD Mon YYYY'),'Demo seed',true)
on conflict (id) do update set
  name = excluded.name,
  full_name = excluded.full_name,
  initials = excluded.initials,
  dob = excluded.dob,
  age = excluded.age,
  gender = excluded.gender,
  clinician = excluded.clinician,
  last_visit = excluded.last_visit,
  next_appointment = excluded.next_appointment,
  status = excluded.status,
  address = excluded.address,
  email = excluded.email,
  phone = excluded.phone,
  registered_on = excluded.registered_on,
  registered_by = excluded.registered_by,
  populated = true;

insert into public.patient_medical_data (patient_slug, allergies, medical_history, alerts)
values
  ('demo-sarah-elmasry','[{"agent":"Penicillin","reaction":"Rash recorded in previous history"}]'::jsonb,'Mild seasonal asthma. No reported hospital admissions. Current medicines:' || E'\n' || 'Salbutamol inhaler as required','Confirm recorded penicillin allergy before prescribing.'),
  ('demo-mina-adel','[]'::jsonb,'Hypothyroidism reported as stable. Current medicines:' || E'\n' || 'Levothyroxine (patient-reported)','Verify current medication list at each visit.'),
  ('demo-omar-nabil','[]'::jsonb,'No significant medical history reported. Current medicines:' || E'\n' || 'None reported','Routine medical history review.'),
  ('demo-nour-hassan','[]'::jsonb,'No medical conditions reported at registration. Current medicines:' || E'\n' || 'None reported','History is incomplete until confirmed at consultation.'),
  ('demo-laila-ramy','[{"agent":"Latex","reaction":"Contact irritation reported"}]'::jsonb,'Migraine history reported. Current medicines:' || E'\n' || 'Patient to confirm medication at next visit','Use latex-free supplies where clinically appropriate.'),
  ('demo-youssef-kamel','[]'::jsonb,'Hypertension reported; medication details require confirmation. Current medicines:' || E'\n' || 'Antihypertensive medication (name not recorded)','Check current blood pressure and medication list.'),
  ('demo-maya-ibrahim','[]'::jsonb,'No significant medical history reported. Current medicines:' || E'\n' || 'None reported','Routine history review.'),
  ('demo-karim-saad','[{"agent":"Ibuprofen","reaction":"Stomach discomfort reported"}]'::jsonb,'Type 2 diabetes reported; details and monitoring plan require confirmation. Current medicines:' || E'\n' || 'Medication list pending verification','Review medical history and medication list before treatment.')
on conflict (patient_slug) do update set
  allergies = excluded.allergies,
  medical_history = excluded.medical_history,
  alerts = excluded.alerts;

-- Appointment activity: completed visits in the past and a realistic forward schedule.
-- Times are deliberately separated so no clinician or room is double-booked.
insert into public.appointments (
  id, patient_slug, patient_name, clinician, date, time, duration, reason,
  status, location, notes, source, created_at
) values
  ('DEMO-APT-001','demo-sarah-elmasry','Sarah El-Masry','Dr. Ahmed Hassan',current_date - 6,'09:00',30,'Examination','Completed','Surgery 1','Routine review; periodontal charting updated.','staff',now() - interval '6 days'),
  ('DEMO-APT-002','demo-mina-adel','Mina Adel','Dr. Mariam Saad',current_date - 5,'10:00',45,'Restoration','Completed','Surgery 2','Composite restoration completed; post-operative instructions discussed.','staff',now() - interval '5 days'),
  ('DEMO-APT-003','demo-omar-nabil','Omar Nabil','Dr. Omar Farid',current_date - 4,'11:00',30,'Hygiene · scale and polish','Completed','Hygiene room','Preventive hygiene appointment completed.','staff',now() - interval '4 days'),
  ('DEMO-APT-004','demo-youssef-kamel','Youssef Kamel','Dr. Ahmed Hassan',current_date - 3,'09:30',30,'Examination','Completed','Surgery 1','Medical history reviewed; blood pressure documented.','staff',now() - interval '3 days'),
  ('DEMO-APT-005','demo-laila-ramy','Laila Ramy','Dr. Mariam Saad',current_date - 2,'12:00',30,'Follow-up','Completed','Surgery 2','Restoration review; no new symptoms reported.','staff',now() - interval '2 days'),
  ('DEMO-APT-006','demo-karim-saad','Karim Saad','Dr. Omar Farid',current_date - 1,'10:00',45,'Periodontal reassessment','No-show','Hygiene room','Demonstration no-show entry; contact attempt not recorded.','staff',now() - interval '1 day'),
  ('DEMO-APT-007','demo-sarah-elmasry','Sarah El-Masry','Dr. Ahmed Hassan',current_date,'09:00',30,'Follow-up','Completed','Surgery 1','Review of the previous restoration; recall interval discussed.','staff',now() - interval '3 hours'),
  ('DEMO-APT-008','demo-mina-adel','Mina Adel','Dr. Mariam Saad',current_date,'10:30',30,'Examination','Completed','Surgery 2','Preventive review and oral hygiene advice.','staff',now() - interval '2 hours'),
  ('DEMO-APT-009','demo-nour-hassan','Nour Hassan','Dr. Ahmed Hassan',current_date + 1,'09:00',30,'Consultation','Confirmed','Surgery 1','Initial consultation; complete medical history at check-in.','staff',now() - interval '1 hour'),
  ('DEMO-APT-010','demo-youssef-kamel','Youssef Kamel','Dr. Omar Farid',current_date + 1,'10:30',45,'Periodontal reassessment','Scheduled','Hygiene room','Review periodontal status and confirm current medication.','staff',now() - interval '50 minutes'),
  ('DEMO-APT-011','demo-maya-ibrahim','Maya Ibrahim','Dr. Mariam Saad',current_date + 2,'11:00',30,'Examination','Scheduled','Surgery 2','New patient examination and treatment discussion.','staff',now() - interval '30 minutes'),
  ('DEMO-APT-012','demo-laila-ramy','Laila Ramy','Dr. Ahmed Hassan',current_date + 3,'13:00',30,'Restoration','Requested','Surgery 1','Patient requested a restoration appointment.','patient',now() - interval '10 minutes'),
  ('DEMO-APT-013','demo-karim-saad','Karim Saad','Dr. Omar Farid',current_date + 4,'10:00',45,'Consultation','Confirmed','Hygiene room','Review medical history and discuss a preventive care plan.','staff',now())
on conflict (id) do update set
  patient_slug = excluded.patient_slug,
  patient_name = excluded.patient_name,
  clinician = excluded.clinician,
  date = excluded.date,
  time = excluded.time,
  duration = excluded.duration,
  reason = excluded.reason,
  status = excluded.status,
  location = excluded.location,
  notes = excluded.notes,
  source = excluded.source;

insert into public.patient_problems (id, patient_slug, number, title, status, onset_date)
values
  ('DEMO-PROB-001','demo-sarah-elmasry',1,'Dental caries – tooth 26','active',to_char(current_date - 30,'YYYY-MM-DD')),
  ('DEMO-PROB-002','demo-mina-adel',1,'Existing restoration review – tooth 36','active',to_char(current_date - 14,'YYYY-MM-DD')),
  ('DEMO-PROB-003','demo-youssef-kamel',1,'Generalised gingival inflammation','active',to_char(current_date - 45,'YYYY-MM-DD')),
  ('DEMO-PROB-004','demo-laila-ramy',1,'Sensitivity – tooth 14','active',to_char(current_date - 20,'YYYY-MM-DD')),
  ('DEMO-PROB-005','demo-karim-saad',1,'Periodontal maintenance','active',to_char(current_date - 60,'YYYY-MM-DD'))
on conflict (id) do update set title = excluded.title, status = excluded.status, onset_date = excluded.onset_date;

insert into public.patient_vitals (
  id, patient_slug, recorded_at, systolic, diastolic, pulse, temperature_c,
  spo2, weight_kg, recorded_by
) values
  ('DEMO-VITAL-001','demo-sarah-elmasry',now() - interval '6 days',118,76,72,36.7,99,64.5,'Dr. Ahmed Hassan'),
  ('DEMO-VITAL-002','demo-mina-adel',now() - interval '5 days',122,78,76,36.8,98,71.2,'Dr. Mariam Saad'),
  ('DEMO-VITAL-003','demo-youssef-kamel',now() - interval '3 days',134,84,82,36.6,98,86.0,'Dr. Ahmed Hassan'),
  ('DEMO-VITAL-004','demo-karim-saad',now() - interval '18 days',128,80,78,36.5,97,89.0,'Dr. Mariam Saad')
on conflict (id) do update set
  recorded_at = excluded.recorded_at, systolic = excluded.systolic, diastolic = excluded.diastolic,
  pulse = excluded.pulse, temperature_c = excluded.temperature_c, spo2 = excluded.spo2,
  weight_kg = excluded.weight_kg, recorded_by = excluded.recorded_by;

insert into public.clinical_notes (
  id, patient_slug, date, clinician, title, tag, tone, findings, plan, created_at
) values
  ('DEMO-NOTE-001','demo-sarah-elmasry',to_char(current_date - 6,'DD Mon YYYY'),'Dr. Ahmed Hassan','Comprehensive examination','Examination','blue',
   E'Subjective:\nPatient reports occasional food trapping around the lower left molar.\n\nObjective:\nClinical examination completed. Plaque retention noted around tooth 26.\n\nAssessment:\nFinding requires restorative assessment; no emergency symptoms reported.',
   'Review the radiographic image with the patient, confirm the diagnosis, and discuss treatment options.',now() - interval '6 days'),
  ('DEMO-NOTE-002','demo-mina-adel',to_char(current_date - 5,'DD Mon YYYY'),'Dr. Mariam Saad','Restoration appointment','Procedure','green',
   E'Subjective:\nPatient reports sensitivity when chewing on the lower left side.\n\nObjective:\nExisting restoration examined. Demonstration composite restoration entry recorded.\n\nAssessment:\nPost-operative review recommended.',
   'Provide routine post-operative guidance and review if symptoms persist.',now() - interval '5 days'),
  ('DEMO-NOTE-003','demo-youssef-kamel',to_char(current_date - 3,'DD Mon YYYY'),'Dr. Ahmed Hassan','Periodontal review','Examination','blue',
   E'Subjective:\nPatient reports occasional gum bleeding during brushing.\n\nObjective:\nGeneralised gingival inflammation recorded. Vital signs entered in the chart.\n\nAssessment:\nPreventive periodontal care and review are indicated.',
   'Discuss oral hygiene measures and arrange reassessment.',now() - interval '3 days'),
  ('DEMO-NOTE-004','demo-laila-ramy',to_char(current_date - 2,'DD Mon YYYY'),'Dr. Mariam Saad','Sensitivity follow-up','Follow-up','amber',
   E'Subjective:\nPatient reports improvement but occasional cold sensitivity.\n\nObjective:\nNo acute swelling recorded. Existing restoration margins reviewed.\n\nAssessment:\nContinue observation and reassess at recall.',
   'Return for review if symptoms worsen or persist.',now() - interval '2 days'),
  ('DEMO-NOTE-005','demo-karim-saad',to_char(current_date - 1,'DD Mon YYYY'),'Dr. Omar Farid','Periodontal maintenance review','Examination','blue',
   E'Subjective:\nPatient reports no acute pain.\n\nObjective:\nPeriodontal maintenance history reviewed. Medical history requires confirmation.\n\nAssessment:\nContinue planned maintenance after medical history verification.',
   'Confirm medication and diabetes history before proceeding with elective care.',now() - interval '1 day')
on conflict (id) do update set
  date = excluded.date, clinician = excluded.clinician, title = excluded.title,
  tag = excluded.tag, tone = excluded.tone, findings = excluded.findings,
  plan = excluded.plan;

insert into public.patient_diagnoses (
  id, patient_slug, icd_code, label, tooth, status, identified_on, findings, clinician, problem_id
) values
  ('DEMO-DX-001','demo-sarah-elmasry','K02.1','Caries of dentine','26','active',current_date - 6,'Clinical finding recorded during examination.','Dr. Ahmed Hassan','DEMO-PROB-001'),
  ('DEMO-DX-002','demo-mina-adel','K08.89','Other specified disorders of teeth','36','under review',current_date - 5,'Restoration requires routine review.','Dr. Mariam Saad','DEMO-PROB-002'),
  ('DEMO-DX-003','demo-youssef-kamel','K05.10','Chronic gingivitis, plaque induced','Generalised','active',current_date - 3,'Generalised gingival inflammation recorded.','Dr. Ahmed Hassan','DEMO-PROB-003'),
  ('DEMO-DX-004','demo-laila-ramy','K03.89','Other specified diseases of hard tissues of teeth','14','under review',current_date - 2,'Sensitivity noted; further clinical review planned.','Dr. Mariam Saad','DEMO-PROB-004')
on conflict (id) do update set
  icd_code = excluded.icd_code, label = excluded.label, tooth = excluded.tooth,
  status = excluded.status, findings = excluded.findings,
  clinician = excluded.clinician, problem_id = excluded.problem_id;

insert into public.referrals (
  id, patient_slug, specialty, referred_to, urgency, reason, clinical_summary,
  status, outcome, referred_by, created_at
) values
  ('DEMO-REF-001','demo-karim-saad','Periodontics','Demonstration Periodontal Service','routine','Further periodontal assessment requested.','Sample referral from the maintenance workflow.','sent',null,'Dr. Omar Farid',now() - interval '18 days'),
  ('DEMO-REF-002','demo-sarah-elmasry','Endodontics','Demonstration Endodontic Service','routine','Specialist opinion requested for persistent symptoms.','Fictional referral record for workflow demonstration.','completed','Specialist review completed in the demonstration dataset.','Dr. Ahmed Hassan',now() - interval '35 days')
on conflict (id) do nothing;

insert into public.patient_investigations (
  id, patient_slug, kind, name, site, reason, urgency, status, result,
  resulted_at, resulted_by, requested_by, created_at
) values
  ('DEMO-INVEST-001','demo-sarah-elmasry','radiograph','Bitewing radiograph','Posterior teeth','Demonstration image linked to the sample patient record.','routine','completed','Synthetic demonstration radiograph only. Not a diagnostic study.',now() - interval '6 days','Demo dataset','Dr. Ahmed Hassan',now() - interval '6 days'),
  ('DEMO-INVEST-002','demo-mina-adel','radiograph','Bitewing radiograph','Lower left posterior','Synthetic sample image linked for gallery demonstration.','routine','completed','Synthetic demonstration radiograph only. Not a diagnostic study.',now() - interval '5 days','Demo dataset','Dr. Mariam Saad',now() - interval '5 days'),
  ('DEMO-INVEST-003','demo-youssef-kamel','other','Periodontal charting','Full mouth','Baseline periodontal charting entry.','routine','completed','Sample periodontal chart recorded for demonstration.',now() - interval '3 days','Demo dataset','Dr. Ahmed Hassan',now() - interval '3 days')
on conflict (id) do nothing;

insert into public.prescriptions (
  id, patient_slug, patient_name, medication, dosage, frequency, duration,
  notes, clinician, date, created_at
) values
  ('DEMO-RX-001','demo-sarah-elmasry','Sarah El-Masry','Chlorhexidine mouth rinse','0.12% solution','Twice daily','7 days','Synthetic example prescription entry; verify clinical suitability before use.','Dr. Ahmed Hassan',to_char(current_date - 6,'DD Mon YYYY'),now() - interval '6 days'),
  ('DEMO-RX-002','demo-mina-adel','Mina Adel','Paracetamol','500 mg','As required','3 days','Synthetic example entry for UI demonstration only.','Dr. Mariam Saad',to_char(current_date - 5,'DD Mon YYYY'),now() - interval '5 days'),
  ('DEMO-RX-003','demo-omar-nabil','Omar Nabil','Fluoride toothpaste','1450 ppm','Twice daily','Ongoing','Synthetic preventive-care entry; follow the treating clinician''s advice.','Dr. Omar Farid',to_char(current_date - 4,'DD Mon YYYY'),now() - interval '4 days')
on conflict (id) do nothing;

insert into public.treatment_plans (id, patient_slug, title, total, status, data, created_at)
values
  ('DEMO-TP-001','demo-sarah-elmasry','Restorative and preventive care',3200,'Accepted',
   jsonb_build_object(
     'procedures',jsonb_build_array(
       jsonb_build_object('name','Composite restoration','tooth','26'),
       jsonb_build_object('name','Preventive cleaning','tooth','Full mouth')
     ),
     'fees',jsonb_build_array(2500,700),
     'consent','Patient accepted',
     'notes','Fictional care plan for demonstration. Confirm findings and fees in a real consultation.',
     'clinician','Dr. Ahmed Hassan','currency','EGP'
   ),now() - interval '6 days'),
  ('DEMO-TP-002','demo-mina-adel','Restoration review plan',1800,'Proposed',
   jsonb_build_object(
     'procedures',jsonb_build_array(jsonb_build_object('name','Restoration review','tooth','36')),
     'fees',jsonb_build_array(1800),
     'consent','Discussed · pending',
     'notes','Sample plan awaiting patient decision.',
     'clinician','Dr. Mariam Saad','currency','EGP'
   ),now() - interval '5 days'),
  ('DEMO-TP-003','demo-youssef-kamel','Periodontal maintenance',950,'Accepted',
   jsonb_build_object(
     'procedures',jsonb_build_array(jsonb_build_object('name','Periodontal maintenance visit','tooth','Full mouth')),
     'fees',jsonb_build_array(950),
     'consent','Patient accepted',
     'notes','Sample maintenance plan; verify medical history before treatment.',
     'clinician','Dr. Ahmed Hassan','currency','EGP'
   ),now() - interval '3 days')
on conflict (id) do update set
  title = excluded.title, total = excluded.total, status = excluded.status,
  data = excluded.data;

-- Billing examples intentionally use the database's stored row/data shape.
-- These are demo rows inserted only by this privileged staging seed script.
insert into public.invoices (id, number, patient_slug, amount, status, currency, due_at, data, created_at)
values
  ('DEMO-INVOICE-001','DEMO-2026-001','demo-sarah-elmasry',3200,'Issued','EGP',current_date + 8,
   jsonb_build_object(
     'patientName','Sarah El-Masry','clinician','Dr. Ahmed Hassan','discount',0,'currency','EGP',
     'issuedAt',to_char(current_date - 6,'YYYY-MM-DD'),
     'issueDate',to_char(current_date - 6,'YYYY-MM-DD'),
     'dueAt',to_char(current_date + 8,'YYYY-MM-DD'),
     'dueDate',to_char(current_date + 8,'YYYY-MM-DD'),
     'items',jsonb_build_array(
       jsonb_build_object('id','DEMO-LINE-001','description','Composite restoration','tooth','26','qty',1,'unitPrice',2500),
       jsonb_build_object('id','DEMO-LINE-002','description','Preventive cleaning','tooth','Full mouth','qty',1,'unitPrice',700)
     ),
     'lines',jsonb_build_array(
       jsonb_build_object('id','DEMO-LINE-001','description','Composite restoration','tooth','26','qty',1,'quantity',1,'unitPrice',2500,'unit_price',2500),
       jsonb_build_object('id','DEMO-LINE-002','description','Preventive cleaning','tooth','Full mouth','qty',1,'quantity',1,'unitPrice',700,'unit_price',700)
     ),
     'notes','Synthetic demonstration invoice.'
   ),now() - interval '6 days'),
  ('DEMO-INVOICE-002','DEMO-2026-002','demo-mina-adel',1800,'Issued','EGP',current_date + 5,
   jsonb_build_object(
     'patientName','Mina Adel','clinician','Dr. Mariam Saad','discount',0,'currency','EGP',
     'issuedAt',to_char(current_date - 5,'YYYY-MM-DD'),
     'issueDate',to_char(current_date - 5,'YYYY-MM-DD'),
     'dueAt',to_char(current_date + 5,'YYYY-MM-DD'),
     'dueDate',to_char(current_date + 5,'YYYY-MM-DD'),
     'items',jsonb_build_array(
       jsonb_build_object('id','DEMO-LINE-003','description','Restoration review','tooth','36','qty',1,'unitPrice',1800)
     ),
     'lines',jsonb_build_array(
       jsonb_build_object('id','DEMO-LINE-003','description','Restoration review','tooth','36','qty',1,'quantity',1,'unitPrice',1800,'unit_price',1800)
     ),
     'notes','Synthetic demonstration invoice.'
   ),now() - interval '5 days'),
  ('DEMO-INVOICE-003','DEMO-2026-003','demo-youssef-kamel',950,'Issued','EGP',current_date + 10,
   jsonb_build_object(
     'patientName','Youssef Kamel','clinician','Dr. Ahmed Hassan','discount',0,'currency','EGP',
     'issuedAt',to_char(current_date - 3,'YYYY-MM-DD'),
     'issueDate',to_char(current_date - 3,'YYYY-MM-DD'),
     'dueAt',to_char(current_date + 10,'YYYY-MM-DD'),
     'dueDate',to_char(current_date + 10,'YYYY-MM-DD'),
     'items',jsonb_build_array(
       jsonb_build_object('id','DEMO-LINE-004','description','Periodontal maintenance visit','tooth','Full mouth','qty',1,'unitPrice',950)
     ),
     'lines',jsonb_build_array(
       jsonb_build_object('id','DEMO-LINE-004','description','Periodontal maintenance visit','tooth','Full mouth','qty',1,'quantity',1,'unitPrice',950,'unit_price',950)
     ),
     'notes','Synthetic demonstration invoice.'
   ),now() - interval '3 days')
on conflict (id) do update set
  amount = excluded.amount, status = excluded.status, currency = excluded.currency,
  due_at = excluded.due_at, data = excluded.data;

insert into public.payments (id, invoice_id, amount, method, reference, received_at, notes)
values
  ('DEMO-PAY-001','DEMO-INVOICE-001',1200,'Cash','DEMO-RECEIPT-001',now() - interval '4 days','Synthetic part-payment'),
  ('DEMO-PAY-002','DEMO-INVOICE-002',600,'Card','DEMO-RECEIPT-002',now() - interval '2 days','Synthetic part-payment')
on conflict (id) do nothing;

-- These objects are deliberately NOT uploaded into the private dental-imaging
-- bucket. The UI recognises this demo-static/ prefix and renders only bundled
-- synthetic image assets from /demo-xrays/, clearly labelled as non-diagnostic.
insert into public.patient_images (id, patient_slug, storage_path, original_name, mime_type, file_size)
values
  ('DEMO-IMG-001','demo-sarah-elmasry','demo-static/demo-bitewing-posterior.webp','DEMO – Synthetic posterior bitewing.webp','image/webp',14320),
  ('DEMO-IMG-002','demo-sarah-elmasry','demo-static/demo-bitewing-left-posterior.svg','DEMO – Synthetic left posterior crop.svg','image/svg+xml',320),
  ('DEMO-IMG-003','demo-mina-adel','demo-static/demo-bitewing-right-posterior.svg','DEMO – Synthetic right posterior crop.svg','image/svg+xml',850)
on conflict (id) do update set
  original_name = excluded.original_name,
  mime_type = excluded.mime_type,
  file_size = excluded.file_size;

commit;
