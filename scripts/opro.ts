import * as fs from 'fs';
import * as path from 'path';

import { setExtensionPath } from '@/context/javaParser';
import {
  HEURISTIC_CATEGORIES,
  HeuristicCategory,
  getHeuristicCriteria,
} from '@/prompts/heuristics/index';
import { SYSTEM_PROMPT } from '@/prompts/systemPrompt';
import { loadDataset, StudyItem } from '@/study/labels';
import {
  checkDatasetSize,
  compareFitness,
  Fitness,
  fitnessOf,
  heuristicPromptWith,
  HOLDOUT_FRACTION,
  MAX_FLIP_RATE,
  scorableCategories,
  selectBest,
  SPLIT_SEED,
  splitByPair,
} from '@/study/opro';
import { buildItemPrompt, parseVerdict } from '@/study/runner';
import type { CallRecord } from '@/study/types';
import { settleWithUsage } from '@/study/usage';
import { callClaude } from '@/utils/claude';

// Odd, so a candidate's majority vote can only tie when calls error
const CONSISTENCY_SAMPLES = 3;
const ITERATIONS = 5;
const CONCURRENCY = 4;

const ROOT = path.resolve(__dirname, '..');

const USAGE = `Usage: npm run opro -- [--allow-small-dataset]

Scores candidate prompts on pooled pair-level F1 over a held-out split of
study/items, with flip rate <= ${MAX_FLIP_RATE * 100}% as a hard constraint.
Refuses to run below the minimum dataset size unless --allow-small-dataset.`;

// --- Evaluation ---

interface Split {
  tuning: StudyItem[];
  holdout: StudyItem[];
  /** User prompts built exactly as the extension builds them, by item id. */
  prompts: Map<string, string>;
}

type SystemPromptFor = (heuristic: HeuristicCategory) => string;

async function runCalls(
  items: StudyItem[],
  prompts: Map<string, string>,
  categories: readonly HeuristicCategory[],
  systemPromptFor: SystemPromptFor,
): Promise<CallRecord[]> {
  const jobs = items.flatMap((item) =>
    categories.flatMap((heuristic) =>
      Array.from({ length: CONSISTENCY_SAMPLES }, (_, i) => ({
        item,
        heuristic,
        repeat: i + 1,
      })),
    ),
  );
  const calls: CallRecord[] = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const { item, heuristic, repeat } = jobs[next++];
      const userPrompt = prompts.get(item.label.id);
      if (userPrompt === undefined) {
        throw new Error(`no prompt built for ${item.label.id}`);
      }
      const started = Date.now();
      const { value, error, usage } = await settleWithUsage(() =>
        callClaude<unknown>(systemPromptFor(heuristic), userPrompt),
      );
      calls.push({
        itemId: item.label.id,
        repeat,
        heuristic,
        ...(error === null
          ? parseVerdict(value)
          : { fired: null, reportedCategory: null, error }),
        latencyMs: Date.now() - started,
        model: usage.model,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
      });
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return calls;
}

interface Evaluation {
  /** Guides the proposer: its misses are shown item by item. */
  tuning: Fitness;
  /** Selects the winner: the proposer only ever sees its aggregate scores. */
  holdout: Fitness;
}

async function evaluate(
  split: Split,
  categories: readonly HeuristicCategory[],
  systemPromptFor: SystemPromptFor,
): Promise<Evaluation> {
  const fitnessFor = async (items: StudyItem[]) =>
    fitnessOf(
      items.map((i) => i.label),
      await runCalls(items, split.prompts, categories, systemPromptFor),
      categories,
    );
  return {
    tuning: await fitnessFor(split.tuning),
    holdout: await fitnessFor(split.holdout),
  };
}

function pct(value: number | null): string {
  return value === null ? 'n/a' : `${(value * 100).toFixed(1)}%`;
}

function summary(f: Fitness): string {
  return (
    `F1=${pct(f.f1)} flip=${pct(f.flipRate)} undecided=${f.undecided} ` +
    (f.feasible ? 'feasible' : 'INFEASIBLE')
  );
}

function describeMisses(f: Fitness): string {
  if (f.misses.length === 0) {
    return '(none)';
  }
  return f.misses
    .map(
      (p) =>
        `- ${p.itemId} / ${p.category}: labelled ${p.label}, answered ` +
        (p.majority === null ? 'undecided' : p.majority ? 'yes' : 'no'),
    )
    .join('\n');
}

// --- Shared history / result types ---

interface HistoryEntry extends Evaluation {
  prompt: string;
}

interface OproResult {
  bestPrompt: string;
  /** False when no candidate strictly beat the production prompt. */
  improved: boolean;
  tuning: Fitness;
  holdout: Fitness;
  history: HistoryEntry[];
}

const OBJECTIVE = `Objective: maximise pooled pair-level F1 on held-out study items you never see.
Constraint: across ${CONSISTENCY_SAMPLES} runs per (item, category) pair, the flip rate must stay at or below ${MAX_FLIP_RATE * 100}%; candidates above it are rejected regardless of F1.
Pairs with no majority answer (for example unparseable output) count as wrong.`;

function historyText(history: HistoryEntry[], noun: string): string {
  return [...history]
    .sort((a, b) => compareFitness(a.holdout, b.holdout))
    .map(
      (h, i) =>
        `${noun} ${i + 1} [held-out ${summary(h.holdout)}; tuning F1=${pct(h.tuning.f1)}]:\n${h.prompt}`,
    )
    .join('\n\n---\n\n');
}

async function optimise(
  name: string,
  initialPrompt: string,
  evaluateCandidate: (prompt: string) => Promise<Evaluation>,
  propose: (history: HistoryEntry[]) => Promise<string>,
): Promise<OproResult> {
  const history: HistoryEntry[] = [];
  let current = initialPrompt;

  for (let i = 0; i < ITERATIONS; i++) {
    console.log(`\n=== [${name}] Iteration ${i + 1}/${ITERATIONS} ===`);
    const evaluation = await evaluateCandidate(current);
    console.log(
      `  held-out ${summary(evaluation.holdout)}; tuning ${summary(evaluation.tuning)}`,
    );
    history.push({ prompt: current, ...evaluation });
    if (i < ITERATIONS - 1) {
      current = await propose(history);
      console.log(
        `\n  → Proposed: ${current.slice(0, 120)}${current.length > 120 ? '...' : ''}`,
      );
    }
  }

  const best = selectBest(history);
  const improved = best !== history[0];
  console.log(
    `\n[${name}] ${improved ? 'Best' : 'No strict improvement; keeping production prompt'} (held-out ${summary(best.holdout)}):\n${best.prompt}`,
  );
  return {
    bestPrompt: best.prompt,
    improved,
    tuning: best.tuning,
    holdout: best.holdout,
    history,
  };
}

// --- Per-heuristic OPRO ---
// Optimizes the raw detection criteria for a single heuristic inside the
// production system prompt, so candidates are judged on the real output format.

async function oproHeuristic(
  heuristic: HeuristicCategory,
  split: Split,
): Promise<OproResult> {
  const label = heuristic.toUpperCase().replace(/-/g, ' ');
  return optimise(
    heuristic,
    getHeuristicCriteria(heuristic),
    (criteria) =>
      evaluate(
        split,
        [heuristic],
        () => SYSTEM_PROMPT + '\n\n' + heuristicPromptWith(heuristic, criteria),
      ),
    async (history) => {
      const best = selectBest(history);
      const result = await callClaude<{ prompt: string }>(
        `You are optimizing detection criteria for ${label} Technical Credit in Java code. Return a JSON object with a single key "prompt" containing the new criteria text.`,
        `The criteria follow "Detecting: ${label} Technical Credit." after the production system prompt, which defines the JSON output (including "is_tc_candidate"). The user message describes one Java class and its context.

${OBJECTIVE}

Tuning-set mistakes of the best criteria so far:
${describeMisses(best.tuning)}

Previous criteria (best → worst):

${historyText(history, 'Criteria')}

Write NEW criteria that takes a meaningfully different approach. Do not include output format instructions.`,
      );
      return result.prompt;
    },
  );
}

// --- System prompt OPRO ---
// Optimizes the shared system prompt while keeping all heuristic criteria fixed.

async function oproSystemPrompt(
  categories: readonly HeuristicCategory[],
  split: Split,
): Promise<OproResult> {
  return optimise(
    'system-prompt',
    SYSTEM_PROMPT,
    (systemPrompt) =>
      evaluate(
        split,
        categories,
        (h) =>
          systemPrompt +
          '\n\n' +
          heuristicPromptWith(h, getHeuristicCriteria(h)),
      ),
    async (history) => {
      const best = selectBest(history);
      const result = await callClaude<{ prompt: string }>(
        `You are optimizing a shared system prompt used for detecting Technical Credit (TC) across multiple Java code heuristics. Return a JSON object with a single key "prompt" containing the new system prompt text.`,
        `The system prompt is combined with per-heuristic detection criteria and a description of one Java class. It defines what TC is, the output schema, and any shared reasoning instructions.

${OBJECTIVE}

Tuning-set mistakes of the best system prompt so far:
${describeMisses(best.tuning)}

Previous system prompts (best → worst):

${historyText(history, 'System prompt')}

Write a NEW system prompt that takes a meaningfully different approach. Keep the production JSON schema: every answer must include "is_tc_candidate" and "category". Do not include per-heuristic criteria — those are appended separately.`,
      );
      return result.prompt;
    },
  );
}

// --- Main ---

async function main(args: string[]) {
  if (args.includes('--help')) {
    console.log(USAGE);
    return;
  }
  setExtensionPath(ROOT);
  const items = loadDataset(path.join(ROOT, 'study', 'items'));
  const warning = checkDatasetSize(
    items.length,
    args.includes('--allow-small-dataset'),
  );
  const shout = () => {
    if (warning) {
      const bar = '!'.repeat(72);
      console.warn(`\n${bar}\n${warning}\n${bar}\n`);
    }
  };
  shout();

  const labels = splitByPair(items.map((i) => i.label));
  const inSplit = (ids: Set<string>) =>
    items.filter((i) => ids.has(i.label.id));
  const prompts = new Map<string, string>();
  for (const item of items) {
    prompts.set(item.label.id, await buildItemPrompt(item));
  }
  const split: Split = {
    tuning: inSplit(new Set(labels.tuning.map((l) => l.id))),
    holdout: inSplit(new Set(labels.holdout.map((l) => l.id))),
    prompts,
  };
  console.log(
    `Split (seed ${SPLIT_SEED}): ${split.tuning.length} tuning, ${split.holdout.length} held-out items\n` +
      `  held-out: ${labels.holdout.map((l) => l.id).join(', ')}`,
  );

  // A category needs a positive pair on both sides to have a defined F1
  const categories = scorableCategories(HEURISTIC_CATEGORIES, [
    labels.tuning,
    labels.holdout,
  ]);
  const skipped = HEURISTIC_CATEGORIES.filter((h) => !categories.includes(h));
  if (categories.length === 0) {
    throw new Error('no category has a "yes" pair in both splits');
  }
  if (skipped.length > 0) {
    console.log(
      `Skipping heuristics (no "yes" pair in both splits): ${skipped.join(', ')}\n`,
    );
  }

  const results: Record<string, OproResult> = {};

  console.log('\n### Phase 1: Per-heuristic criteria optimization ###');
  for (const heuristic of categories) {
    results[heuristic] = await oproHeuristic(heuristic, split);
  }

  console.log('\n### Phase 2: System prompt optimization ###');
  results['system-prompt'] = await oproSystemPrompt(categories, split);

  const outputPath = path.join(__dirname, 'opro-results.json');
  fs.writeFileSync(
    outputPath,
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        contaminated: warning !== null,
        split: {
          seed: SPLIT_SEED,
          holdoutFraction: HOLDOUT_FRACTION,
          tuning: labels.tuning.map((l) => l.id),
          holdout: labels.holdout.map((l) => l.id),
        },
        constraints: {
          maxFlipRate: MAX_FLIP_RATE,
          samples: CONSISTENCY_SAMPLES,
        },
        results,
      },
      null,
      2,
    ),
  );
  console.log(`\nResults saved to ${outputPath}`);
  shout();
}

main(process.argv.slice(2)).catch((e) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 1;
});
