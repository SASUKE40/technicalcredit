# Sprint 2 evaluation: results and interpretation

Follows the [Sprint 2 pre-registration](README.md#sprint-2-pre-registration),
signed off on Dec 2 2026 before any Sprint 2 run. Sprint 1 results are in
[sprint-1-results.md](sprint-1-results.md).

> **Status: final.** Both pre-registered Sprint 2 runs were made on Dec 2 2026
> (PST) and scored offline against the gold labels and each labeller. A first
> attempt earlier the same day was rejected by the API (invalid key) before any
> call was billed.

> **AI labellers.** Labeller 1 on the 8 new items is an AI-assisted draft
> pending George's confirmation. Labeller 2 is an AI model labelling blind. The
> gold labels were adjudicated by AI from those two sets and are also pending
> George's confirmation. No number on this page comes from a human blind
> labeller. One is still recommended.

## Labellers

| Rater          | File            | Items | Who                                                                                                      | Blind |
| -------------- | --------------- | ----- | -------------------------------------------------------------------------------------------------------- | ----- |
| Gold           | `label.json`    | 14    | Adjudicated by AI from r1 and r2, pending George's confirmation                                          | —     |
| r1, labeller 1 | `label-r1.json` | 14    | Sprint 1 study author (6 Sprint 1 items); AI-assisted draft, pending George's confirmation (8 new items) | no    |
| r2, labeller 2 | `label-r2.json` | 14    | **AI**, from the anonymised `blind-export`                                                               | yes   |
| r3             | `label-r3.json` | 6     | George, Sprint 1 items only. A sensitivity check: he had read the Sprint 1 labels                        | no    |

`label-r1.json` is `label.json` as it stood before adjudication, kept so labeller
1 can be scored on their own. Labeller 2 worked from a folder that held only the
Java files under random names, a blank template, the instructions and the
labelling guide. It never saw `label.json`, item or pair names, the key, the
prompts or any run.

## Agreement (raw, before adjudication)

Computed by `npm run pilot -- agreement <rater>` over the 6 scored categories,
before any discussion. "Excl. unsure" drops every pair where either side said
`unsure`.

| Comparison           | Pairs | Agreed (incl. unsure) | κ (incl. unsure) | Agreed (excl. unsure) | κ (excl. unsure) | `tc` κ |
| -------------------- | ----- | --------------------- | ---------------- | --------------------- | ---------------- | ------ |
| r1 vs r2 (AI, blind) | 84    | 78/84                 | 0.76             | 76/76                 | 1.00             | 1.00   |
| r1 vs r3 (not blind) | 36    | 32/36                 | 0.68             | 32/34                 | 0.80             | 1.00   |

Per category, r1 vs r2: abstraction, api-stability, observability and
reusability agree on all 14 items (κ 1.00). Modularity (κ 0.43) and
configurability (κ 0.50) hold all six disagreements. Every one of them is
`unsure` against a definite answer:

| Item                  | Category        | r1     | r2 (AI) |
| --------------------- | --------------- | ------ | ------- |
| adapter-credit        | modularity      | unsure | no      |
| strategy-credit       | modularity      | unsure | yes     |
| stats-hook-credit     | modularity      | unsure | no      |
| retry-callback-credit | configurability | no     | unsure  |
| stats-hook-credit     | configurability | no     | unsure  |
| stats-hook-no-credit  | configurability | no     | unsure  |

r1 vs r3 disagree on modularity for adapter-credit and strategy-credit,
observability for observer-credit, and api-stability for strategy-credit, as
reported in the plan.

**How to read this.** Excluding `unsure`, the two sets never conflict, and both
labellers give `tc` the same value on all 14 items. Both are AI working from the
same guide, so the agreement may be inflated by shared model biases and by the
guide's look-alike examples, which closely describe the no-credit twins. Read κ
here as agreement between two readings of the guide, not as validation by
independent experts.

## Adjudication

Each disagreement was settled against the guide, then recorded in the gold
`label.json` with its reason in the rationale:

| Item                  | Category        | Gold | Reason                                                                                                            |
| --------------------- | --------------- | ---- | ----------------------------------------------------------------------------------------------------------------- |
| strategy-credit       | modularity      | yes  | A new rule is a new class registered in the injected map, with no edit to `QuoteService`. r2 and r3 both said yes |
| adapter-credit        | modularity      | no   | Isolating one vendor is abstraction; nothing new plugs in as a unit. r2 and r3 both said no                       |
| stats-hook-credit     | modularity      | no   | One fixed slot, and what plugs in is monitoring (observability)                                                   |
| retry-callback-credit | configurability | no   | An injected scalar with no external config source (new §4.4 rule)                                                 |
| stats-hook-credit     | configurability | no   | Same rule, for `capacity`                                                                                         |
| stats-hook-no-credit  | configurability | no   | Same rule, for `capacity`                                                                                         |

One `designPatterns` change, which is outside κ: stats-hook-credit gains
`observer`, following r2 and matching how observer-no-credit's single listener
is labelled. `tc` and `primaryCategory` are unchanged on every item.

After adjudication, gold differs from r1 on 3 of 84 pairs (the three modularity
rows) and from r2 on 3 of 84 (r2's configurability `unsure`s).

**Primary category.** The blind template had no `primaryCategory` field, so
labeller 2 named its primary at the start of each rationale. It matched the
design primary on all 7 credit twins. H2 and H3 use the design primary under
every labeller.

## Guide changes

[labelling-guide.md](labelling-guide.md) now has a dated "Changes" section.
Labeller 2 raised five issues:

1. **No `primaryCategory` in the blind template.** §3 now asks for
   `Primary: <category>.` at the start of the rationale.
2. **Injected scalars.** §1 called an injected value evidence of use, and §4.4
   required external config. §1 now defers to each category's definition, and
   §4.4 says an injected scalar without an external config source is `no`. This
   caused the three configurability `unsure`s.
3. **An adapter with one visible implementation.** §4.1 now says abstraction is
   `yes` when the contract hides a vendor type, even with one implementation.
4. **Observability vs domain events.** §4.5 now says domain listeners are
   modularity, and observability needs signals aimed at operators or tooling.
5. **Labeller name and output path.** §3 covers AI labellers, and §2 points to
   the export's `INSTRUCTIONS.md`.

§4.2 also gained a note separating a registration point (any number of units)
from a single slot. That note settles the three modularity disagreements.

## Sprint 1 re-scored over the 6 categories

As pre-registered, Sprint 1 is reported both ways. The 8-category numbers are
the committed ones in [sprint-1-results.md](sprint-1-results.md) and stay
unchanged. The re-score uses the same reference run,
`2026-11-17-sonnet-4-6-5fedccc`, written with `report --out` to
[`runs/2026-11-17-sonnet-4-6-5fedccc-rescored-6`](runs/2026-11-17-sonnet-4-6-5fedccc-rescored-6/results.md),
so the original files are untouched. No API calls.

| Metric (Sprint 1 Sonnet, per-category) | 8 categories, Sprint 1 labels | 6 categories, gold | 6 categories, r1 | 6 categories, r2 (AI) | 6 categories, r3 |
| -------------------------------------- | ----------------------------- | ------------------ | ---------------- | --------------------- | ---------------- |
| Scored pairs                           | 46                            | 36                 | 34               | 36                    | 36               |
| Pair-level flip rate (H1)              | 2.1%                          | 2.8%               | 2.8%             | 2.8%                  | 2.8%             |
| Pooled F1 (H4: vs always-yes)          | 26.7% vs 19.6%                | 37.5% vs 28.6%     | 28.6% vs 25.6%   | 37.5% vs 28.6%        | 44.4% vs 36.4%   |
| Pooled accuracy (H4: vs always-no)     | 76.1% vs 89.1%                | 72.2% vs 83.3%     | 70.6% vs 85.3%   | 72.2% vs 83.3%        | 72.2% vs 77.8%   |
| Item-level accuracy (H5: vs oracle)    | 4/6 vs 4/6                    | 4/6 vs 4/6         | 4/6 vs 4/6       | 4/6 vs 4/6            | 4/6 vs 4/6       |
| H1 / H2 / H3 / H6                      | pass                          | pass               | pass             | pass                  | pass             |
| H4 / H5                                | fail                          | fail               | fail             | fail                  | fail             |

Under every labeller, the re-score leaves each hypothesis as it was. With the
same labels (r1), dropping automation and compliance-readiness removes 1 false
positive and 11 true negatives. F1 rises slightly, accuracy falls, and accuracy
stays well below always-no. The r1 column
reproduces the pre-registered figures (F1 28.6%, accuracy 70.6%). The gold F1
is higher because adjudication made strategy-credit's modularity a `yes` that
the detector already fired on.

## Sprint 2 runs

Pre-registered: Sonnet (`claude-sonnet-4-6`), temperature 0, 5 repeats, current
`main`. Every call returned `claude-sonnet-4-6`.

| Run                                          | Folder                                                                                                   | Calls | Cost  | Errors |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----- | ----- | ------ |
| Per-category, 8 new items (`--items`)        | [`runs/2026-12-02-sonnet-4-6-per-category-new-items`](runs/2026-12-02-sonnet-4-6-per-category-new-items) | 320   | $2.73 | 0      |
| Single mode, all 14 items                    | [`runs/2026-12-02-sonnet-4-6-single`](runs/2026-12-02-sonnet-4-6-single)                                 | 70    | $0.96 | 0      |
| Per-category pool (Sprint 1 reference + new) | [`runs/2026-12-02-sonnet-4-6-per-category-pooled`](runs/2026-12-02-sonnet-4-6-per-category-pooled)       | 560   | —     | 0      |

The per-category run was made at `2fac3d9`. The single-mode run records
`71c46e0`, the commit that added the per-category run's data; the code is
the same. DeepSeek Flash (optional) is skipped. Its runner code is not on
`main`.

Estimated cost, from the Sprint 1 reference run's measured tokens per
character: per-category about $2.2–2.5, single mode about $1.0–1.2, so about
$3.2–3.7 in total. The hard stop was a projected $4, monitored live from the
tokens in `calls.jsonl`. Measured: per-category came in above its estimate
($2.73), because the new credit twins fire up to 5 categories and each fired
answer is longer. Single mode came in below ($0.96). The total, $3.69, stayed
inside the range.

## Headline: single vs per-category

Scored against the gold labels, which are AI-adjudicated and pending George's
confirmation (see the AI labellers note at the top).
82 of the 84 pairs are scored; the 2 `unsure` pairs are excluded.

| Metric (14 items, 6 categories, gold)     | Single mode            | Per-category (pooled)             | Baseline                    |
| ----------------------------------------- | ---------------------- | --------------------------------- | --------------------------- |
| Pair-level flip rate                      | 0.0%                   | 1.2%                              | < 5% (H1)                   |
| Pooled pair-level F1                      | **77.8%** (7 TP, 1 FP) | 37.8% (7 TP, 20 FP)               | always-yes 21.7%            |
| Pooled pair-level accuracy                | **95.1%**              | 72.0%                             | always-no 87.8%             |
| Pooled precision / recall                 | 87.5% / 70.0%          | 25.9% / 70.0%                     | —                           |
| Item-level accuracy                       | 13/14 (92.9%)          | 10/14 (71.4%)                     | pattern oracle 9/14 (64.3%) |
| Primary category fires on credit twin     | 6/7                    | 6/7                               | ≥ 2/3 (H2)                  |
| Twin pairs discriminated                  | 6/7                    | 6/7                               | ≥ 2/3 (H3)                  |
| Mean categories fired, credit / no-credit | 1.00 / 0.14            | 3.09 / 0.86                       | —                           |
| Latency per analysis, p95                 | 11.1 s                 | 11.8 s                            | < 10 s (H6)                 |
| Cost per analysis                         | $0.014                 | $0.068 (new items), $0.063 pooled | —                           |

Single mode removes almost every false positive. Its one false positive is
`retry-callback-no-credit`, reported as abstraction on all 5 repeats; that is
also its one item-level error. Per-category fires on 4 of the 7 no-credit twins
and spreads secondary categories over the credit twins (up to 5 per analysis on
`retry-callback-credit` and `stats-hook-credit`). Both modes have the same
recall, 7 of 10 positive pairs, because single mode can report only one
category and so misses every secondary `yes`.

Each mode misses one primary category, on a different pair. Single mode reports
`observer-credit` as abstraction instead of modularity, so it fails the observer
pair. Per-category never fires abstraction on `adapter-credit` (0/5, as in
Sprint 1), so it fails the adapter pair.

Single mode is about 5 times cheaper per analysis, but not faster: its one
call returns a longer answer than any one of the 8 parallel per-category calls,
so both modes miss the 10 s p95 target.

**Category order (post hoc).** The single-mode category order is seeded by the
anchor name. The reported category sat at positions 0 to 5 across the 8 items
that fired, with no clustering at the first slot. Only `immutable-api-credit`
reported its first-listed category (api-stability, as flagged in the
pre-registration's threats), and that is also its labelled primary.

## Hypotheses H1 to H7

Gold labels. H1 to H6 come from `report`, H7 from
`h7 runs/2026-12-02-sonnet-4-6-single runs/2026-12-02-sonnet-4-6-per-category-pooled`.

| ID  | Single mode                                          | Per-category (pooled)                            |
| --- | ---------------------------------------------------- | ------------------------------------------------ |
| H1  | PASS, 0.0%                                           | PASS, 1.2%                                       |
| H2  | PASS, 6/7                                            | PASS, 6/7                                        |
| H3  | PASS, 6/7                                            | PASS, 6/7                                        |
| H4  | PASS, F1 77.8% vs 21.7%; accuracy 95.1% vs 87.8%     | FAIL, F1 37.8% vs 21.7%; accuracy 72.0% vs 87.8% |
| H5  | PASS, 92.9% vs 64.3%                                 | PASS, 71.4% vs 64.3%                             |
| H6  | FAIL, 11.1 s                                         | FAIL, 11.8 s                                     |
| H7  | **PASS**, F1 77.8% vs 37.8%; accuracy 95.1% vs 87.8% | —                                                |

H7 holds: on the same 14 items, single mode beats per-category pooled F1 and
beats always-no accuracy. Single mode is the first configuration in this pilot
to pass H4. Per-category's H5 now passes, where it tied and failed in Sprint 1
(4/6 vs 4/6): on the 8 new items it gets 6 right against the oracle's 5.

The per-category side pools a Nov 17 run with a Dec 2 run (see the
pre-registration's _Mixed run dates_ threat). Both returned
`claude-sonnet-4-6`.

## Sensitivity to the labeller

Each result is re-scored with `report --labels r1|r2`, and H7 with
`h7 --labels r1|r2`. Results under r2 come from an AI labeller working blind.
r1 on the 8 new items is an AI-assisted draft.

| Metric                              | Gold           | r1             | r2 (AI, blind) |
| ----------------------------------- | -------------- | -------------- | -------------- |
| Scored pairs                        | 82             | 79             | 79             |
| Single: F1 vs always-yes            | 77.8% vs 21.7% | 82.4% vs 20.5% | 77.8% vs 22.5% |
| Single: accuracy vs always-no       | 95.1% vs 87.8% | 96.2% vs 88.6% | 94.9% vs 87.3% |
| Per-category: F1                    | 37.8%          | 35.3%          | 41.2%          |
| Per-category: accuracy vs always-no | 72.0% vs 87.8% | 72.2% vs 88.6% | 74.7% vs 87.3% |
| Item-level oracle                   | 64.3%          | 57.1%          | 64.3%          |
| Single H1–H5 / H6                   | pass / fail    | pass / fail    | pass / fail    |
| Per-category H1–H3, H5 / H4, H6     | pass / fail    | pass / fail    | pass / fail    |
| H7                                  | PASS           | PASS           | PASS           |

No hypothesis flips between gold, r1 and r2, so every result above holds under
each labeller. As noted under [Agreement](#agreement-raw-before-adjudication),
r1 and r2 never conflict once `unsure` is excluded and both are AI-assisted, so
this agreement does not rule out a shared bias.

**r3.** `label-r3.json` covers only the 6 Sprint 1 items, and `report` refuses a
result with an item the rater has not labelled, so the 14-item results can't be
scored under r3. As a sensitivity check on those 6 items, the single-mode run's
Sprint 1 items were copied into
[`runs/2026-12-02-sonnet-4-6-single-sprint-1-items`](runs/2026-12-02-sonnet-4-6-single-sprint-1-items)
(the same 30 calls; `config.json` records `subsetOf`; no API calls) and compared
with the Sprint 1 re-score
[`runs/2026-11-17-sonnet-4-6-5fedccc-rescored-6`](runs/2026-11-17-sonnet-4-6-5fedccc-rescored-6/results.md),
which is the per-category side of the pool on those items.

| 6 Sprint 1 items, H7 as `h7 <subset> <rescored-6>` | Gold           | r1             | r2 (AI)        | r3             |
| -------------------------------------------------- | -------------- | -------------- | -------------- | -------------- |
| Single F1 vs per-category F1                       | 66.7% vs 37.5% | 75.0% vs 28.6% | 66.7% vs 37.5% | 54.5% vs 44.4% |
| Single accuracy vs always-no                       | 91.7% vs 83.3% | 94.1% vs 85.3% | 91.7% vs 83.3% | 86.1% vs 77.8% |
| H7                                                 | PASS           | PASS           | PASS           | PASS           |
| Single H1–H6 on the subset                         | all pass       | all pass       | all pass       | all pass       |

On the 6 items, H7 also passes under r3, with a narrower F1 gap: r3 marks more
secondary categories `yes`, which single mode can't report. The subset is not a
pre-registered result: it has 6 items, not 14. Single mode's p95 on the subset is
9.6 s, so H6 passes there.

## Spend

| Item                                 | Cost      |
| ------------------------------------ | --------- |
| Failed first attempt (auth rejected) | $0.00     |
| Per-category run                     | $2.73     |
| Single-mode run                      | $0.96     |
| **Sprint 2 total**                   | **$3.69** |

Measured from the tokens in each `calls.jsonl` at $3 / $15 per million input /
output tokens: 669,415 input and 111,835 output tokens over 390 calls. Re-scoring
and H7 made no API calls.
