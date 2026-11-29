# DentCare — Dental Practice Management (educational demo)

A multi-role dental care dashboard built with React 19, TypeScript, Vite and a
token-driven CSS design system. Every record, image and appointment in the app
is fictional; the project exists to demonstrate role-based clinical,
reception, administration and patient-portal workflows.

## Tech stack

- React 19 + TypeScript + React Router (browser router)
- Vite 8, Tailwind CSS v4 utilities + custom CSS design system (`src/index.css`, public pages in `src/styles/site.css`)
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

## Design system

- Palette: deep teal ink (`--navy`), teal accent (`--blue`), warm ivory/stone neutrals and one champagne detail (`--gold`). All tokens sit at the top of `src/index.css`; dark mode re-maps the same tokens.
- Type: Newsreader (serif, headlines and wordmark) + Inter (interface), both self-hosted via @fontsource.
- Logo: `src/components/BrandLogo.tsx` (`BrandMark`, `BrandLockup`); same artwork in `public/favicon.svg`.
- Public pages (landing, services, Fohoos): `src/styles/site.css`. Scroll-reveal motion respects `prefers-reduced-motion`.
- No gradients, glass blur, sparkle icons or italic accent words.

## Notes

- `scripts/scope-odontogram-css.mjs` re-scopes the odontogram library
  stylesheet after a dependency bump (`npm run scope:odontogram`).
- `scripts/fix-mojibake.py` is the encoding-fixture repair script kept for
  reference; `scripts/fix-nested-buttons.py` documents the link/button
  refactor; `scripts/make-sheets.py` was used for screenshot-based visual QA.

## Configuration

- `VITE_WHATSAPP_NUMBER` (optional, see `.env.example`): shows the WhatsApp button on the public site. Leave unset to hide it.
- Social preview: `public/og-image.png` and the meta tags in `index.html` point at `https://dentcare-snowy.vercel.app`; update the domain there if you add a custom one.
