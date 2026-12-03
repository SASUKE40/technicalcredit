import { HEURISTIC_CATEGORIES } from '@/prompts/heuristics';
import type { AnalysisRecord, CallRecord, RunConfig } from '@/study/types';

export interface RunData {
  config: RunConfig;
  calls: CallRecord[];
  analyses: AnalysisRecord[];
}

function same<T>(
  runs: RunData[],
  what: string,
  valueOf: (run: RunData) => T,
): T {
  const values = runs.map(valueOf);
  const distinct = [...new Set(values.map((v) => JSON.stringify(v)))];
  if (distinct.length > 1) {
    const detail = runs
      .map((r, i) => `${r.config.runId}: ${JSON.stringify(values[i])}`)
      .join(', ');
    throw new Error(`cannot pool runs with different ${what} (${detail})`);
  }
  return values[0];
}

/**
 * Pools runs on disjoint items into one run, so that, for example, the
 * Sprint 1 per-category run and a per-category run on the new items score as
 * one result. Runs must share mode, model, temperature and repeats; an item
 * may appear in only one run, so no item gets extra votes.
 */
export function poolRuns(runs: RunData[]): RunData {
  if (runs.length === 0) {
    throw new Error('no runs to pool');
  }
  if (runs.length === 1) {
    return runs[0];
  }
  const mode = same(runs, 'modes', (r) => r.config.mode ?? 'per-category');
  const model = same(runs, 'models', (r) => r.config.model);
  same(runs, 'models returned by the API', (r) =>
    [
      ...new Set(
        r.calls.map((c) => c.model).filter((m): m is string => m !== null),
      ),
    ].sort(),
  );
  const temperature = same(runs, 'temperatures', (r) => r.config.temperature);
  const repeats = same(runs, 'repeat counts', (r) => r.config.repeats);

  const owner = new Map<string, string>();
  for (const { config } of runs) {
    for (const itemId of config.itemIds) {
      const other = owner.get(itemId);
      if (other !== undefined) {
        throw new Error(
          `cannot pool runs that share item ${itemId} (${other} and ${config.runId})`,
        );
      }
      owner.set(itemId, config.runId);
    }
  }

  const runIds = runs.map((r) => r.config.runId);
  const commits = [
    ...new Set(
      runs
        .map((r) => r.config.gitCommit)
        .filter((c): c is string => c !== null),
    ),
  ];
  const heuristics = new Set(runs.flatMap((r) => r.config.heuristics));
  return {
    config: {
      runId: runIds.join(' + '),
      startedAt: runs.map((r) => r.config.startedAt).sort()[0],
      repeats,
      concurrency: Math.max(...runs.map((r) => r.config.concurrency)),
      model,
      temperature,
      mode,
      heuristics: HEURISTIC_CATEGORIES.filter((h) => heuristics.has(h)),
      itemIds: runs.flatMap((r) => r.config.itemIds),
      gitCommit: commits.length === 0 ? null : commits.join(', '),
      pooledFrom: runIds,
    },
    calls: runs.flatMap((r) => r.calls),
    analyses: runs.flatMap((r) => r.analyses),
  };
}
