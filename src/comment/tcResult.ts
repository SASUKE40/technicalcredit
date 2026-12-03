/**
 * The structured Technical Credit analysis that drives the CodeLens preview.
 * This is the stable interface between the model's output and the comment rendering,
 * extracted here for better testability and to decouple from the formatting logic.
 */

/** The eight Technical Credit categories the model may assign. */
export type TCCategory =
  | 'abstraction'
  | 'modularity'
  | 'api-stability'
  | 'automation'
  | 'compliance-readiness'
  | 'configurability'
  | 'observability'
  | 'reusability';

/** Realisation status of a credit item, using the TC-ADR vocabulary. */
export const TC_STATUSES = [
  'anticipated',
  'realised',
  'partial',
  'not-yet-assessable',
  'failed',
] as const;

export type TCStatus = (typeof TC_STATUSES)[number];

/**
 * Credit only exists once it is used, so a detector (or a developer accepting
 * its suggestion) can only claim it is anticipated.
 */
export const NEW_CREDIT_STATUS: TCStatus = 'anticipated';

export function isTCStatus(value: unknown): value is TCStatus {
  return (
    typeof value === 'string' &&
    (TC_STATUSES as readonly string[]).includes(value)
  );
}

/** Confidence runs from 1 (low) to 5 (high), as in TC-ADR. */
export const MIN_CONFIDENCE = 1;
export const MAX_CONFIDENCE = 5;

export function isConfidence(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_CONFIDENCE &&
    value <= MAX_CONFIDENCE
  );
}

/** A runner-up category from a single-mode answer: shown to the user, never inserted. */
export interface TCAlternative {
  category: TCCategory;
  rationale: string;
}

/** The structured Technical Credit analysis returned by the model. */
export interface TCResult {
  is_tc_candidate: boolean;
  category: TCCategory;
  benefit: string;
  conditions: string;
  signals: string[];
  not_tc_reason: string | null;
  rationale?: string;
  /** Single mode only: ranked, at most two. */
  alternatives?: TCAlternative[];
  adr?: string | null;
  /** 1–5. Absent until someone assesses it; the prompts do not ask for it. */
  confidence?: number | null;
  /** Rendered as {@link NEW_CREDIT_STATUS} when absent. */
  status?: TCStatus;
}
