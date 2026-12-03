import type { AnalysisMode } from '@/detectCredit';
import type { HeuristicCategory } from '@/prompts/heuristics';

export type LabelValue = 'yes' | 'no' | 'unsure';

/**
 * Human label for one study item. Labels are multi-label: every detector
 * category gets its own verdict, because one construct can legitimately carry
 * several kinds of Technical Credit at once.
 */
export interface ItemLabel {
  id: string;
  pair: string;
  variant: 'credit' | 'no-credit';
  /** Java file inside the item folder. */
  file: string;
  /** Name of the class or interface the cursor is placed on. */
  anchor: string;
  /** Item-level verdict: does the anchor carry any Technical Credit? */
  tc: boolean;
  /** Category the credit twin was written to exhibit; null for no-credit twins. */
  primaryCategory: HeuristicCategory | null;
  categories: Record<HeuristicCategory, LabelValue>;
  /**
   * GoF patterns the anchor structurally plays a central role in, regardless
   * of whether they pay off. Kept so the dataset can score a pattern-based
   * detector (upstream TC-35) without relabelling.
   */
  designPatterns: string[];
  rationale: string;
  labeller: string;
}

/**
 * One detector call on a single item in a single repeat: one heuristic in
 * per-category mode, or the one call of the analysis in single mode.
 */
export interface CallRecord {
  itemId: string;
  repeat: number;
  /** null in single mode, where one call weighs every in-scope category. */
  heuristic: HeuristicCategory | null;
  fired: boolean | null;
  /** Category string the model wrote in its answer: drift in per-category mode, the verdict in single mode. */
  reportedCategory: string | null;
  /** Single mode only: valid ranked alternatives, at most two. */
  alternatives?: string[];
  /** Single mode only: the order the categories were listed in the prompt. */
  categoryOrder?: string[];
  error: string | null;
  latencyMs: number;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
}

/** One full analysis: all heuristics for one item in one repeat. */
export interface AnalysisRecord {
  itemId: string;
  repeat: number;
  /** Wall-clock time for all parallel heuristic calls of the analysis. */
  latencyMs: number;
}

export interface Price {
  inputPerMTok: number;
  outputPerMTok: number;
}

export interface RunConfig {
  runId: string;
  startedAt: string;
  repeats: number;
  concurrency: number;
  /** Model and temperature resolved from TC_MODEL / TC_TEMPERATURE or defaults. */
  model: string;
  /** null means the parameter was omitted from requests. */
  temperature: number | null;
  /** Missing in runs made before single mode existed, which are per-category. */
  mode?: AnalysisMode;
  /** Categories the run asked about: all eight per-category, the six in-scope in single mode. */
  heuristics: HeuristicCategory[];
  itemIds: string[];
  gitCommit: string | null;
  /** Set on a pooled result: the run ids it was pooled from. */
  pooledFrom?: string[];
}
