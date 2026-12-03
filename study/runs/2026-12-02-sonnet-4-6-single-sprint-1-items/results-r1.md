# Pilot run 2026-12-02-sonnet-4-6-single-sprint-1-items

- Started: 2026-12-03T01:01:07.567Z
- Commit: 71c46e0
- Models (as returned by the API): claude-sonnet-4-6
- Requested model / temperature: claude-sonnet-4-6 / 0
- Mode: single
- Scored categories: abstraction, modularity, api-stability, configurability, observability, reusability (left out: automation, compliance-readiness)
- Labels: label-r1.json
- Items × repeats × calls per analysis: 6 × 5 × 1 = 30 calls (0 errors)
- Tokens: 81210 in / 8835 out (30 calls with usage)
- Cost: $0.38 total, $0.013 per analysis
- Latency per analysis: p50 5.0 s, p95 9.6 s, max 9.6 s

## Hypotheses (pre-registered)

| ID | Hypothesis | Observed | Result |
| --- | --- | --- | --- |
| H1 | Flip rate is below 5% of (item, category) pairs | 0.0% | PASS |
| H2 | The primary category fires (majority) on at least 2/3 of credit twins | 2/3 | PASS |
| H3 | In at least 2/3 of pairs the credit twin's primary category fires and the no-credit twin's does not | 2/3 | PASS |
| H4 | Pooled pair-level F1 beats always-yes and accuracy beats always-no | F1 75.0% vs 25.6%; accuracy 94.1% vs 85.3% | PASS |
| H5 | Item-level TC accuracy beats the pattern-presence oracle (credit is not just pattern detection) | 100.0% vs 66.7% | PASS |
| H6 | p95 latency per analysis is below 10 s | 9.6 s | PASS |

## Headline

- Pair-level flip rate: 0.0%; item-level flip rate: 0.0%
- Mean categories firing per analysis: credit 1.00, no-credit 0.00
- Fired answers whose `category` differs from the heuristic asked: n/a in single mode

## Item level (does any category fire?)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector (majority of repeats) | 6 | 3 | 0 | 0 | 3 | 100.0% | 100.0% | 100.0% | 100.0% |
| Always yes | 6 | 3 | 3 | 0 | 0 | 50.0% | 100.0% | 66.7% | 50.0% |
| Always no | 6 | 0 | 0 | 3 | 3 | n/a | 0.0% | n/a | 50.0% |
| Pattern-presence oracle | 6 | 3 | 2 | 0 | 1 | 60.0% | 100.0% | 75.0% | 66.7% |

| Item | Label | Per repeat | Majority | Mean categories fired |
| --- | --- | --- | --- | --- |
| adapter-credit | TC | Y Y Y Y Y | TC | 1.0 |
| adapter-no-credit | not TC | N N N N N | not TC | 0.0 |
| observer-credit | TC | Y Y Y Y Y | TC | 1.0 |
| observer-no-credit | not TC | N N N N N | not TC | 0.0 |
| strategy-credit | TC | Y Y Y Y Y | TC | 1.0 |
| strategy-no-credit | not TC | N N N N N | not TC | 0.0 |

## Pair level (item × category, majority vote; "unsure" labels excluded)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector | 34 | 3 | 0 | 2 | 29 | 100.0% | 60.0% | 75.0% | 94.1% |
| Always yes | 34 | 5 | 29 | 0 | 0 | 14.7% | 100.0% | 25.6% | 14.7% |
| Always no | 34 | 0 | 0 | 5 | 29 | n/a | 0.0% | n/a | 85.3% |

Per-category counts (too few items for per-category percentages to mean much):

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| abstraction | 6 | 2 | 0 | 1 | 3 | 100.0% | 66.7% | 80.0% | 83.3% |
| modularity | 4 | 0 | 0 | 1 | 3 | n/a | 0.0% | n/a | 75.0% |
| api-stability | 6 | 0 | 0 | 0 | 6 | n/a | n/a | n/a | 100.0% |
| configurability | 6 | 1 | 0 | 0 | 5 | 100.0% | 100.0% | 100.0% | 100.0% |
| observability | 6 | 0 | 0 | 0 | 6 | n/a | n/a | n/a | 100.0% |
| reusability | 6 | 0 | 0 | 0 | 6 | n/a | n/a | n/a | 100.0% |

## Votes per pair

Cell = label (Y/N/?) then fired/valid repeats.

| Item | abstraction | modularity | api-stability | configurability | observability | reusability |
| --- | --- | --- | --- | --- | --- | --- |
| adapter-credit | Y 5/5 | ? 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| adapter-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| observer-credit | Y 5/5 | Y 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| observer-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| strategy-credit | Y 0/5 | ? 0/5 | N 0/5 | Y 5/5 | N 0/5 | N 0/5 |
| strategy-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |

## Primary category and twin discrimination

| Pair | Credit primary category | Primary fired on credit twin | Twin discriminated |
| --- | --- | --- | --- |
| adapter | abstraction | yes | PASS |
| observer | modularity | no | FAIL |
| strategy | configurability | yes | PASS |
