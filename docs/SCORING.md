# Scoring

Three separate indicators, never blended into one number. All three are computed from structured
inputs only: the criteria a consultant rates, the evidence behind each finding, and how complete
the business profile is. No model output feeds the score.

## Business Health Score

Each of the seven categories has a fixed criteria list. A criterion is rated 0 to 4, or left
unassessed.

- A category is scored only when at least **50%** of its criteria are assessed. Below that it
  reports `insufficient_data` and is left out of the total.
- A scored category is `sum(ratings) / (assessed criteria * 4)`. Unassessed criteria leave both
  the numerator and the denominator, so missing data never counts as a pass or a fail.
- The health score is the weighted average of the scored categories, renormalised over the
  categories that were scored, so a partially assessed audit is not punished twice.

| Category | Weight |
| --- | --- |
| Brand | 15% |
| Digital & UX | 20% |
| Marketing | 20% |
| Sales & Growth | 15% |
| Finance | 15% |
| Operations | 15% |
| Market & Competitor | 0% |

Market and competitor work informs the report but does not move the score in Phase 1. It ships at
weight 0 on purpose rather than being dropped silently.

## Data Coverage

`60% * (assessed criteria / selected criteria) + 40% * (business profile completeness)`.

Coverage is the honest counterweight to the score: a 90 with 20% coverage is a different claim from
a 90 with full coverage, and the interface shows both.

## Assessment Confidence

`40% * criteria coverage + 60% * mean evidence quality of the findings on this version`.

| Evidence source | Quality |
| --- | --- |
| Verified | 1.00 |
| Client provided | 0.60 |
| Assumption | 0.25 |
| Missing information | 0.00 |

With no findings there is no evidence, so confidence stays at the coverage term only.

## Versioning

Scores are stored per audit version. Completing an action item does not move a published score;
the next version re-assesses and the two versions can be compared.
