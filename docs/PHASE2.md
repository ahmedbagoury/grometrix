# Phase 2 backlog

Phase 1 is the consultant workspace and the client portal, live on the free Supabase and
GitHub Pages tiers. This page lists what was deliberately left out of Phase 1, why, and what
each item needs before it can ship. Nothing here is a defect: every item was a scope decision,
and the Phase 1 build leaves the seam it plugs into.

## Needs a paid service or a key from you

1. **Model-backed analysis (findings and competitors).** The seam is built: `src/ai/provider.ts`
   has a `manual` provider (default, no key), a `function` provider for findings, and
   `createCompetitorAnalyst` for the competitor set, all posting to
   `supabase/functions/analyze-audit`. That function ships as a skeleton that answers 501 until
   `ANALYSIS_MODEL_URL` and `ANALYSIS_MODEL_KEY` are set as function secrets. Wiring it means
   choosing a model vendor, a key, and a spend cap. Every proposal stays review-gated: it is
   validated on both sides and nothing is stored without a consultant saving it. The competitor
   analysis shape is fixed (`positioning`, `audience`, `pricing`, `strengths`, `weaknesses`,
   `channels`, `source`, `updatedAt`), so turning the key on needs no schema or UI change.
2. **Invitation and notification email.** Accounts are created by the consultant today, and
   email confirmation is off because the first admin is your own account. Real invite mail and
   "your audit is published" notices need an SMTP provider or a transactional email service
   (Resend, Postmark, SES). Until then, share the login through the vault link.
3. **Billing and subscriptions.** No payment provider is connected, so there is no plan
   enforcement, invoice or trial. Phase 1 assumes a consultant-managed client roster.
4. **Scheduled report delivery.** PDF and Excel export run in the browser on demand. A nightly
   or weekly email of a report needs a scheduler plus the email service above.
5. **Storage headroom.** Documents live in the private `business-documents` bucket. The free
   tier is 1 GB; a paid plan is the answer before heavy document use, not a code change.

## Product scope held for Phase 2

6. **Market and Competitor scoring.** The category exists with the full criteria set, and the
   consultant-maintained competitor set now feeds it (records, coverage, per-competitor analysis),
   but its weight still ships at 0, so it informs the report without moving the score. Turning it
   on needs the other six weights rebalanced to keep the total at 100%; that is a client-facing
   methodology decision, not a switch.
7. **Benchmarking across audits.** The schema keeps every audit version, so a benchmark view
   (this client against their own history, or against the portfolio) is a read model away.
   It was held back to keep Phase 1's reporting honest with a small sample.
8. **Multi-user teams.** Roles are `admin` and `client`, one owner per client record. Multiple
   consultants, per-category reviewer roles, and several logins per client company need a
   membership table and RLS changes.
9. **Client self-service onboarding.** Clients cannot create their own business record; the
   consultant creates it. Self-service needs a guided intake plus an approval step so a
   client cannot publish to themselves.
10. **Document e-signature.** Documents are upload, view, download. Signature fields, audit
    trail and counter-signing are a separate build.
11. **Arabic and RTL.** IBM Plex Sans Arabic is already loaded and the type scale is tokenised,
    but the layout is LTR only. RTL needs direction-aware components and mirrored spacing,
    plus a translation layer.
12. **Comments on findings, not just audits.** The thread lives at audit level today.
13. **Mobile app.** The web app is responsive; a native shell was out of scope.

## Operational follow-ups that are not features

- Rotate the Supabase database password from the vault entry if it is ever shared in plain text.
- Move the GitHub Actions secrets to a separate deploy identity if the repo becomes shared.
- Add a staging project before the first paying client, so migrations never run against
  production first.
- Watch the free-tier limits that Phase 1 sits under: 500 MB database, 1 GB storage, 5 GB
  egress, and GitHub Pages' 100 GB/month soft cap.
