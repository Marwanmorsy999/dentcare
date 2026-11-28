# DentCare — Dental Practice Management (educational demo)

A multi-role dental care dashboard built with React 19, TypeScript, Vite and a
token-driven CSS design system. Every record, image and appointment in the app
is fictional; the project exists to demonstrate role-based clinical,
reception, administration and patient-portal workflows.

## Tech stack

- React 19 + TypeScript + React Router (browser router)
- Vite 8, Tailwind CSS v4 utilities + custom CSS design system (`src/index.css`)
- react-advanced-odontogram for interactive dental charting
- Vitest + Testing Library (`src/components/ui.test.tsx`)
- Self-hosted fonts via @fontsource: Instrument Sans (interface) and
  Instrument Serif (display headings and big numbers). No font CDN requests.
- Optional Supabase backend through a small fetch-based client
  (`src/lib/supabase.ts`)

## Setup

```bash
npm install        # install dependencies
npm run dev        # start the dev server (http://localhost:8443 by default)
npm run build      # production build (precompiles the odontogram stylesheet)
npm run preview    # serve the production build
npm run test       # run the component tests once
```

The dev server port/host come from `PORT` / `FIGMA_DEV_SERVER_HOST`
(`vite.config.ts`), defaulting to port 8443.

## Demo accounts

The login screen has one-tap demo buttons. Any password works in local demo
mode (the fixtures use `DentCare2026`):

| Role         | Email                            | Lands on        |
| ------------ | -------------------------------- | --------------- |
| Dentist      | mohamed.tareq@practice.example   | /dashboard      |
| Receptionist | fady.morkos@practice.example     | /dashboard      |
| System admin | marwan.morsy@practice.example    | /admin/users    |
| Patient      | ahmed.ali@example.com            | /my/appointments |

You can also switch role at any time from the avatar menu in the top bar; the
shell, navigation and page data follow the active role immediately.

## Switching themes

- Use the sun/moon button in the top bar (workspace), on the login/register
  screens, or on the landing page nav.
- The choice is stored in `localStorage` under `dentcare-theme` and applied to
  `<html data-theme>` before first paint (see the inline script in
  `index.html`), so a dark-mode reload never flashes white.
- Dark mode is a token re-mapping in `src/index.css`
  (`html[data-theme="dark"]`) plus targeted overrides for the few hard-coded
  light gradients.

## Environment variables

Optional — the app runs fully offline without them, using local demo data.

Copy `.env.example` to `.env.local` and fill in:

```
VITE_SUPABASE_URL=       # e.g. https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=  # anon key for your project
```

When both values are present, auth, patients, appointments, clinical notes,
dental charts, invoices, prescriptions and admin users are read from and
written to your Supabase project (schema in `supabase/schema.sql`). When they
are missing, `isSupabaseConfigured` is false and everything falls back to
localStorage.

## What changed in this pass

- Fixed 199 double-encoded UTF-8 sequences (Â·, Â£, â€"-style mojibake) so all
  text renders as intended (·, £, —, →, ✓, …).
- Landing page: smooth, unclipped hero gradient; removed the invented pricing
  tiers, the "500+ practices" claim and the HIPAA/GDPR/ISO/SOC badges; added a
  theme toggle and honest demo-focused FAQ copy.
- Full dark theme: every screen now has proper night tokens (surfaces, text,
  status colours, avatars, event chips, glass topbar) with readable contrast.
- Responsive layout at 375 / 768 / 1024 / 1440: off-canvas sidebar with
  hamburger on ≤780px, stacking grids, horizontally scrollable tabs and
  tables, mobile-friendly top bar.
- Typography: self-hosted Instrument Sans (interface) + Instrument Serif
  (display headings and big numbers).
- Dashboard: greeting reads the live role from the shell, schedule shows
  today's three appointments (including Ahmed Ali's 09:30 slot) with full
  treatment text (no ellipsis truncation), fake "+N%" trend chips removed.
- Data consistency: Liam Turner and Isla Hughes are registered patients, so
  every appointment/request link resolves; no stale `maya-bennett` slugs.
- Auth: register page now shares the navy auth layout with login; both use
  the standard blue action button; password inputs have icon + reveal styling.
- Accessibility: valid link/button nesting, aria-expanded on the FAQ,
  labelled zoom buttons, focus-visible outlines, prefers-reduced-motion
  support, and text contrast tuned to ≥4.5:1 in both themes.

## Notes

- `scripts/scope-odontogram-css.mjs` re-scopes the odontogram library
  stylesheet after a dependency bump (`npm run scope:odontogram`).
- `scripts/fix-mojibake.py` is the encoding-fixture repair script kept for
  reference; `scripts/fix-nested-buttons.py` documents the link/button
  refactor; `scripts/make-sheets.py` was used for screenshot-based visual QA.
