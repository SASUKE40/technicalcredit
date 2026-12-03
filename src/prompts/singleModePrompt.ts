import {
  getHeuristicCriteria,
  type HeuristicCategory,
} from '@/prompts/heuristics';

/**
 * Categories single mode chooses between. Automation and compliance-readiness
 * are left out: a single class cannot show either, so the study does not score
 * them. Their per-category prompts stay available.
 */
export const SINGLE_MODE_CATEGORIES = [
  'abstraction',
  'modularity',
  'api-stability',
  'configurability',
  'observability',
  'reusability',
] as const satisfies readonly HeuristicCategory[];

export type SingleModeCategory = (typeof SINGLE_MODE_CATEGORIES)[number];

/** Most alternatives a single-mode answer may list besides its main category. */
export const MAX_ALTERNATIVES = 2;

export function isSingleModeCategory(
  value: string,
): value is SingleModeCategory {
  return (SINGLE_MODE_CATEGORIES as readonly string[]).includes(value);
}

const INTRO = `You are a software architecture expert analysing one Java type for Technical Credit (TC): a strategic design decision that creates long-term value for system evolution. TC is the positive counterpart to Technical Debt. You return structured JSON only, no prose.`;

const PAYOFF_TEST = `## The payoff test

Structure alone is not credit. Answer yes only if the code lets you answer both questions:

1. Which change does this design make cheaper? Name a specific, plausible change, such as "adding a new report format" or "moving to another database".
2. Is the mechanism used? Point to the place in this code where the design's flexibility is actually taken up. A design that would permit the change, but whose flexibility nothing in the code takes up, does not pass.

"Structure present, credit unrealised" is a no. If the type has the shape of a pattern but nothing in the code uses the mechanism to make a change cheaper, return is_tc_candidate false and say so in not_tc_reason.`;

/** FNV-1a with a murmur3 finaliser, so seeds that differ by one character still scatter. */
function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Orders `categories` by a hash of `seed`, giving each type its own fixed
 * order. A fixed global order could favour the category listed first; a random
 * order per call would add flips between repeats. Seeding by type name also
 * gives both twins of a study pair the same order, so order cannot explain a
 * difference between them.
 */
export function orderCategories(
  categories: readonly SingleModeCategory[],
  seed: string,
): SingleModeCategory[] {
  const key = (c: SingleModeCategory) => hash32(`${seed}\u0000${c}`);
  return [...categories].sort((a, b) => key(a) - key(b) || a.localeCompare(b));
}

function categorySection(categories: readonly SingleModeCategory[]): string {
  const blocks = categories.map((category) => {
    const label = category.toUpperCase().replace(/-/g, ' ');
    return `### ${label} (\`${category}\`)\n\n${getHeuristicCriteria(category)}`;
  });
  return [
    `## Categories`,
    `Pick at most one category: the one whose payoff is strongest. The categories are listed in an arbitrary order that carries no priority. The criteria below say where to look for evidence of each category. Some end with their own decision rule; treat that rule as deciding whether the category's evidence is present, then apply the payoff test before answering yes.`,
    ...blocks,
  ].join('\n\n');
}

function responseFormat(categories: readonly SingleModeCategory[]): string {
  const allowed = categories.map((c) => `"${c}"`).join('|');
  return `## Response Format

Return JSON with this exact structure:
{
  "is_tc_candidate": boolean,
  "category": ${allowed} (null if not TC),
  "benefit": "one sentence describing the long-term value",
  "conditions": "when this benefit will materialise",
  "signals": ["tag1", "tag2"],
  "rationale": "the change this design makes cheaper, and where the code uses the mechanism",
  "not_tc_reason": "if not TC, why not (null if is_tc_candidate)",
  "alternatives": [{ "category": ${allowed}, "rationale": "why this category also passes the payoff test" }]
}

alternatives lists other categories that also pass the payoff test, strongest first, at most ${MAX_ALTERNATIVES}, never repeating category. Use [] when there are none or when is_tc_candidate is false.`;
}

/**
 * System prompt for single mode: one call that weighs every listed category and
 * returns at most one verdict. The per-category criteria are reused verbatim
 * through `getHeuristicCriteria`, because those files are tuned by OPRO.
 * `typeName` (the analysed type) seeds the category order; see `orderCategories`.
 */
export function createSingleModePrompt(
  typeName: string,
  categories: readonly SingleModeCategory[] = SINGLE_MODE_CATEGORIES,
): string {
  const ordered = orderCategories(categories, typeName);
  return [
    INTRO,
    PAYOFF_TEST,
    categorySection(ordered),
    responseFormat(ordered),
  ].join('\n\n');
}
