import {
  createHeuristicPrompt,
  getHeuristicCriteria,
  HEURISTIC_CATEGORIES,
  HeuristicCategory,
} from '@/prompts/heuristics';
import {
  checkDatasetSize,
  compareFitness,
  Fitness,
  fitnessOf,
  heuristicPromptWith,
  MIN_OPRO_ITEMS,
  scorableCategories,
  selectBest,
  splitByPair,
} from '@/study/opro';
import type { CallRecord, ItemLabel, LabelValue } from '@/study/types';

function label(
  pair: string,
  variant: ItemLabel['variant'],
  yes: HeuristicCategory[] = [],
  unsure: HeuristicCategory[] = [],
): ItemLabel {
  const categories = Object.fromEntries(
    HEURISTIC_CATEGORIES.map((c): [HeuristicCategory, LabelValue] => [
      c,
      yes.includes(c) ? 'yes' : unsure.includes(c) ? 'unsure' : 'no',
    ]),
  ) as Record<HeuristicCategory, LabelValue>;
  return {
    id: `${pair}-${variant}`,
    pair,
    variant,
    file: 'X.java',
    anchor: 'X',
    tc: variant === 'credit',
    primaryCategory: variant === 'credit' ? (yes[0] ?? null) : null,
    categories,
    designPatterns: [],
    rationale: 'r',
    labeller: 'test',
  };
}

function twins(pair: string, primary: HeuristicCategory): ItemLabel[] {
  return [label(pair, 'credit', [primary]), label(pair, 'no-credit')];
}

function dataset(pairCount: number): ItemLabel[] {
  return Array.from({ length: pairCount }, (_, i) =>
    twins(`pair-${i}`, 'abstraction'),
  ).flat();
}

/** One call per verdict; `null` stands for an errored call. */
function votes(
  itemId: string,
  heuristic: HeuristicCategory,
  verdicts: (boolean | null)[],
): CallRecord[] {
  return verdicts.map((fired, i) => ({
    itemId,
    repeat: i + 1,
    heuristic,
    fired,
    reportedCategory: fired ? heuristic : null,
    error: fired === null ? 'bad-response: x' : null,
    latencyMs: 100,
    model: null,
    inputTokens: null,
    outputTokens: null,
  }));
}

describe('splitByPair', () => {
  const labels = dataset(12);

  it('is deterministic and independent of input order', () => {
    const first = splitByPair(labels);
    const again = splitByPair([...labels].reverse());
    expect(again).toEqual(first);
    expect(first.holdout.map((l) => l.id)).toEqual(
      [...first.holdout.map((l) => l.id)].sort(),
    );
  });

  it('partitions items and keeps twins on the same side', () => {
    const { tuning, holdout } = splitByPair(labels);
    expect([...tuning, ...holdout].map((l) => l.id).sort()).toEqual(
      labels.map((l) => l.id).sort(),
    );
    const tuningPairs = new Set(tuning.map((l) => l.pair));
    expect(holdout.some((l) => tuningPairs.has(l.pair))).toBe(false);
    expect(holdout).toHaveLength(12);
  });

  it('honours the holdout fraction and the seed', () => {
    expect(splitByPair(labels, 0.25).holdout).toHaveLength(6);
    const holdoutOf = (seed: string) =>
      splitByPair(labels, 0.5, seed)
        .holdout.map((l) => l.pair)
        .join();
    const seeds = ['a', 'b', 'c', 'd'].map(holdoutOf);
    expect(new Set(seeds).size).toBeGreaterThan(1);
  });

  it('always leaves at least one pair on each side', () => {
    const small = dataset(2);
    expect(splitByPair(small, 0.9).tuning).toHaveLength(2);
    expect(splitByPair(small, 0.1).holdout).toHaveLength(2);
  });

  it('rejects degenerate inputs', () => {
    expect(() => splitByPair(dataset(1))).toThrow(/two twin pairs/);
    expect(() => splitByPair(labels, 0)).toThrow(/between 0 and 1/);
    expect(() => splitByPair(labels, 1)).toThrow(/between 0 and 1/);
  });
});

describe('checkDatasetSize', () => {
  it('refuses to run below the minimum', () => {
    expect(() => checkDatasetSize(14, false)).toThrow(/--allow-small-dataset/);
  });

  it('downgrades the refusal to a loud warning when overridden', () => {
    expect(checkDatasetSize(14, true)).toMatch(/^WARNING: .*contaminated/);
  });

  it('passes silently at the minimum', () => {
    expect(checkDatasetSize(MIN_OPRO_ITEMS, false)).toBeNull();
  });
});

describe('scorableCategories', () => {
  it('keeps only categories with a "yes" pair in every split', () => {
    const tuning = [...twins('a', 'abstraction'), ...twins('b', 'modularity')];
    const holdout = twins('c', 'abstraction');
    expect(scorableCategories(HEURISTIC_CATEGORIES, [tuning, holdout])).toEqual(
      ['abstraction'],
    );
  });
});

describe('heuristicPromptWith', () => {
  it.each(HEURISTIC_CATEGORIES)(
    'matches the production prompt for %s',
    (category) => {
      expect(
        heuristicPromptWith(category, getHeuristicCriteria(category)),
      ).toBe(createHeuristicPrompt(category));
    },
  );
});

describe('fitnessOf', () => {
  const labels = [...twins('a', 'abstraction'), ...twins('b', 'abstraction')];
  const perfect = [
    ...votes('a-credit', 'abstraction', [true, true, true]),
    ...votes('a-no-credit', 'abstraction', [false, false, false]),
    ...votes('b-credit', 'abstraction', [true, true, true]),
    ...votes('b-no-credit', 'abstraction', [false, false, false]),
  ];

  it('scores a perfect, consistent candidate as feasible with F1 1', () => {
    const f = fitnessOf(labels, perfect, ['abstraction']);
    expect(f).toMatchObject({
      f1: 1,
      flipRate: 0,
      undecided: 0,
      feasible: true,
      misses: [],
    });
  });

  it('keeps flip rate out of F1 but rejects inconsistent candidates', () => {
    const flippy = [
      ...votes('a-credit', 'abstraction', [true, true, false]),
      ...perfect.filter((c) => c.itemId !== 'a-credit'),
    ];
    const f = fitnessOf(labels, flippy, ['abstraction']);
    expect(f.f1).toBe(1);
    expect(f.flipRate).toBe(0.25);
    expect(f.feasible).toBe(false);
  });

  it('counts undecided pairs as wrong answers', () => {
    const broken = [
      ...votes('a-credit', 'abstraction', [null, null, null]),
      ...votes('a-no-credit', 'abstraction', [null, null, null]),
      ...perfect.filter((c) => c.itemId.startsWith('b-')),
    ];
    const f = fitnessOf(labels, broken, ['abstraction']);
    expect(f.scores).toMatchObject({ tp: 1, fn: 1, fp: 1, tn: 1 });
    expect(f.undecided).toBe(2);
    expect(f.misses.map((p) => p.itemId).sort()).toEqual([
      'a-credit',
      'a-no-credit',
    ]);
  });

  it('scores a candidate that never fires as F1 0, not null', () => {
    const silent = labels.flatMap((l) =>
      votes(l.id, 'abstraction', [false, false, false]),
    );
    expect(fitnessOf(labels, silent, ['abstraction']).f1).toBe(0);
  });

  it('ignores out-of-scope categories and "unsure" pairs', () => {
    const withUnsure = [
      label('a', 'credit', ['abstraction'], ['modularity']),
      ...labels.slice(1),
    ];
    const extra = [
      ...perfect,
      ...votes('a-credit', 'modularity', [true, true, true]),
      ...votes('b-no-credit', 'modularity', [true, true, true]),
    ];
    const f = fitnessOf(withUnsure, extra, ['abstraction']);
    expect(f.scores.n).toBe(4);
    expect(f.feasible).toBe(true);
  });

  it('is infeasible when the split has nothing to recall', () => {
    const noCredit = labels.filter((l) => l.variant === 'no-credit');
    const f = fitnessOf(noCredit, perfect, ['abstraction']);
    expect(f.f1).toBeNull();
    expect(f.feasible).toBe(false);
  });
});

describe('selectBest', () => {
  const fit = (
    f1: number | null,
    flipRate: number | null,
    feasible: boolean,
  ): Fitness => ({
    f1,
    flipRate,
    undecided: 0,
    feasible,
    scores: { tp: 0, fp: 0, fn: 0, tn: 0, n: 0 } as Fitness['scores'],
    misses: [],
  });
  const entry = (name: string, holdout: Fitness) => ({ name, holdout });

  it('keeps the production prompt unless a candidate strictly beats it', () => {
    const history = [
      entry('baseline', fit(0.5, 0, true)),
      entry('same', fit(0.5, 0, true)),
    ];
    expect(selectBest(history).name).toBe('baseline');
  });

  it('prefers feasible candidates over higher-F1 inconsistent ones', () => {
    const history = [
      entry('baseline', fit(0.4, 0, true)),
      entry('flippy', fit(0.9, 0.2, false)),
      entry('better', fit(0.6, 0.03, true)),
    ];
    expect(selectBest(history).name).toBe('better');
  });

  it('breaks F1 ties on flip rate', () => {
    expect(
      compareFitness(fit(0.6, 0.01, true), fit(0.6, 0.04, true)),
    ).toBeLessThan(0);
  });

  it('rejects an empty history', () => {
    expect(() => selectBest([])).toThrow(/no candidates/);
  });
});
