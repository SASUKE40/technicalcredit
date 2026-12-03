# Pilot run 2026-11-17-sonnet-4-6-5fedccc + 2026-12-02-sonnet-4-6-per-category-new-items

- Started: 2026-11-17T16:12:40.366Z
- Commit: 5fedccc, 2fac3d9
- Pooled from: 2026-11-17-sonnet-4-6-5fedccc, 2026-12-02-sonnet-4-6-per-category-new-items
- Models (as returned by the API): claude-sonnet-4-6
- Requested model / temperature: claude-sonnet-4-6 / 0
- Mode: per-category
- Scored categories: abstraction, modularity, api-stability, configurability, observability, reusability (left out: automation, compliance-readiness)
- Labels: label-r2.json
- Items × repeats × calls per analysis: 14 × 5 × 8 = 560 calls (0 errors)
- Tokens: 743730 in / 143543 out (560 calls with usage)
- Cost: $4.38 total, $0.063 per analysis
- Latency per analysis: p50 8.4 s, p95 11.8 s, max 12.0 s

## Hypotheses (pre-registered)

| ID | Hypothesis | Observed | Result |
| --- | --- | --- | --- |
| H1 | Flip rate is below 5% of (item, category) pairs | 1.2% | PASS |
| H2 | The primary category fires (majority) on at least 2/3 of credit twins | 6/7 | PASS |
| H3 | In at least 2/3 of pairs the credit twin's primary category fires and the no-credit twin's does not | 6/7 | PASS |
| H4 | Pooled pair-level F1 beats always-yes and accuracy beats always-no | F1 41.2% vs 22.5%; accuracy 74.7% vs 87.3% | FAIL |
| H5 | Item-level TC accuracy beats the pattern-presence oracle (credit is not just pattern detection) | 71.4% vs 64.3% | PASS |
| H6 | p95 latency per analysis is below 10 s | 11.8 s | FAIL |

## Headline

- Pair-level flip rate: 1.2%; item-level flip rate: 7.1%
- Mean categories firing per analysis: credit 3.09, no-credit 0.86
- Fired answers whose `category` differs from the heuristic asked: 31.2%

## Item level (does any category fire?)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector (majority of repeats) | 14 | 7 | 4 | 0 | 3 | 63.6% | 100.0% | 77.8% | 71.4% |
| Always yes | 14 | 7 | 7 | 0 | 0 | 50.0% | 100.0% | 66.7% | 50.0% |
| Always no | 14 | 0 | 0 | 7 | 7 | n/a | 0.0% | n/a | 50.0% |
| Pattern-presence oracle | 14 | 4 | 2 | 3 | 5 | 66.7% | 57.1% | 61.5% | 64.3% |

| Item | Label | Per repeat | Majority | Mean categories fired |
| --- | --- | --- | --- | --- |
| adapter-credit | TC | N N Y Y Y | TC | 0.6 |
| adapter-no-credit | not TC | N N N N N | not TC | 0.0 |
| config-builder-credit | TC | Y Y Y Y Y | TC | 3.0 |
| config-builder-no-credit | not TC | N N N N N | not TC | 0.0 |
| immutable-api-credit | TC | Y Y Y Y Y | TC | 2.0 |
| immutable-api-no-credit | not TC | N N N N N | not TC | 0.0 |
| observer-credit | TC | Y Y Y Y Y | TC | 2.0 |
| observer-no-credit | not TC | Y Y Y Y Y | TC | 1.0 |
| retry-callback-credit | TC | Y Y Y Y Y | TC | 5.0 |
| retry-callback-no-credit | not TC | Y Y Y Y Y | TC | 2.0 |
| stats-hook-credit | TC | Y Y Y Y Y | TC | 5.0 |
| stats-hook-no-credit | not TC | Y Y Y Y Y | TC | 1.0 |
| strategy-credit | TC | Y Y Y Y Y | TC | 4.0 |
| strategy-no-credit | not TC | Y Y Y Y Y | TC | 2.0 |

## Pair level (item × category, majority vote; "unsure" labels excluded)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector | 79 | 7 | 17 | 3 | 52 | 29.2% | 70.0% | 41.2% | 74.7% |
| Always yes | 79 | 10 | 69 | 0 | 0 | 12.7% | 100.0% | 22.5% | 12.7% |
| Always no | 79 | 0 | 0 | 10 | 69 | n/a | 0.0% | n/a | 87.3% |

Per-category counts (too few items for per-category percentages to mean much):

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| abstraction | 12 | 0 | 2 | 3 | 7 | 0.0% | 0.0% | 0.0% | 58.3% |
| modularity | 14 | 2 | 5 | 0 | 7 | 28.6% | 100.0% | 44.4% | 64.3% |
| api-stability | 14 | 1 | 8 | 0 | 5 | 11.1% | 100.0% | 20.0% | 42.9% |
| configurability | 11 | 2 | 0 | 0 | 9 | 100.0% | 100.0% | 100.0% | 100.0% |
| observability | 14 | 1 | 0 | 0 | 13 | 100.0% | 100.0% | 100.0% | 100.0% |
| reusability | 14 | 1 | 2 | 0 | 11 | 33.3% | 100.0% | 50.0% | 85.7% |

## Votes per pair

Cell = label (Y/N/?) then fired/valid repeats.

| Item | abstraction | modularity | api-stability | configurability | observability | reusability |
| --- | --- | --- | --- | --- | --- | --- |
| adapter-credit | Y 0/5 | N 0/5 | N 3/5 | N 0/5 | N 0/5 | N 0/5 |
| adapter-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| config-builder-credit | N 0/5 | N 5/5 | N 0/5 | Y 5/5 | N 0/5 | N 5/5 |
| config-builder-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| immutable-api-credit | N 0/5 | N 5/5 | Y 5/5 | N 0/5 | N 0/5 | N 0/5 |
| immutable-api-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| observer-credit | Y 0/5 | Y 5/5 | N 5/5 | N 0/5 | N 0/5 | N 0/5 |
| observer-no-credit | N 0/5 | N 0/5 | N 5/5 | N 0/5 | N 0/5 | N 0/5 |
| retry-callback-credit | N 5/5 | N 5/5 | N 5/5 | ? 5/5 | N 0/5 | Y 5/5 |
| retry-callback-no-credit | N 5/5 | N 0/5 | N 5/5 | N 0/5 | N 0/5 | N 0/5 |
| stats-hook-credit | ? 5/5 | N 5/5 | N 5/5 | ? 5/5 | Y 5/5 | N 0/5 |
| stats-hook-no-credit | ? 0/5 | N 0/5 | N 0/5 | ? 5/5 | N 0/5 | N 0/5 |
| strategy-credit | Y 0/5 | Y 5/5 | N 5/5 | Y 5/5 | N 0/5 | N 5/5 |
| strategy-no-credit | N 0/5 | N 5/5 | N 5/5 | N 0/5 | N 0/5 | N 0/5 |

## Primary category and twin discrimination

| Pair | Credit primary category | Primary fired on credit twin | Twin discriminated |
| --- | --- | --- | --- |
| adapter | abstraction | no | FAIL |
| config-builder | configurability | yes | PASS |
| immutable-api | api-stability | yes | PASS |
| observer | modularity | yes | PASS |
| retry-callback | reusability | yes | PASS |
| stats-hook | observability | yes | PASS |
| strategy | configurability | yes | PASS |
