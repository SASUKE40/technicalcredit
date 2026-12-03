# Pilot run 2026-11-17-sonnet-4-6-5fedccc

- Started: 2026-11-17T16:12:40.366Z
- Commit: 5fedccc
- Models (as returned by the API): claude-sonnet-4-6
- Requested model / temperature: claude-sonnet-4-6 / 0
- Mode: per-category
- Scored categories: abstraction, modularity, api-stability, configurability, observability, reusability (left out: automation, compliance-readiness)
- Labels: label-r3.json
- Items × repeats × calls per analysis: 6 × 5 × 8 = 240 calls (0 errors)
- Tokens: 276210 in / 55208 out (240 calls with usage)
- Cost: $1.66 total, $0.055 per analysis
- Latency per analysis: p50 7.6 s, p95 9.1 s, max 9.3 s

## Hypotheses (pre-registered)

| ID | Hypothesis | Observed | Result |
| --- | --- | --- | --- |
| H1 | Flip rate is below 5% of (item, category) pairs | 2.8% | PASS |
| H2 | The primary category fires (majority) on at least 2/3 of credit twins | 2/3 | PASS |
| H3 | In at least 2/3 of pairs the credit twin's primary category fires and the no-credit twin's does not | 2/3 | PASS |
| H4 | Pooled pair-level F1 beats always-yes and accuracy beats always-no | F1 44.4% vs 36.4%; accuracy 72.2% vs 77.8% | FAIL |
| H5 | Item-level TC accuracy beats the pattern-presence oracle (credit is not just pattern detection) | 66.7% vs 66.7% | FAIL |
| H6 | p95 latency per analysis is below 10 s | 9.1 s | PASS |

## Headline

- Pair-level flip rate: 2.8%; item-level flip rate: 16.7%
- Mean categories firing per analysis: credit 2.20, no-credit 1.00
- Fired answers whose `category` differs from the heuristic asked: 58.3%

## Item level (does any category fire?)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector (majority of repeats) | 6 | 3 | 2 | 0 | 1 | 60.0% | 100.0% | 75.0% | 66.7% |
| Always yes | 6 | 3 | 3 | 0 | 0 | 50.0% | 100.0% | 66.7% | 50.0% |
| Always no | 6 | 0 | 0 | 3 | 3 | n/a | 0.0% | n/a | 50.0% |
| Pattern-presence oracle | 6 | 3 | 2 | 0 | 1 | 60.0% | 100.0% | 75.0% | 66.7% |

| Item | Label | Per repeat | Majority | Mean categories fired |
| --- | --- | --- | --- | --- |
| adapter-credit | TC | N N Y Y Y | TC | 0.6 |
| adapter-no-credit | not TC | N N N N N | not TC | 0.0 |
| observer-credit | TC | Y Y Y Y Y | TC | 2.0 |
| observer-no-credit | not TC | Y Y Y Y Y | TC | 1.0 |
| strategy-credit | TC | Y Y Y Y Y | TC | 4.0 |
| strategy-no-credit | not TC | Y Y Y Y Y | TC | 2.0 |

## Pair level (item × category, majority vote; "unsure" labels excluded)

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Detector | 36 | 4 | 6 | 4 | 22 | 40.0% | 50.0% | 44.4% | 72.2% |
| Always yes | 36 | 8 | 28 | 0 | 0 | 22.2% | 100.0% | 36.4% | 22.2% |
| Always no | 36 | 0 | 0 | 8 | 28 | n/a | 0.0% | n/a | 77.8% |

Per-category counts (too few items for per-category percentages to mean much):

| Scorer | n | TP | FP | FN | TN | Precision | Recall | F1 | Accuracy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| abstraction | 6 | 0 | 0 | 3 | 3 | n/a | 0.0% | n/a | 50.0% |
| modularity | 6 | 2 | 1 | 0 | 3 | 66.7% | 100.0% | 80.0% | 83.3% |
| api-stability | 6 | 1 | 4 | 0 | 1 | 20.0% | 100.0% | 33.3% | 33.3% |
| configurability | 6 | 1 | 0 | 0 | 5 | 100.0% | 100.0% | 100.0% | 100.0% |
| observability | 6 | 0 | 0 | 1 | 5 | n/a | 0.0% | n/a | 83.3% |
| reusability | 6 | 0 | 1 | 0 | 5 | 0.0% | n/a | n/a | 83.3% |

## Votes per pair

Cell = label (Y/N/?) then fired/valid repeats.

| Item | abstraction | modularity | api-stability | configurability | observability | reusability |
| --- | --- | --- | --- | --- | --- | --- |
| adapter-credit | Y 0/5 | N 0/5 | N 3/5 | N 0/5 | N 0/5 | N 0/5 |
| adapter-no-credit | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 | N 0/5 |
| observer-credit | Y 0/5 | Y 5/5 | N 5/5 | N 0/5 | Y 0/5 | N 0/5 |
| observer-no-credit | N 0/5 | N 0/5 | N 5/5 | N 0/5 | N 0/5 | N 0/5 |
| strategy-credit | Y 0/5 | Y 5/5 | Y 5/5 | Y 5/5 | N 0/5 | N 5/5 |
| strategy-no-credit | N 0/5 | N 5/5 | N 5/5 | N 0/5 | N 0/5 | N 0/5 |

## Primary category and twin discrimination

| Pair | Credit primary category | Primary fired on credit twin | Twin discriminated |
| --- | --- | --- | --- |
| adapter | abstraction | no | FAIL |
| observer | modularity | yes | PASS |
| strategy | configurability | yes | PASS |
