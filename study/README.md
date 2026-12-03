# Pilot study

Measures how accurate, how stable, how fast and how expensive the Technical
Credit detector is on a small labelled dataset. The runner reuses the
production path: `buildContextFromSource` → `createUserPrompt` → `callClaude`,
as `analyseForTC` does.

Results and interpretation: [sprint-1-results.md](sprint-1-results.md).

This file is the pre-registration. The Sprint 1 dataset, labels, metrics and
hypotheses (from [Scope](#scope) on) were committed before the first billed
run and stay as they were. The [Sprint 2 pre-registration](#sprint-2-pre-registration)
below extends them and was signed off on Dec 2 2026, before any Sprint 2 run. The results of every run are committed
under `study/runs/`.

## Running it

```bash
npm ci
export ANTHROPIC_API_KEY=...        # or put it in the repo-root .env
npm run pilot -- run --mode per-category   # 6 items × 5 repeats × 8 heuristics = 240 calls
npm run pilot -- run --mode single         # 6 items × 5 repeats × 1 call = 30 calls
npm run pilot -- report study/runs/<run-id>   # re-score a run offline
npm run pilot -- report study/runs/<run-id> --labels r2   # re-score against label-r2.json
npm run pilot -- agreement r2       # Cohen's κ between label.json and label-r2.json
npm run pilot -- report <run-a> <run-b> --out study/runs/<pooled-id>   # pool runs into one result
npm run pilot -- h7 <single-mode-dir> <per-category-dir>   # evaluate H7 from two results
npm run pilot -- blind-export <export-dir>   # anonymised copy for a blind labeller
npm run pilot -- blind-import <export-dir> r2   # map their label-r2.json files back
npx jest src/study                  # offline unit tests, no API calls
```

| Option / variable | Default             | Meaning                                                                                                        |
| ----------------- | ------------------- | -------------------------------------------------------------------------------------------------------------- |
| `--repeats`       | 5                   | Analyses per item                                                                                              |
| `--mode`          | `single`            | `single` (one call per analysis, as the extension's default) or `per-category` (8 parallel calls per analysis) |
| `--concurrency`   | 2                   | Analyses in flight                                                                                             |
| `--items`         | all                 | Comma-separated item ids                                                                                       |
| `--out`           | `study/runs/<time>` | Output directory                                                                                               |
| `TC_MODEL`        | `claude-sonnet-4-6` | Model, resolved by `src/utils/claude.ts`                                                                       |
| `TC_TEMPERATURE`  | `0`                 | Temperature (`none` omits it)                                                                                  |

Each run writes `config.json` (mode, model, temperature, commit, items, repeats),
`calls.jsonl` (one line per call: verdict, error, latency, returned model,
tokens), `analyses.jsonl` (wall-clock time per analysis), `results.json` and
`results.md`. Token usage is captured through `setClaudeCallListener`, so cost
is measured, not estimated. In single mode each analysis is one call, so
`calls.jsonl` has one line per analysis with `heuristic: null`, the returned
`reportedCategory` and any valid ranked `alternatives`.

Only `run` makes API calls. `--labels <rater>` writes `results-<rater>.json`
and `results-<rater>.md` next to the run's `results.json`, so the gold-label
results are never overwritten.

**Pooling.** `report` with several run directories scores them as one result
and writes `config.json`, `results.json` and `results.md` into `--out`, leaving
the source runs untouched. It refuses runs that differ in mode, requested or
returned model, temperature or repeats, and runs that share an item, so no item
gets extra votes. `--labels` works on pools too.

**H7.** `h7` reads the `results.json` (or `results-<rater>.json` with
`--labels`) that `report` wrote in each directory, and refuses results that
aren't one single-mode and one per-category result over the same items and
scored categories.

**Blind labelling.** `blind-export` copies each item's Java file into a folder
named `item-<random hex>` with a blank `label-template.json`, plus
`INSTRUCTIONS.md` and the labelling guide. No folder or file name says which
twin is which. The key that maps folders to items is written outside the export
(default `<export-dir>-key.json`, or `--key <file>`): keep it from the
labeller. The labeller fills a `label-<rater>.json` in each folder.
`blind-import` validates every file, takes only the judgements (`tc`,
categories, design patterns, rationale, labeller), fills in the item's
identity from its `label.json`, and writes `study/items/<id>/label-<rater>.json`.
It never overwrites an existing rater file. Run `npm run format` before
committing the imported labels.

## Sprint 2 pre-registration

> **Signed off Dec 2 2026, before any Sprint 2 run.** This section is now frozen
> like the Sprint 1 one; later changes are added as dated amendments at its end.
> No Sprint 2 run starts before labeller 2 has finished and the gold labels are
> adjudicated. The decisions taken at sign-off are listed under
> [Decisions at sign-off](#decisions-at-sign-off).

Sprint 2 adds a single-output analysis mode and four twin pairs, and narrows
scoring to the categories a single class can show. H1 to H6 and their
thresholds are unchanged. H7 is new.

### Dataset and scored categories

- **Items:** 14 items, 7 twin pairs. The 3 Sprint 1 pairs, plus 4 pairs that
  each target a category with no positive item so far:

  | Pair           | Credit twin anchor | Primary category |
  | -------------- | ------------------ | ---------------- |
  | strategy       | `QuoteService`     | configurability  |
  | adapter        | `EmailNotifier`    | abstraction      |
  | observer       | `StockLevels`      | modularity       |
  | config-builder | `RateLimiter`      | configurability  |
  | immutable-api  | `PriceList`        | api-stability    |
  | retry-callback | `RemoteCalls`      | reusability      |
  | stats-hook     | `PriceCache`       | observability    |

- **Scored categories (6):** abstraction, modularity, api-stability,
  configurability, observability and reusability. That gives 14 × 6 = 84
  (item, category) pairs.
- **Left out:** automation and compliance-readiness. A single class cannot show
  either, and neither has a positive item. They are left out of every reported
  metric: pairs, pooled and per-category scores, the item-level verdict, flip
  rate, category drift and the baselines. Their prompts stay in the plugin, and
  in per-category runs their calls still count towards cost, tokens and the
  call count. The list is `SCORED_CATEGORIES` in `src/study/metrics.ts`, and
  every report states it.
- **Item-level verdict:** an item is predicted TC when any _scored_ category
  fires. In Sprint 1 any of the 8 categories counted.

### Analysis mode

`mode` is recorded in each run's `config.json` and compared as:

- **`per-category`:** one call per category, as in Sprint 1. The call for a
  category is that category's verdict.
- **`single`:** one call per analysis that returns at most one category. The
  reported category counts as yes and every other category as no, so
  pair-level metrics stay comparable with per-category runs. A reported
  category outside the scored 6, or one that isn't a category at all, counts
  as no for every category. An analysis whose call errored is an error vote
  for every category. Ranked `alternatives` are not scored.

Category drift is reported for per-category runs only.

### Labels and agreement

1. Labeller 1 finalises `label.json` for the 8 new items, using
   [labelling-guide.md](labelling-guide.md). These labels are an AI-assisted
   draft reviewed against the guide, marked `Labeller 1 (AI-assisted draft,
pending George's confirmation)`, and were committed before the export for
   labeller 2. The 6 Sprint 1 items keep their Sprint 1 labels.
2. **Labeller 2 is an AI model, not a person.** It labels all 14 items blind,
   working only from a `blind-export` folder: the Java files under random
   folder names, a blank template, the instructions and the labelling guide.
   It never sees `label.json`, the item or pair names, the key file, the prompts
   or any run output. Its labels are brought back with `blind-import` as
   `label-r2.json`, and every result that uses them says they come from an AI.
   A human blind labeller is still recommended; if one labels the export later,
   their set is added as another rater and reported next to the AI's.
3. George's set for the 6 Sprint 1 items is `label-r3.json`, a sensitivity
   check only: he had read the Sprint 1 labels, so it is not blind.
4. `npm run pilot -- agreement r2` reports raw Cohen's κ before any discussion:
   pooled over the 84 pairs, per category and on `tc`, with `unsure` both kept
   as a third value and excluded, plus every disagreement.
5. Disagreements are then adjudicated into `label.json`, the gold labels, and
   the guide is updated where a definition caused a disagreement. Because both
   labellers are AI-assisted, κ measures agreement between two readings of the
   guide, not between two independent human experts, and is reported that way.

Headline numbers are scored against the gold labels. Every run is also
re-scored offline against each labeller on their own with
`report --labels <rater>`. A hypothesis that passes or fails the same way under
every labeller holds. One that flips is reported as label uncertainty, next to
κ.

### Hypotheses

H1 to H6 keep their Sprint 1 statements and thresholds and are evaluated
mechanically for every run, over the 6 scored categories. H2 and H3 are
ratios, so they scale from 3 pairs to 7.

| ID  | Hypothesis                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| H7  | On the same items, single-mode pooled pair-level F1 beats per-category pooled F1, and single-mode pooled accuracy beats always-no accuracy |

H7 passes only if both parts hold, on the 14 items and 6 scored categories,
scored against the adjudicated gold labels, with Sonnet at temperature 0 and 5
repeats on both sides. It is also re-scored against each labeller on their own.

H7 compares two results. The per-category side pools one Sprint 1
per-category Sonnet run (the 6 Sprint 1 items) with a new per-category run on
the 8 new items, rather than paying to rerun the old items. The Sprint 1 run is
`study/runs/2026-11-17-sonnet-4-6-5fedccc`, the reference run of
[sprint-1-results.md](sprint-1-results.md), fixed here before any Sprint 2
run:
`report <sprint-1-run> <new-run> --out <pooled>`. `h7 <single-mode-run> <pooled>`
then evaluates it mechanically (`evaluateH7` in `src/study/metrics.ts`).
Pooling needs the same model, temperature and repeats, and the two Sprint 1
Sonnet runs can't be pooled with each other because they share items.

### Planned runs (temperature 0, 5 repeats)

`npm run pilot -- run` defaults to `--mode single`, so the per-category run
must pass `--mode per-category` explicitly.

| Run                                                  | Calls | Approx. cost |
| ---------------------------------------------------- | ----- | ------------ |
| Per-category, Sonnet, 8 new items only (`--items`)   | 320   | $2.20        |
| Single mode, Sonnet, all 14 items                    | 70    | $0.50        |
| Single mode, DeepSeek Flash, all 14 items (optional) | 70    | under $0.05  |

### Decisions at sign-off

- **Single-mode prompt.** The wording in `src/prompts/singleModePrompt.ts` is
  approved with two changes made after review, before any run:
  - The payoff test no longer gives example mechanisms ("an interface with one
    hard-wired implementation", "listeners registered at runtime" and
    similar), because they described how the twins were built.
  - The six categories are listed in a fixed order per type, from a hash of
    the type name, instead of one global order with abstraction first. Repeats
    of an item see the same prompt, and twins that share an anchor name share
    an order. Each single-mode call records `categoryOrder` in `calls.jsonl`.
- **Item-level verdict.** A class counts as predicted TC only when one of the
  6 scored categories fires, in both modes.
- **Sprint 1 reporting.** Sprint 1 runs are reported twice: as committed, over
  the original 8 categories, and re-scored over the 6. Re-scored, the Sonnet
  run's F1 goes from 26.7% to 28.6% and accuracy from 76.1% to 70.6%, against
  85.3% for always-no. The DeepSeek Flash run's flip rate rises above 5%, so
  its H1 flips from pass to fail. The committed Sprint 1 `results.*` files are
  left as they were.
- **H7 pool.** The Sprint 1 side of H7 is
  `2026-11-17-sonnet-4-6-5fedccc` (see [Hypotheses](#hypotheses)).
- **Labellers.** Labeller 1 is an AI-assisted draft pending George's
  confirmation; labeller 2 is an AI working blind from the anonymised export;
  George's Sprint 1 set is `label-r3.json`. A human blind labeller is still
  recommended.

### Sprint 2 threats to validity

These add to the Sprint 1 [threats](#threats-to-validity).

- **AI labellers.** Labeller 2 is an AI, and labeller 1 is AI-assisted. Their
  agreement may be inflated by shared model biases, and neither replaces a
  human expert. Results say so wherever they use these labels.
- **Category order.** Only 8 anchor names seed the order, so the first slot is
  not balanced across categories. `PriceList` (primary api-stability) lists
  api-stability first. The seed was not re-picked, because that would tune on
  the evaluation items. `categoryOrder` allows a post-hoc position check.
- **Criteria leakage.** The OPRO-tuned criteria shared by both modes still name
  concrete signs, such as injected collaborators and registered listeners,
  that resemble how the twins were built. They affect both modes equally.
- **Mixed run dates.** The per-category side of H7 pools a Sprint 1 run from
  Nov 17 2026 with a new run, so model drift between the dates could affect
  the comparison. The returned model id is logged per call.

## Scope

Three GoF pattern pairs, the plan's fallback scope. Each pair has a **credit**
twin, where the pattern pays off, and a **no-credit** twin, a look-alike where
it does not.

| Pair     | Credit twin (primary category)                                                    | No-credit twin                                                    |
| -------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| strategy | `QuoteService` picks an injected `RateRule` from a property (configurability)     | Same shape, but one `RateRule` built inline with `new`, no config |
| adapter  | `EmailNotifier` implements a domain `Notifier` over a vendor client (abstraction) | `EmailSender` forwards vendor calls one-for-one, no interface     |
| observer | `StockLevels` with runtime subscribe/unsubscribe of listeners (modularity)        | Same shape, but one listener hard-wired with `new`                |

The analysed construct (the anchor) is the public class in each file. Only the
anchor's source, its imports and its tree-sitter metrics reach the model, as in
the extension.

### Leak reduction

- No comments in any item, and a single neutral package (`app`). Domain-named
  packages are a modularity signal in the current prompts.
- Neutral type names: no `Strategy`, `Adapter`, `Observer`, `Builder` or
  similar suffixes, which the abstraction prompt rewards directly.
- Twins match in size: anchors within 30% of each other's line count (checked by
  `src/study/labels.test.ts`). Two of three no-credit twins keep the pattern's
  structure (interface plus implementation), so the detector cannot win by
  spotting an interface.

## Labels

One `label.json` per item, validated by `src/study/labels.ts`. Labels have three
dimensions, so the dataset survives the upstream move from 8 TC categories to
GoF categories and patterns (cielbellerose/TechnicalCredit#145):

1. **`tc`**: item-level yes/no. This is the twin contrast and does not depend
   on the taxonomy.
2. **`categories`**: `yes`, `no` or `unsure` for **every** one of the 8 current
   categories. A construct can carry several kinds of credit, so scoring a
   single category would count correct secondary firings as false positives.
   `unsure` pairs are excluded from precision and recall.
3. **`designPatterns`**: the GoF patterns the anchor structurally plays a central
   role in, whether or not they pay off. This is the PR #145 taxonomy. It also
   drives the pattern-presence baseline.

Labels were written by one person (the study author) before any run, from the
code and the category definitions in `src/prompts/heuristics/`, and each label
records a rationale.

## Metrics

Unit of analysis: the **(item, category) pair**, 6 × 8 = 48 pairs. For each pair,
the detector's answer is the majority vote of `is_tc_candidate` across repeats
for that category's call. Ties and pairs where every call errored are unscored.

- **Flip rate (headline):** share of pairs with at least 2 valid votes whose
  repeats disagree. Also reported at item level.
- **Pooled precision, recall, F1, accuracy (headline):** over all scored pairs.
  Per-category results are shown as raw counts only; with one positive item
  per category, percentages would not mean much.
- **Item-level accuracy:** an item is predicted TC when any category fires
  (majority across repeats). This matches what the user sees: any annotation at
  all.
- **Primary-category hit:** on credit twins, did the call for the labelled
  primary category fire?
- **Twin discrimination:** per pair, the primary category fires on the credit
  twin and not on its no-credit twin.
- **Mean categories firing per analysis:** credit vs. no-credit twins.
- **Category drift:** share of fired answers whose `category` field differs
  from the heuristic that was asked.
- **Cost** (measured tokens × list price, `src/study/pricing.ts`), **latency**
  (p50/p95 per analysis), and the **error rate**.

### Baselines

| Baseline                | Level | Prediction                                    |
| ----------------------- | ----- | --------------------------------------------- |
| Always yes / always no  | pair  | Every category fires / none fires             |
| Always yes / always no  | item  | Every item is TC / none is                    |
| Pattern-presence oracle | item  | TC exactly when `designPatterns` is non-empty |

The pattern-presence oracle is a perfect pattern detector. Beating it means the
detector separates credit from mere pattern use, which the plan calls the core
question ("pattern detection is not credit detection").

## Hypotheses (pre-registered)

Thresholds are fixed in `evaluateHypotheses` (`src/study/metrics.ts`) and
evaluated mechanically for every run.

| ID  | Hypothesis                                                                                  |
| --- | ------------------------------------------------------------------------------------------- |
| H1  | Flip rate is below 5% of (item, category) pairs (doc target)                                |
| H2  | The primary category fires on at least 2 of 3 credit twins                                  |
| H3  | In at least 2 of 3 pairs, the credit twin's primary fires and the no-credit twin's does not |
| H4  | Pooled pair-level F1 beats always-yes, and accuracy beats always-no                         |
| H5  | Item-level accuracy beats the pattern-presence oracle                                       |
| H6  | p95 latency per analysis is below 10 s (doc target)                                         |

## Threats to validity

- **Construction bias:** the same person wrote the twins and their labels. The
  dataset is synthetic and built to target labels. No second labeller was
  available for the pilot, so labeller agreement is not reported.
  Mitigations: labels and rationales were committed before the run, and
  ambiguous verdicts are labelled `unsure` instead of being forced.
- **Small n:** 6 items and 48 pairs. Results are indicative. Per-category
  numbers are counts, not estimates, and five categories have no positive item
  at all (only their false positives are observable).
- **Synthetic code:** short, clean classes may not transfer to real
  repositories. The previous manual run on iluwatar/java-design-patterns is
  anecdotal support only.
- **Size and structure confounds:** reduced but not removed. Credit twins still
  have more implementations in the same file. The model only sees the anchor
  class, though.
- **Temperature:** runs use the configured default (0). Flip rate at the API
  default temperature of 1 would likely be higher.
- **Model drift:** the model id the API returned is logged per call, and
  results are tied to the run date.
- **Taxonomy change:** PR #145 replaces the 8 categories with GoF categories.
  Pair-level results apply to today's detector. The item-level and twin
  results, and the `designPatterns` labels, carry over.

## Budget

At list price for `claude-sonnet-4-6` ($3 / $15 per million tokens), a call
costs about $0.01–0.02, so the full pilot (240 calls) is expected to cost
**under $5**. That is inside the plan's $11 estimate for a larger set. The run
report states the measured cost.
