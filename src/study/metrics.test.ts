import { HEURISTIC_CATEGORIES, HeuristicCategory } from '@/prompts/heuristics';
import {
  computeResults,
  evaluateH7,
  percentile,
  SCORED_CATEGORIES,
  score,
  ScoringOptions,
} from '@/study/metrics';
import type {
  AnalysisRecord,
  CallRecord,
  ItemLabel,
  LabelValue,
  Price,
} from '@/study/types';

function label(
  id: string,
  variant: ItemLabel['variant'],
  yes: HeuristicCategory[],
  designPatterns: string[],
  unsure: HeuristicCategory[] = [],
): ItemLabel {
  const categories = Object.fromEntries(
    HEURISTIC_CATEGORIES.map((c): [HeuristicCategory, LabelValue] => [
      c,
      yes.includes(c) ? 'yes' : unsure.includes(c) ? 'unsure' : 'no',
    ]),
  ) as Record<HeuristicCategory, LabelValue>;
  return {
    id,
    pair: 'p',
    variant,
    file: 'X.java',
    anchor: 'X',
    tc: variant === 'credit',
    primaryCategory: variant === 'credit' ? yes[0] : null,
    categories,
    designPatterns,
    rationale: 'r',
    labeller: 'test',
  };
}

/** Builds calls where `fires(category, repeat)` decides each verdict. */
function calls(
  itemId: string,
  repeats: number,
  fires: (c: HeuristicCategory, r: number) => boolean | null,
): CallRecord[] {
  return Array.from({ length: repeats }, (_, i) => i + 1).flatMap((repeat) =>
    HEURISTIC_CATEGORIES.map((heuristic) => {
      const fired = fires(heuristic, repeat);
      return {
        itemId,
        repeat,
        heuristic,
        fired,
        reportedCategory: fired ? heuristic : null,
        error: fired === null ? 'bad-response: x' : null,
        latencyMs: 100,
        model: 'claude-sonnet-4-6',
        inputTokens: fired === null ? null : 1000,
        outputTokens: fired === null ? null : 100,
      };
    }),
  );
}

/** Builds single-mode calls: one per repeat, reporting a category, no TC (false) or an error (null). */
function singleCalls(
  itemId: string,
  answers: (string | false | null)[],
): CallRecord[] {
  return answers.map((answer, i) => ({
    itemId,
    repeat: i + 1,
    heuristic: null,
    fired: answer === null ? null : answer !== false,
    reportedCategory: typeof answer === 'string' ? answer : null,
    error: answer === null ? 'bad-response: x' : null,
    latencyMs: 100,
    model: 'claude-sonnet-4-6',
    inputTokens: answer === null ? null : 1000,
    outputTokens: answer === null ? null : 100,
  }));
}

/** Scores every category, as Sprint 1 did, so these cases keep their counts. */
const ALL_CATEGORIES: ScoringOptions = {
  mode: 'per-category',
  scoredCategories: HEURISTIC_CATEGORIES,
};

const PRICE: Price = { inputPerMTok: 3, outputPerMTok: 15 };
const priceOf = (model: string) =>
  model === 'claude-sonnet-4-6' ? PRICE : undefined;

function analyses(itemIds: string[], repeats: number): AnalysisRecord[] {
  return itemIds.flatMap((itemId) =>
    Array.from({ length: repeats }, (_, i) => ({
      itemId,
      repeat: i + 1,
      latencyMs: 1000 * (i + 1),
    })),
  );
}

describe('score', () => {
  test('derives precision, recall, F1 and accuracy', () => {
    const s = score({ tp: 2, fp: 2, fn: 1, tn: 5 });
    expect(s.n).toBe(10);
    expect(s.precision).toBeCloseTo(0.5);
    expect(s.recall).toBeCloseTo(2 / 3);
    expect(s.f1).toBeCloseTo((2 * 0.5 * (2 / 3)) / (0.5 + 2 / 3));
    expect(s.accuracy).toBeCloseTo(0.7);
  });

  test('returns null rather than dividing by zero', () => {
    const s = score({ tp: 0, fp: 0, fn: 0, tn: 3 });
    expect(s.precision).toBeNull();
    expect(s.recall).toBeNull();
    expect(s.f1).toBeNull();
    expect(s.accuracy).toBe(1);
  });
});

describe('percentile', () => {
  test('uses nearest rank', () => {
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
    expect(percentile([], 95)).toBeNull();
  });
});

describe('computeResults', () => {
  const credit = label(
    'c',
    'credit',
    ['configurability', 'abstraction'],
    ['strategy'],
    ['modularity'],
  );
  const twin = label('n', 'no-credit', [], ['strategy']);

  test('perfect, stable detector', () => {
    const r = computeResults(
      [credit, twin],
      [
        ...calls('c', 3, (c) => credit.categories[c] === 'yes'),
        ...calls('n', 3, () => false),
      ],
      analyses(['c', 'n'], 3),
      priceOf,
      ALL_CATEGORIES,
    );

    // 16 pairs minus the one "unsure" pair.
    expect(r.pooled.n).toBe(15);
    expect(r.pooled.tp).toBe(2);
    expect(r.pooled.fp).toBe(0);
    expect(r.pooled.f1).toBe(1);
    expect(r.pairFlipRate).toBe(0);
    expect(r.itemFlipRate).toBe(0);
    expect(r.baselines.itemDetector.accuracy).toBe(1);
    expect(r.baselines.itemPatternOracle.accuracy).toBe(0.5);
    expect(r.primaryHits).toEqual([
      { itemId: 'c', category: 'configurability', hit: true },
    ]);
    expect(r.twinDiscrimination).toEqual([{ pair: 'p', discriminated: true }]);
    expect(r.meanFiredCategories).toEqual({ credit: 2, noCredit: 0 });
    expect(r.categoryDrift).toBe(0);
    expect(r.hypotheses.map((h) => h.pass)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  test('majority vote, flips, errors, cost and latency', () => {
    const r = computeResults(
      [credit, twin],
      [
        // abstraction fires in repeats 1 and 2 only: majority yes, flipped.
        ...calls('c', 3, (c, rep) =>
          c === 'abstraction'
            ? rep < 3
            : c === 'configurability'
              ? null
              : false,
        ),
        // the twin fires on reusability every time: a stable false positive.
        ...calls('n', 3, (c) => c === 'reusability'),
      ],
      analyses(['c', 'n'], 3),
      priceOf,
      ALL_CATEGORIES,
    );

    const abstraction = r.pairs.find(
      (p) => p.itemId === 'c' && p.category === 'abstraction',
    );
    expect(abstraction).toMatchObject({
      fired: 2,
      notFired: 1,
      majority: true,
      flipped: true,
    });
    const configurability = r.pairs.find(
      (p) => p.itemId === 'c' && p.category === 'configurability',
    );
    expect(configurability).toMatchObject({ errors: 3, majority: null });

    // configurability (all errors) is unscored; 14 scored pairs remain.
    expect(r.pooled).toMatchObject({ n: 14, tp: 1, fp: 1, fn: 0, tn: 12 });
    expect(r.calls).toEqual({ total: 48, errors: 3 });
    expect(r.pairFlipRate).toBeCloseTo(1 / 15);
    expect(r.primaryHits[0].hit).toBeNull();
    expect(r.twinDiscrimination[0].discriminated).toBeNull();
    // The twin "fires" at item level, so the detector misclassifies it.
    expect(r.baselines.itemDetector).toMatchObject({ tp: 1, fp: 1 });
    expect(r.tokens).toEqual({
      input: 45_000,
      output: 4_500,
      callsWithUsage: 45,
    });
    expect(r.costUsd.total).toBeCloseTo((45_000 * 3 + 4_500 * 15) / 1e6);
    expect(r.costUsd.perAnalysis).toBeCloseTo((r.costUsd.total ?? 0) / 6);
    expect(r.latencyMs).toEqual({ p50: 2000, p95: 3000, max: 3000 });
    expect(r.hypotheses.find((h) => h.id === 'H1')?.pass).toBe(false);
    // Undefined primary hits and twin comparisons are excluded, not failed.
    expect(r.hypotheses.find((h) => h.id === 'H2')?.pass).toBeNull();
    expect(r.hypotheses.find((h) => h.id === 'H3')?.pass).toBeNull();
  });

  test('cost is unknown when a model has no price', () => {
    const r = computeResults(
      [twin],
      calls('n', 1, () => false),
      analyses(['n'], 1),
      () => undefined,
      ALL_CATEGORIES,
    );
    expect(r.costUsd.total).toBeNull();
    expect(r.models).toEqual(['claude-sonnet-4-6']);
  });

  test('always-yes and always-no baselines', () => {
    const r = computeResults(
      [credit, twin],
      [...calls('c', 1, () => false), ...calls('n', 1, () => false)],
      analyses(['c', 'n'], 1),
      priceOf,
      ALL_CATEGORIES,
    );
    expect(r.baselines.pairAlwaysYes).toMatchObject({ tp: 2, fp: 13 });
    expect(r.baselines.pairAlwaysNo).toMatchObject({ fn: 2, tn: 13 });
    expect(r.baselines.itemAlwaysYes.accuracy).toBe(0.5);
    expect(r.baselines.itemAlwaysNo.accuracy).toBe(0.5);
  });
});

describe('scoredCategories', () => {
  const credit = label(
    'c',
    'credit',
    ['configurability', 'abstraction'],
    ['strategy'],
    ['modularity'],
  );
  const twin = label('n', 'no-credit', [], ['strategy']);
  // Perfect on the scored categories, but automation fires on both twins.
  const detector = [
    ...calls(
      'c',
      3,
      (c) => credit.categories[c] === 'yes' || c === 'automation',
    ),
    ...calls('n', 3, (c) => c === 'automation'),
  ];

  test('lists the six in-scope categories', () => {
    expect(SCORED_CATEGORIES).toEqual([
      'abstraction',
      'modularity',
      'api-stability',
      'configurability',
      'observability',
      'reusability',
    ]);
  });

  test('leaves automation and compliance-readiness out of every metric', () => {
    const r = computeResults(
      [credit, twin],
      detector,
      analyses(['c', 'n'], 3),
      priceOf,
      { mode: 'per-category', scoredCategories: SCORED_CATEGORIES },
    );

    expect(r.scoredCategories).toEqual(SCORED_CATEGORIES);
    expect(r.perCategory.map((c) => c.category)).toEqual(SCORED_CATEGORIES);
    expect(r.pairs).toHaveLength(12);
    expect(r.pairs.some((p) => p.category === 'automation')).toBe(false);
    // 12 pairs minus the one "unsure" pair; the automation firings are not FPs.
    expect(r.pooled).toMatchObject({ n: 11, tp: 2, fp: 0, fn: 0, tn: 9 });
    expect(r.baselines.pairAlwaysYes).toMatchObject({ tp: 2, fp: 9 });
    // The twin only "fires" on automation, so it is not TC at item level.
    expect(r.baselines.itemDetector.accuracy).toBe(1);
    expect(r.meanFiredCategories).toEqual({ credit: 2, noCredit: 0 });
    // Out-of-scope calls are still billed.
    expect(r.calls.total).toBe(48);
    expect(r.tokens.callsWithUsage).toBe(48);
  });

  test('scores every category by default, counting the automation firings', () => {
    const r = computeResults(
      [credit, twin],
      detector,
      analyses(['c', 'n'], 3),
      priceOf,
    );
    expect(r.scoredCategories).toEqual([...HEURISTIC_CATEGORIES]);
    expect(r.pooled).toMatchObject({ n: 15, tp: 2, fp: 2 });
    expect(r.baselines.itemDetector.accuracy).toBe(0.5);
  });

  test('keeps the canonical category order whatever order is passed', () => {
    const r = computeResults(
      [credit, twin],
      detector,
      analyses(['c', 'n'], 3),
      priceOf,
      {
        mode: 'per-category',
        scoredCategories: ['reusability', 'abstraction'],
      },
    );
    expect(r.scoredCategories).toEqual(['abstraction', 'reusability']);
  });
});

describe('single-mode scoring', () => {
  const credit = label(
    'c',
    'credit',
    ['configurability', 'abstraction'],
    ['strategy'],
    ['modularity'],
  );
  const twin = label('n', 'no-credit', [], ['strategy']);
  const single: ScoringOptions = {
    mode: 'single',
    scoredCategories: SCORED_CATEGORIES,
  };
  const pairOf = (
    r: ReturnType<typeof computeResults>,
    itemId: string,
    category: HeuristicCategory,
  ) => r.pairs.find((p) => p.itemId === itemId && p.category === category);

  test('the reported category is yes and every other category is no', () => {
    const r = computeResults(
      [credit, twin],
      [
        ...singleCalls('c', ['configurability', 'configurability', false]),
        ...singleCalls('n', [false, false, false]),
      ],
      analyses(['c', 'n'], 3),
      priceOf,
      single,
    );

    expect(r.mode).toBe('single');
    expect(pairOf(r, 'c', 'configurability')).toMatchObject({
      fired: 2,
      notFired: 1,
      majority: true,
      flipped: true,
    });
    // Labelled yes but never reported: a false negative, not unscored.
    expect(pairOf(r, 'c', 'abstraction')).toMatchObject({
      fired: 0,
      notFired: 3,
      majority: false,
    });
    expect(r.pooled).toMatchObject({ n: 11, tp: 1, fp: 0, fn: 1, tn: 9 });
    expect(r.primaryHits).toEqual([
      { itemId: 'c', category: 'configurability', hit: true },
    ]);
    expect(r.twinDiscrimination).toEqual([{ pair: 'p', discriminated: true }]);
    expect(r.items.map((i) => i.perRepeat)).toEqual([
      [true, true, false],
      [false, false, false],
    ]);
    expect(r.meanFiredCategories.credit).toBeCloseTo(2 / 3);
    expect(r.categoryDrift).toBeNull();
  });

  test('an out-of-scope or unknown category counts as no TC', () => {
    const r = computeResults(
      [twin],
      singleCalls('n', ['automation', 'compliance-readiness', 'made-up']),
      analyses(['n'], 3),
      priceOf,
      single,
    );
    expect(r.pooled).toMatchObject({ n: 6, fp: 0, tn: 6 });
    expect(r.items[0].perRepeat).toEqual([false, false, false]);
    expect(r.baselines.itemDetector).toMatchObject({ fp: 0, tn: 1 });
  });

  test('an errored analysis is an error vote for every category', () => {
    const r = computeResults(
      [credit],
      singleCalls('c', ['abstraction', null, 'abstraction']),
      analyses(['c'], 3),
      priceOf,
      single,
    );
    for (const p of r.pairs) {
      expect(p.errors).toBe(1);
      expect(p.fired + p.notFired).toBe(2);
    }
    expect(pairOf(r, 'c', 'abstraction')?.majority).toBe(true);
    expect(r.items[0].perRepeat).toEqual([true, null, true]);
    expect(r.calls).toEqual({ total: 3, errors: 1 });
  });

  test('single-mode rows carry no heuristic, so only single mode can score them', () => {
    const rows = singleCalls('c', ['configurability']);
    const perCategory = computeResults(
      [credit],
      rows,
      analyses(['c'], 1),
      priceOf,
    );
    expect(perCategory.pairs.every((p) => p.majority === null)).toBe(true);
    expect(perCategory.categoryDrift).toBeNull();
    const singleMode = computeResults(
      [credit],
      rows,
      analyses(['c'], 1),
      priceOf,
      single,
    );
    expect(pairOf(singleMode, 'c', 'configurability')?.majority).toBe(true);
    expect(pairOf(singleMode, 'c', 'abstraction')?.majority).toBe(false);
  });
});

describe('evaluateH7', () => {
  const credit = label('c', 'credit', ['configurability', 'abstraction'], []);
  const twin = label('n', 'no-credit', [], []);
  const single: ScoringOptions = {
    mode: 'single',
    scoredCategories: SCORED_CATEGORIES,
  };
  const perCategory: ScoringOptions = {
    mode: 'per-category',
    scoredCategories: SCORED_CATEGORIES,
  };
  const results = (rows: CallRecord[], options: ScoringOptions) =>
    computeResults(
      [credit, twin],
      rows,
      analyses(['c', 'n'], 1),
      priceOf,
      options,
    );
  // Per-category: hits both yes categories but also fires on the twin.
  const noisy = results(
    [
      ...calls('c', 1, (c) => credit.categories[c] === 'yes'),
      ...calls('n', 1, (c) => c === 'modularity' || c === 'reusability'),
    ],
    perCategory,
  );

  test('passes only when single mode strictly beats per-category F1 and always-no accuracy', () => {
    const r = results(
      [...singleCalls('c', ['configurability']), ...singleCalls('n', [false])],
      single,
    );
    // Single: TP 1, FN 1, TN 10, so F1 2/3 and accuracy 11/12 vs always-no 10/12.
    // Noisy per-category: TP 2, FP 2, TN 8, so F1 is also 2/3.
    const h = evaluateH7(r, noisy);
    expect(r.pooled.f1).toBeCloseTo(2 / 3);
    expect(noisy.pooled.f1).toBeCloseTo(2 / 3);
    // Equal F1 is not "beats".
    expect(h.pass).toBe(false);

    const noisier = results(
      [
        ...calls('c', 1, (c) => credit.categories[c] === 'yes'),
        ...calls('n', 1, () => true),
      ],
      perCategory,
    );
    const pass = evaluateH7(r, noisier);
    expect(pass.pass).toBe(true);
    expect(pass.observed).toBe('F1 66.7% vs 40.0%; accuracy 91.7% vs 83.3%');
  });

  test('fails when single-mode accuracy does not beat always-no', () => {
    const silent = results(
      [...singleCalls('c', [false]), ...singleCalls('n', ['abstraction'])],
      single,
    );
    expect(evaluateH7(silent, noisy).pass).toBe(false);
  });

  test('refuses swapped modes and different items', () => {
    const r = results(
      [...singleCalls('c', [false]), ...singleCalls('n', [false])],
      single,
    );
    expect(() => evaluateH7(noisy, r)).toThrow(
      /single-mode and a per-category/,
    );
    const fewer = computeResults(
      [credit],
      calls('c', 1, () => false),
      analyses(['c'], 1),
      priceOf,
      perCategory,
    );
    expect(() => evaluateH7(r, fewer)).toThrow(/same items/);
  });
});
