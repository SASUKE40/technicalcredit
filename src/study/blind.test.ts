import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import {
  BlindKey,
  blindExport,
  blindImport,
  readBlindKey,
  TEMPLATE_FILE,
} from '@/study/blind';
import { loadDataset, loadRaterLabels, StudyItem } from '@/study/labels';

const ROOT = path.join(__dirname, '../..');
const ITEMS_DIR = path.join(ROOT, 'study', 'items');
const GUIDE = path.join(ROOT, 'study', 'labelling-guide.md');

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? [full, ...walk(full)] : [full];
  });
}

describe('blind labelling export and import', () => {
  let tmp: string;
  let exportDir: string;
  let keyFile: string;
  let items: StudyItem[];

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-blind-'));
    exportDir = path.join(tmp, 'export');
    keyFile = path.join(tmp, 'export-key.json');
    items = loadDataset(ITEMS_DIR);
  });
  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  /** Fills every template with the item's own label.json judgements, as labeller "r2". */
  function labelAll(key: BlindKey, skip: string[] = []) {
    for (const { blindId, itemId } of key.items) {
      if (skip.includes(itemId)) {
        continue;
      }
      const label = items.find((i) => i.label.id === itemId)?.label;
      const template = JSON.parse(
        fs.readFileSync(path.join(exportDir, blindId, TEMPLATE_FILE), 'utf-8'),
      ) as Record<string, unknown>;
      fs.writeFileSync(
        path.join(exportDir, blindId, 'label-r2.json'),
        JSON.stringify({
          ...template,
          tc: label?.tc,
          categories: label?.categories,
          designPatterns: label?.designPatterns,
          rationale: 'r',
          labeller: 'Labeller Two',
        }),
      );
    }
  }

  function copyOfItems(): string {
    const dir = path.join(tmp, 'items');
    fs.cpSync(ITEMS_DIR, dir, { recursive: true });
    for (const file of walk(dir).filter((f) => /label-r2\.json$/.test(f))) {
      fs.rmSync(file);
    }
    return dir;
  }

  test('exports every item under a random id without revealing its variant', () => {
    const key = blindExport(items, exportDir, keyFile, { guide: GUIDE });

    expect(key.items).toHaveLength(items.length);
    const folders = fs
      .readdirSync(exportDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
    expect(folders).toHaveLength(items.length);
    for (const folder of folders) {
      expect(folder).toMatch(/^item-[0-9a-f]{8}$/);
    }
    for (const file of walk(exportDir)) {
      expect(path.relative(exportDir, file)).not.toMatch(/credit/i);
    }
    expect(
      walk(exportDir).filter((f) => path.basename(f).startsWith('label.')),
    ).toEqual([]);
    expect(fs.existsSync(path.join(exportDir, 'INSTRUCTIONS.md'))).toBe(true);
    expect(fs.existsSync(path.join(exportDir, 'labelling-guide.md'))).toBe(
      true,
    );

    for (const { blindId, itemId } of key.items) {
      const item = items.find((i) => i.label.id === itemId);
      expect(item).toBeDefined();
      const folder = path.join(exportDir, blindId);
      expect(fs.readdirSync(folder).sort()).toEqual(
        [item?.label.file, TEMPLATE_FILE].sort(),
      );
      expect(
        fs.readFileSync(path.join(folder, item?.label.file ?? ''), 'utf-8'),
      ).toBe(item?.source);
      const template = JSON.parse(
        fs.readFileSync(path.join(folder, TEMPLATE_FILE), 'utf-8'),
      ) as Record<string, unknown>;
      expect(Object.keys(template).sort()).toEqual([
        'anchor',
        'categories',
        'designPatterns',
        'file',
        'labeller',
        'rationale',
        'tc',
      ]);
      expect(template.tc).toBeNull();
    }

    expect(readBlindKey(keyFile)).toEqual(key);
  });

  test('retries an id that is already taken', () => {
    const ids = ['item-aaaaaaaa', 'item-aaaaaaaa', 'item-bbbbbbbb'];
    const key = blindExport(items.slice(0, 2), exportDir, keyFile, {
      blindId: () => ids.shift() ?? 'item-cccccccc',
    });
    expect(key.items.map((i) => i.blindId)).toEqual([
      'item-aaaaaaaa',
      'item-bbbbbbbb',
    ]);
  });

  test('refuses a key inside the export or a non-empty export directory', () => {
    expect(() =>
      blindExport(items, exportDir, path.join(exportDir, 'key.json')),
    ).toThrow('outside the export');
    fs.mkdirSync(exportDir);
    fs.writeFileSync(path.join(exportDir, 'x'), '');
    expect(() => blindExport(items, exportDir, keyFile)).toThrow('not empty');
  });

  test('import maps labels back to the real item folders', () => {
    const key = blindExport(items, exportDir, keyFile);
    const skipped = items[0].label.id;
    labelAll(key, [skipped]);
    const itemsDir = copyOfItems();

    const result = blindImport(items, itemsDir, exportDir, key, 'r2');
    expect(result.missing).toEqual([skipped]);
    expect(result.written).toHaveLength(items.length - 1);

    const loaded = loadRaterLabels(items, itemsDir, 'r2');
    expect(loaded.missing).toEqual([skipped]);
    for (const label of loaded.labels) {
      const reference = items.find((i) => i.label.id === label.id)?.label;
      expect(label).toEqual({
        ...reference,
        rationale: 'r',
        labeller: 'Labeller Two',
      });
    }
  });

  test('import validates every file before writing any and never overwrites', () => {
    const key = blindExport(items, exportDir, keyFile);
    labelAll(key);
    const broken = key.items[key.items.length - 1];
    fs.writeFileSync(
      path.join(exportDir, broken.blindId, 'label-r2.json'),
      fs
        .readFileSync(path.join(exportDir, broken.blindId, TEMPLATE_FILE))
        .toString(),
    );
    const itemsDir = copyOfItems();
    expect(() => blindImport(items, itemsDir, exportDir, key, 'r2')).toThrow(
      /tc must be a boolean/,
    );
    expect(loadRaterLabels(items, itemsDir, 'r2').labels).toEqual([]);

    labelAll(key);
    blindImport(items, itemsDir, exportDir, key, 'r2');
    expect(() => blindImport(items, itemsDir, exportDir, key, 'r2')).toThrow(
      'already exists',
    );
  });

  test('rejects a key that is not a blind labelling key', () => {
    fs.writeFileSync(keyFile, JSON.stringify({ items: [{ blindId: 1 }] }));
    expect(() => readBlindKey(keyFile)).toThrow('not a blind labelling key');
  });
});
