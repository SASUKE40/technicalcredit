# Pilot run 2026-12-02-sonnet-4-6-per-category-new-items

- Started: 2026-12-03T00:57:37.421Z
- Commit: 2fac3d9
- Models (as returned by the API): claude-sonnet-4-6
- Requested model / temperature: claude-sonnet-4-6 / 0
- Mode: per-category
- Scored categories: abstraction, modularity, api-stability, configurability, observability, reusability (left out: automation, compliance-readiness)
- Labels: label.json
- Items × repeats × calls per analysis: 8 × 5 × 8 = 320 calls (0 errors)
- Tokens: 467520 in / 88335 out (320 calls with usage)
- Cost: $2.73 total, $0.068 per analysis
- Latency per analysis: p50 8.9 s, p95 11.9 s, max 12.0 s

## Hypotheses (pre-registered)

| ID | Hypothesis | Observed | Result |
| --- | --- | --- | --- |
| H1 | Flip rate is below 5% of (item, category) pairs | 0.0% | PASS |
| H2 | The primary category fires (majority) on at least 2/3 of credit twins | 4/4 | PASS |
| H3 | In at least 2/3 of pairs the credit twin's primary category fires and the no-credit twin's does not | 4/4 | PASS |
| H4 | Pooled pair-level F1 beats always-yes and accuracy beats always-no | F1 38.1% vs 16.0%; accuracy 71.7% vs 91.3% | FAIL |
| H5 | Item-level TC accuracy beats the pattern-presence oracle (credit is not just pattern detection) | 75.0% vs 62.5% | PASS |
| H6 | p95 latency per analysis is below 10 s | 11.9 s | FAIL |

## Headline

- Pair-level flip rate: 0.0%; item-level flip rate: 0.0%
- Mean categories firing per analysis: credit 3.75, no-credit 0.75
- Fired answers whose `category` differs from the heuristic asked: 16.7%

## Item level (does any category fire?)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector (majority of repeats) | 8 | 4 | 2 | 0 | 2 | 66.7% | 100.0% | 80.0% | 75.0% |
| Always yes | 8 | 4 | 4 | 0 | 0 | 50.0% | 100.0% | 66.7% | 50.0% |
| Always no | 8 | 0 | 0 | 4 | 4 | n/a | 0.0% | n/a | 50.0% |
| Pattern-presence oracle | 8 | 1 | 0 | 3 | 4 | 100.0% | 25.0% | 40.0% | 62.5% |

| Item | Label | Per repeat | Majority | Mean categories fired |
| --- | --- | --- | --- | --- |
| config-builder-credit | TC | Y Y Y Y Y | TC | 3.0 |
| config-builder-no-credit | not TC | N N N N N | not TC | 0.0 |
| immutable-api-credit | TC | Y Y Y Y Y | TC | 2.0 |
| immutable-api-no-credit | not TC | N N N N N | not TC | 0.0 |
| retry-callback-credit | TC | Y Y Y Y Y | TC | 5.0 |
| retry-callback-no-credit | not TC | Y Y Y Y Y | TC | 2.0 |
| stats-hook-credit | TC | Y Y Y Y Y | TC | 5.0 |
| stats-hook-no-credit | not TC | Y Y Y Y Y | TC | 1.0 |

## Pair level (item × category, majority vote; "unsure" labels excluded)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector | 46 | 4 | 13 | 0 | 29 | 23.5% | 100.0% | 38.1% | 71.7% |
| Always yes | 46 | 4 | 42 | 0 | 0 | 8.7% | 100.0% | 16.0% | 8.7% |
| Always no | 46 | 0 | 0 | 4 | 42 | n/a | 0.0% | n/a | 91.3% |

Per-category counts (too few items for per-category percentages to mean much):

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| abstraction | 6 | 0 | 2 | 0 | 4 | 0.0% | n/a | n/a | 66.7% |
| modularity | 8 | 0 | 4 | 0 | 4 | 0.0% | n/a | n/a | 50.0% |
| api-stability | 8 | 1 | 3 | 0 | 4 | 25.0% | 100.0% | 40.0% | 62.5% |
| configurability | 8 | 1 | 3 | 0 | 4 | 25.0% | 100.0% | 40.0% | 62.5% |
| observability | 8 | 1 | 0 | 0 | 7 | 100.0% | 100.0% | 100.0% | 100.0% |
| reusability | 8 | 1 | 1 | 0 | 6 | 50.0% | 100.0% | 66.7% | 87.5% |

## Votes per pair

Cell = label (Y/N/?) then fired/valid repeats.

| Item | abstraction | modularity | api-stability | configurability | observability | reusability |
| --- | --- | --- | --- | --- | --- | --- |
| config-builder-credit | N 0/5 | N 5/5 | N 0/5 | Y 5/5 | N 0/5 | N 5/5 |
| config-builder-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| immutable-api-credit | N 0/5 | N 5/5 | Y 5/5 | N 0/5 | N 0/5 | N 0/5 |
| immutable-api-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| retry-callback-credit | N 5/5 | N 5/5 | N 5/5 | N 5/5 | N 0/5 | Y 5/5 |
| retry-callback-no-credit | N 5/5 | N 0/5 | N 5/5 | N 0/5 | N 0/5 | N 0/5 |
| stats-hook-credit | ? 5/5 | N 5/5 | N 5/5 | N 5/5 | Y 5/5 | N 0/5 |
| stats-hook-no-credit | ? 0/5 | N 0/5 | N 0/5 | N 5/5 | N 0/5 | N 0/5 |

## Primary category and twin discrimination

| Pair | Credit primary category | Primary fired on credit twin | Twin discriminated |
| --- | --- | --- | --- |
| config-builder | configurability | yes | PASS |
| immutable-api | api-stability | yes | PASS |
| retry-callback | reusability | yes | PASS |
| stats-hook | observability | yes | PASS |
