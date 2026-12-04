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
(the latest is `20261204101835_link_patient_accounts_only_when_email_confirmed`), and the
Edge Function in `supabase/functions/manage-staff` is deployed with JWT
verification enabled. Client roles hold only select/insert/update/delete on
public tables (no TRUNCATE, TRIGGER or REFERENCES).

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
