import { HeuristicCategory } from '@/prompts/heuristics';
import {
  computeResults,
  Confusion,
  PairOutcome,
  score,
  Scores,
} from '@/study/metrics';
import type { CallRecord, ItemLabel } from '@/study/types';

/**
 * Below this many study items a held-out split is too small to score, and any
 * tuning run would effectively optimise against the evaluation items.
 */
export const MIN_OPRO_ITEMS = 20;
/** Same bar as pre-registered H1: candidates above it are rejected outright. */
export const MAX_FLIP_RATE = 0.05;
export const HOLDOUT_FRACTION = 0.5;
/** Changing the seed reshuffles the split, so it is versioned with the code. */
export const SPLIT_SEED = 'tc-opro-v1';

export interface OproSplit {
  tuning: ItemLabel[];
  holdout: ItemLabel[];
}

/** 32-bit FNV-1a: stable across Node versions, unlike any built-in hash. */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * Deterministically splits items into tuning and held-out sets. Whole twin
 * pairs move together, so a held-out item never has its look-alike in the
 * tuning set.
 */
export function splitByPair(
  labels: ItemLabel[],
  holdoutFraction: number = HOLDOUT_FRACTION,
  seed: string = SPLIT_SEED,
): OproSplit {
  if (!(holdoutFraction > 0 && holdoutFraction < 1)) {
    throw new Error(
      `holdout fraction must be between 0 and 1, got ${holdoutFraction}`,
    );
  }
  const pairs = [...new Set(labels.map((l) => l.pair))]
    .map((pair) => ({ pair, hash: fnv1a(`${seed}:${pair}`) }))
    .sort((a, b) => a.hash - b.hash || a.pair.localeCompare(b.pair))
    .map((p) => p.pair);
  if (pairs.length < 2) {
    throw new Error('a held-out split needs at least two twin pairs');
  }
  const holdoutCount = Math.min(
    pairs.length - 1,
    Math.max(1, Math.round(pairs.length * holdoutFraction)),
  );
  const holdoutPairs = new Set(pairs.slice(0, holdoutCount));
  const byId = (a: ItemLabel, b: ItemLabel) => a.id.localeCompare(b.id);
  return {
    tuning: labels.filter((l) => !holdoutPairs.has(l.pair)).sort(byId),
    holdout: labels.filter((l) => holdoutPairs.has(l.pair)).sort(byId),
  };
}

/**
 * Refuses to tune on a dataset too small to hold items out. `allowSmall`
 * downgrades the refusal to a warning the caller must print.
 */
export function checkDatasetSize(
  itemCount: number,
  allowSmall: boolean,
): string | null {
  if (itemCount >= MIN_OPRO_ITEMS) {
    return null;
  }
  const message =
    `Only ${itemCount} study items; OPRO needs at least ${MIN_OPRO_ITEMS}. ` +
    'With this few items the held-out split is too small to score, and the ' +
    'tuned prompts would be fitted to the items the study evaluates on.';
  if (!allowSmall) {
    throw new Error(`${message} Pass --allow-small-dataset to override.`);
  }
  return `WARNING: ${message} Results are contaminated and must not be reported.`;
}

/** Categories with at least one "yes" pair in every given split. */
export function scorableCategories(
  categories: readonly HeuristicCategory[],
  splits: ItemLabel[][],
): HeuristicCategory[] {
  return categories.filter((c) =>
    splits.every((labels) => labels.some((l) => l.categories[c] === 'yes')),
  );
}

/** Mirrors `createHeuristicPrompt`, but with candidate criteria in place of the tuned ones. */
export function heuristicPromptWith(
  heuristic: HeuristicCategory,
  criteria: string,
): string {
  const label = heuristic.toUpperCase().replace(/-/g, ' ');
  return `Detecting: ${label} Technical Credit.\n\n${criteria}`;
}

export interface Fitness {
  /** Pooled pair-level F1; null when the split has no "yes" pair to recall. */
  f1: number | null;
  flipRate: number | null;
  /** Pairs with no majority (ties, all calls errored); scored as wrong. */
  undecided: number;
  /** Self-consistency is a constraint, not part of the objective. */
  feasible: boolean;
  scores: Scores;
  /** Pairs whose majority disagrees with the label, undecided ones included. */
  misses: PairOutcome[];
}

/**
 * Scores candidate calls on pair-level F1 across `categories`, reusing the
 * study's majority-vote pair outcomes. Unlike the study report, undecided
 * pairs count as wrong answers, so a prompt cannot raise its score by
 * producing unparseable output.
 */
export function fitnessOf(
  labels: ItemLabel[],
  calls: CallRecord[],
  categories: readonly HeuristicCategory[],
): Fitness {
  const inScope = new Set<HeuristicCategory>(categories);
  const results = computeResults(
    labels,
    calls.filter((c) => c.heuristic !== null && inScope.has(c.heuristic)),
    [],
    () => undefined,
  );
  const pairs = results.pairs.filter(
    (p) => inScope.has(p.category) && p.label !== 'unsure',
  );
  const confusion = pairs.reduce<Confusion>(
    (c, p) => {
      const truth = p.label === 'yes';
      const predicted = p.majority ?? !truth;
      if (truth) {
        return predicted ? { ...c, tp: c.tp + 1 } : { ...c, fn: c.fn + 1 };
      }
      return predicted ? { ...c, fp: c.fp + 1 } : { ...c, tn: c.tn + 1 };
    },
    { tp: 0, fp: 0, fn: 0, tn: 0 },
  );
  const scores = score(confusion);
  const f1 = scores.tp + scores.fn === 0 ? null : (scores.f1 ?? 0);
  const flipRate = results.pairFlipRate;
  return {
    f1,
    flipRate,
    undecided: pairs.filter((p) => p.majority === null).length,
    feasible: f1 !== null && flipRate !== null && flipRate <= MAX_FLIP_RATE,
    scores,
    misses: pairs.filter((p) => p.majority !== (p.label === 'yes')),
  };
}

/**
 * Negative when `a` is better: feasible beats infeasible, then higher F1, then
 * lower flip rate.
 */
export function compareFitness(a: Fitness, b: Fitness): number {
  if (a.feasible !== b.feasible) {
    return a.feasible ? -1 : 1;
  }
  return (b.f1 ?? -1) - (a.f1 ?? -1) || (a.flipRate ?? 1) - (b.flipRate ?? 1);
}

/**
 * Picks the candidate with the best held-out fitness. Exact ties keep the
 * earlier entry, so the current production prompt (entry 0) is only replaced
 * by a strict improvement.
 */
export function selectBest<T extends { holdout: Fitness }>(history: T[]): T {
  if (history.length === 0) {
    throw new Error('no candidates to select from');
  }
  return history.reduce((best, entry) =>
    compareFitness(entry.holdout, best.holdout) < 0 ? entry : best,
  );
}
