import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { HEURISTIC_CATEGORIES } from '@/prompts/heuristics';
import { h7, report } from '@/study/cli';
import { loadDataset } from '@/study/labels';
import { computeResults, SCORED_CATEGORIES } from '@/study/metrics';
import { poolRuns, RunData } from '@/study/pool';
import type { CallRecord, RunConfig } from '@/study/types';

const ROOT = path.join(__dirname, '../..');
const LABELS = loadDataset(path.join(ROOT, 'study', 'items')).map(
  (i) => i.label,
);

/** A per-category run whose detector fires exactly on the labelled "yes" categories. */
function run(
  runId: string,
  itemIds: string[],
  overrides: Partial<RunConfig> = {},
  model = 'claude-sonnet-4-6',
): RunData {
  const config: RunConfig = {
    runId,
    startedAt: `2026-12-0${runId.length % 9}T00:00:00.000Z`,
    repeats: 1,
    concurrency: 2,
    model,
    temperature: 0,
    heuristics: [...HEURISTIC_CATEGORIES],
    itemIds,
    gitCommit: runId,
    ...overrides,
  };
  const calls: CallRecord[] = itemIds.flatMap((itemId) => {
    const label = LABELS.find((l) => l.id === itemId);
    return HEURISTIC_CATEGORIES.map((heuristic) => ({
      itemId,
      repeat: 1,
      heuristic,
      fired: label?.categories[heuristic] === 'yes',
      reportedCategory: heuristic,
      error: null,
      latencyMs: 10,
      model,
      inputTokens: 10,
      outputTokens: 1,
    }));
  });
  return {
    config,
    calls,
    analyses: itemIds.map((itemId) => ({ itemId, repeat: 1, latencyMs: 10 })),
  };
}

const OLD = ['strategy-credit', 'strategy-no-credit'];
const NEW = ['stats-hook-credit', 'stats-hook-no-credit'];

describe('poolRuns', () => {
  test('a single run passes through unchanged', () => {
    const one = run('a', OLD);
    expect(poolRuns([one])).toBe(one);
  });

  test('pools disjoint runs into one config', () => {
    const pooled = poolRuns([
      run('sprint-1', OLD),
      run('new', NEW, { heuristics: ['abstraction'] }),
    ]);
    expect(pooled.config).toMatchObject({
      runId: 'sprint-1 + new',
      mode: 'per-category',
      itemIds: [...OLD, ...NEW],
      gitCommit: 'sprint-1, new',
      pooledFrom: ['sprint-1', 'new'],
      heuristics: [...HEURISTIC_CATEGORIES],
    });
    expect(pooled.calls).toHaveLength(32);
    expect(pooled.analyses).toHaveLength(4);
  });

  test('scores the pool as one result over every item', () => {
    const pooled = poolRuns([run('a', OLD), run('b', NEW)]);
    const r = computeResults(
      LABELS.filter((l) => pooled.config.itemIds.includes(l.id)),
      pooled.calls,
      pooled.analyses,
      () => undefined,
      { mode: 'per-category', scoredCategories: SCORED_CATEGORIES },
    );
    expect(r.items.map((i) => i.itemId).sort()).toEqual([...NEW, ...OLD]);
    expect(r.pairs).toHaveLength(4 * SCORED_CATEGORIES.length);
    expect(r.pooled.f1).toBe(1);
  });

  test('treats a run with no recorded mode as per-category', () => {
    expect(() =>
      poolRuns([run('a', OLD), run('b', NEW, { mode: 'per-category' })]),
    ).not.toThrow();
  });

  test.each<[string, RunData]>([
    ['modes', run('b', NEW, { mode: 'single' })],
    ['models', run('b', NEW, { model: 'deepseek-flash' })],
    [
      'models returned by the API',
      run('b', NEW, { model: 'claude-sonnet-4-6' }, 'claude-haiku-4-5'),
    ],
    ['temperatures', run('b', NEW, { temperature: null })],
    ['repeat counts', run('b', NEW, { repeats: 5 })],
  ])('refuses runs with different %s', (what, other) => {
    expect(() => poolRuns([run('a', OLD), other])).toThrow(
      `cannot pool runs with different ${what}`,
    );
  });

  test('refuses runs that share an item', () => {
    expect(() => poolRuns([run('a', OLD), run('b', [OLD[1], ...NEW])])).toThrow(
      'share item strategy-no-credit (a and b)',
    );
  });
});

describe('pooled report and H7 from the CLI', () => {
  let dir: string;
  const writeRun = (data: RunData) => {
    const runDir = path.join(dir, data.config.runId);
    fs.mkdirSync(runDir);
    fs.writeFileSync(
      path.join(runDir, 'config.json'),
      JSON.stringify(data.config),
    );
    for (const [file, rows] of [
      ['calls.jsonl', data.calls],
      ['analyses.jsonl', data.analyses],
    ] as const) {
      fs.writeFileSync(
        path.join(runDir, file),
        rows.map((r) => JSON.stringify(r)).join('\n') + '\n',
      );
    }
    return runDir;
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-pool-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('writes the pooled config and results to --out', () => {
    const a = writeRun(run('a', OLD));
    const b = writeRun(run('b', NEW));
    const out = path.join(dir, 'pooled');
    const md = report(ROOT, [a, b], { outDir: out });
    expect(md).toContain('- Pooled from: a, b');
    expect(fs.readdirSync(out).sort()).toEqual([
      'config.json',
      'results.json',
      'results.md',
    ]);
    // The source runs are left untouched.
    expect(fs.readdirSync(a).sort()).toEqual([
      'analyses.jsonl',
      'calls.jsonl',
      'config.json',
    ]);
  });

  test('pooling without --out is refused', () => {
    const a = writeRun(run('a', OLD));
    const b = writeRun(run('b', NEW));
    expect(() => report(ROOT, [a, b])).toThrow('needs --out');
  });

  test('h7 compares a single-mode result with a pooled per-category one', () => {
    const items = [...OLD, ...NEW];
    const perCategory = path.join(dir, 'per-category');
    report(ROOT, [writeRun(run('a', OLD)), writeRun(run('b', NEW))], {
      outDir: perCategory,
    });
    const single = run('s', items, { mode: 'single' });
    single.calls = items.map((itemId) => {
      const label = LABELS.find((l) => l.id === itemId);
      return {
        itemId,
        repeat: 1,
        heuristic: null,
        fired: (label?.primaryCategory ?? null) !== null,
        reportedCategory: label?.primaryCategory ?? null,
        error: null,
        latencyMs: 10,
        model: 'claude-sonnet-4-6',
        inputTokens: 10,
        outputTokens: 1,
      };
    });
    const singleDir = writeRun(single);
    report(ROOT, [singleDir]);

    // The per-category detector is perfect, so single mode cannot beat its F1.
    const md = h7(ROOT, singleDir, perCategory);
    expect(md).toContain('| H7 |');
    expect(md).toContain('| FAIL |');
    expect(() => h7(ROOT, perCategory, singleDir)).toThrow(
      'needs a single-mode and a per-category result',
    );
  });
});
