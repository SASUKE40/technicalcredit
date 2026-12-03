# Labelling guide

This guide is for anyone writing gold labels for the pilot study in `study/items/`.
Follow it closely, so that two people labelling the same class independently are
applying the same definitions. Their agreement is reported as Cohen's κ.

## 1. What Technical Credit is

The quotes in this section come from the authors' manuscript of Gorton, Bucaioni &
Pelliccione, "Technical Credit" (CACM 68(2), 2025). The published wording may
differ slightly.

**Definition.**

> "Technical credit is the benefits that result from making strategic design
> decisions that require a higher initial investment, but offer highly
> advantageous long-term effects for the evolution of a system."

The paper sets this against debt: "While TD creates friction that decreases a
project's velocity over time, TC reduces development friction by greasing the
wheels of evolution for a software system."

**The payoff test.** Credit exists only once it is used:

> "We create TC by crafting design decisions that ease future modifications
> anticipated by the product's roadmap. Thus, a design decision yields
> technical credit upon its utilization."

The paper's own example is a service that wraps an email vendor's API:

> "When you switch vendor, you cash in your technical credit. However, if you
> never switch email vendors, you never exploit TC, representing
> over-engineering or a YAGNI (You Ain't Gonna Need It) feature."

**What this means for labelling.** The paper links credit to a product roadmap,
and a labeller looking at one file has no roadmap. Our stand-in is evidence
_in the code_ that the mechanism is used. Structure alone is not credit:

- An interface with one implementation, built inline, is not credit.
- A config object whose values are all hard-coded is not credit.
- A "stats" counter that nothing can read is not credit.

Those are look-alikes. They have the shape of credit, but nothing uses it. Label
them `no`.

Credit and debt can coexist, so one design can be both. That point comes from
Bucaioni et al., ICSE 2026 SEIP, not from the CACM article.

**Where the categories come from.** The CACM article does **not** define the 8
categories. It gives example kinds of credit:

- platform abstraction layers
- architecture fitness functions
- stateless services
- ADRs
- circuit breakers
- reference architectures

The category list comes from the project reference sheet and the APSEC draft.
The definitions in §4 are our working definitions. Each one notes which paper
example, if any, it connects to.

For every category, ask two questions:

1. **Which later change does this make cheaper?** Name it concretely. "Swap the
   mail vendor" is concrete; "it's flexible" is not.
2. **Is there evidence in the code that the change was anticipated and the
   mechanism is actually used?** Examples are a second implementation, a value
   that really is injected or read from configuration, or a hook that is
   actually called. This shows the mechanism is used; whether it counts for a
   given category is settled by that category's definition in §4. An injected
   constructor value, for instance, is used, but it is configurability only if
   §4.4 is met.

If you can't answer both questions from the code in front of you, the label is
not `yes`.

## 2. Protocol

- **Label blind.** Open only the `.java` file. Do not open `label.json` or look
  at the folder or pair name. Do not discuss items with other labellers until
  everyone has handed in their labels. Do not look at model outputs in
  `study/runs/`.
- **Judge only the anchor class,** which is the public class named after the
  file. The helper types in the same file are context.
- **Judge only what the file shows.** Don't assume callers, frameworks or a
  roadmap that aren't in the code.
- **Don't use the prompts in `src/prompts/heuristics/` as the definition.**
  They are what is being evaluated. Labels written to match them would measure
  agreement with the prompts, not correctness.
- **Write your labels where your instructions say.** For a blind export, that
  is `label-<rater>.json` inside each `item-*` folder, as `INSTRUCTIONS.md`
  says. Use the same fields as below, with your own `labeller` value.
- **Time box:** about 10 minutes per item. If you are still torn after that,
  record `unsure` (see below) rather than agonising over it.

## 3. Fields

| Field             | What to write                                                                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tc`              | `true` if the anchor carries credit in at least one category, otherwise `false`.                                                                                                                 |
| `categories`      | `yes`, `no` or `unsure` for all 8 categories, including the two out of scope (§5). A class can carry several kinds of credit.                                                                    |
| `primaryCategory` | The category whose payoff is clearest. Must be one you marked `yes`. `null` when `tc` is `false`. The blind template has no such field: start the rationale with `Primary: <category>.` instead. |
| `designPatterns`  | The GoF patterns (§6) the anchor plays a central role in, whether or not they pay off. A look-alike usually keeps its pattern.                                                                   |
| `rationale`       | One to three sentences: the change made cheaper, the evidence that it's used, and why any `unsure` is unsure. For a `no`, name the look-alike if there is one.                                   |
| `labeller`        | Your name or initials, plus "(blind)" if you labelled blind. An AI labeller writes "AI" in place of a name, e.g. `Labeller 2 (AI, blind)`.                                                       |

**`yes` / `no` / `unsure`**

- `yes`: you can name the change that becomes cheaper, and the code shows the
  mechanism in use.
- `no`: no such change, or the structure is there but unused.
- `unsure`: the code supports a reasonable `yes` and a reasonable `no`, and the
  file alone can't settle it. Say why in the rationale. `unsure` pairs are left
  out of scoring, so don't use it to avoid a hard call that the definitions do
  settle.

**`tc` follows from the categories.** It is `true` if and only if at least one
category is `yes`. An item labelled only `unsure` has `tc` set to `false`.

## 4. Categories in scope

Each entry gives the working definition, the change that becomes cheaper, then
the signs to look for. Positive signs count only when the mechanism is used.
Negative signs describe look-alikes and other cases that are not credit.

> **Paper link.** Each category ends with a note on how it relates to the CACM
> article. Where the paper is silent, the definition is ours. If the APSEC draft
> defines a category differently, its definition wins. Update the entry and note
> the change here.

### 4.1 Abstraction

**Definition.** The class depends on a contract (an interface or abstract type),
not a concrete implementation, so implementations can be swapped without
touching it.

**Change made cheaper:** replacing or adding an implementation, such as a
vendor, storage backend or algorithm, without editing the class or its callers.

**Positive signs**

- A collaborator is typed as an interface or abstract type and is **injected**
  (constructor, factory or parameter), not built inline.
- There is more than one implementation, or the contract hides a vendor or
  technology type that callers never see.
- A translation layer maps a domain call onto a foreign API (adapter).

**Negative signs**

- An interface with one implementation, created with `new` inside the class.
- A wrapper that passes vendor types straight through its public methods, so
  callers stay coupled to the vendor.
- An interface added "for testing" with no second use visible.

**One visible implementation.** An adapter whose contract hides a vendor or
technology type is `yes` even with one implementation in the file: hiding the
vendor is the second positive sign, and it is how the paper's email-vendor
example works. One implementation with no hidden vendor type, built inline or
with no visible second use, is `no`.

**Paper link:** this is the paper's central example. _Platform Abstraction Layer_: "creates abstraction layers around third-party products and libraries, protecting application code from external API changes. When these products need replacing, adjustments are made only to the abstraction layer". The email-vendor edge service is another instance.

### 4.2 Modularity

**Definition.** Responsibilities are split into independent units with narrow,
explicit connections, so one unit can be added, removed or changed without
editing the others.

**Change made cheaper:** adding a new behaviour or feature as a new unit, with
no edits to existing ones.

**Positive signs**

- New behaviour plugs in as a separate unit (listener, handler, plug-in) through
  a registration point, and existing code is unchanged.
- The class has one clear responsibility and few dependencies, and those
  dependencies point at contracts.
- There is deliberate encapsulation: helpers are package-private, and internal
  state isn't exposed.

**Negative signs**

- A single method that does several unrelated jobs, so every new case edits it.
- A registration mechanism that exists, but with a hard-coded, fixed set of
  units.
- Splitting into many classes that are all edited together for any change.

**Registration point versus a single slot.** A registration point holds any
number of units, such as a listener list or an injected map of handlers keyed
by name. One fixed constructor slot for one collaborator is not a
registration point; judge it under abstraction, or under the category of what
plugs in (a stats hook is observability).

**Typical confusion:** modularity versus abstraction. Abstraction is about
_swapping_ an implementation. Modularity is about _adding or removing_
independent units. Mark both when both apply, and use `unsure` when only one
reading is plausible but weak.

**Paper link:** not named. The paper lists effects on "the modifiability of a system, reducing the cost of future changes" as a consequence of TC; this category is that consequence at class level.

### 4.3 API stability

**Definition.** The public surface is designed so internals can change without
breaking callers or implementers.

**Change made cheaper:** changing the internal representation, or extending an
interface, without a breaking change for consumers.

**Positive signs**

- Immutability: final fields, defensive copies, unmodifiable views and
  copy-on-write updates (`withX`) instead of setters.
- A factory or builder in front of a private constructor, so construction can
  change later.
- Return and parameter types are interfaces (`List`, `Map`), not concrete types
  (`ArrayList`, `HashMap`).
- An interface extended through `default` methods, so existing implementers
  don't break.
- Explicit versioning or deprecation that names its replacement.

**Negative signs**

- Public mutable fields, or getters that hand out internal collections.
- Concrete collection types in the public signatures.
- A new abstract method added to an interface that others implement.
- `@Deprecated` with no replacement or migration path.

**Paper link:** indirect. The platform abstraction layer protects callers from _someone else's_ API changes; this category is the same benefit offered by the class's _own_ API.

### 4.4 Configurability

**Definition.** Behaviour can be changed through external configuration, not
code edits, and the configured values are actually used.

**Change made cheaper:** tuning or switching behaviour per environment or
customer by changing config, without a rebuild.

**Positive signs**

- Values come from properties, the environment or a config object passed in,
  and they reach the logic that uses them.
- A builder or config object with sensible defaults, where callers set only what
  they need.
- An implementation selected by a property from several real alternatives.

**Negative signs**

- A config object or builder exists, but the values that matter are constants
  or hard-coded.
- Config is read, but only one valid value is accepted, or the value is ignored.
- Magic numbers inline.

**Injected scalars.** A constructor or method parameter (an attempt count, a
capacity) is not configurability on its own, even though it is used. It
counts when the file shows it coming from external configuration, such as
properties, the environment or a config object built from them. With no such
source in the file, label it `no`, not `unsure`.

**Paper link:** not named in the CACM article. Definition is ours, from the project reference sheet's category.

### 4.5 Observability

**Definition.** The class exposes its runtime behaviour to operators or tooling
in a structured, consumable form.

**Change made cheaper:** diagnosing a problem in production, or attaching
monitoring or a metrics backend, without editing the class.

**Positive signs**

- Metrics (counters, timers) or a stats or event hook that external code can
  plug into or read.
- Structured logging with named fields or context (MDC), tracing spans, or
  health checks with diagnostic detail.
- Events carrying named fields (type, id, outcome, duration), dispatched for
  others to consume.

**Negative signs**

- `System.out.println` or plain string logs with no structure.
- Counters kept in private fields that nothing can read.
- Logging only an exception's message in a catch block.
- An unused import of a metrics library.

**Domain events versus observability.** Listener code that tells other parts
of the domain about a business change (a stock level changed, so reorder) is
modularity. It is observability only when the events or hooks are aimed at
operators or tooling: hits, misses, timings, outcomes or health, in a form a
metrics or logging backend can consume.

**Paper link:** partial. A run-time _architecture fitness function_ "might monitor response times to keep them under a set threshold". Exposing measurable runtime state is what makes that possible.

### 4.6 Reusability

**Definition.** A piece of logic is written once, in a general form, so other
callers and contexts can use it without copying it.

**Change made cheaper:** using the same logic for a new caller or type, and
fixing a bug once instead of in every copy.

**Positive signs**

- Generic type parameters, used with more than one type or plainly intended to
  be.
- A template or callback helper: fixed steps written once (resource handling,
  retry, transactions), with the varying part passed in.
- No ties to one domain type or framework, and parameters are supplied rather
  than hard-coded.

**Negative signs**

- The same block copied into several methods.
- A "utility" with a single caller and domain-specific types.
- Generics instantiated with only one type and no sign of another.

**Paper link:** not named in the CACM article. Definition is ours, from the project reference sheet's category.

## 5. Categories out of scope for this study

**Automation** (eliminating manual, repetitive work through generation,
data-driven tests or discovery) and **compliance-readiness** (auditing, data
classification and regulatory rules as first-class concepts) usually show up
outside a single class: in build scripts, CI, schedulers or regulatory context.
Following the instructor's suggestion, they are left out of the scored results
for Sprint 2. Their prompts stay in the extension.

Still give them a value, so the data stays complete. Most classes will be `no`.
If you see a clear case, mark `yes` and explain it in the rationale.

For reference, the paper's closest examples are the _architecture fitness
function_ (automatic alerts; automation) and _ADRs_ (documented decisions; the
planned `knowledge-preservation` category). `knowledge-preservation`, the 9th
category in the APSEC draft, isn't in the code yet. Don't label it.

## 6. GoF patterns

"GoF" is the _Gang of Four_: Gamma, Helm, Johnson and Vlissides, _Design
Patterns: Elements of Reusable Object-Oriented Software_ (1994). The book
catalogues 23 patterns. In this study they are **mechanisms, not credit**. A
look-alike twin often has the same pattern as its credit twin, which is exactly
what the pattern-presence baseline is there to test. The `designPatterns` field
follows the upstream taxonomy (cielbellerose/TechnicalCredit#145). Write the
names in lowercase kebab-case, e.g. `template-method`.

| Group       | Patterns                                                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Creational  | abstract-factory, builder, factory-method, prototype, singleton                                                                 |
| Structural  | adapter, bridge, composite, decorator, facade, flyweight, proxy                                                                 |
| Behavioural | chain-of-responsibility, command, interpreter, iterator, mediator, memento, observer, state, strategy, template-method, visitor |

List a pattern only when the anchor plays one of its roles centrally, as the
context, subject or adapter. Using a helper that happens to be a builder isn't
enough. Static factories, immutable value objects and callback helpers aren't
GoF patterns, so leave them out.

## 7. After labelling

1. Hand in your folder. Agreement is computed per category and on `tc`
   (Cohen's κ) by `npm run pilot -- agreement <dirA> <dirB>`.
2. Record disagreements in a table before discussing them, because the raw κ is
   what gets reported.
3. Labellers then discuss each disagreement and agree a gold label. Change a
   `label.json` only after that discussion, and update its rationale and
   `labeller` to read "adjudicated".
4. If a disagreement comes from an unclear definition in this guide, fix the
   guide and note the change. Don't re-label quietly.

## Changes

- **Dec 2 2026, after Sprint 2 adjudication.** Labeller 2 (AI, blind) raised
  five issues, which caused or nearly caused disagreements:
  - The blind template has no `primaryCategory`: §3 now asks for
    `Primary: <category>.` in the rationale. Scoring uses the design primary for
    every labeller; labeller 2's stated primary matched it on all 7 credit
    twins.
  - Injected scalars: §1 and §4.4 now say a used constructor value is not
    configurability without an external config source. This settled three
    `unsure`s as `no`.
  - One visible implementation behind an adapter: §4.1 now says yes when a
    vendor type is hidden.
  - Domain events versus observability: §4.5 now separates them.
  - The `labeller` format and the output path in §2 now match the blind export.
  - Modularity: §4.2 now separates a registration point from a single slot.
    This settled two modularity `unsure`s (strategy-credit as `yes`,
    stats-hook-credit as `no`), and adapter-credit as `no`.

## Sources

- I. Gorton, A. Bucaioni, P. Pelliccione. "Technical Credit." _CACM_ 68(2), 2025.
  doi:10.1145/3690043. Quotes are from the authors' manuscript (Aug 2024):
  https://www.ipr.mdu.se/pdf_publications/7011.pdf
- A. Bucaioni, I. Gorton, P. Pelliccione. "Technical Credit: Industry Views on
  Benefits and Barriers." ICSE 2026 SEIP.
- "Towards Automatic Identification of Technical Credit." APSEC 2026 draft
  (unpublished).
- `study/README.md`, Labels section, and the Sprint 1 rationales in
  `study/items/*/label.json`.
- J. Bloch. _Effective Java_, 3rd ed.: items 15 and 17 (accessibility and
  mutability), 18 (composition over inheritance) and 64 (refer to objects by
  interfaces).
- E. Gamma, R. Helm, R. Johnson, J. Vlissides. _Design Patterns_. Addison-Wesley, 1994.
- J. R. Landis, G. G. Koch. "The measurement of observer agreement for
  categorical data." _Biometrics_ 33(1), 1977, for reading κ values.
