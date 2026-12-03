# Sprint 2 evaluation: results and interpretation

Follows the [Sprint 2 pre-registration](README.md#sprint-2-pre-registration),
signed off on Dec 2 2026 before any Sprint 2 run. Sprint 1 results are in
[sprint-1-results.md](sprint-1-results.md).

> **Status: partial.** The labels, agreement, adjudication, guide changes and
> the Sprint 1 re-score are final. The two pre-registered Sprint 2 runs have
> not been made yet: the first attempt was rejected by the API (invalid key)
> before any call was billed. Every section marked **PLACEHOLDER** is filled in
> once those runs exist.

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

## Sprint 2 runs — PLACEHOLDER

Pre-registered: Sonnet (`claude-sonnet-4-6`), temperature 0, 5 repeats, current
`main`.

| Run                                          | Folder                                                    | Calls | Cost      | Errors    |
| -------------------------------------------- | --------------------------------------------------------- | ----- | --------- | --------- |
| Per-category, 8 new items (`--items`)        | `runs/<date>-sonnet-4-6-per-category-new-items` (pending) | 320   | _pending_ | _pending_ |
| Single mode, all 14 items                    | `runs/<date>-sonnet-4-6-single` (pending)                 | 70    | _pending_ | _pending_ |
| Per-category pool (Sprint 1 reference + new) | `runs/<date>-sonnet-4-6-per-category-pooled` (pending)    | 560   | —         | —         |

DeepSeek Flash (optional) is skipped. Its runner code is not on `main`.

Estimated cost, from the Sprint 1 reference run's measured tokens per
character: per-category about $2.2–2.5, single mode about $1.0–1.2, so about
$3.2–3.7 in total. The hard stop is a projected $4.

## Headline: single vs per-category — PLACEHOLDER

| Metric (14 items, 6 categories, gold) | Single mode | Per-category (pooled) | Baseline                 |
| ------------------------------------- | ----------- | --------------------- | ------------------------ |
| Pair-level flip rate                  | _pending_   | _pending_             | < 5% (H1)                |
| Pooled pair-level F1                  | _pending_   | _pending_             | always-yes _pending_     |
| Pooled pair-level accuracy            | _pending_   | _pending_             | always-no _pending_      |
| Item-level accuracy                   | _pending_   | _pending_             | pattern oracle _pending_ |
| Primary category fires on credit twin | _pending_   | _pending_             | ≥ 2/3 (H2)               |
| Twin pairs discriminated              | _pending_   | _pending_             | ≥ 2/3 (H3)               |
| Latency per analysis, p95             | _pending_   | _pending_             | < 10 s (H6)              |
| Cost per analysis                     | _pending_   | _pending_             | —                        |

## Hypotheses H1 to H7 — PLACEHOLDER

| ID  | Single mode                        | Per-category (pooled) |
| --- | ---------------------------------- | --------------------- |
| H1  | _pending_                          | _pending_             |
| H2  | _pending_                          | _pending_             |
| H3  | _pending_                          | _pending_             |
| H4  | _pending_                          | _pending_             |
| H5  | _pending_                          | _pending_             |
| H6  | _pending_                          | _pending_             |
| H7  | _pending_ (`h7 <single> <pooled>`) | —                     |

## Sensitivity to the labeller — PLACEHOLDER

Each run is re-scored with `report --labels r1|r2|r3` (r3 covers the 6 Sprint 1
items only). A hypothesis whose result is the same under gold, r1 and r2 holds.
One that flips is reported here as label uncertainty, next to κ. Results under
r2 are marked as AI-labelled.

## Spend

| Item                                 | Cost      |
| ------------------------------------ | --------- |
| Failed first attempt (auth rejected) | $0.00     |
| Per-category run                     | _pending_ |
| Single-mode run                      | _pending_ |
| **Sprint 2 total**                   | _pending_ |
