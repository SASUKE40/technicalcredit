# TechnicalCredit

A VS Code extension that analyses Java code for **Technical Credit** - the positive
counterpart to technical debt. Where technical _debt_ flags shortcuts that cost you
later, technical _credit_ identifies strategic design decisions (abstractions,
modular boundaries, instrumentation, documentation, etc.) that create long-term
value for a system's evolution.

Place the cursor in a Java class, interface, enum or record (or one of its methods or fields)
and run **Analyse for TC**. The extension uses Claude to evaluate the selected code against each Technical
Credit category. If the code exhibits Technical Credit, it suggests a `@TechnicalCredit` annotation
describing the benefit, the conditions under which it holds, and the signals that justify it.
No detectable Technical Credit yields no suggestions. When suggestions are produced, you preview
each one inline and are able to **Accept** or **Dismiss** them individually.

## Project Context

This is the **TC Annotation Project** for Advanced Software Development, by Dharana,
Kinsey, Benedikt, and Rowan. The extension is written in **TypeScript** and analyses
**Java** source code.

### Motivation — why we are doing this

The software development community has long focused on **Technical _Debt_** but rarely
on **Technical _Credit_**: the good design decisions that quietly create long-term value
yet remain effectively invisible. These choices are seldom tracked, acknowledged, or
annotated, so the strategic thinking behind them goes unrecognised. We want to change
that by building an annotation tool that calls an AI API to detect Technical Credit and
mark up code blocks with the evidence supporting it. The goal is to make good design
**visible to engineers in the moment they are actually working in the code**.

### Starting Point — what we are building from

We began with the small body of existing work on Technical Credit, primarily by Ian
Gorton:

- ["Technical Credit"](https://cacm.acm.org/opinion/technical-credit/) (CACM)
- ["A Research Agenda for Technical Credit"](https://medium.com/@i.gorton/a-research-agenda-for-technical-credit-giving-software-quality-a-language-e9ad62a0cbf9)
- [Giving Software Quality a Language](https://dl.acm.org/doi/epdf/10.1145/3690043) (ACM)

Additional references inform specific parts of the work:

- [OPRO: Large Language Models as Optimizers](https://arxiv.org/pdf/2309.03409) — basis
  for Dharna's prompt-optimization work.
- [A bot for recognising Technical Debt](https://arxiv.org/abs/2605.29869) — provided by
  Ian as prior art on automated detection.

From there we built on a blank
[VS Code extension](https://code.visualstudio.com/api/references/vscode-api#languages),
the [Anthropic Claude API](https://www.anthropic.com/api), and the project reference
sheet defining eight Technical Credit detection categories along with their signals,
pattern-detection tables, and example annotations:

| Categories                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------- |
| Abstraction · Modularity · API-Stability · Automation · Compliance-Readiness · Observability · Configurability · Reusability |

### Aims & Research Questions

Our aims for the project are:

- **Detect Technical Credit in Java files** — right-click a chunk of code, choose
  **Analyse for TC**, and classify whether a TC pattern is present by sending the
  construct to the AI API.
- **Turn detections into actionable annotations** — take the AI's detections and
  surface them as annotations the engineer can **Accept** or **Dismiss**, pre-filled
  with the category, benefit, conditions, signals, confidence score, and (if reached)
  an ADR link.
- **Trace decisions back to ADRs** — work with the partner group to link each
  annotation to the Architecture Decision Record that motivated the design decision,
  creating a traceable chain from **design decision → ADR → annotated code chunk**.

**Core research question:** _Can a VS Code extension combining prompt engineering,
structural heuristics, and the Anthropic API reliably detect and annotate Technical
Credit in Java source code?_

## Links

- 📄 **Documentation (Overleaf):** https://www.overleaf.com/read/gwfmbbtnpgnt#db500d
- 🖥️ **Presentation / Demo (Google Slides):** https://docs.google.com/presentation/d/1WZ43UPL2MukiH-vXycmLBrYOlTSiQpsbuTnpMLBEbaI/edit?slide=id.g3e88f8db96b_0_5#slide=id.g3e88f8db96b_0_5

## How It Works

1. **Context building** — When you trigger analysis, a [Tree-sitter](https://tree-sitter.github.io/)
   Java parser walks the AST from your cursor up to the nearest declaration and
   extracts structural metrics (fields, methods, imports, nested types).
2. **Analysis** — The `technicalcredit.analysisMode` setting picks one of two modes:
   - **`single`** (default): one Claude call weighs six categories, _abstraction,
     modularity, API stability, configurability, observability_ and _reusability_,
     against an explicit payoff test (which change does this make cheaper, and is the
     mechanism used?). It returns at most one verdict, plus up to two ranked
     alternative categories that are shown beside the preview but never inserted.
     Automation and compliance readiness are left out because a single class cannot
     show them.
   - **`per-category`**: eight specialised Claude calls run **in parallel**, one per
     category, including _automation_ and _compliance readiness_. Each shares a common
     system prompt defining the TC schema but applies its own detection rules.

   Both modes reuse the same category-specific criteria from `src/prompts/heuristics/`.
   The prompt carries the file name only, never its folders.

3. **ADR matching** — If the workspace contains Architecture Decision Records
   (markdown files under `docs/`), each detected candidate is matched against them
   in a follow-up Claude call. A clear match links the annotation to that ADR's id
   (e.g. `ADR-0007`); otherwise no `adr` field is emitted.
4. **Preview & decide** — Only categories that actually detect Technical Credit
   produce a candidate. Single mode yields one annotation or none; per-category mode
   may yield several.
   Any candidates are inserted as dimmed previews with **Accept** / **Dismiss** CodeLenses above.
   Accepting keeps the annotation; dismissing removes it.
5. **Create an ADR** — An accepted annotation that links no ADR gets a **Create ADR**
   CodeLens. It writes an ADR prefilled from the annotation and links the two (see
   below).

## Annotations and ADRs

An accepted annotation is plain, compiling Java:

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

- **`status`** follows the [TC-ADR](https://github.com/technicalcredit/TC-ADR-Manager)
  vocabulary: `anticipated`, `realised`, `partial`, `not-yet-assessable` or `failed`.
  Credit only exists once it is used, so every new annotation is `anticipated`;
  update it by hand as the credit pays off or fails.
- **`confidence`** runs from 1 (low) to 5 (high). The detector does not estimate it,
  so new annotations leave it out (the type's default, `0`, means not assessed), and
  **Create ADR** asks for it.
- **`signals`** is the code evidence behind the verdict, not TC-ADR's realisation
  signals.

On Accept, the extension makes the annotation compile: it reuses a
`@interface TechnicalCredit` in the same package, imports one from another package, or
generates `TechnicalCredit.java` next to the file. A type generated by an earlier
version gains the `confidence` and `status` elements it lacks; a hand-written type is
left alone. Annotations written before these elements existed still parse, as does the
legacy `@TechnicalCredit({ key: 'value' })` form.

**Technical Credit: Create ADR from Annotation** (`technicalcredit.createAdrFromAnnotation`)
runs from the **Create ADR** CodeLens or from the Command Palette with the cursor on an
annotation. It:

1. asks for a confidence if the annotation has none;
2. writes a [MADR](https://adr.github.io/madr/)-style ADR next to the existing ones,
   following their folder, numbering and zero-padding, or `docs/adr/0001-….md` when
   there are none. Its `tc-category`, `tc-benefit`, `tc-conditions`, `tc-evidence`,
   `tc-confidence`, `tc-status` and `tc-code` frontmatter are prefilled from the
   annotation, and the body links to the annotated class and line;
3. adds `adr = "ADR-nnnn"` (and the confidence) to the annotation, using the same id
   that ADR matching gives the file, so the annotation and the ADR point at each other.

The ADR goes in the first workspace folder's `docs/`, where ADR matching looks, so later
analyses can match new candidates against it.

## Requirements

- [VS Code](https://code.visualstudio.com/) `^1.138.0`
- [Node.js](https://nodejs.org/) 22.13 or later in the 22.x line (used by the offline test workflow), npm and Git
- [Anthropic API key](https://console.anthropic.com/) (the extension calls the
  Claude API at analysis time). Only the offline checks below work without one.

## Installation

```bash
# 1. Clone the repository
git clone https://github.com/SASUKE40/technicalcredit.git
cd technicalcredit

# 2. Install the versions recorded in package-lock.json
npm ci

# 3. Build the extension
npm run compile
```

To install it like an end user would, package and install a `.vsix` (no API key
or `.env` is bundled into it):

```bash
npm run vsix
code --install-extension technicalcredit-0.0.1.vsix
```

### API key

Run **Technical Credit: Set API Key** from the Command Palette and paste your
Anthropic key. It is stored in VS Code SecretStorage, not in settings or files.
**Technical Credit: Clear API Key** removes it.

If no key is stored, the extension falls back to the `ANTHROPIC_API_KEY`
environment variable of the VS Code process. For development and the Jest suite, you
can put `ANTHROPIC_API_KEY=sk-ant-...` in a `.env` file in the repository root. `.env`
is git-ignored and excluded from the `.vsix`. **Never commit `.env`**, and never paste
the key into issues, logs or committed run output.

### Settings

| Setting                        | Default             | Env override     | Description                                                                       |
| ------------------------------ | ------------------- | ---------------- | --------------------------------------------------------------------------------- |
| `technicalcredit.model`        | `claude-sonnet-4-6` | `TC_MODEL`       | Claude model ID used for every heuristic call                                     |
| `technicalcredit.temperature`  | `0`                 | `TC_TEMPERATURE` | Sampling temperature; `null` (or `none` in the env var) omits it                  |
| `technicalcredit.analysisMode` | `single`            | —                | `single`: one call, at most one annotation; `per-category`: one call per category |

Every call logs the requested model, the model ID the API returned, token usage, and
latency to the **TechnicalCredit** output channel.

### Available scripts

| Script                 | Description                                                   |
| ---------------------- | ------------------------------------------------------------- |
| `npm run compile`      | Type-check, lint, and bundle with esbuild                     |
| `npm run watch`        | Watch mode — runs `tsc` and esbuild in parallel               |
| `npm run package`      | Production build (minified, no sourcemaps)                    |
| `npm run vsix`         | Package the extension as an installable `.vsix`               |
| `npm test`             | Run the whole Jest suite, **including billed live API tests** |
| `npm run test:offline` | Build the parser assets and run the offline Jest suites       |
| `npm run pilot`        | Pilot study runner (see [Pilot study](#pilot-study))          |
| `npm run format:check` | Check formatting without writing                              |
| `npm run lint:check`   | Lint with zero-warning enforcement                            |
| `npm run lint:fix`     | Auto-fix lint issues                                          |
| `npm run tsc:check`    | Type-check only                                               |
| `npm run format`       | Format the codebase with Prettier                             |
| `npm run opro`         | Run the OPRO script to optimize heuristic detection criteria  |

## Running the Extension

Either install the `.vsix` (see [Installation](#installation)) and open any Java
project, or run it from source:

1. Open the project in VS Code.
2. Press **F5** (or run the **Run Extension** launch configuration). This builds the
   extension and opens a new **Extension Development Host** window.
3. In that window, open a Java file and place your cursor inside a class, interface,
   enum or record, or one of its methods or fields.
4. Right-click and choose **Analyse for TC** (also available from the editor context
   menu).
5. If the analysed code exhibits Technical Credit, review the previewed
   `@TechnicalCredit` annotation(s) and click **Accept** or **Dismiss** on the
   CodeLens above each one. If no Technical Credit is detected, no annotation
   appears.
6. Optionally click **Create ADR** above an accepted annotation to record the decision
   as an ADR linked to it.

The watch task recompiles automatically as you edit the extension's source.

To switch between one call per class and one call per category, set
`technicalcredit.analysisMode` to `single` (default) or `per-category` in the
Settings UI or `settings.json`.

## Testing

### Offline checks (free, run them on every change)

```bash
npm run tsc:check      # type-check
npm run lint:check     # ESLint, zero warnings
npm run format:check   # Prettier, including markdown and JSON
npm run test:offline   # extension and pilot study regression tests
```

CI runs these four checks on every pull request. After `npm ci`, the offline test
command builds the extension and its parser assets, then runs Jest. It works
without a Claude API key or a repository-root `.env` file.

> **`npm test` is billed.** It includes the live heuristic tests, which call the real
> Claude API on every run and take minutes. Run it deliberately, for example once
> before a demo, not as a routine check.

### Test suite

Tests use [Jest](https://jestjs.io/) with `ts-jest` and match `src/**/*.test.ts`.
Name any suite that calls a paid API `*.live.test.ts`. The offline command skips
that suffix, and `npm test` discovers both kinds of suite.

- **Context unit tests** (`buildContextCore.test.ts`) — verify the pure, vscode-free
  context assembly (e.g. package/import extraction) against the
  `src/test/mockCode/MockTest.java` fixture. These run offline.
- **Live heuristic tests** (`creational/prototype/positive.live.test.ts` and
  `negative.live.test.ts`) — send fixture constructs through the full production path (`buildContextFromSource` →
  `createUserPrompt` → `callClaude`) via the `support/analyseLive.ts` helper, then
  assert on the parsed `TCResult` JSON (positive and negative cases, judged by the
  abstraction heuristic).
  These make real Claude API calls, so they **require `ANTHROPIC_API_KEY`** and use a
  60s per-test timeout. `npm test` bundles `dist/` first, because the parser loads its
  WebAssembly grammar from there.
- **Claude client and prompt unit tests** (`claudeClient.test.ts`,
  `heuristicPrompts.test.ts`) — check model/temperature/API key resolution, error
  messages, and that every heuristic has real criteria. These run offline.
- **Annotation and ADR unit tests** (`comment/*.test.ts`, `adr/newAdr.test.ts`,
  `detectCredit.test.ts`) — check annotation rendering and parsing (including older
  annotations), upgrading an older generated annotation type, ADR numbering and
  frontmatter, and that a created ADR is found by ADR matching under the id the
  annotation links to. These run offline.
- **Study tests** (`src/study/*.test.ts`) cover the pilot dataset, agreement,
  blind labelling, metrics, pooling and OPRO scoring offline.

The other seven heuristics do not yet have dedicated live fixture coverage.

## Pilot study

`npm run pilot` measures the detector on labelled twin items through the same
production path as the extension. [study/README.md](study/README.md) is the
pre-registration and has the full method and options. The common commands:

```bash
npm run pilot -- run --mode single                # billed: one call per analysis
npm run pilot -- run --mode per-category --items a,b   # billed: eight calls per analysis
npm run pilot -- report study/runs/<run>          # re-score a run offline
npm run pilot -- report study/runs/<run> --labels r2   # score against label-r2.json
npm run pilot -- report <run> <run> --out study/runs/<pooled>   # pool runs on disjoint items
npm run pilot -- h7 <single-mode-dir> <per-category-dir>        # evaluate H7
npm run pilot -- agreement r2                     # Cohen's κ, label.json vs label-r2.json
npm run pilot -- blind-export <dir>               # anonymised items for a blind labeller
npm run pilot -- blind-import <dir> r2            # map their labels back to study/items
```

Only `run` calls the API. `--mode` defaults to `single`, like the extension.
Pooling refuses runs that mix modes, models, temperatures or repeat counts, or
that share an item.

### Data

| Path                                                   | Contents                                                                                        |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `study/items/<id>/`                                    | One twin item: its Java file, `label.json` (gold label) and any `label-<rater>.json`            |
| `study/runs/<run>/`                                    | One run: `config.json`, raw `calls.jsonl` and `analyses.jsonl`, `results.json` and `results.md` |
| [study/labelling-guide.md](study/labelling-guide.md)   | Category definitions and the payoff test labellers apply                                        |
| [study/README.md](study/README.md)                     | Pre-registration: scope, metrics, hypotheses H1 to H7 and threats to validity                   |
| [study/sprint-1-results.md](study/sprint-1-results.md) | Sprint 1 results and interpretation                                                             |

## Project Structure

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
├── adr/
│   └── newAdr.ts             # Plans and renders an ADR prefilled from an annotation
├── comment/
│   ├── tcResult.ts           # TCResult interface (model output → comment)
│   ├── formatComment.ts      # TC JSON → @TechnicalCredit annotation
│   ├── parseAnnotation.ts    # @TechnicalCredit source → values; sets one element
│   └── pendingAnnotation.ts  # Preview decorations + Accept/Dismiss CodeLenses
├── prompts/
│   ├── systemPrompt.ts       # Shared TC schema / response format
│   ├── singleModePrompt.ts   # One prompt over the six in-scope categories
│   ├── userPrompts.ts        # Builds the user message from context
│   ├── adrPrompt.ts          # Prompt for matching a candidate to an ADR
│   └── heuristics/           # 8 category-specific prompts
├── utils/
│   └── claude.ts             # Claude API client (config, errors, timeout, JSON prefill)
├── study/                    # Pilot runner, metrics, agreement, pooling, blind labelling
└── test/                     # Jest tests + Java fixtures
study/                        # Pilot items, runs, labelling guide, pre-registration
```

## Next Steps

### Current Limitations

- **Java only.** Analysis depends on the Tree-sitter Java grammar; other languages are
  not yet supported.
- **ADR matching requires a `docs/` folder.** ADRs are discovered only from markdown
  files under `docs/` in the first workspace folder; annotations link to an ADR only
  when one is present and clearly matches, or when the ADR was created from them.
- **Requires network access and a valid API key.** Each analysis makes one live
  Claude API call in single mode, or eight in per-category mode (30s timeout each), plus one additional call
  per detected candidate when ADRs are present. Analysis stops with a prompt to run
  **Technical Credit: Set API Key** when no key is available.
- **No caching or deduplication.** The same construct analyzed twice fires the full
  set of API calls again and may insert a second annotation. Responses should be
  cached by file hash and analyzed constructs tracked to prevent re-insertion.
- **8 of the 9 reference categories have prompts.** Abstraction, modularity, API
  stability, automation, configurability, observability, reusability and compliance
  readiness each have a heuristic in `src/prompts/heuristics/`. Knowledge preservation
  has none yet. Single mode, the default, asks about only six of them, because a single
  class cannot show automation or compliance readiness. Those two run only in
  per-category mode.
- **Little live test coverage.** Only the Prototype fixtures exercise a heuristic
  against the real API, and only abstraction. The other seven heuristics have no live
  fixture tests. Detection accuracy is measured by the [pilot study](#pilot-study)
  instead.

### Future Ideas

- **Multi-language support.** Extend Tree-sitter parsing to other languages using the same heuristic logic.
- **Whole-codebase analysis.** Add a batch crawl layer to walk an entire repository
  and produce a project-wide TC inventory, rather than one construct at a time.
- **Heuristic pre-filtering.** Run lightweight heuristics before firing API calls.
  Only call Claude for categories where a signal is already detected to reduce cost
  and latency significantly.
- **Engineer feedback loop.** Every Accept/Dismiss on a suggested annotation is a
  free human label. Capturing these would build a real prompt tuning dataset.
- **Cost controls.** Let users select which heuristics to run and set a per-session
  API call budget to prevent runaway costs on large files.
