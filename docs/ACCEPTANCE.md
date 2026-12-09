# Phase 1 acceptance

Each step is covered by `src/tests/workflow.test.ts`, which runs the whole sequence through the same
repository interface the app uses.

1. Sign in as a consultant.
2. Create a client.
3. Create a business for that client, with the profile fields the assessment depends on.
4. Create an audit and choose the categories in scope.
5. Rate criteria, and write findings with an evidence source for each.
6. Publish the version. Publishing is refused while any finding is still unapproved.
7. Sign in as the client: the published audit, the scores and the findings are visible.
8. The client sees only their own client record, businesses, audits and documents.
9. The client updates their own business profile.
10. The client uploads a document; the consultant sees it.
11. The client comments on a finding; the consultant sees the comment.
12. The consultant creates a new version; the published one stays available to the client and the
    draft does not.
13. Reports export as PDF and Excel.

Also enforced by the suite: a client cannot publish, cannot create findings, cannot read consultant
notes or workspace metrics, and cannot read another client's audit, business or notes.
