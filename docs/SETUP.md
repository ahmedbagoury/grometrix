# Setup

## 1. Supabase project

Create a free project (region of your choice) and note the project ref. The frontend needs two
values from Project Settings -> API Keys:

- the project URL, `https://<ref>.supabase.co`
- the **publishable** key (`sb_publishable_...`). Older projects issue a legacy `anon` JWT instead;
  either works. The publishable key is public by design, and RLS is what protects the data.
- the secret/service role key must never reach the frontend or the repository.

## 2. Schema

Run the migrations in order in the SQL editor, or with the Supabase CLI:

```bash
supabase link --project-ref <ref>
supabase db push
```

| File | Contents |
| --- | --- |
| `0001_schema.sql` | Tables, enums, indexes, updated-at triggers |
| `0002_rls.sql` | Helper functions and RLS policies for every table |
| `0003_functions.sql` | Scoring aggregates and workspace metrics |
| `0004_storage.sql` | Private `business-documents` bucket and its policies |

The SQL editor warns that the schema creates tables without RLS. Continue without enabling RLS
there: `0002_rls.sql` enables it and installs the policies on the next step. Running the files
twice is safe.

## 3. First account

Create the consultant account in Authentication -> Users, then grant it the admin role:

```sql
insert into public.user_roles (user_id, role) values ('<auth user id>', 'admin')
on conflict do nothing;
```

Client accounts are created the same way, with a row in `public.clients` whose `user_id` points at
the auth user. Clients see only the records their `client_id` owns.

## 4. Frontend

```bash
cp .env.example .env.local
# VITE_SUPABASE_URL=https://<ref>.supabase.co
# VITE_SUPABASE_ANON_KEY=sb_publishable_...
npm install
npm run dev
```

Leave both values empty to run in demo mode.

## 5. GitHub Pages

The repository deploys `main` through `.github/workflows/deploy.yml`:

1. Settings -> Pages -> Source: **GitHub Actions**.
2. Settings -> Secrets and variables -> Actions: add `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY`.
3. Push to `main`. The site lands at `https://<user>.github.io/<repo>/`.

`VITE_BASE_PATH` defaults to `/<repo>/`. Set it to `/` for a custom domain.

## 6. Optional: analysis edge function

`supabase/functions/analyze-audit` is the only place a model key may live. Deploy it, then set the
secrets and point the app at it:

```bash
supabase functions deploy analyze-audit
supabase secrets set ANALYSIS_MODEL_URL=... ANALYSIS_MODEL_KEY=...
# then VITE_AI_FUNCTION_URL=https://<ref>.supabase.co/functions/v1/analyze-audit
```

Until it is configured it answers 501 and the app stays on manual analysis. Either way, proposed
findings are validated and nothing is stored without consultant review.
