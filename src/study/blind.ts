import { randomBytes } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

import { HEURISTIC_CATEGORIES } from '@/prompts/heuristics';
import { parseLabel, raterLabelFile, StudyItem } from '@/study/labels';

/** Maps each anonymised folder back to its item. Never part of the export. */
export interface BlindKey {
  createdAt: string;
  items: { blindId: string; itemId: string }[];
}

export const TEMPLATE_FILE = 'label-template.json';
const GUIDE_FILE = 'labelling-guide.md';
const LEAKY_NAME = /credit/i;

const INSTRUCTIONS = `# Blind labelling

Each \`item-*\` folder holds one Java class. Label the class named in that
folder's \`${TEMPLATE_FILE}\` (its \`anchor\`) using ${GUIDE_FILE}.

1. Copy \`${TEMPLATE_FILE}\` to \`label-<your-rater-id>.json\` in the same
   folder, for example \`label-r2.json\`.
2. Set \`tc\` to true or false, every category to "yes", "no" or "unsure",
   \`designPatterns\` to the GoF patterns the class plays a central role in,
   \`rationale\` to a short justification, and \`labeller\` to your name.
3. Label every folder without opening any other label file or the study's item
   folders, and without discussing items with other labellers.

Folder ids and order are random and say nothing about the items.
`;

function isInside(child: string, parent: string): boolean {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return (
    relative === '' ||
    (!relative.startsWith('..') && !path.isAbsolute(relative))
  );
}

function newBlindId(): string {
  return `item-${randomBytes(4).toString('hex')}`;
}

/**
 * Copies every item's Java file into a folder with a random id, with a blank
 * label template, so a labeller can work without seeing the twin's variant or
 * pair. The key is written outside the export.
 */
export function blindExport(
  items: StudyItem[],
  outDir: string,
  keyFile: string,
  options: { guide?: string; blindId?: () => string } = {},
): BlindKey {
  if (isInside(keyFile, outDir)) {
    throw new Error('the key file must be outside the export directory');
  }
  if (fs.existsSync(outDir) && fs.readdirSync(outDir).length > 0) {
    throw new Error(`${outDir} already exists and is not empty`);
  }
  const blindId = options.blindId ?? newBlindId;
  const used = new Set<string>();
  const key: BlindKey = { createdAt: new Date().toISOString(), items: [] };

  fs.mkdirSync(outDir, { recursive: true });
  for (const { label, source } of items) {
    if (LEAKY_NAME.test(label.file)) {
      throw new Error(`${label.id}: file name ${label.file} reveals the label`);
    }
    let id = blindId();
    while (used.has(id)) {
      id = blindId();
    }
    used.add(id);
    const folder = path.join(outDir, id);
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, label.file), source);
    const template = {
      anchor: label.anchor,
      file: label.file,
      tc: null,
      categories: Object.fromEntries(
        HEURISTIC_CATEGORIES.map((c) => [c, null]),
      ),
      designPatterns: [],
      rationale: '',
      labeller: '',
    };
    fs.writeFileSync(
      path.join(folder, TEMPLATE_FILE),
      JSON.stringify(template, null, 2) + '\n',
    );
    key.items.push({ blindId: id, itemId: label.id });
  }
  key.items.sort((a, b) => a.blindId.localeCompare(b.blindId));

  fs.writeFileSync(path.join(outDir, 'INSTRUCTIONS.md'), INSTRUCTIONS);
  if (options.guide !== undefined && fs.existsSync(options.guide)) {
    fs.copyFileSync(options.guide, path.join(outDir, GUIDE_FILE));
  }
  fs.mkdirSync(path.dirname(keyFile), { recursive: true });
  fs.writeFileSync(keyFile, JSON.stringify(key, null, 2) + '\n');
  return key;
}

export function readBlindKey(keyFile: string): BlindKey {
  const raw: unknown = JSON.parse(fs.readFileSync(keyFile, 'utf-8'));
  if (typeof raw !== 'object' || raw === null) {
    throw new Error(`${keyFile} is not a blind labelling key`);
  }
  const items = 'items' in raw ? raw.items : undefined;
  if (
    !Array.isArray(items) ||
    !items.every(
      (i: unknown) =>
        typeof i === 'object' &&
        i !== null &&
        'blindId' in i &&
        typeof i.blindId === 'string' &&
        'itemId' in i &&
        typeof i.itemId === 'string',
    )
  ) {
    throw new Error(`${keyFile} is not a blind labelling key`);
  }
  const createdAt =
    'createdAt' in raw && typeof raw.createdAt === 'string'
      ? raw.createdAt
      : '';
  return { createdAt, items: items as BlindKey['items'] };
}

export interface BlindImport {
  written: string[];
  /** Item ids whose anonymised folder has no label-<rater>.json yet. */
  missing: string[];
}

/**
 * Maps `<exportDir>/<blindId>/label-<rater>.json` back to
 * `<itemsDir>/<itemId>/label-<rater>.json`. Identity fields come from the
 * item's label.json; only the labeller's judgements are taken from the export.
 * Every file is validated before any is written, and existing rater files are
 * never overwritten.
 */
export function blindImport(
  items: StudyItem[],
  itemsDir: string,
  exportDir: string,
  key: BlindKey,
  rater: string,
): BlindImport {
  const file = raterLabelFile(rater);
  const byId = new Map(items.map((i) => [i.label.id, i.label]));
  const missing: string[] = [];
  const pending: { target: string; json: string }[] = [];

  for (const { blindId, itemId } of key.items) {
    const reference = byId.get(itemId);
    if (!reference) {
      throw new Error(`key lists ${itemId}, which is not a study item`);
    }
    const source = path.join(exportDir, blindId, file);
    if (!fs.existsSync(source)) {
      missing.push(itemId);
      continue;
    }
    const target = path.join(itemsDir, itemId, file);
    if (fs.existsSync(target)) {
      throw new Error(`${target} already exists; remove it to re-import`);
    }
    const raw: unknown = JSON.parse(fs.readFileSync(source, 'utf-8'));
    const judged =
      typeof raw === 'object' && raw !== null
        ? (raw as Record<string, unknown>)
        : {};
    const label = parseLabel(
      {
        id: reference.id,
        pair: reference.pair,
        variant: reference.variant,
        file: reference.file,
        anchor: reference.anchor,
        tc: judged.tc,
        primaryCategory: reference.primaryCategory,
        categories: judged.categories,
        designPatterns: judged.designPatterns,
        rationale: judged.rationale,
        labeller: judged.labeller,
      },
      'rater',
    );
    pending.push({ target, json: JSON.stringify(label, null, 2) + '\n' });
  }

  for (const { target, json } of pending) {
    fs.writeFileSync(target, json);
  }
  return {
    written: pending.map((p) => path.basename(path.dirname(p.target))),
    missing,
  };
}
