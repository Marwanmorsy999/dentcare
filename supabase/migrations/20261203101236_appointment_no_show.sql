-- Allow reception to mark a missed visit as a no-show (used by Appointments and Reports).
-- A No-show does not block the clinician's time slot: the overlap exclusion constraint
-- only applies to Scheduled and Confirmed appointments.
alter table public.appointments
  drop constraint if exists appointments_status_check;
alter table public.appointments
  add constraint appointments_status_check
  check (status in ('Requested','Scheduled','Confirmed','Completed','Cancelled','Declined','No-show'));
