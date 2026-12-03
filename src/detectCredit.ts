import {
  isConfidence,
  NEW_CREDIT_STATUS,
  type TCAlternative,
  type TCResult,
} from '@/comment/tcResult';
import {
  createHeuristicPrompt,
  HEURISTIC_CATEGORIES,
  type HeuristicCategory,
} from '@/prompts/heuristics';
import {
  createSingleModePrompt,
  isSingleModeCategory,
  MAX_ALTERNATIVES,
  SINGLE_MODE_CATEGORIES,
  type SingleModeCategory,
} from '@/prompts/singleModePrompt';
import { SYSTEM_PROMPT } from '@/prompts/systemPrompt';
import { ClaudeError } from '@/utils/claude';

/**
 * `single`: one call per type, at most one annotation.
 * `per-category`: one call per heuristic, one annotation per heuristic that fires.
 */
export const ANALYSIS_MODES = ['single', 'per-category'] as const;

export type AnalysisMode = (typeof ANALYSIS_MODES)[number];

export const DEFAULT_ANALYSIS_MODE: AnalysisMode = 'single';

export function isAnalysisMode(value: unknown): value is AnalysisMode {
  return (
    typeof value === 'string' &&
    (ANALYSIS_MODES as readonly string[]).includes(value)
  );
}

/** Sends one system/user prompt pair and returns the parsed JSON answer. */
export type ClaudeCall = (
  systemPrompt: string,
  userPrompt: string,
) => Promise<unknown>;

/** Categories `mode` asks about, minus those the declaration already carries. */
export function categoriesToAnalyse(
  mode: AnalysisMode,
  annotated: readonly string[],
): HeuristicCategory[] {
  const pool: readonly HeuristicCategory[] =
    mode === 'single' ? SINGLE_MODE_CATEGORIES : HEURISTIC_CATEGORIES;
  return pool.filter((c) => !annotated.includes(c));
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** The prompts do not ask for confidence, so it is kept only when valid. */
function readConfidence(value: unknown): number | null {
  const { confidence } = asRecord(value);
  return isConfidence(confidence) ? confidence : null;
}

/**
 * Reads the ranked alternatives of a single-mode answer, keeping only offered
 * categories other than `primary`, without duplicates, at most two.
 */
export function readAlternatives(
  value: unknown,
  offered: readonly string[],
  primary: string | null,
): TCAlternative[] {
  const raw = asRecord(value).alternatives;
  if (!Array.isArray(raw)) {
    return [];
  }
  const alternatives: TCAlternative[] = [];
  for (const entry of raw) {
    const { category, rationale } = asRecord(entry);
    if (
      typeof category === 'string' &&
      isSingleModeCategory(category) &&
      offered.includes(category) &&
      category !== primary &&
      !alternatives.some((a) => a.category === category)
    ) {
      alternatives.push({ category, rationale: asString(rationale) });
    }
  }
  return alternatives.slice(0, MAX_ALTERNATIVES);
}

/**
 * Validates a single-mode answer. Returns the candidate, or null when the model
 * found no credit. A positive answer naming a category it was not offered is
 * rejected rather than annotated under the wrong heading.
 */
export function parseSingleModeAnswer(
  value: unknown,
  offered: readonly SingleModeCategory[],
): TCResult | null {
  const answer = asRecord(value);
  if (typeof answer.is_tc_candidate !== 'boolean') {
    throw new ClaudeError(
      'Claude returned an answer without is_tc_candidate. Try again.',
      'bad-response',
    );
  }
  if (!answer.is_tc_candidate) {
    return null;
  }
  const category = answer.category;
  if (
    typeof category !== 'string' ||
    !isSingleModeCategory(category) ||
    !offered.includes(category)
  ) {
    throw new ClaudeError(
      `Claude named category "${String(category)}", which is not one of ${offered.join(', ')}. Try again.`,
      'bad-response',
    );
  }
  return {
    is_tc_candidate: true,
    category,
    benefit: asString(answer.benefit),
    conditions: asString(answer.conditions),
    signals: Array.isArray(answer.signals)
      ? answer.signals.filter((s): s is string => typeof s === 'string')
      : [],
    not_tc_reason: null,
    rationale: asString(answer.rationale),
    alternatives: readAlternatives(answer, offered, category),
    confidence: readConfidence(answer),
    status: NEW_CREDIT_STATUS,
  };
}

/**
 * Runs the detector for type `typeName` and returns the candidates to annotate,
 * in insertion order. Single mode returns at most one.
 */
export async function detectCredit(
  mode: AnalysisMode,
  categories: readonly HeuristicCategory[],
  typeName: string,
  userPrompt: string,
  call: ClaudeCall,
): Promise<TCResult[]> {
  switch (mode) {
    case 'single': {
      const offered = categories.filter(isSingleModeCategory);
      if (offered.length === 0) {
        return [];
      }
      const answer = await call(
        createSingleModePrompt(typeName, offered),
        userPrompt,
      );
      const result = parseSingleModeAnswer(answer, offered);
      return result ? [result] : [];
    }
    case 'per-category': {
      // Each result is pinned to the heuristic that produced it, whatever
      // category the model wrote.
      const results = await Promise.all(
        categories.map(async (heuristic): Promise<TCResult> => {
          const result = (await call(
            SYSTEM_PROMPT + '\n\n' + createHeuristicPrompt(heuristic),
            userPrompt,
          )) as TCResult;
          return {
            ...result,
            category: heuristic,
            confidence: readConfidence(result),
            status: NEW_CREDIT_STATUS,
          };
        }),
      );
      return results.filter((r) => r.is_tc_candidate);
    }
    default: {
      const unhandled: never = mode;
      return unhandled;
    }
  }
}
