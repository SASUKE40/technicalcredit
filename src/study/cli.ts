import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

import { setExtensionPath } from '@/context/javaParser';
import {
  ANALYSIS_MODES,
  DEFAULT_ANALYSIS_MODE,
  isAnalysisMode,
  type AnalysisMode,
} from '@/detectCredit';
import { compareLabels, renderAgreement } from '@/study/agreement';
import { blindExport, blindImport, readBlindKey } from '@/study/blind';
import { loadDataset, loadRaterLabels, raterLabelFile } from '@/study/labels';
import {
  computeResults,
  evaluateH7,
  SCORED_CATEGORIES,
  StudyResults,
} from '@/study/metrics';
import { poolRuns, RunData } from '@/study/pool';
import { priceOf } from '@/study/pricing';
import { renderReport } from '@/study/report';
import { readJsonl, runPilot } from '@/study/runner';
import type { AnalysisRecord, CallRecord, RunConfig } from '@/study/types';
import { installUsageCapture } from '@/study/usage';

const USAGE = `Usage:
  npm run pilot -- run [--mode single|per-category] [--repeats 5] [--concurrency 2] [--items a,b] [--out study/runs/<id>]
  npm run pilot -- report <runDir> [<runDir>...] [--out <dir>] [--labels <rater>]
  npm run pilot -- h7 <singleModeResultDir> <perCategoryResultDir> [--labels <rater>]
  npm run pilot -- agreement <rater>
  npm run pilot -- blind-export <exportDir> [--key <file>]
  npm run pilot -- blind-import <exportDir> <rater> [--key <file>]

--mode defaults to ${DEFAULT_ANALYSIS_MODE}, as in the extension. single makes one call per analysis;
per-category makes one call per heuristic (8 per analysis).

report with several runs pools them into one result written to --out; they must share mode,
model, temperature and repeats, and cover disjoint items. h7 reads the results.json that report
wrote in each directory.

blind-export copies every item into a folder with a random id and a blank label template, for a
labeller who must not see which twin is which. The key (default <exportDir>-key.json) is written
outside the export: keep it from the labeller. blind-import maps label-<rater>.json back to
study/items using the key.

Model and temperature come from TC_MODEL / TC_TEMPERATURE (defaults: claude-sonnet-4-6, 0).
The API key comes from ANTHROPIC_API_KEY or the repo-root .env file.`;

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
}

function positiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`expected a positive integer, got "${value}"`);
  }
  return n;
}

function analysisMode(value: string | undefined): AnalysisMode {
  if (value === undefined) {
    return DEFAULT_ANALYSIS_MODE;
  }
  if (!isAnalysisMode(value)) {
    throw new Error(
      `expected --mode ${ANALYSIS_MODES.join(' or ')}, got "${value}"`,
    );
  }
  return value;
}

function gitCommit(root: string): string | null {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: root })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

function readRun(runDir: string): RunData {
  return {
    config: JSON.parse(
      fs.readFileSync(path.join(runDir, 'config.json'), 'utf-8'),
    ) as RunConfig,
    calls: readJsonl<CallRecord>(path.join(runDir, 'calls.jsonl')),
    analyses: readJsonl<AnalysisRecord>(path.join(runDir, 'analyses.jsonl')),
  };
}

function resultsFile(rater: string | undefined): string {
  return rater === undefined ? 'results' : `results-${rater}`;
}

/**
 * Scores one run, or several pooled into one result, and writes results.json
 * and results.md: next to the run's raw data, or into `outDir` for a pool,
 * with the pooled config.json. With a rater, scores against
 * `label-<rater>.json` instead and writes results-<rater>.json and .md.
 */
export function report(
  root: string,
  runDirs: string[],
  options: { rater?: string; outDir?: string } = {},
): string {
  const { rater } = options;
  if (runDirs.length > 1 && options.outDir === undefined) {
    throw new Error('pooling several runs needs --out <dir>');
  }
  const { config, calls, analyses } = poolRuns(runDirs.map(readRun));
  const outDir = options.outDir ?? runDirs[0];
  const itemsDir = path.join(root, 'study', 'items');
  const items = loadDataset(itemsDir).filter((i) =>
    config.itemIds.includes(i.label.id),
  );
  let labels = items.map((i) => i.label);
  if (rater !== undefined) {
    const loaded = loadRaterLabels(items, itemsDir, rater);
    if (loaded.missing.length > 0) {
      throw new Error(
        `no ${raterLabelFile(rater)} for ${loaded.missing.join(', ')}`,
      );
    }
    labels = loaded.labels;
  }
  const results = computeResults(labels, calls, analyses, priceOf, {
    mode: config.mode ?? 'per-category',
    scoredCategories: SCORED_CATEGORIES,
  });
  fs.mkdirSync(outDir, { recursive: true });
  if (config.pooledFrom) {
    fs.writeFileSync(
      path.join(outDir, 'config.json'),
      JSON.stringify(config, null, 2) + '\n',
    );
  }
  fs.writeFileSync(
    path.join(outDir, `${resultsFile(rater)}.json`),
    JSON.stringify(results, null, 2) + '\n',
  );
  const markdown = renderReport(
    config,
    labels,
    results,
    rater === undefined ? 'label.json' : raterLabelFile(rater),
  );
  fs.writeFileSync(path.join(outDir, `${resultsFile(rater)}.md`), markdown);
  return markdown;
}

function readResults(dir: string, rater: string | undefined): StudyResults {
  const file = path.join(dir, `${resultsFile(rater)}.json`);
  const results = JSON.parse(fs.readFileSync(file, 'utf-8')) as Partial<
    Pick<StudyResults, 'mode' | 'scoredCategories'>
  >;
  if (results.mode === undefined || results.scoredCategories === undefined) {
    throw new Error(
      `${file} predates scored categories; run report on it again first`,
    );
  }
  return results as StudyResults;
}

/** Evaluates H7 from two reported results; no API calls. */
export function h7(
  root: string,
  singleDir: string,
  perCategoryDir: string,
  rater?: string,
): string {
  const h = evaluateH7(
    readResults(singleDir, rater),
    readResults(perCategoryDir, rater),
  );
  return [
    `# H7 (${rater === undefined ? 'label.json' : raterLabelFile(rater)})`,
    '',
    `- Single mode: ${path.relative(root, singleDir)}`,
    `- Per-category: ${path.relative(root, perCategoryDir)}`,
    '',
    '| ID | Hypothesis | Observed | Result |',
    '| --- | --- | --- | --- |',
    `| ${h.id} | ${h.statement} | ${h.observed} | ${h.pass === null ? 'n/a' : h.pass ? 'PASS' : 'FAIL'} |`,
    '',
  ].join('\n');
}

function defaultKeyFile(exportDir: string): string {
  return `${exportDir.replace(/[\\/]+$/, '')}-key.json`;
}

export function exportBlind(
  root: string,
  exportDir: string,
  keyFile = defaultKeyFile(exportDir),
): string {
  const key = blindExport(
    loadDataset(path.join(root, 'study', 'items')),
    exportDir,
    keyFile,
    { guide: path.join(root, 'study', 'labelling-guide.md') },
  );
  return [
    `Exported ${key.items.length} items to ${exportDir}`,
    `Key written to ${keyFile}. Keep it away from the labeller.`,
    '',
  ].join('\n');
}

export function importBlind(
  root: string,
  exportDir: string,
  rater: string,
  keyFile = defaultKeyFile(exportDir),
): string {
  const itemsDir = path.join(root, 'study', 'items');
  const { written, missing } = blindImport(
    loadDataset(itemsDir),
    itemsDir,
    exportDir,
    readBlindKey(keyFile),
    rater,
  );
  return [
    `Wrote ${raterLabelFile(rater)} for ${written.length} items${written.length > 0 ? `: ${written.join(', ')}` : ''}`,
    ...(missing.length > 0 ? [`Not labelled yet: ${missing.join(', ')}`] : []),
    'Run npm run format before committing the imported labels.',
    '',
  ].join('\n');
}

/** Arguments that are neither a `--flag` nor a flag's value. */
function positionals(args: string[]): string[] {
  return args.filter(
    (a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'),
  );
}

/** Compares label.json with label-<rater>.json across the dataset; no API calls. */
export function agreement(root: string, rater: string): string {
  const itemsDir = path.join(root, 'study', 'items');
  const items = loadDataset(itemsDir);
  const { labels, missing } = loadRaterLabels(items, itemsDir, rater);
  if (labels.length === 0) {
    throw new Error(`no item has a ${raterLabelFile(rater)}`);
  }
  const result = compareLabels(
    items.map((i) => i.label),
    labels,
    SCORED_CATEGORIES,
  );
  return renderAgreement(result, raterLabelFile(rater), missing);
}

export async function main(root: string, args: string[]): Promise<void> {
  const [command, ...rest] = args;
  if (command === 'report' && positionals(rest).length > 0) {
    const out = flag(rest, 'out');
    process.stdout.write(
      report(
        root,
        positionals(rest).map((d) => path.resolve(d)),
        {
          rater: flag(rest, 'labels'),
          outDir: out === undefined ? undefined : path.resolve(out),
        },
      ),
    );
    return;
  }
  if (command === 'blind-export' && positionals(rest).length === 1) {
    const key = flag(rest, 'key');
    process.stdout.write(
      exportBlind(
        root,
        path.resolve(positionals(rest)[0]),
        key === undefined ? undefined : path.resolve(key),
      ),
    );
    return;
  }
  if (command === 'blind-import' && positionals(rest).length === 2) {
    const [exportDir, rater] = positionals(rest);
    const key = flag(rest, 'key');
    process.stdout.write(
      importBlind(
        root,
        path.resolve(exportDir),
        rater,
        key === undefined ? undefined : path.resolve(key),
      ),
    );
    return;
  }
  if (command === 'h7' && positionals(rest).length === 2) {
    const [single, perCategory] = positionals(rest).map((d) => path.resolve(d));
    process.stdout.write(h7(root, single, perCategory, flag(rest, 'labels')));
    return;
  }
  if (command === 'agreement' && rest[0]) {
    process.stdout.write(agreement(root, rest[0]));
    return;
  }
  if (command !== 'run') {
    process.stdout.write(USAGE + '\n');
    process.exitCode = command ? 1 : 0;
    return;
  }

  const mode = analysisMode(flag(rest, 'mode'));
  installUsageCapture();
  setExtensionPath(root);
  const only = flag(rest, 'items')?.split(',');
  const items = loadDataset(path.join(root, 'study', 'items')).filter(
    (i) => !only || only.includes(i.label.id),
  );
  if (items.length === 0) {
    throw new Error('no study items selected');
  }
  const runId = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outDir = path.resolve(
    flag(rest, 'out') ?? path.join(root, 'study', 'runs', runId),
  );
  const config = await runPilot({
    items,
    outDir,
    mode,
    repeats: positiveInt(flag(rest, 'repeats'), 5),
    concurrency: positiveInt(flag(rest, 'concurrency'), 2),
    gitCommit: gitCommit(root),
    log: (line) => process.stdout.write(line + '\n'),
  });
  process.stdout.write(`\nRun ${config.runId} written to ${outDir}\n\n`);
  process.stdout.write(report(root, [outDir]));
}
