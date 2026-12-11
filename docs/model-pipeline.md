# Which model runs each pass, and what happens when one is out

Every pass in the writer is one narrow call. The model behind a pass is a choice, not
an architecture: the pass states its job, its evidence and its rules, and checks the
answer before it is allowed into a report.

## The passes and the model they run on today

| Pass | Model | Why this one |
| --- | --- | --- |
| Extraction, interpretation, argument activation | no model | Measured from the page. Nothing is generated, so nothing can be invented. |
| Observation, tension, customer cost, business cost, fix | qwen3.8-27b (Groq) | Writes English that survives its checks; cheaper and more available than the alternatives on this tier. |
| Moves (the ordered recommendations) | qwen3.8-27b (Groq) | Same reason. The numeric and group-size guards do the rest. |
| Section verdicts, report verdict | qwen3.8-27b (Groq) | Has to argue from other passes' output without repeating them. |
| Arabic for cards, verdict, sections, moves | qwen3.8-27b (Groq) | The only model tested that holds the Arabic rules. See below. |
| Copy blocks, English | qwen3.8-27b (Groq) | Writes from the page's own published lines and prices. |
| Copy blocks, Arabic | qwen3.8-27b (Groq) | Same. gpt-oss-120b fails the Arabic checks on this material. |
| The report's own labels | no model | Hand-written in `src/domain/reportChrome.ts` and proofread. A label table is read by every client; it is not a place for a machine. |

## What each one costs and what it is limited by

- Groq free tier, qwen3.8-27b: 200,000 tokens per day, 8,000 per minute. A full report
  (five findings, sections, moves, Arabic edition, copy) uses roughly 60,000-80,000
  tokens, so a working day is two or three full reports. The daily limit is the one
  that stops work; it resets on a rolling day.
- Groq free tier, gpt-oss-120b: answers, but returns empty content often enough that
  every pass needs a retry, and it fails the Arabic checks: it leaves brackets in
  English and translates product names away from the menu. Not a substitute for Arabic.
- Google Gemini: the key's project has no free tier. Every call returns 403
  PERMISSION_DENIED until billing is added, so it is not in the pipeline.
- OpenRouter: never used. The key was pasted into a chat and has not been rotated.

## What the pipeline does when a provider is out

Today: it fails. Each pass retries three times, then returns a stated absence rather
than a weak line, so a report still renders and says what could not be written. That
is correct for the report and useless for the business: a product that stops when a
free tier runs out is not a product.

What it needs, in order:

1. A second provider that passes the Arabic checks. The test is not "does it answer",
   it is: same five blocks, same rules, no bracket left in English, item names and
   prices unchanged, no dialect, no officialese, no promised outcome. Two providers
   that both pass means a quota is an inconvenience, not an outage.
2. A queue with resumption. A report is a job, not a request. If the writer runs out
   of tokens mid-report, the finished passes are kept and the job resumes when the
   allowance returns, instead of the whole report being re-run.
3. A paid tier on one provider, priced per report, so the cost of a report is known
   before it is sold.

## Rules that outlive any model

- No number in a report that the measurement did not count, or the page did not print.
- A price is only allowed when it was read beside the item it is attached to.
- A bracket names a fact the brand must supply, never a topic, and never the subject
  of a sentence.
- The two languages carry the same claim, the same counts and the same item names, or
  the block does not print.
- A model that writes well and breaks one of those rules is not a better model.
