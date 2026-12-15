-- Enrich the EXISTING synthetic/demo patients already in DentCare.
--
-- SAFETY:
--   * Does not create or rename patient rows.
--   * Only touches patients explicitly marked populated=true, or unmistakable
--     legacy demo records (DEMO id/slug/email/registered_by marker).
--   * Does not overwrite any existing medical history, notes, problems,
--     treatment plans, appointments, investigation results, or uploaded images.
--   * Adds only clearly-labelled synthetic examples and a shared demo X-ray
--     asset. The image is NOT a radiograph acquired from or interpreted for
--     the patient. It must never be used for diagnosis or clinical decisions.
--   * Run only on DentCare demo/staging, after all migrations and after the
--     public/demo-xrays/demo-bitewing-posterior.webp asset is deployed.
--
-- This script is deliberately separate from migrations and the original
-- eight-patient sample seed. It enriches as many already-existing demo patients
-- as are present in this database, without adding more names.

begin;

create temporary table dentcare_demo_enrichment_roster
on commit drop
as
select
  p.slug,
  p.id,
  p.name,
  coalesce(nullif(btrim(p.clinician), ''), 'Demo clinical team') as clinician,
  row_number() over (order by p.slug)::integer as ordinal
from public.patients p
where
  p.populated is true
  or upper(p.id) like 'DEMO-%'
  or lower(p.slug) like 'demo-%'
  or lower(coalesce(p.email, '')) like '%@demo.dentcare.invalid'
  or lower(coalesce(p.registered_by, '')) like '%demo%';

do $$
declare
  total_count integer;
  demo_count integer;
  protected_count integer;
begin
  select count(*) into total_count from public.patients;
  select count(*) into demo_count from dentcare_demo_enrichment_roster;
  select count(*) into protected_count
    from public.patients p
   where not (
     p.populated is true
     or upper(p.id) like 'DEMO-%'
     or lower(p.slug) like 'demo-%'
     or lower(coalesce(p.email, '')) like '%@demo.dentcare.invalid'
     or lower(coalesce(p.registered_by, '')) like '%demo%'
   );

  -- Only run the requested bulk demo load when all 27 existing records are
  -- explicitly synthetic. This also protects a mixed real/demo patient roster.
  if total_count <> 27 or demo_count <> 27 or protected_count <> 0 then
    raise exception
      'Expected exactly 27 existing demo patients, all explicitly marked synthetic. Found total=%, demo=%, protected=%. No patient data was changed.',
      total_count, demo_count, protected_count;
  end if;

  raise notice
    'Enriching all % existing demo patients. No patient rows will be created. Protected non-demo rows: %.',
    demo_count, protected_count;
end;
$$;

-- Mark recognizable legacy sample rows so the patient register and profile
-- show the application's SYNTHETIC DEMONSTRATION RECORD warning.
update public.patients p
   set populated = true
  from dentcare_demo_enrichment_roster r
 where p.slug = r.slug
   and p.populated is distinct from true;

-- 1. Medical history placeholder. It is intentionally explicit that this is
-- synthetic and not patient-reported. Existing medical data is never replaced.
insert into public.patient_medical_data (
  patient_slug, allergies, medical_history, alerts, updated_at
)
select
  r.slug,
  '[]'::jsonb,
  'SYNTHETIC DEMONSTRATION PROFILE — no patient-reported medical history is supplied by this sample. Replace this placeholder with a clinician-verified history before any care.',
  'DEMO DATA ONLY — allergies, medicines and medical conditions have not been verified. Confirm directly with the patient before treatment.',
  now()
from dentcare_demo_enrichment_roster r
on conflict (patient_slug) do nothing;

-- 2. Fictional intake vitals. The recorded_by label makes it explicit that
-- these are training examples, not measurements taken from the patient.
insert into public.patient_vitals (
  id, patient_slug, recorded_at, systolic, diastolic, pulse,
  temperature_c, spo2, weight_kg, recorded_by
)
select
  'DEMO-BULK-VITAL-' || substr(md5(r.slug), 1, 12),
  r.slug,
  now() - make_interval(days => 3 + r.ordinal),
  case (r.ordinal % 6)
    when 0 then 116 when 1 then 120 when 2 then 124
    when 3 then 128 when 4 then 118 else 122 end,
  case (r.ordinal % 6)
    when 0 then 74 when 1 then 78 when 2 then 80
    when 3 then 82 when 4 then 76 else 78 end,
  case (r.ordinal % 6)
    when 0 then 68 when 1 then 72 when 2 then 76
    when 3 then 80 when 4 then 70 else 74 end,
  case (r.ordinal % 6)
    when 0 then 36.5 when 1 then 36.7 when 2 then 36.8
    when 3 then 36.6 when 4 then 36.9 else 36.4 end,
  case (r.ordinal % 6)
    when 0 then 99 when 1 then 98 when 2 then 99
    when 3 then 97 when 4 then 98 else 99 end,
  case (r.ordinal % 6)
    when 0 then 58.0 when 1 then 64.5 when 2 then 71.0
    when 3 then 76.5 when 4 then 83.0 else 68.0 end,
  'SYNTHETIC DEMO DATA — fictional training measurements, not measured from this patient.'
from dentcare_demo_enrichment_roster r
on conflict (id) do nothing;

-- 3. Two sample clinical-note timeline entries for each existing demo patient.
-- They are training/UI examples, not real consultation notes.
insert into public.clinical_notes (
  id, patient_slug, date, clinician, title, tag, tone,
  findings, plan, created_at
)
select
  'DEMO-BULK-NOTE-A-' || substr(md5(r.slug), 1, 12),
  r.slug,
  to_char(current_date - (35 + r.ordinal), 'DD Mon YYYY'),
  r.clinician,
  'SYNTHETIC DEMO — initial examination workflow',
  'Examination',
  'blue',
  E'SYNTHETIC DEMONSTRATION NOTE — not a real patient encounter.\n\nSubjective:\nExample consultation narrative for demonstrating the patient timeline. No symptoms have been verified or attributed to this patient.\n\nObjective:\nExample examination record only. No clinical examination was performed.\n\nAssessment:\nDemonstration placeholder. A treating clinician must enter the actual findings.',
  'DEMO ONLY — replace with the treating clinician''s verified plan. This sample is not a treatment recommendation.',
  now() - make_interval(days => 35 + r.ordinal)
from dentcare_demo_enrichment_roster r
on conflict (id) do nothing;

insert into public.clinical_notes (
  id, patient_slug, date, clinician, title, tag, tone,
  findings, plan, created_at
)
select
  'DEMO-BULK-NOTE-B-' || substr(md5(r.slug), 1, 12),
  r.slug,
  to_char(current_date - (8 + r.ordinal), 'DD Mon YYYY'),
  r.clinician,
  'SYNTHETIC DEMO — follow-up workflow',
  'Follow-up',
  'amber',
  E'SYNTHETIC DEMONSTRATION NOTE — not a real patient encounter.\n\nSubjective:\nExample follow-up timeline entry. No patient-reported change or symptom is being asserted.\n\nObjective:\nFollow-up workflow placeholder; no examination has been performed.\n\nAssessment:\nClinical status has not been assessed. Enter only findings confirmed by the treating team.',
  'DEMO ONLY — record the actual follow-up decision after clinical review.',
  now() - make_interval(days => 8 + r.ordinal)
from dentcare_demo_enrichment_roster r
on conflict (id) do nothing;

-- 4. An unassigned problem-list placeholder where a demo patient has no problem
-- entries. It is not a diagnosis and explicitly asks for clinical review.
insert into public.patient_problems (
  id, patient_slug, number, title, status, onset_date
)
select
  'DEMO-BULK-PROB-' || substr(md5(r.slug), 1, 12),
  r.slug,
  coalesce((select max(existing.number) + 1
              from public.patient_problems existing
             where existing.patient_slug = r.slug), 1),
  'DEMO ONLY — baseline assessment pending clinician review (not a diagnosis)',
  'active',
  to_char(current_date - (7 + r.ordinal), 'YYYY-MM-DD')
from dentcare_demo_enrichment_roster r
where not exists (
  select 1 from public.patient_problems existing
   where existing.patient_slug = r.slug
)
on conflict do nothing;

-- Add one illustrative coded diagnosis where none exists. It remains under review,
-- and the findings/rationale state that it is a synthetic training entry.
insert into public.patient_diagnoses (
  id, patient_slug, icd_code, label, tooth, status, identified_on,
  findings, rationale, clinician, problem_id
)
select
  'DEMO-BULK-DX-' || substr(md5(r.slug), 1, 12),
  r.slug,
  case (r.ordinal % 3)
    when 0 then 'K02.1'
    when 1 then 'K05.10'
    else 'K03.6'
  end,
  case (r.ordinal % 3)
    when 0 then 'Dental caries — synthetic example'
    when 1 then 'Plaque-induced gingivitis — synthetic example'
    else 'Dental calculus — synthetic example'
  end,
  case (r.ordinal % 3)
    when 0 then '16' when 1 then '26' else '36'
  end,
  'under review',
  current_date - (10 + r.ordinal),
  'SYNTHETIC DEMONSTRATION ONLY — an example code and label used to populate the diagnosis list. No examination or diagnostic interpretation was performed.',
  'Training-data placeholder only. A clinician must replace or remove it after a real assessment.',
  r.clinician,
  (
    select problem.id from public.patient_problems problem
     where problem.patient_slug = r.slug
       and problem.id = 'DEMO-BULK-PROB-' || substr(md5(r.slug), 1, 12)
     limit 1
  )
from dentcare_demo_enrichment_roster r
where not exists (
  select 1 from public.patient_diagnoses existing
   where existing.patient_slug = r.slug
)
on conflict (id) do nothing;

-- 5. One completed historical appointment per demo patient, so the visit
-- timeline is populated. Completed visits do not reserve future room/doctor slots.
insert into public.appointments (
  id, patient_slug, patient_name, clinician, date, time, duration,
  reason, status, location, notes, source, created_at
)
select
  'DEMO-BULK-APPT-' || substr(md5(r.slug), 1, 12),
  r.slug,
  r.name,
  r.clinician,
  current_date - (21 + (r.ordinal * 3)),
  time '09:00' + (((r.ordinal - 1) % 8) * interval '45 minutes'),
  30,
  'Demonstration examination visit',
  'Completed',
  null,
  'SYNTHETIC DEMO DATA — historical timeline example only; this appointment did not take place.',
  'staff',
  now() - make_interval(days => 21 + (r.ordinal * 3))
from dentcare_demo_enrichment_roster r
on conflict (id) do nothing;

-- Add an example missed visit for every fifth demo patient. The date is today
-- and the generated slot is in the morning, so the receptionist's No-show
-- section has examples to display. No-show does not reserve a room or clinician.
insert into public.appointments (
  id, patient_slug, patient_name, clinician, date, time, duration,
  reason, status, location, notes, source, created_at
)
select
  'DEMO-BULK-NOSHOW-' || substr(md5(r.slug), 1, 12),
  r.slug,
  r.name,
  r.clinician,
  current_date,
  time '09:00' + (((r.ordinal - 1) % 8) * interval '45 minutes'),
  30,
  'Demonstration follow-up visit',
  'No-show',
  null,
  'SYNTHETIC DEMO DATA — example missed appointment only; this patient did not actually miss a visit.',
  'staff',
  now() - interval '1 hour'
from dentcare_demo_enrichment_roster r
where r.ordinal % 5 = 0
on conflict (id) do nothing;

-- 6. A blank draft plan card per patient only when no plan exists. It contains
-- no invented procedure, diagnosis, fee, prescription or treatment instruction.
insert into public.treatment_plans (
  id, patient_slug, title, total, status, data, created_at, updated_at
)
select
  'DEMO-BULK-PLAN-' || substr(md5(r.slug), 1, 12),
  r.slug,
  'DEMO ONLY — treatment discussion placeholder',
  0,
  'Draft',
  jsonb_build_object(
    'demo', true,
    'notice', 'Synthetic demonstration placeholder. No procedure, diagnosis or fee has been recommended.',
    'procedures', jsonb_build_array(),
    'notes', 'Replace only after a real clinician assessment and patient discussion.',
    'currency', 'EGP'
  ),
  now(),
  now()
from dentcare_demo_enrichment_roster r
where not exists (
  select 1 from public.treatment_plans existing
   where existing.patient_slug = r.slug
)
on conflict (id) do nothing;

-- 7. Populate an example odontogram for demo records that do not already
-- have a chart. All findings are synthetic training examples and the patient
-- page carries the SYNTHETIC DEMONSTRATION RECORD banner.
insert into public.dental_charts (patient_slug, chart_data, updated_at)
select
  r.slug,
  jsonb_build_object(
    'version', '2.22',
    'globals', jsonb_build_object(
      'wisdomVisible', true,
      'showBase', true,
      'occlusalVisible', false,
      'showHealthyPulp', true,
      'edentulous', false
    ),
    'teeth',
    case (r.ordinal % 3)
      when 0 then jsonb_build_object(
        '16', jsonb_build_object(
          'caries', jsonb_build_array('occlusal'),
          'cariesSeverity', jsonb_build_object('occlusal', 2),
          'radiographicDepth', jsonb_build_object('occlusal', 'E1'),
          'note', 'SYNTHETIC DEMO ONLY — illustrative occlusal surface marker; not a real finding.'
        ),
        '26', jsonb_build_object(
          'fillingMaterial', 'composite',
          'fillingSurfaces', jsonb_build_array('occlusal'),
          'fillingSurfaceMaterials', jsonb_build_object('occlusal', 'composite'),
          'note', 'SYNTHETIC DEMO ONLY — illustrative composite restoration; not a real finding.'
        )
      )
      when 1 then jsonb_build_object(
        '36', jsonb_build_object(
          'fillingMaterial', 'composite',
          'fillingSurfaces', jsonb_build_array('occlusal', 'distal'),
          'fillingSurfaceMaterials', jsonb_build_object('occlusal', 'composite', 'distal', 'composite'),
          'note', 'SYNTHETIC DEMO ONLY — illustrative two-surface restoration; not a real finding.'
        ),
        '46', jsonb_build_object(
          'calculus', true,
          'note', 'SYNTHETIC DEMO ONLY — illustrative calculus marker; not a real finding.'
        )
      )
      else jsonb_build_object(
        '14', jsonb_build_object(
          'caries', jsonb_build_array('mesial'),
          'cariesSeverity', jsonb_build_object('mesial', 3),
          'radiographicDepth', jsonb_build_object('mesial', 'E2'),
          'note', 'SYNTHETIC DEMO ONLY — illustrative proximal surface marker; not a real finding.'
        ),
        '24', jsonb_build_object(
          'fissureSealing', true,
          'note', 'SYNTHETIC DEMO ONLY — illustrative fissure-sealant marker; not a real finding.'
        )
      )
    end
  ),
  now()
from dentcare_demo_enrichment_roster r
where not exists (
  select 1 from public.dental_charts existing
   where existing.patient_slug = r.slug
)
on conflict (patient_slug) do nothing;

-- 8. Two synthetic radiology assets per demo patient: a posterior bitewing and
-- a four-view bitewing/periapical/panoramic demonstration sheet. Both binaries
-- are shared UI examples, NOT patient-specific images or diagnostic evidence.
insert into public.patient_images (
  id, patient_slug, storage_path, original_name, mime_type, file_size
)
select
  'DEMO-BULK-IMG-BW-' || substr(md5(r.slug), 1, 12),
  r.slug,
  'demo-static/' || r.slug || '/demo-bitewing-posterior.webp',
  'SYNTHETIC DEMO ONLY — shared posterior bitewing UI sample (not this patient''s X-ray).webp',
  'image/webp',
  14320
from dentcare_demo_enrichment_roster r
on conflict do nothing;

insert into public.patient_images (
  id, patient_slug, storage_path, original_name, mime_type, file_size
)
select
  'DEMO-BULK-IMG-4V-' || substr(md5(r.slug), 1, 12),
  r.slug,
  'demo-static/' || r.slug || '/demo-radiology-study.webp',
  'SYNTHETIC DEMO ONLY — shared four-view radiology study (not this patient''s X-ray).webp',
  'image/webp',
  7380
from dentcare_demo_enrichment_roster r
on conflict do nothing;

-- 9. Record the two generic synthetic imaging examples in Investigations.
insert into public.patient_investigations (
  id, patient_slug, kind, name, site, reason, urgency, status,
  result, resulted_at, resulted_by, requested_by, created_at
)
select
  'DEMO-BULK-INV-BW-' || substr(md5(r.slug), 1, 12),
  r.slug,
  'radiograph',
  'SYNTHETIC DEMONSTRATION — posterior bitewing example',
  'Posterior teeth · generic example',
  'Populate the imaging workflow for a demo patient record.',
  'routine',
  'completed',
  'Shared synthetic UI sample only. This image was not acquired from this patient, has not been interpreted, and is not for diagnosis.',
  now() - make_interval(days => 5 + r.ordinal),
  'DentCare demo dataset',
  'DentCare demo dataset',
  now() - make_interval(days => 5 + r.ordinal)
from dentcare_demo_enrichment_roster r
on conflict (id) do nothing;

insert into public.patient_investigations (
  id, patient_slug, kind, name, site, reason, urgency, status,
  result, resulted_at, resulted_by, requested_by, created_at
)
select
  'DEMO-BULK-INV-4V-' || substr(md5(r.slug), 1, 12),
  r.slug,
  'radiograph',
  'SYNTHETIC DEMONSTRATION — four-view radiology study example',
  'Generic four-view example',
  'Populate the imaging workflow with a multi-view sample.',
  'routine',
  'completed',
  'Shared four-view synthetic UI sample only. It was not acquired from this patient, has not been interpreted, and is not for diagnosis.',
  now() - make_interval(days => 4 + r.ordinal),
  'DentCare demo dataset',
  'DentCare demo dataset',
  now() - make_interval(days => 4 + r.ordinal)
from dentcare_demo_enrichment_roster r
on conflict (id) do nothing;

do $$
declare
  demo_count integer;
  history_count integer;
  note_count integer;
  image_count integer;
  investigation_count integer;
  plan_count integer;
  appointment_count integer;
  chart_count integer;
  vital_count integer;
  diagnosis_count integer;
begin
  select count(*) into demo_count from dentcare_demo_enrichment_roster;
  select count(*) into history_count
    from public.patient_medical_data m
    join dentcare_demo_enrichment_roster r on r.slug = m.patient_slug;
  select count(*) into note_count
    from public.clinical_notes n
    join dentcare_demo_enrichment_roster r on r.slug = n.patient_slug
   where n.id like 'DEMO-BULK-NOTE-%';
  select count(*) into image_count
    from public.patient_images i
    join dentcare_demo_enrichment_roster r on r.slug = i.patient_slug
   where i.storage_path like 'demo-static/%';
  select count(*) into investigation_count
    from public.patient_investigations i
    join dentcare_demo_enrichment_roster r on r.slug = i.patient_slug
   where i.id like 'DEMO-BULK-INV-%';
  select count(*) into plan_count
    from public.treatment_plans t
    join dentcare_demo_enrichment_roster r on r.slug = t.patient_slug
   where t.id like 'DEMO-BULK-PLAN-%';
  select count(*) into appointment_count
    from public.appointments a
    join dentcare_demo_enrichment_roster r on r.slug = a.patient_slug
   where a.id like 'DEMO-BULK-%';
  select count(*) into chart_count
    from public.dental_charts d
    join dentcare_demo_enrichment_roster r on r.slug = d.patient_slug;
  select count(*) into vital_count
    from public.patient_vitals v
    join dentcare_demo_enrichment_roster r on r.slug = v.patient_slug
   where v.id like 'DEMO-BULK-VITAL-%';
  select count(*) into diagnosis_count
    from public.patient_diagnoses d
    join dentcare_demo_enrichment_roster r on r.slug = d.patient_slug
   where d.id like 'DEMO-BULK-DX-%';

  raise notice 'Existing demo patients targeted: %', demo_count;
  raise notice 'Patients with medical record rows: %', history_count;
  raise notice 'Synthetic timeline notes: %', note_count;
  raise notice 'Synthetic imaging gallery rows: %', image_count;
  raise notice 'Synthetic imaging investigation rows: %', investigation_count;
  raise notice 'Synthetic draft treatment-plan rows: %', plan_count;
  raise notice 'Synthetic historical/missed appointment rows: %', appointment_count;
  raise notice 'Patients with a dental chart: %', chart_count;
  raise notice 'Synthetic vital-sign rows: %', vital_count;
  raise notice 'Synthetic diagnosis examples: %', diagnosis_count;
end;
$$;

commit;
