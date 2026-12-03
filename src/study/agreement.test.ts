import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { HEURISTIC_CATEGORIES, HeuristicCategory } from '@/prompts/heuristics';
import { cohensKappa, compareLabels, renderAgreement } from '@/study/agreement';
import {
  loadDataset,
  loadRaterLabels,
  parseLabel,
  raterLabelFile,
} from '@/study/labels';
import { SCORED_CATEGORIES } from '@/study/metrics';
import type { ItemLabel, LabelValue } from '@/study/types';

const ITEMS_DIR = path.join(__dirname, '../..', 'study', 'items');

const pairs = <T>(a: T[], b: T[]) => a.map((x, i) => [x, b[i]] as const);

describe('cohensKappa', () => {
  test('matches a hand-computed binary case', () => {
    // 3 yes/yes, 5 no/no, 1 yes/no, 1 no/yes: pₒ = 0.8, pₑ = 0.4² + 0.6² = 0.52.
    const a = ['y', 'y', 'y', 'n', 'n', 'n', 'n', 'n', 'y', 'n'];
    const b = ['y', 'y', 'y', 'n', 'n', 'n', 'n', 'n', 'n', 'y'];
    const k = cohensKappa(pairs(a, b));
    expect(k).toMatchObject({ n: 10, agreed: 8 });
    expect(k.observed).toBeCloseTo(0.8);
    expect(k.expected).toBeCloseTo(0.52);
    expect(k.kappa).toBeCloseTo(0.28 / 0.48);
  });

  test('matches a hand-computed three-value case', () => {
    // pₒ = 3/6; pₑ = (2·1 + 3·4 + 1·1) / 36 = 15/36; κ = (18 − 15) / (36 − 15) = 1/7.
    const a = ['yes', 'yes', 'no', 'no', 'unsure', 'no'];
    const b = ['yes', 'no', 'no', 'no', 'no', 'unsure'];
    expect(cohensKappa(pairs(a, b)).kappa).toBeCloseTo(1 / 7);
  });

  test('perfect agreement gives 1', () => {
    const a = ['yes', 'no', 'unsure', 'no'];
    expect(cohensKappa(pairs(a, a)).kappa).toBe(1);
  });

  test('agreement no better than chance gives 0', () => {
    expect(
      cohensKappa(pairs(['y', 'y', 'n', 'n'], ['y', 'n', 'y', 'n'])).kappa,
    ).toBeCloseTo(0);
  });

  test('is undefined with no pairs or one shared constant value', () => {
    expect(cohensKappa([]).kappa).toBeNull();
    const k = cohensKappa(pairs(['no', 'no'], ['no', 'no']));
    expect(k).toMatchObject({ agreed: 2, observed: 1, expected: 1 });
    expect(k.kappa).toBeNull();
  });
});

function label(
  id: string,
  categories: Partial<Record<HeuristicCategory, LabelValue>>,
  tc = true,
): ItemLabel {
  return {
    id,
    pair: id,
    variant: 'credit',
    file: 'X.java',
    anchor: 'X',
    tc,
    primaryCategory: 'abstraction',
    categories: Object.fromEntries(
      HEURISTIC_CATEGORIES.map((c) => [c, categories[c] ?? 'no']),
    ) as Record<HeuristicCategory, LabelValue>,
    designPatterns: [],
    rationale: 'r',
    labeller: id === 'x' ? 'a' : 'b',
  };
}

describe('compareLabels', () => {
  const reference = [
    label('a', { abstraction: 'yes', modularity: 'unsure' }),
    label('b', { abstraction: 'yes' }),
  ];
  const rater = [
    label('a', { abstraction: 'yes', modularity: 'no' }),
    label('b', { abstraction: 'no' }, false),
  ];

  test('handles unsure both included and excluded', () => {
    const r = compareLabels(reference, rater, ['abstraction', 'modularity']);
    // Pairs: (yes,yes) (unsure,no) (yes,no) (no,no).
    expect(r.pooled.included).toMatchObject({ n: 4, agreed: 2 });
    // pₑ = (2·1 + 1·3 + 1·0) / 16 = 5/16; κ = (8 − 5) / (16 − 5).
    expect(r.pooled.included.kappa).toBeCloseTo(3 / 11);
    expect(r.pooled.excluded).toMatchObject({ n: 3, agreed: 2 });
    // pₑ = (2·1 + 1·2) / 9 = 4/9; κ = (6 − 4) / (9 − 4).
    expect(r.pooled.excluded.kappa).toBeCloseTo(2 / 5);
    const modularity = r.perCategory.find((c) => c.category === 'modularity');
    expect(modularity?.kappa.included.n).toBe(2);
    expect(modularity?.kappa.excluded.n).toBe(1);
  });

  test('reports tc and every disagreeing pair', () => {
    const r = compareLabels(reference, rater, ['abstraction', 'modularity']);
    expect(r.tc).toMatchObject({ n: 2, agreed: 1 });
    expect(r.disagreements).toEqual([
      { itemId: 'a', category: 'modularity', reference: 'unsure', rater: 'no' },
      { itemId: 'b', category: 'tc', reference: 'true', rater: 'false' },
      { itemId: 'b', category: 'abstraction', reference: 'yes', rater: 'no' },
    ]);
  });

  test('compares only items both labellers labelled', () => {
    const r = compareLabels(reference, [rater[0]], SCORED_CATEGORIES);
    expect(r.itemIds).toEqual(['a']);
    expect(r.pooled.included.n).toBe(SCORED_CATEGORIES.length);
    const md = renderAgreement(r, 'label-r2.json', ['b']);
    expect(md).toContain('Items compared: 1 (no label-r2.json: b)');
    expect(md).toContain('| a | modularity | unsure | no |');
  });

  test("reproduces the plan's κ for the second label set on the Sprint 1 items", () => {
    // George's label-r3.json (first committed as label-r2.json) differs from
    // the Sprint 1 labels, kept as label-r1.json, on exactly these four pairs.
    const changes: [string, HeuristicCategory, LabelValue][] = [
      ['adapter-credit', 'modularity', 'no'],
      ['strategy-credit', 'modularity', 'yes'],
      ['strategy-credit', 'api-stability', 'yes'],
      ['observer-credit', 'observability', 'yes'],
    ];
    const items = loadDataset(ITEMS_DIR).filter((i) =>
      ['adapter', 'observer', 'strategy'].includes(i.label.pair),
    );
    const sprint1 = loadRaterLabels(items, ITEMS_DIR, 'r1').labels;
    const second = sprint1.map((l) => ({
      ...l,
      categories: {
        ...l.categories,
        ...Object.fromEntries(
          changes.filter(([id]) => id === l.id).map(([, c, v]) => [c, v]),
        ),
      },
    }));

    const all = compareLabels(sprint1, second, HEURISTIC_CATEGORIES);
    expect(all.pooled.included).toMatchObject({ n: 48, agreed: 44 });
    expect(all.pooled.included.kappa).toBeCloseTo(0.69, 2);
    expect(all.pooled.excluded).toMatchObject({ n: 46, agreed: 44 });
    expect(all.pooled.excluded.kappa).toBeCloseTo(0.81, 2);
    expect(all.tc.kappa).toBe(1);
    expect(all.disagreements).toHaveLength(4);

    const scored = compareLabels(sprint1, second, SCORED_CATEGORIES);
    expect(scored.pooled.included).toMatchObject({ n: 36, agreed: 32 });
  });
});

describe('rater labels', () => {
  const base = {
    id: 'x-no-credit',
    pair: 'x',
    variant: 'no-credit',
    file: 'X.java',
    anchor: 'X',
    tc: true,
    primaryCategory: null,
    categories: Object.fromEntries(
      HEURISTIC_CATEGORIES.map((c) => [c, c === 'modularity' ? 'yes' : 'no']),
    ),
    designPatterns: [],
    rationale: 'r',
    labeller: 'r2',
  };

  test('a second labeller may disagree with the variant', () => {
    expect(() => parseLabel(base)).toThrow();
    expect(parseLabel(base, 'rater').tc).toBe(true);
  });

  test('rater names cannot escape the item folder', () => {
    expect(raterLabelFile('r2')).toBe('label-r2.json');
    expect(() => raterLabelFile('../r2')).toThrow();
    expect(() => raterLabelFile('')).toThrow();
  });

  test('loads label-<rater>.json, lists missing items and checks identity', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-rater-'));
    try {
      const items = loadDataset(ITEMS_DIR).slice(0, 2);
      const [first, second] = items.map((i) => i.label);
      fs.mkdirSync(path.join(dir, first.id));
      fs.mkdirSync(path.join(dir, second.id));
      fs.writeFileSync(
        path.join(dir, first.id, 'label-r2.json'),
        JSON.stringify({ ...first, labeller: 'r2' }),
      );
      expect(loadRaterLabels(items, dir, 'r2')).toMatchObject({
        labels: [{ id: first.id, labeller: 'r2' }],
        missing: [second.id],
      });

      fs.writeFileSync(
        path.join(dir, second.id, 'label-r2.json'),
        JSON.stringify({ ...second, anchor: 'Other' }),
      );
      expect(() => loadRaterLabels(items, dir, 'r2')).toThrow(
        /anchor "Other" differs/,
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
