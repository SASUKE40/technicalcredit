# Pilot run 2026-12-02-sonnet-4-6-single

- Started: 2026-12-03T01:01:07.567Z
- Commit: 71c46e0
- Models (as returned by the API): claude-sonnet-4-6
- Requested model / temperature: claude-sonnet-4-6 / 0
- Mode: single
- Scored categories: abstraction, modularity, api-stability, configurability, observability, reusability (left out: automation, compliance-readiness)
- Labels: label-r2.json
- Items × repeats × calls per analysis: 14 × 5 × 1 = 70 calls (0 errors)
- Tokens: 201895 in / 23500 out (70 calls with usage)
- Cost: $0.96 total, $0.014 per analysis
- Latency per analysis: p50 7.9 s, p95 11.1 s, max 11.2 s

## Hypotheses (pre-registered)

| ID | Hypothesis | Observed | Result |
| --- | --- | --- | --- |
| H1 | Flip rate is below 5% of (item, category) pairs | 0.0% | PASS |
| H2 | The primary category fires (majority) on at least 2/3 of credit twins | 6/7 | PASS |
| H3 | In at least 2/3 of pairs the credit twin's primary category fires and the no-credit twin's does not | 6/7 | PASS |
| H4 | Pooled pair-level F1 beats always-yes and accuracy beats always-no | F1 77.8% vs 22.5%; accuracy 94.9% vs 87.3% | PASS |
| H5 | Item-level TC accuracy beats the pattern-presence oracle (credit is not just pattern detection) | 92.9% vs 64.3% | PASS |
| H6 | p95 latency per analysis is below 10 s | 11.1 s | FAIL |

## Headline

- Pair-level flip rate: 0.0%; item-level flip rate: 0.0%
- Mean categories firing per analysis: credit 1.00, no-credit 0.14
- Fired answers whose `category` differs from the heuristic asked: n/a in single mode

## Item level (does any category fire?)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector (majority of repeats) | 14 | 7 | 1 | 0 | 6 | 87.5% | 100.0% | 93.3% | 92.9% |
| Always yes | 14 | 7 | 7 | 0 | 0 | 50.0% | 100.0% | 66.7% | 50.0% |
| Always no | 14 | 0 | 0 | 7 | 7 | n/a | 0.0% | n/a | 50.0% |
| Pattern-presence oracle | 14 | 4 | 2 | 3 | 5 | 66.7% | 57.1% | 61.5% | 64.3% |

| Item | Label | Per repeat | Majority | Mean categories fired |
| --- | --- | --- | --- | --- |
| adapter-credit | TC | Y Y Y Y Y | TC | 1.0 |
| adapter-no-credit | not TC | N N N N N | not TC | 0.0 |
| config-builder-credit | TC | Y Y Y Y Y | TC | 1.0 |
| config-builder-no-credit | not TC | N N N N N | not TC | 0.0 |
| immutable-api-credit | TC | Y Y Y Y Y | TC | 1.0 |
| immutable-api-no-credit | not TC | N N N N N | not TC | 0.0 |
| observer-credit | TC | Y Y Y Y Y | TC | 1.0 |
| observer-no-credit | not TC | N N N N N | not TC | 0.0 |
| retry-callback-credit | TC | Y Y Y Y Y | TC | 1.0 |
| retry-callback-no-credit | not TC | Y Y Y Y Y | TC | 1.0 |
| stats-hook-credit | TC | Y Y Y Y Y | TC | 1.0 |
| stats-hook-no-credit | not TC | N N N N N | not TC | 0.0 |
| strategy-credit | TC | Y Y Y Y Y | TC | 1.0 |
| strategy-no-credit | not TC | N N N N N | not TC | 0.0 |

## Pair level (item × category, majority vote; "unsure" labels excluded)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector | 79 | 7 | 1 | 3 | 68 | 87.5% | 70.0% | 77.8% | 94.9% |
| Always yes | 79 | 10 | 69 | 0 | 0 | 12.7% | 100.0% | 22.5% | 12.7% |
| Always no | 79 | 0 | 0 | 10 | 69 | n/a | 0.0% | n/a | 87.3% |

Per-category counts (too few items for per-category percentages to mean much):

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| abstraction | 12 | 2 | 1 | 1 | 8 | 66.7% | 66.7% | 66.7% | 83.3% |
| modularity | 14 | 0 | 0 | 2 | 12 | n/a | 0.0% | n/a | 85.7% |
| api-stability | 14 | 1 | 0 | 0 | 13 | 100.0% | 100.0% | 100.0% | 100.0% |
| configurability | 11 | 2 | 0 | 0 | 9 | 100.0% | 100.0% | 100.0% | 100.0% |
| observability | 14 | 1 | 0 | 0 | 13 | 100.0% | 100.0% | 100.0% | 100.0% |
| reusability | 14 | 1 | 0 | 0 | 13 | 100.0% | 100.0% | 100.0% | 100.0% |

## Votes per pair

Cell = label (Y/N/?) then fired/valid repeats.

| Item | abstraction | modularity | api-stability | configurability | observability | reusability |
| --- | --- | --- | --- | --- | --- | --- |
| adapter-credit | Y 5/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| adapter-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| config-builder-credit | N 0/5 | N 0/5 | N 0/5 | Y 5/5 | N 0/5 | N 0/5 |
| config-builder-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| immutable-api-credit | N 0/5 | N 0/5 | Y 5/5 | N 0/5 | N 0/5 | N 0/5 |
| immutable-api-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| observer-credit | Y 5/5 | Y 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| observer-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| retry-callback-credit | N 0/5 | N 0/5 | N 0/5 | ? 0/5 | N 0/5 | Y 5/5 |
| retry-callback-no-credit | N 5/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| stats-hook-credit | ? 0/5 | N 0/5 | N 0/5 | ? 0/5 | Y 5/5 | N 0/5 |
| stats-hook-no-credit | ? 0/5 | N 0/5 | N 0/5 | ? 0/5 | N 0/5 | N 0/5 |
| strategy-credit | Y 0/5 | Y 0/5 | N 0/5 | Y 5/5 | N 0/5 | N 0/5 |
| strategy-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |

## Primary category and twin discrimination

| Pair | Credit primary category | Primary fired on credit twin | Twin discriminated |
| --- | --- | --- | --- |
| adapter | abstraction | yes | PASS |
| config-builder | configurability | yes | PASS |
| immutable-api | api-stability | yes | PASS |
| observer | modularity | no | FAIL |
| retry-callback | reusability | yes | PASS |
| stats-hook | observability | yes | PASS |
| strategy | configurability | yes | PASS |
