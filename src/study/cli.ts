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
import { loadDataset, loadRaterLabels, raterLabelFile } from '@/study/labels';
import { computeResults, SCORED_CATEGORIES } from '@/study/metrics';
import { priceOf } from '@/study/pricing';
import { renderReport } from '@/study/report';
import { readJsonl, runPilot } from '@/study/runner';
import type { AnalysisRecord, CallRecord, RunConfig } from '@/study/types';
import { installUsageCapture } from '@/study/usage';

const USAGE = `Usage:
  npm run pilot -- run [--mode single|per-category] [--repeats 5] [--concurrency 2] [--items a,b] [--out study/runs/<id>]
  npm run pilot -- report <runDir> [--labels <rater>]
  npm run pilot -- agreement <rater>

--mode defaults to ${DEFAULT_ANALYSIS_MODE}, as in the extension. single makes one call per analysis;
per-category makes one call per heuristic (8 per analysis).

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

/**
 * Scores a run directory and writes results.json and results.md next to its
 * raw data. With a rater, scores against `label-<rater>.json` instead and
 * writes results-<rater>.json and results-<rater>.md.
 */
export function report(root: string, runDir: string, rater?: string): string {
  const config = JSON.parse(
    fs.readFileSync(path.join(runDir, 'config.json'), 'utf-8'),
  ) as RunConfig;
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
  const suffix = rater === undefined ? '' : `-${rater}`;
  const calls = readJsonl<CallRecord>(path.join(runDir, 'calls.jsonl'));
  const analyses = readJsonl<AnalysisRecord>(
    path.join(runDir, 'analyses.jsonl'),
  );
  const results = computeResults(labels, calls, analyses, priceOf, {
    mode: config.mode ?? 'per-category',
    scoredCategories: SCORED_CATEGORIES,
  });
  fs.writeFileSync(
    path.join(runDir, `results${suffix}.json`),
    JSON.stringify(results, null, 2) + '\n',
  );
  const markdown = renderReport(
    config,
    labels,
    results,
    rater === undefined ? 'label.json' : raterLabelFile(rater),
  );
  fs.writeFileSync(path.join(runDir, `results${suffix}.md`), markdown);
  return markdown;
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
  if (command === 'report' && rest[0]) {
    process.stdout.write(
      report(root, path.resolve(rest[0]), flag(rest, 'labels')),
    );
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
  process.stdout.write(report(root, outDir));
}
