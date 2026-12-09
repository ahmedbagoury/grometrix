# GROMETRIX

Audit and consulting platform. Phase 1 covers the consultant workspace and the client portal:
clients, businesses, versioned audits, a structured finding library, scored assessments,
action plans, documents, comments and PDF/Excel reports.

Increment 2 adds the consultant-maintained competitor set (website, social profiles, per-competitor
analysis and a comparison against the client's own business), audience suggestions on the profile,
and document text extraction, so an uploaded profile or report becomes citable evidence.

- Frontend: React 19, TypeScript, Vite, Tailwind. Hash routing, so it works on GitHub Pages.
- Backend: Supabase (Postgres, Auth, Storage, Edge Functions) with Row Level Security on every table.
- Reports: generated in the browser (jsPDF and ExcelJS), no server round trip.

## Two modes

| Mode | When | What it does |
| --- | --- | --- |
| Demo | `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are empty | Runs entirely in the browser on seeded, clearly fictional data. Every screen is labelled demo. This is not authentication. |
| Supabase | Both values set | Real accounts, real data, RLS enforced in the database. |

## Run it locally

```bash
npm install
cp .env.example .env.local   # fill in the Supabase values, or leave empty for demo mode
npm run dev
```

`npm test` runs the scoring, validation and end-to-end workflow suites (24 tests).
`npm run build` produces `dist/`.

## Database

`supabase/migrations` holds the schema, the RLS policies, the scoring/aggregate functions and
the private storage bucket. Apply them in order in the SQL editor, or with `supabase db push`.
See `docs/SETUP.md`.

## Docs

- `docs/SCORING.md` - how the three indicators are computed, and why missing data never counts as a fail.
- `docs/ACCEPTANCE.md` - the Phase 1 acceptance walkthrough.
- `docs/SETUP.md` - Supabase project, keys, migrations, edge function, GitHub Pages.
- `docs/PHASE2.md` - what Phase 1 deliberately leaves out, and what each Phase 2 item needs.
- `docs/INCREMENT2.md` - the competitor set, audience help and document text: what is built, and what waits for the analysis key.
