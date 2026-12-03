import * as fs from 'fs';
import * as path from 'path';

import { buildContextFromSource } from '@/context/buildContext';
import { readAlternatives, type AnalysisMode } from '@/detectCredit';
import {
  createHeuristicPrompt,
  HEURISTIC_CATEGORIES,
} from '@/prompts/heuristics';
import {
  createSingleModePrompt,
  orderCategories,
  SINGLE_MODE_CATEGORIES,
} from '@/prompts/singleModePrompt';
import { SYSTEM_PROMPT } from '@/prompts/systemPrompt';
import { createUserPrompt } from '@/prompts/userPrompts';
import type { StudyItem } from '@/study/labels';
import type { AnalysisRecord, CallRecord, RunConfig } from '@/study/types';
import { settleWithUsage } from '@/study/usage';
import { callClaude, resolveClaudeConfig } from '@/utils/claude';

export interface RunOptions {
  items: StudyItem[];
  outDir: string;
  mode: AnalysisMode;
  repeats: number;
  concurrency: number;
  gitCommit: string | null;
  log: (line: string) => void;
}

/** Builds the user prompt exactly as the extension does for a cursor on `anchor`. */
export async function buildItemPrompt(item: StudyItem): Promise<string> {
  const { anchor, file } = item.label;
  const lines = item.source.split('\n');
  const header = new RegExp(`\\b(class|interface)\\s+${anchor}\\b`);
  const anchorLine = lines.findIndex((l) => header.test(l));
  if (anchorLine === -1) {
    throw new Error(`${item.label.id}: no class or interface named ${anchor}`);
  }
  const context = await buildContextFromSource(
    item.source,
    anchorLine,
    lines[anchorLine].indexOf(anchor),
    'java',
    file,
  );
  if (!context || context.constructMetrics.name !== anchor) {
    throw new Error(`${item.label.id}: could not build context for ${anchor}`);
  }
  return createUserPrompt(context);
}

export function parseVerdict(value: unknown): {
  fired: boolean | null;
  reportedCategory: string | null;
  error: string | null;
} {
  const answer =
    typeof value === 'object' && value !== null
      ? (value as { is_tc_candidate?: unknown; category?: unknown })
      : {};
  const reportedCategory =
    typeof answer.category === 'string' ? answer.category : null;
  if (typeof answer.is_tc_candidate !== 'boolean') {
    return { fired: null, reportedCategory, error: 'missing is_tc_candidate' };
  }
  return { fired: answer.is_tc_candidate, reportedCategory, error: null };
}

/**
 * Single mode: one call over the six in-scope categories, as `analyseForTC`
 * does. The raw category is recorded even when it is out of scope, so scoring
 * can count it as a miss rather than an error.
 */
async function analyseSingle(
  itemId: string,
  anchor: string,
  repeat: number,
  userPrompt: string,
): Promise<CallRecord[]> {
  const started = Date.now();
  const { value, error, usage } = await settleWithUsage(() =>
    callClaude<unknown>(createSingleModePrompt(anchor), userPrompt),
  );
  const verdict =
    error === null
      ? parseVerdict(value)
      : { fired: null, reportedCategory: null, error };
  return [
    {
      itemId,
      repeat,
      heuristic: null,
      ...verdict,
      alternatives: verdict.fired
        ? readAlternatives(
            value,
            SINGLE_MODE_CATEGORIES,
            verdict.reportedCategory,
          ).map((a) => a.category)
        : [],
      categoryOrder: orderCategories(SINGLE_MODE_CATEGORIES, anchor),
      latencyMs: Date.now() - started,
      model: usage.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    },
  ];
}

function callsFor(
  mode: AnalysisMode,
  itemId: string,
  anchor: string,
  repeat: number,
  userPrompt: string,
): Promise<CallRecord[]> {
  switch (mode) {
    case 'single':
      return analyseSingle(itemId, anchor, repeat, userPrompt);
    case 'per-category':
      return analysePerCategory(itemId, repeat, userPrompt);
    default: {
      const unhandled: never = mode;
      return unhandled;
    }
  }
}

/** Runs one analysis of an item in `mode`, as `analyseForTC` does. */
async function analyse(
  mode: AnalysisMode,
  itemId: string,
  anchor: string,
  repeat: number,
  userPrompt: string,
): Promise<{ calls: CallRecord[]; analysis: AnalysisRecord }> {
  const started = Date.now();
  const calls = await callsFor(mode, itemId, anchor, repeat, userPrompt);
  return {
    calls,
    analysis: { itemId, repeat, latencyMs: Date.now() - started },
  };
}

/** Per-category mode: every heuristic once, in parallel. */
async function analysePerCategory(
  itemId: string,
  repeat: number,
  userPrompt: string,
): Promise<CallRecord[]> {
  return Promise.all(
    HEURISTIC_CATEGORIES.map(async (heuristic): Promise<CallRecord> => {
      const callStarted = Date.now();
      const { value, error, usage } = await settleWithUsage(() =>
        callClaude<unknown>(
          SYSTEM_PROMPT + '\n\n' + createHeuristicPrompt(heuristic),
          userPrompt,
        ),
      );
      const verdict =
        error === null
          ? parseVerdict(value)
          : { fired: null, reportedCategory: null, error };
      return {
        itemId,
        repeat,
        heuristic,
        ...verdict,
        latencyMs: Date.now() - callStarted,
        model: usage.model,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
      };
    }),
  );
}

/**
 * Runs items × repeats analyses with bounded concurrency and appends every
 * call to `calls.jsonl` as it completes, so an interrupted run keeps its data.
 */
export async function runPilot(options: RunOptions): Promise<RunConfig> {
  const { items, outDir, mode, repeats, concurrency, log } = options;
  fs.mkdirSync(outDir, { recursive: true });

  const claudeConfig = resolveClaudeConfig({});
  const config: RunConfig = {
    runId: path.basename(outDir),
    startedAt: new Date().toISOString(),
    repeats,
    concurrency,
    model: claudeConfig.model,
    temperature: claudeConfig.temperature,
    mode,
    heuristics:
      mode === 'single'
        ? [...SINGLE_MODE_CATEGORIES]
        : [...HEURISTIC_CATEGORIES],
    itemIds: items.map((i) => i.label.id),
    gitCommit: options.gitCommit,
  };
  fs.writeFileSync(
    path.join(outDir, 'config.json'),
    JSON.stringify(config, null, 2) + '\n',
  );

  const prompts = new Map<string, string>();
  for (const item of items) {
    prompts.set(item.label.id, await buildItemPrompt(item));
  }

  // Repeat-major order spreads each item's repeats over the run's duration.
  const jobs = Array.from({ length: repeats }, (_, r) =>
    items.map((item) => ({
      itemId: item.label.id,
      anchor: item.label.anchor,
      repeat: r + 1,
    })),
  ).flat();

  const callsFile = path.join(outDir, 'calls.jsonl');
  const analysesFile = path.join(outDir, 'analyses.jsonl');
  fs.writeFileSync(callsFile, '');
  fs.writeFileSync(analysesFile, '');

  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const prompt = prompts.get(job.itemId) ?? '';
      const { calls, analysis } = await analyse(
        mode,
        job.itemId,
        job.anchor,
        job.repeat,
        prompt,
      );
      fs.appendFileSync(
        callsFile,
        calls.map((c) => JSON.stringify(c)).join('\n') + '\n',
      );
      fs.appendFileSync(analysesFile, JSON.stringify(analysis) + '\n');
      done++;
      const fired = calls
        .filter((c) => c.fired)
        .map((c) => c.heuristic ?? c.reportedCategory)
        .join(', ');
      const errors = calls.filter((c) => c.error !== null).length;
      log(
        `[${done}/${jobs.length}] ${job.itemId} #${job.repeat} ` +
          `${(analysis.latencyMs / 1000).toFixed(1)}s fired: ${fired || 'none'}` +
          (errors > 0 ? ` errors: ${errors}` : ''),
      );
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return config;
}

export function readJsonl<T>(file: string): T[] {
  return fs
    .readFileSync(file, 'utf-8')
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l) as T);
}
