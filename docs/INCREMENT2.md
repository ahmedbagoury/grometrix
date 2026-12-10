# Increment 2: competitors, audience help, document text

Three changes on the Phase 1 app. Same design system, same security model, no new paid service.

## 1. Competitors belong to the consultant

The client no longer sees a competitors field on their business profile. Instead:

- `public.competitors` holds one record per competitor: name, website, social profiles
  (Instagram, Facebook, LinkedIn, X, TikTok, other), relationship (direct, indirect, adjacent),
  a note, a confidence flag (verified or approximate), and an `analysis` object.
- `businesses.competitor_count_estimate` holds the consultant's estimate of how many competitors
  exist in the market. Coverage is the gap between that estimate and the records, so the dashboard
  shows what is still unknown instead of implying a complete map.
- The analysis object has six fixed fields: positioning, audience, pricing, strengths, weaknesses,
  channels, plus `source` (`manual` or `ai`) and `updatedAt`. The shape does not change when the
  model fills it: `POST { mode: 'competitors', business, competitors, documents }` to the analysis
  function returns `{ analyses: [{ id, analysis }] }`, the app validates the ids and fields, and
  nothing is stored until the consultant saves it.
- The client reads the set, the per-competitor analysis and the comparison table read-only, at
  `/workspace/competitors`. RLS: `competitors_select` uses `can_access_business`, every write policy
  requires `is_admin`.
- The comparison (`src/domain/competitors.ts`) puts the client's own profile against each
  competitor record, row by row, and lists gaps: a dimension competitors have recorded that the
  client's profile does not, competitors with no analysis yet, and partial analyses. It never
  asserts a market fact the records do not contain.

## 2. Target audience stays the client's words, with help

`src/domain/audience.ts` proposes segments from the profile fields already filled in (business
model, type, industry, products, stage, location), each with the reason it was proposed, and a
five-point checklist (who, where, why, how often, how big) that shows what the current text does
not say. Suggestions are added as their own line and remain editable. No model is involved, so
this works with no key and cannot invent a segment the profile does not support.

## 3. Uploaded documents carry their text

Extraction runs in the browser at upload time (`src/domain/extract.ts`) and the result is stored
with the document:

| Format | How | Result |
| --- | --- | --- |
| PDF | pdf.js text layer, page by page (first 60 pages) | text, or "no text layer" for a scan |
| DOCX | mammoth | body text |
| XLSX | ExcelJS, sheet by sheet | cell text |
| CSV, TXT, MD, JSON, HTML | read as text, markup stripped | text |
| Images, legacy .doc/.xls | none | stored with the reason recorded |

- `uploaded_documents.extracted_text`, `extraction_status` (`none`, `extracted`, `empty`,
  `unsupported`, `failed`) and `extraction_note` hold the result.
- Clients can upload too: the existing policies already allowed it (`documents_insert` and the
  storage insert policy use `can_access_business` / `can_access_client`), and the client documents
  page now shows the extraction status and lets them read the text.
- The Finding Editor gains "Quote from a document": searchable paragraphs from the extracted text,
  one click inserts the excerpt into the evidence and names the file as the evidence reference.
- The analysis context sends each document's excerpt, never the file, and the function prompt says
  not to invent what the excerpt does not contain.

## What still needs the analysis key

The competitor analysis button and the findings analysis both call the `analyze-audit` function.
That function is not deployed with a key, so it answers 501 and the app falls back to the manual
fields. Nothing in this increment depends on it: every field can be filled by hand, and the
proposal path is wired, validated and dormant.

## Verification

- `npx vitest run`: 43 tests, including coverage, comparison gaps, audience rules, text
  normalisation, consultant-only competitor writes and client read visibility.
- Live checks: migration applied to the Supabase project, competitor added and analysed as the
  consultant, read back as the client, a real PDF and DOCX uploaded through the client page with
  the extracted text shown, and a finding quoted from that text.

## Deploy pipeline

`.github/workflows/deploy.yml` now runs on `workflow_run` of `sync-source` (plus manual
`workflow_dispatch`), checking out the commit that sync produced. Before this, `deploy-pages`
also fired on `push`, so it could build the tree from before `sync-source` finished unpacking
an uploaded archive, and the live site kept serving the previous bundle. The archive route
cannot change files under `.github/workflows/` (GitHub blocks a `GITHUB_TOKEN` push that edits
a workflow file), so workflow changes go in through the GitHub file editor.

### Finding editor fix

`FindingEditor` is mounted permanently by the audit page, so its `useState` snapshot of the
initial finding was taken once, when nothing was selected. Opening Edit on a finding showed a
blank form and saving from it would have wiped the finding's text. The editor now re-syncs its
values whenever it opens or the selected finding changes, and `src/tests/finding-editor.test.tsx`
covers the mount-then-open sequence, saving the loaded values, a new finding starting empty, and
switching between findings.

The checkout is the branch tip rather than the commit that triggered the run, because for a
`workflow_run` that commit is the archive upload: the tree from before `sync-source` unpacked it.
Building it published the previous bundle, which is how the first attempt at this fix shipped
nothing.
