import type { HeuristicCategory } from '@/prompts/heuristics';
import type { ItemLabel } from '@/study/types';

export interface Kappa {
  n: number;
  agreed: number;
  observed: number | null;
  expected: number | null;
  /**
   * null when there are no pairs, or when both labellers gave one identical
   * value throughout: chance agreement is then 1 and κ is undefined.
   */
  kappa: number | null;
}

/** Cohen's κ over paired nominal ratings: (pₒ − pₑ) / (1 − pₑ). */
export function cohensKappa<T>(pairs: readonly (readonly [T, T])[]): Kappa {
  const n = pairs.length;
  if (n === 0) {
    return { n, agreed: 0, observed: null, expected: null, kappa: null };
  }
  const agreed = pairs.filter(([a, b]) => a === b).length;
  const observed = agreed / n;
  const values = [...new Set(pairs.flat())];
  const expected = values.reduce((sum, v) => {
    const pa = pairs.filter(([a]) => a === v).length / n;
    const pb = pairs.filter(([, b]) => b === v).length / n;
    return sum + pa * pb;
  }, 0);
  const kappa = expected === 1 ? null : (observed - expected) / (1 - expected);
  return { n, agreed, observed, expected, kappa };
}

/** κ with `unsure` kept as a third value, and with every pair that has an `unsure` dropped. */
export interface UnsureKappa {
  included: Kappa;
  excluded: Kappa;
}

export interface Disagreement {
  itemId: string;
  category: HeuristicCategory | 'tc';
  reference: string;
  rater: string;
}

export interface AgreementResult {
  itemIds: string[];
  categories: HeuristicCategory[];
  pooled: UnsureKappa;
  perCategory: { category: HeuristicCategory; kappa: UnsureKappa }[];
  tc: Kappa;
  disagreements: Disagreement[];
  labellers: { reference: string[]; rater: string[] };
}

type Pair = readonly [string, string];

function withUnsure(pairs: Pair[]): UnsureKappa {
  return {
    included: cohensKappa(pairs),
    excluded: cohensKappa(
      pairs.filter(([a, b]) => a !== 'unsure' && b !== 'unsure'),
    ),
  };
}

/**
 * Compares two labellers on the items both labelled. Category κ is pooled
 * over every (item, category) pair in `categories`; `tc` is item-level.
 */
export function compareLabels(
  reference: ItemLabel[],
  rater: ItemLabel[],
  categories: readonly HeuristicCategory[],
): AgreementResult {
  const raterById = new Map(rater.map((l) => [l.id, l]));
  const matched = reference.flatMap((ref) => {
    const other = raterById.get(ref.id);
    return other ? [{ ref, other }] : [];
  });
  const pairsFor = (category: HeuristicCategory): Pair[] =>
    matched.map(({ ref, other }) => [
      ref.categories[category],
      other.categories[category],
    ]);

  const disagreements: Disagreement[] = matched.flatMap(({ ref, other }) => [
    ...(ref.tc === other.tc
      ? []
      : [
          {
            itemId: ref.id,
            category: 'tc' as const,
            reference: String(ref.tc),
            rater: String(other.tc),
          },
        ]),
    ...categories
      .filter((c) => ref.categories[c] !== other.categories[c])
      .map((c) => ({
        itemId: ref.id,
        category: c,
        reference: ref.categories[c],
        rater: other.categories[c],
      })),
  ]);

  return {
    itemIds: matched.map(({ ref }) => ref.id),
    categories: [...categories],
    pooled: withUnsure(categories.flatMap(pairsFor)),
    perCategory: categories.map((category) => ({
      category,
      kappa: withUnsure(pairsFor(category)),
    })),
    tc: cohensKappa(matched.map(({ ref, other }) => [ref.tc, other.tc])),
    disagreements,
    labellers: {
      reference: [...new Set(matched.map(({ ref }) => ref.labeller))],
      rater: [...new Set(matched.map(({ other }) => other.labeller))],
    },
  };
}

function kappaCells(k: Kappa): string {
  const value = k.kappa === null ? 'n/a' : k.kappa.toFixed(2);
  return `${k.agreed}/${k.n} | ${value}`;
}

/** Renders the agreement tables printed by `npm run pilot -- agreement <rater>`. */
export function renderAgreement(
  result: AgreementResult,
  raterFile: string,
  missing: string[],
): string {
  const row = (scope: string, k: UnsureKappa) =>
    `| ${scope} | ${kappaCells(k.included)} | ${kappaCells(k.excluded)} |`;
  return [
    `# Labeller agreement: label.json vs ${raterFile}`,
    '',
    `- Labellers: ${result.labellers.reference.join(', ') || 'n/a'} vs ${result.labellers.rater.join(', ') || 'n/a'}`,
    `- Items compared: ${result.itemIds.length}${missing.length > 0 ? ` (no ${raterFile}: ${missing.join(', ')})` : ''}`,
    `- Categories: ${result.categories.join(', ')}`,
    '',
    'Cohen\'s κ. "Included" keeps `unsure` as a third value; "excluded" drops every pair where either labeller said `unsure`. κ is n/a when both labellers gave one identical value throughout.',
    '',
    '| Scope | Agreed (incl. unsure) | κ (incl. unsure) | Agreed (excl. unsure) | κ (excl. unsure) |',
    '| --- | --- | --- | --- | --- |',
    row(`Pooled (${result.categories.length} categories)`, result.pooled),
    `| tc (item level) | ${kappaCells(result.tc)} | ${kappaCells(result.tc)} |`,
    ...result.perCategory.map((c) => row(c.category, c.kappa)),
    '',
    '## Disagreements',
    '',
    ...(result.disagreements.length === 0
      ? ['None.']
      : [
          `| Item | Category | label.json | ${raterFile} |`,
          '| --- | --- | --- | --- |',
          ...result.disagreements.map(
            (d) =>
              `| ${d.itemId} | ${d.category} | ${d.reference} | ${d.rater} |`,
          ),
        ]),
    '',
  ].join('\n');
}
