# DentCare — Dental Practice Management

A multi-role dental practice management workspace built with React 19,
TypeScript, Vite and Supabase. The UI supports administration, reception,
clinical workflows and a patient portal. All data lives in Supabase (Postgres
with Row Level Security). There is no demo or offline mode: without its two
Supabase settings the app shows a "not connected" screen and nothing else.

## Tech stack

- React 19, TypeScript, React Router and Vite
- Supabase Auth, PostgreSQL, Row Level Security, Storage and Edge Functions
- react-advanced-odontogram for interactive dental charting
- Vitest + Testing Library
- Self-hosted fonts and a token-driven CSS design system

## Local development

```bash
npm install
npm run dev
npm run typecheck
npm run test
npm run build
npm run preview
```

The development server defaults to port 8443. Configure `PORT` or
`FIGMA_DEV_SERVER_HOST` to change the local listener.

## Supabase configuration

Copy `.env.example` to `.env.local` and set the project URL and public
publishable/anon key:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_PUBLISHABLE_OR_ANON_KEY
```

Only a public publishable/anon key belongs in a browser build. **Never use a
service-role or secret key in a `VITE_*` variable, commit it, or paste it into
chat.** The staff-management Edge Function uses Supabase's server-managed
secret-key environment variables.

The versioned migrations in `supabase/migrations` are the only canonical
schema. Do not run an older copy of `supabase/schema.sql` from Git history.
For a new project, run:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase functions deploy manage-staff
```

Every file in `supabase/migrations` is applied to the configured DentCare project
(the latest account-provisioning migration is
`20261215100000_patient_portal_self_provisioning`), and the Edge Function in
`supabase/functions/manage-staff` is deployed with JWT verification enabled.
Client roles hold only the required table privileges on public tables (no
TRUNCATE, TRIGGER or REFERENCES).


## Patient sign-up and Google OAuth

Public registration creates patient accounts only. The database trigger creates
a `user_profiles` row with the `patient` role. On the first verified sign-in,
`ensure_patient_portal_record()` links an existing non-demo patient record by
verified email or creates a minimal self-owned patient profile. Staff roles
remain invitation-only through the administrator's Manage Users workflow.

To enable Google sign-in on a hosted project:

1. Create a Google OAuth Web application in Google Cloud. Add the deployed app
   origin (and `http://localhost:8443` for local development) under Authorized
   JavaScript origins.
2. Add the Supabase project's Auth callback URL
   (`https://<project-ref>.supabase.co/auth/v1/callback`) under Authorized
   redirect URIs in Google Cloud.
3. In Supabase Dashboard → Authentication → Sign In / Providers → Google,
   enable Google and enter the Web Client ID and Client Secret.
4. In Supabase Dashboard → Authentication → URL Configuration, add the deployed
   app's `/auth/callback` URL to the Redirect URLs allow list. Local callback
   URLs are listed in `supabase/config.toml`.
5. Keep the Google Client Secret in Supabase only. It must never be placed in
   `VITE_*` variables or committed to the repository.

DentCare uses an authorization-code + PKCE callback and stores the resulting
Supabase session according to the user's "Keep me signed in" choice. New Google
accounts receive the same patient-only role as email/password registrations.

## Auth caching and rate limits

Session reads are cache-first: a valid session is read from memory/browser
storage and does not call `/auth/v1/user` on every page or data refresh.
Server-side identity verification happens during explicit sign-in, and token
refresh is attempted only near expiry. Concurrent refreshes are shared.
Repeated password-reset clicks are blocked while a request is pending or has
already succeeded, and HTTP 429 responses are shown with a wait message instead
of being retried in a loop.

This removes unnecessary Auth traffic from the application, but Supabase still
enforces project and IP limits. The built-in email sender is limited to 2 emails
per hour; production signup confirmation and password reset should use custom
SMTP or a Send Email hook. The default combined sign-up/sign-in bucket is 30
requests per 5 minutes per IP and can be changed in Supabase Auth rate-limit
settings. See the
[Supabase Auth rate-limits guide](https://supabase.com/docs/guides/auth/rate-limits).

## Real email confirmation

Email/password registration uses Supabase Auth's one-time `token_hash` confirmation
flow. The app sends the recipient to `/auth/confirm`, redeems the token with
Supabase, and creates the patient portal record only after Auth reports a
confirmed email. New profiles remain `pending` until the Auth
`email_confirmed_at` trigger activates them. Google OAuth accounts are
activated only when Supabase marks the provider email as confirmed.

For local Supabase, `supabase/config.toml` enables
`[auth.email].enable_confirmations` and loads
`supabase/templates/confirmation.html`. Run `supabase start` and inspect
the confirmation message in the local mail catcher.

For the hosted DentCare project, verify these settings in Supabase Dashboard:

1. Authentication → Sign In / Providers → Email: keep **Confirm email** enabled.
   Do not disable it to work around sending limits.
2. Authentication → URL Configuration: set the Site URL to the deployed
   DentCare origin and add `https://YOUR-DENTCARE-HOST/auth/confirm` and
   `https://YOUR-DENTCARE-HOST/auth/callback` to Redirect URLs.
3. Authentication → Email Templates → Confirm signup: paste the contents of
   `supabase/templates/confirmation.html`.
4. Authentication → SMTP Settings: configure custom SMTP with a verified sender.
   Supabase's built-in sender is for development only: it only delivers to
   authorized team addresses, has a low shared hourly limit, and has no delivery
   SLA. A successful Auth API response does not prove a message reached an
   arbitrary inbox.
5. Test with a new email address that is not a project team member. Confirm
   delivery, one-time token redemption, the pending-to-active profile transition,
   and successful patient portal sign-in.

The project currently cannot apply hosted Auth/SMTP settings automatically
because its DentCare Supabase project is not available in the connected Supabase
account. The code and local template are committed; do not regard hosted email
delivery as verified until the above project-level settings and a real inbox
test pass.

## Enrich patients that already exist in the demo register

The original `supabase/seed_demo_clinic.sql` creates a small starter cohort. To
fill the **existing demo patients already in the database** instead of adding
more patient names, run `supabase/enrich_existing_demo_patients.sql` in the
DentCare demo/staging Supabase SQL Editor after migrations and after deploying
the bundled X-ray assets.

The enrichment script targets only rows marked `populated = true`, plus
unmistakable legacy demo IDs/slugs/emails/registration labels. It first prints
the number of demo patients it will enrich and the number of ordinary patient
rows it will protect. It never creates patient rows, renames patients, or
overwrites existing notes, history, diagnoses, charts, images, plans or
appointments.

For each eligible existing demo patient it adds missing synthetic medical
history, a dental chart example, demo-only vital signs and a diagnosis example
marked **under review**, two SOAP-style timeline notes, a completed historic
appointment, a sample missed appointment for every fifth patient, a blank
draft treatment-plan placeholder, two shared synthetic imaging assets, and
matching imaging-investigation entries. The imaging assets are generic visual
examples shared across demo records; they are not the patient's own X-rays and
must never be used for diagnosis. The patient profile/register visibly marks
the entire cohort as synthetic demonstration records.

This script is idempotent: stable demo IDs and conflict handling prevent a
second run from duplicating its own notes, visits, plans, charts or images.
Rows outside the demo markers are left untouched. It deliberately does not
invent prescriptions, real diagnoses or patient-reported medical histories.

## Synthetic demonstration clinic

For a demo/staging Supabase project only, run
`supabase/seed_demo_clinic.sql` in the SQL Editor after applying migrations.
It adds fictional patients, appointment activity, clinical-note examples,
diagnoses, vital signs, referrals, investigations, prescriptions, treatment
plans, invoices, payments, and demo imaging metadata. It never creates Auth
users and does not overwrite existing practice settings.

Every seeded patient is marked `populated = true` and shown in the UI as
synthetic demo data. Bundled radiographs are computer-generated demonstration
images, not patient X-rays and not for diagnosis. The seed is intentionally
kept outside the migrations folder so it is not applied automatically to a
live clinical database.

## First administrator bootstrap

Public self-registration can create **patient** accounts only. It cannot assign
staff roles or administrator access. To initialize the practice owner:

1. Set the two public Supabase environment variables above in the local app and
   deployment provider.
2. Register the owner's account through the application. Complete email
   confirmation if Supabase Auth requests it.
3. Open `supabase/bootstrap_admin.sql`, replace
   `REPLACE_WITH_OWNER_EMAIL` with that exact email, and run the script once
   in the Supabase SQL Editor.
4. Sign in again. The owner can now invite staff and assign roles through
   Manage Users. Do not run the bootstrap script for a second user after an
   active administrator exists.

The bootstrap SQL is intentionally a manual one-time operation. No default
administrator credentials are shipped.

## Access model

- Admin: manage user invitations, roles, security settings and audit history.
- Dentist: clinical notes, diagnoses, charts, prescriptions, treatment plans,
  imaging, appointments and billing.
- Dental hygienist: clinical records and imaging; no user or billing
  administration.
- Receptionist: patient demographics, appointments and billing; no clinical
  notes, dental charts, prescriptions or images.
- Patient: view their own linked records, imaging, published treatment plans
  and appointments; request appointments.

These rules are enforced by PostgreSQL RLS, not only by UI navigation. The
patient record is linked to an Auth account by exact email matching when one
exists. Clinical notes, medical history and dental charts are stored separately
from reception-facing demographics. Imaging files are stored in a private
bucket and served through short-lived signed URLs.

## Billing integrity

Invoices and payments are written only through three database functions:
`create_invoice`, `record_invoice_payment` and `void_invoice`. Postgres assigns
invoice numbers (`DC-YYYY-NNNNN`), recomputes totals, locks the invoice row while
a payment is recorded so concurrent payments cannot overpay it, and refuses to
void an invoice that has payments (refund or reverse them first). Only
administrators can void. Browser clients have no direct invoice or payment
mutation grants, and nothing billing-related is stored in the browser.

Reports (collected, invoiced, outstanding, overdue, by clinician, payment
method and treatment, utilization against opening hours) are computed from the
same invoices, payments and appointments.

## CI

GitHub Actions runs `npm ci`, `npm run typecheck`, `npm run test` and `npm run build` for pushes to
`main`, `redesign-clean-professional` and `backend-hardening`, plus pull requests
targeting `main` and `redesign-clean-professional`. Supabase migration invariants are maintained under
`supabase/tests`.

## Notes

- `scripts/scope-odontogram-css.mjs` scopes the odontogram vendor stylesheet.
- Update the public-domain metadata and deployment URL in `index.html` when
  connecting a custom domain.
