# TechnicalCredit

A VS Code extension that finds **Technical Credit** in Java code with Claude and
records it as a compilable `@TechnicalCredit` annotation, plus a pre-registered
benchmark that measures how accurate that detection is. Technical credit is the
positive counterpart to technical debt: design decisions, such as an abstraction
layer, a plug-in point or structured instrumentation, that make later change
cheaper. Debt has detectors like SonarQube; credit has none, so good design stays
invisible and its value is hard to argue for. Put the cursor in a class, run
**Analyse for TC**, and the extension proposes an annotation that names the
benefit, the conditions under which it pays off and the code evidence. You
accept or dismiss it, and can turn it into a linked Architecture Decision Record
(ADR). On our 14-item twin benchmark, the default single-output mode reaches
pair-level F1 of 77.8% and accuracy of 95.1%, above an always-no baseline
(87.8%), at about $0.014 per analysis.

| Deliverable   | Link                                                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Final report  | [report/technical-credit-report.pdf](report/technical-credit-report.pdf) (LaTeX source in [report/](report/))                           |
| Final slides  | [edward40.com/TC-slide/final](https://edward40.com/TC-slide/final/) ([PDF](https://edward40.com/TC-slide/final/final-presentation.pdf)) |
| Demo video    | [final-demo.mp4](https://edward40.com/TC-slide/final/video/final-demo.mp4)                                                              |
| Study method  | [study/README.md](study/README.md) (pre-registration) and [study/labelling-guide.md](study/labelling-guide.md)                          |
| Study results | [study/sprint-1-results.md](study/sprint-1-results.md) and [study/sprint-2-results.md](study/sprint-2-results.md)                       |

Contents: [Background](#background) · [Install](#install) · [Run](#run) ·
[Test](#test) · [Study and data](#study-and-data) ·
[Results summary](#results-summary) · [Repository layout](#repository-layout) ·
[Limitations](#limitations) · [Follow-ups](#follow-ups)

## Background

The extension started as the TC Annotation Project for Advanced Software
Development by Dharana, Kinsey, Benedikt and Rowan
([cielbellerose/TechnicalCredit](https://github.com/cielbellerose/TechnicalCredit)),
described in the APSEC 2026 draft _Towards Automatic Identification of Technical
Credit_. This repository is the continuation by the TechnicalCredit team: Shilin
Zhu, George Lin, Minyan Xu and Fengying Zeng. It makes the
extension reliable to use and package, adds the single-output mode, TC-ADR
fields and ADR creation, and builds the benchmark that answers the draft's
accuracy (RQ2) and consistency (RQ3) questions.

Sources:

- I. Gorton, A. Bucaioni, P. Pelliccione,
  ["Technical Credit"](https://cacm.acm.org/opinion/technical-credit/), _CACM_
  68(2), 2025, [doi:10.1145/3690043](https://doi.org/10.1145/3690043). The
  definition and the payoff test: "a design decision yields technical credit
  upon its utilization".
- A. Bucaioni, I. Gorton, P. Pelliccione,
  ["Technical Credit: Industry Views on Benefits and Barriers"](https://conf.researchr.org/details/icse-2026/icse-2026-software-engineering-in-practice/12/Technical-Credit-Industry-Views-on-Benefits-and-Barriers),
  ICSE 2026 SEIP.
- I. Gorton,
  ["A Research Agenda for Technical Credit: Giving Software Quality a Language"](https://medium.com/@i.gorton/a-research-agenda-for-technical-credit-giving-software-quality-a-language-e9ad62a0cbf9).
- [OPRO: Large Language Models as Optimizers](https://arxiv.org/pdf/2309.03409),
  the basis of the prompt optimisation in `scripts/opro.ts`.
- [A bot for recognising Technical Debt](https://arxiv.org/abs/2605.29869),
  prior art on automated detection, provided by Ian Gorton.
- [TC-ADR Manager](https://github.com/technicalcredit/TC-ADR-Manager), whose
  `tc-*` ADR fields and status vocabulary the annotations follow.

The project reference sheet defines eight categories: abstraction, modularity,
API stability, automation, compliance readiness, observability, configurability
and reusability. The APSEC draft adds a ninth, knowledge preservation, which has
no prompt yet.

Earlier project documents: [Overleaf](https://www.overleaf.com/read/gwfmbbtnpgnt#db500d)
and [Google Slides](https://docs.google.com/presentation/d/1WZ43UPL2MukiH-vXycmLBrYOlTSiQpsbuTnpMLBEbaI/edit?slide=id.g3e88f8db96b_0_5#slide=id.g3e88f8db96b_0_5).

## Install

### Prerequisites

- [VS Code](https://code.visualstudio.com/) `^1.138.0`
- [Node.js](https://nodejs.org/) 22.13 or later in the 22.x line (CI uses
  `22.x`), npm and Git
- An [Anthropic API key](https://console.anthropic.com/). Analysis calls the
  Claude API. Building, packaging, the offline tests and every offline study
  command work without one.

### Build from source

```bash
git clone https://github.com/SASUKE40/technicalcredit.git
cd technicalcredit
npm ci            # installs the versions in package-lock.json
npm run compile   # type-check, lint, then bundle into dist/
```

### Package and install the VSIX

```bash
npm run vsix      # writes technicalcredit-0.0.1.vsix (about 250 KB, 9 files)
code --install-extension technicalcredit-0.0.1.vsix
```

`npm run vsix` runs the production build first. The package contains only
`dist/` (the bundle and the two tree-sitter WebAssembly grammars), the manifest,
the README, the changelog and the licence. `.env`, `src/`, `study/` and `scripts/` are excluded
by `.vscodeignore`. You can also install the file from the Extensions view with
**… → Install from VSIX…**.

### API key

Run **Technical Credit: Set API Key** from the Command Palette and paste your
key. It is stored in VS Code SecretStorage, not in settings or files.
**Technical Credit: Clear API Key** removes it.

If no key is stored, the extension falls back to the `ANTHROPIC_API_KEY`
environment variable of the VS Code process. The pilot runner, OPRO and the
live Jest tests read `ANTHROPIC_API_KEY` from the environment or from a `.env`
file in the repository root:

```bash
echo 'ANTHROPIC_API_KEY=sk-ant-...' > .env
```

`.env` is git-ignored and excluded from the VSIX. **Never commit `.env`**, and
never paste the key into issues, logs or committed run output.

## Run

### From source or from the VSIX

- **VSIX:** install it as above and open any Java project.
- **From source:** open the repository in VS Code and press **F5** (the **Run
  Extension** launch configuration). This builds the extension and opens an
  **Extension Development Host** window. The watch task rebuilds as you edit.

The extension activates on Java files only.

### Commands

| Command                                                                      | Where                                    | What it does                                                          |
| ---------------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------- |
| **Analyse for TC** (`technicalcredit.analyseForTC`)                          | Editor right-click menu, Command Palette | Analyses the type around the cursor and previews any annotation       |
| **Technical Credit: Accept** / **Dismiss**                                   | CodeLens above a preview                 | Keeps or removes one previewed annotation                             |
| **Technical Credit: Create ADR from Annotation** (`createAdrFromAnnotation`) | **Create ADR** CodeLens, Command Palette | Writes an ADR prefilled from an accepted annotation and links the two |
| **Technical Credit: Set API Key** / **Clear API Key**                        | Command Palette                          | Stores or removes the key in SecretStorage                            |

### Analysing a class

1. Open a Java file and put the cursor inside a class, interface, enum or
   record, or one of its methods or fields. The analysis always targets the
   enclosing type.
2. Right-click and choose **Analyse for TC**.
3. A tree-sitter Java parser extracts the type's source, imports and structural
   metrics (fields, methods, nested types). The prompt carries the file name
   only, never its folders.
4. If the type carries credit, a dimmed `@TechnicalCredit` preview appears above
   it with **Accept** and **Dismiss** CodeLenses. Otherwise a notification says
   that no TC was detected in that type.

While a type is being analysed, analysing it again shows a progress reminder
instead of starting a second analysis. Other types can still be analysed.

### Analysis mode

`technicalcredit.analysisMode` picks one of two detectors. Both reuse the
category criteria in `src/prompts/heuristics/`.

- **`single`** (default): one Claude call weighs six categories (abstraction,
  modularity, API stability, configurability, observability and reusability)
  against an explicit payoff test: which change does this make cheaper, and is
  the mechanism used? It returns at most one annotation, plus up to two ranked
  alternative categories that are shown beside the preview but never inserted.
  Automation and compliance readiness are left out because a single class cannot
  show them.
- **`per-category`**: eight Claude calls run in parallel, one per category,
  including automation and compliance readiness. Every category that fires
  becomes its own annotation. This is the original design, kept for comparison.

| Setting                        | Default             | Env override     | Description                                                                       |
| ------------------------------ | ------------------- | ---------------- | --------------------------------------------------------------------------------- |
| `technicalcredit.analysisMode` | `single`            | —                | `single`: one call, at most one annotation; `per-category`: one call per category |
| `technicalcredit.model`        | `claude-sonnet-4-6` | `TC_MODEL`       | Claude model ID used for every call                                               |
| `technicalcredit.temperature`  | `0`                 | `TC_TEMPERATURE` | Sampling temperature; `null` (or `none` in the env var) omits it                  |

Every call logs the requested model, the model ID the API returned, token usage
and latency to the **TechnicalCredit** output channel.

### Annotation lifecycle

- **Preview.** Previews are tracked through edits above them. They survive
  closing the editor and reloading the window. Analysing the same type again
  replaces its previews, and previews on other types are kept.
- **Accept** keeps the annotation, undimmed. The extension makes it compile: it
  reuses a `@interface TechnicalCredit` in the same package, imports one from
  another package, or generates `TechnicalCredit.java` next to the file. A type
  generated by an earlier version gains the `confidence` and `status` elements
  it lacks; a hand-written type is left alone.
- **Dismiss** removes the preview.
- Categories a type is already annotated with are not asked about again, and
  existing annotations are stripped from the context sent to the model.

An accepted annotation is plain Java:

```java
@TechnicalCredit(
    benefit = "Callers depend on Shape, so new shapes need no call-site changes.",
    category = "abstraction",
    conditions = "Realised when a second shape is added.",
    signals = {"interface-contract", "polymorphic-collections"},
    adr = "ADR-0003",
    confidence = 4,
    status = "anticipated")
public interface Shape { ... }
```

- **`status`** uses the TC-ADR vocabulary: `anticipated`, `realised`,
  `partial`, `not-yet-assessable` or `failed`. Credit exists only once it is
  used, so every new annotation is `anticipated`. Update it by hand as the
  credit pays off or fails.
- **`confidence`** runs from 1 (low) to 5 (high). The detector does not estimate
  it, so new annotations leave it out (the type's default, `0`, means not
  assessed), and **Create ADR** asks for it.
- **`signals`** is the code evidence behind the verdict, not TC-ADR's
  realisation signals.

Annotations written before `confidence` and `status` existed still parse, as
does the legacy `@TechnicalCredit({ key: 'value' })` form.

### ADRs and TC-ADR

**ADR matching.** If the first workspace folder has ADR markdown files under
`docs/`, each candidate is matched against them in a follow-up Claude call. A
clear match fills `adr = "ADR-nnnn"`; otherwise no `adr` element is written.

**Create ADR.** An accepted annotation that links no ADR gets a **Create ADR**
CodeLens. The same command runs from the Command Palette with the cursor on an
annotation. It:

1. asks for a confidence if the annotation has none;
2. writes a [MADR](https://adr.github.io/madr/)-style ADR next to the existing
   ones, following their folder, numbering and zero-padding, or
   `docs/adr/0001-….md` when there are none. Its `tc-category`, `tc-benefit`,
   `tc-conditions`, `tc-evidence`, `tc-confidence`, `tc-status` and `tc-code`
   frontmatter are prefilled from the annotation, and the body links to the
   annotated class and line;
3. adds `adr = "ADR-nnnn"` (and the confidence) to the annotation, using the id
   that ADR matching gives the file, so the annotation and the ADR point at each
   other. Later analyses can match new candidates against it.

## Test

### Offline checks (free; run them on every change)

```bash
npm run tsc:check      # type-check
npm run lint:check     # ESLint, zero warnings tolerated
npm run format:check   # Prettier, including markdown and JSON
npm run test:offline   # builds dist/, then every Jest suite except *.live.test.ts
```

These need no API key and no `.env`. `test:offline` currently runs 19 suites
and 231 tests in a few seconds. CI runs `tsc-check`, `lint-check`,
`format-check` and the offline tests on every pull request
(`.github/workflows/`). Use `npm run format` and `npm run lint:fix` to fix
formatting and lint problems.

### Live tests (billed)

> **`npm test` is billed.** It runs every suite, including the live heuristic
> tests, which call the real Claude API on every run and take minutes. Run it
> deliberately, for example once before a demo, not as a routine check. It needs
> `ANTHROPIC_API_KEY`.

Any suite that calls a paid API is named `*.live.test.ts`. Today the only live
suites are `src/test/creational/prototype/positive.live.test.ts` and
`negative.live.test.ts`. They send the Prototype fixtures through the
production path (`buildContextFromSource` → `createUserPrompt` → `callClaude`)
with the abstraction heuristic and assert on the parsed result, with a 60 s
timeout per test.

### Offline suites

Tests use Jest with `ts-jest` and match `src/**/*.test.ts`.

| Suite                                                                     | Covers                                                                                   |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `buildContextCore`, `context/typeDeclarations`, `userPrompts`             | vscode-free context building, type lookup and the user prompt (no folder names)          |
| `claudeClient`, `heuristicPrompts`                                        | Model, temperature and key resolution, error messages, every heuristic has real criteria |
| `detectCredit`, `analyseConcurrency`                                      | Single and per-category modes, alternatives, no overlapping analyses of one type         |
| `comment/*`                                                               | Annotation rendering, parsing (including old forms), the generated type, pending ranges  |
| `adr/newAdr`                                                              | ADR numbering, frontmatter, the code link and that ADR matching finds the created ADR    |
| `src/study/*` (`labels`, `agreement`, `blind`, `metrics`, `pool`, `opro`) | The dataset rules, Cohen's κ, blind export/import, scoring, pooling and OPRO fitness     |

## Study and data

The pilot study measures the detector on labelled twin classes through the same
production path as the extension. [study/README.md](study/README.md) is the
pre-registration: scope, metrics, baselines, hypotheses H1 to H7 and threats to
validity.

### Twin items: `study/items/`

Each folder is one item: a Java file whose public class is the analysed
**anchor**, plus its label files. Items come in pairs: a **credit** twin, whose
mechanism is used, and a size-matched **no-credit** look-alike with the same
shape and no payoff. Items have no comments, a single neutral package and no
pattern-revealing names, and twins are within 30% of each other's size (checked
by `src/study/labels.test.ts`).

| Pair           | Credit anchor   | Primary category | Added    |
| -------------- | --------------- | ---------------- | -------- |
| strategy       | `QuoteService`  | configurability  | Sprint 1 |
| adapter        | `EmailNotifier` | abstraction      | Sprint 1 |
| observer       | `StockLevels`   | modularity       | Sprint 1 |
| config-builder | `RateLimiter`   | configurability  | Sprint 2 |
| immutable-api  | `PriceList`     | api-stability    | Sprint 2 |
| retry-callback | `RemoteCalls`   | reusability      | Sprint 2 |
| stats-hook     | `PriceCache`    | observability    | Sprint 2 |

Folders are named `<pair>-credit` and `<pair>-no-credit`. The empty Java files
under `src/test/{behavioral,structural,creational}/` are GoF placeholders, not
study data.

### Label files

Every label gives `tc` (does the anchor carry credit?), a `yes`/`no`/`unsure`
value for all 8 categories, the primary category, the GoF patterns the anchor
plays a role in, a rationale and the labeller. Scoring uses the six categories a
single class can show; `unsure` pairs are left out.

| File            | Rater | Items | Who and how                                                                                                                                                                        |
| --------------- | ----- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label.json`    | Gold  | 14    | Adjudicated by AI from r1 and r2: each disagreement settled against the labelling guide, with the reason in the rationale. Headline results use these                              |
| `label-r1.json` | r1    | 14    | `label.json` as it stood before adjudication. Sprint 1 items: the study author, before any run. The 8 new items: an AI-assisted draft by labeller 1, pending George's confirmation |
| `label-r2.json` | r2    | 14    | An AI model labelling blind, from a `blind-export` folder holding only the Java files under random names, a blank template and the guide, imported with `blind-import`             |
| `label-r3.json` | r3    | 6     | George Lin, Sprint 1 items only. Not blind (he had read the Sprint 1 labels), so it is a sensitivity check                                                                         |

Raw agreement before adjudication, r1 vs r2: Cohen's κ = 0.76 over 84 pairs
(1.00 excluding `unsure`, 1.00 on `tc`). Both raters are AI-assisted and read the
same guide, so a human blind labeller is still recommended.

### Runs: `study/runs/`

Each run folder holds `config.json` (mode, model, temperature, commit, items,
repeats), the raw `calls.jsonl` (verdict, reported category, error, latency,
returned model and tokens per call), `analyses.jsonl`, and `results.json` and
`results.md` against the gold labels. `results-<rater>.*` are the same run
re-scored against one labeller.

| Folder                                          | What                                                                               |
| ----------------------------------------------- | ---------------------------------------------------------------------------------- |
| `2026-11-17-sonnet-4-6-5fedccc`                 | Sprint 1 reference: per-category, Sonnet 4.6, 6 items, 240 calls                   |
| `2026-11-17-sonnet-4-6`                         | Sprint 1 replication on identical code                                             |
| `2026-11-17-sonnet-4-6-5fedccc-rescored-6`      | The reference run re-scored over the 6 categories against gold and each rater      |
| `2026-11-18-deepseek-flash`, `-deepseek-v4-pro` | Sprint 1 model comparison (the DeepSeek runner code is not on `main`)              |
| `2026-12-02-sonnet-4-6-per-category-new-items`  | Sprint 2: per-category on the 8 new items, 320 calls                               |
| `2026-12-02-sonnet-4-6-per-category-pooled`     | The Sprint 1 reference pooled with the new-items run: per-category on all 14 items |
| `2026-12-02-sonnet-4-6-single`                  | Sprint 2: single mode on all 14 items, 70 calls                                    |
| `2026-12-02-sonnet-4-6-single-sprint-1-items`   | The single-mode run's 6 Sprint 1 items, for the r3 check                           |

### Labelling guide

[study/labelling-guide.md](study/labelling-guide.md) is what labellers apply. It
quotes the CACM definition and payoff test, gives a definition, the change made
cheaper and positive and negative signs for each category, and sets the
protocol: label blind, judge only the anchor, and don't use the prompts as the
definition. Its dated "Changes" section records what adjudication clarified.

### Pilot commands

```bash
npm run pilot -- --help
```

Only `run` calls the API. Everything else is offline and free.

| Command                                                                                       | What it does                                                                                                       |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `run [--mode single\|per-category] [--repeats 5] [--items a,b] [--concurrency 2] [--out dir]` | **Billed.** Analyses items and writes a run folder (default `study/runs/<timestamp>`)                              |
| `report <run> [--labels <rater>]`                                                             | Re-scores a run; with `--labels`, writes `results-<rater>.*` next to the gold results                              |
| `report <run> <run> --out <dir>`                                                              | Pools runs on disjoint items into one result. Refuses runs that differ in mode, model, temperature or repeats      |
| `h7 <single-mode-dir> <per-category-dir> [--labels <rater>]`                                  | Evaluates H7 from the `results.json` that `report` wrote in each folder                                            |
| `agreement <rater>`                                                                           | Cohen's κ between `label.json` and `label-<rater>.json`: pooled, on `tc` and per category, plus every disagreement |
| `blind-export <dir> [--key <file>]`                                                           | Copies every item under a random id with a blank template and instructions; the key goes to `<dir>-key.json`       |
| `blind-import <dir> <rater> [--key <file>]`                                                   | Maps each folder's `label-<rater>.json` back to `study/items` using the key                                        |

`--mode` defaults to `single`, like the extension. Model and temperature come
from `TC_MODEL` and `TC_TEMPERATURE` (defaults `claude-sonnet-4-6` and `0`).

`agreement` compares against the current `label.json`, which is now the
adjudicated gold. To reproduce the raw pre-adjudication κ, put r1 back
temporarily:

```bash
for d in study/items/*/; do cp "$d/label-r1.json" "$d/label.json"; done
npm run pilot -- agreement r2     # pooled κ 0.76, 1.00 excluding unsure
npm run pilot -- agreement r3     # pooled κ 0.68, 0.80 excluding unsure
git checkout -- study/items
```

To run a blind labelling round, `blind-export` to a folder outside the repo,
hand only that folder to the labeller (they follow its `INSTRUCTIONS.md` and
write `label-<rater>.json` in each item folder), keep the key yourself, then
`blind-import` and run `npm run format` before committing.

### Reproducing the results

**Offline, free:** re-score the committed runs. Each command reproduces the
committed `results.json`.

```bash
# Sprint 1, re-scored over 6 categories (F1 37.5%, accuracy 72.2%)
npm run pilot -- report study/runs/2026-11-17-sonnet-4-6-5fedccc --out /tmp/rescored-6

# Sprint 2 per-category pool, single mode, and H7 (PASS: F1 77.8% vs 37.8%)
npm run pilot -- report study/runs/2026-11-17-sonnet-4-6-5fedccc \
  study/runs/2026-12-02-sonnet-4-6-per-category-new-items --out /tmp/pooled
npm run pilot -- report study/runs/2026-12-02-sonnet-4-6-single
npm run pilot -- h7 study/runs/2026-12-02-sonnet-4-6-single \
  study/runs/2026-12-02-sonnet-4-6-per-category-pooled

# Sensitivity to the labeller
npm run pilot -- report study/runs/2026-12-02-sonnet-4-6-single --labels r2
npm run pilot -- h7 study/runs/2026-12-02-sonnet-4-6-single \
  study/runs/2026-12-02-sonnet-4-6-per-category-pooled --labels r1
```

`report <run>` without `--out` rewrites that run's `results.*` in place, so
`git status` shows whether anything changed. Sprint 1's committed
`results.*` used the 8 categories and the Sprint 1 labels; current `main` scores
6 categories against gold, so re-score Sprint 1 runs with `--out` as above.

**New runs, billed** (Sonnet 4.6, temperature 0, 5 repeats; measured costs):

| Run                                 | Command                                                                                                                                                                                                                              | Calls | Cost  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- | ----- |
| Sprint 1, per-category, 6 items     | `npm run pilot -- run --mode per-category --items adapter-credit,adapter-no-credit,observer-credit,observer-no-credit,strategy-credit,strategy-no-credit`                                                                            | 240   | $1.66 |
| Sprint 2, per-category, 8 new items | `npm run pilot -- run --mode per-category --items config-builder-credit,config-builder-no-credit,immutable-api-credit,immutable-api-no-credit,retry-callback-credit,retry-callback-no-credit,stats-hook-credit,stats-hook-no-credit` | 320   | $2.73 |
| Sprint 2, single mode, all 14 items | `npm run pilot -- run --mode single`                                                                                                                                                                                                 | 70    | $0.96 |

Total spend was $3.40 in Sprint 1 (two Sonnet runs and a smoke test) and $3.69
in Sprint 2, against an $11 budget. Model output can change over time, so new
runs may differ slightly; every call logs the model ID the API returned. The
DeepSeek runs used runner code that is not on `main`.

### OPRO

`npm run opro` tunes the heuristic criteria and the shared system prompt with
OPRO. Candidates are scored on pooled pair-level F1 over a held-out split of
`study/items` (split by pair, fixed seed), with a flip rate of at most 5% as a
hard constraint, and use the production output format. Results go to
`dist/opro-results.json`.

It refuses to run with fewer than 20 study items, because the held-out split
would be too small and the tuned prompts would be fitted to the items the study
evaluates on. With today's 14 items it stops before making any call:

```bash
npm run opro -- --help
npm run opro      # "Only 14 study items; OPRO needs at least 20 ..."
```

`--allow-small-dataset` overrides this, but the results are marked contaminated
and must not be reported. The prompts in `src/prompts/heuristics/` are
OPRO-tuned; propose changes rather than hand-editing them.

## Results summary

Full numbers: [sprint-1-results.md](study/sprint-1-results.md),
[sprint-2-results.md](study/sprint-2-results.md) and the
[report](report/technical-credit-report.pdf).

**Sprint 1** (per-category, 6 items, 8 categories, temperature 0, 240 calls per
model):

| Model             | Flip rate | Pair F1 | Pair accuracy | Item accuracy | Cost / analysis |
| ----------------- | --------- | ------- | ------------- | ------------- | --------------- |
| Claude Sonnet 4.6 | 2.1%      | 26.7%   | 76.1%         | 4/6           | $0.055          |
| DeepSeek Flash    | 4.2%      | 47.1%   | 80.4%         | 4/6           | $0.002          |
| DeepSeek V4 Pro   | 0.0%      | 50.0%   | 82.6%         | 4/6           | $0.006          |

The detector was stable but not accurate. No model beat always-no on accuracy
(89.1%) or a pattern-presence oracle at item level (4/6). Look-alikes with a
pattern's shape were flagged every time, and 62% of Sonnet's positive answers
named a different category from the one asked about.

**Sprint 2** (Sonnet 4.6, 14 items, 6 categories, gold labels):

| Metric              | Single mode | Per-category (pooled) | Baseline         |
| ------------------- | ----------- | --------------------- | ---------------- |
| Pair-level F1       | **77.8%**   | 37.8%                 | always-yes 21.7% |
| Pair-level accuracy | **95.1%**   | 72.0%                 | always-no 87.8%  |
| Item-level accuracy | 13/14       | 10/14                 | oracle 9/14      |
| Flip rate           | 0.0%        | 1.2%                  | < 5%             |
| Latency p95         | 11.1 s      | 11.8 s                | < 10 s           |
| Cost per analysis   | $0.014      | $0.063                | —                |

Single mode passes H1 to H5 and H7 and fails H6 (latency). It is the first
configuration to beat always-no. No hypothesis outcome changes when the runs are
scored against r1 or r2 instead of gold.

## Repository layout

```
src/
├── extension.ts              # Entry point: init parser + register commands
├── registry.ts               # Wires up commands and CodeLens providers
├── analyse.ts                # Command: builds context, previews annotations
├── createAdr.ts              # Command + CodeLens: create an ADR from an annotation
├── detectCredit.ts           # vscode-free detector: single and per-category modes
├── claudeSettings.ts         # Settings + SecretStorage key → Claude client; key commands
├── context/                  # Cursor → AST → construct metrics
│   ├── buildContext.ts
│   ├── findAdrs.ts           # Scans docs/ for ADR markdown + tc-* frontmatter
│   └── javaParser/           # Tree-sitter init + metric extraction
├── adr/newAdr.ts             # Plans and renders an ADR prefilled from an annotation
├── comment/                  # TCResult, annotation rendering and parsing, previews
├── prompts/
│   ├── systemPrompt.ts       # Shared TC schema / response format
│   ├── singleModePrompt.ts   # One prompt over the six in-scope categories
│   ├── userPrompts.ts        # Builds the user message from context
│   ├── adrPrompt.ts          # Prompt for matching a candidate to an ADR
│   └── heuristics/           # 8 category-specific prompts (OPRO-tuned)
├── utils/claude.ts           # Claude API client (config, errors, timeout, JSON prefill)
├── study/                    # Pilot runner, metrics, agreement, pooling, blind labelling, OPRO fitness
└── test/                     # Jest tests + Java fixtures
scripts/                      # pilot.ts and opro.ts entry points
study/                        # Items, runs, labelling guide, pre-registration, results
report/                       # Final report: LaTeX source, bibliography and PDF
.github/workflows/            # tsc, lint, format and offline test checks
```

`CLAUDE.md` holds the repository conventions (branching, commit messages, code
style and guardrails).

## Limitations

- **Small, synthetic benchmark.** 14 hand-written items, about one positive item
  per category, written by the team that labelled them. Results are indicative
  and may not transfer to real repositories.
- **AI-assisted labels.** The blind labeller is an AI model, r1 on the new items
  is AI-assisted, and the gold labels were adjudicated with AI. No human blind
  labeller has been run yet.
- **Single class, single file, Java only.** Credit that spans files, lives in
  build or CI configuration, or needs a product roadmap to judge is invisible.
  Automation and compliance readiness are therefore not scored.
- **Latency.** Both modes miss the 10 s p95 target (11.1 s and 11.8 s). Each
  analysis needs network access and a key, and makes one call in single mode or
  eight in per-category mode (30 s timeout each), plus one call per candidate
  when ADRs are present. Results are not cached.
- **Single mode reports one category,** so it cannot report a class's secondary
  credit (recall 70%).
- **8 of the 9 reference categories have prompts;** knowledge preservation has
  none.
- **ADR discovery** reads markdown under `docs/` in the first workspace folder
  only.
- **Little live test coverage.** Only the Prototype fixtures exercise a
  heuristic against the real API. Accuracy is measured by the study instead.

## Follow-ups

- **A human blind labeller** for all 14 items, and κ against the AI labels.
- **A history-labelled open-source benchmark:** a construct counts as credit
  when later commits used it (a second implementation, a vendor swap). This is
  closer to the payoff test than any single-file label, and gets OPRO past its
  20-item minimum.
- **Accept/Dismiss as feedback:** every decision is a free label.
- **Knowledge preservation,** the ninth category, to match the APSEC draft and
  TC-ADR.
- **Deterministic AST pre-filter:** check syntax-only signals without the LLM,
  as a gate rather than the verdict, to cut cost and latency.
- **Whole-codebase analysis:** a batch crawl that builds a project-wide TC
  inventory, and other languages through tree-sitter grammars.
- **Cost controls:** choose which heuristics run and set a per-session budget.
- **DeepSeek in single mode:** restore the DeepSeek runner on `main` as a
  low-cost option.
