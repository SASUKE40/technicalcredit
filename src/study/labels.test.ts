import * as fs from 'fs';
import * as path from 'path';

import { setExtensionPath } from '@/context/javaParser';
import { HEURISTIC_CATEGORIES } from '@/prompts/heuristics';
import { loadDataset, loadRaterLabels, parseLabel } from '@/study/labels';
import { buildItemPrompt } from '@/study/runner';

const ROOT = path.join(__dirname, '../..');
const ITEMS_DIR = path.join(ROOT, 'study', 'items');

function validRaw(): Record<string, unknown> {
  return {
    id: 'x-credit',
    pair: 'x',
    variant: 'credit',
    file: 'X.java',
    anchor: 'X',
    tc: true,
    primaryCategory: 'abstraction',
    categories: Object.fromEntries(
      HEURISTIC_CATEGORIES.map((c) => [c, c === 'abstraction' ? 'yes' : 'no']),
    ),
    designPatterns: ['adapter'],
    rationale: 'r',
    labeller: 'l',
  };
}

describe('parseLabel', () => {
  test('accepts a complete label', () => {
    expect(parseLabel(validRaw()).primaryCategory).toBe('abstraction');
  });

  test.each([
    ['a missing category verdict', { categories: { abstraction: 'yes' } }],
    [
      'an unknown category',
      { categories: { ...(validRaw().categories as object), prototype: 'no' } },
    ],
    ['tc that contradicts the variant', { tc: false }],
    ['a primary category not labelled yes', { primaryCategory: 'modularity' }],
    [
      'a no-credit twin with a primary category',
      { variant: 'no-credit', tc: false },
    ],
    ['a non-array designPatterns', { designPatterns: 'adapter' }],
  ])('rejects %s', (_, override) => {
    expect(() => parseLabel({ ...validRaw(), ...override })).toThrow();
  });

  test('rejects a no-credit twin with a yes category', () => {
    expect(() =>
      parseLabel({
        ...validRaw(),
        variant: 'no-credit',
        tc: false,
        primaryCategory: null,
      }),
    ).toThrow(/cannot have a "yes"/);
  });
});

describe('study dataset', () => {
  const items = loadDataset(ITEMS_DIR);
  const folders = fs
    .readdirSync(ITEMS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  test.each(folders)('%s has a label.json that parses', (folder) => {
    const raw: unknown = JSON.parse(
      fs.readFileSync(path.join(ITEMS_DIR, folder, 'label.json'), 'utf-8'),
    );
    expect(parseLabel(raw).id).toBe(folder);
  });

  test('every Java file in an item folder is free of comments', () => {
    for (const folder of folders) {
      const dir = path.join(ITEMS_DIR, folder);
      for (const file of fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.java'))) {
        const source = fs.readFileSync(path.join(dir, file), 'utf-8');
        expect([`${folder}/${file}`, /\/\/|\/\*/.test(source)]).toEqual([
          `${folder}/${file}`,
          false,
        ]);
      }
    }
  });

  test('every second-labeller file parses and matches its item', () => {
    const raters = new Set(
      folders.flatMap((folder) =>
        fs
          .readdirSync(path.join(ITEMS_DIR, folder))
          .map((f) => /^label-(.+)\.json$/.exec(f)?.[1])
          .filter((r): r is string => r !== undefined),
      ),
    );
    for (const rater of raters) {
      const { labels, missing } = loadRaterLabels(items, ITEMS_DIR, rater);
      expect(labels.length + missing.length).toBe(items.length);
    }
  });

  test('has a credit and a no-credit twin for every pair', () => {
    expect(items.length).toBeGreaterThanOrEqual(6);
    expect(items.filter((i) => i.label.tc)).toHaveLength(items.length / 2);
  });

  test('items carry no comments that could leak the label', () => {
    for (const item of items) {
      expect(item.source).not.toMatch(/\/\/|\/\*/);
    }
  });

  test('twins are matched in anchor size within 30%', () => {
    const anchorLines = (source: string, anchor: string) =>
      source.slice(source.indexOf(`class ${anchor}`)).split('\n').length;
    const pairs = [...new Set(items.map((i) => i.label.pair))];
    for (const pair of pairs) {
      const [a, b] = items
        .filter((i) => i.label.pair === pair)
        .map((i) => anchorLines(i.source, i.label.anchor));
      expect(Math.min(a, b) / Math.max(a, b)).toBeGreaterThanOrEqual(0.7);
    }
  });

  test('every anchor builds a prompt through the production context path', async () => {
    setExtensionPath(ROOT);
    for (const item of items) {
      const prompt = await buildItemPrompt(item);
      expect(prompt).toContain(`class ${item.label.anchor}`);
    }
  });
});
