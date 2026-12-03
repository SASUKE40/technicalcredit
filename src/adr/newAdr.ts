import * as path from 'path';

import type { AnnotationFields } from '@/comment/parseAnnotation';
import { MAX_CONFIDENCE, NEW_CREDIT_STATUS } from '@/comment/tcResult';

/** Where new ADRs go when the workspace has none to follow. */
export const DEFAULT_ADR_DIR = 'docs/adr';

const DEFAULT_NUMBER_WIDTH = 4;

/** What an ADR is created from: an annotation and the type it sits on. */
export interface NewAdrInput {
  fields: AnnotationFields;
  className: string;
  /** Workspace-relative POSIX path of the Java file. */
  javaPath: string;
  /** Zero-based line of the type declaration. */
  line: number;
  /** `YYYY-MM-DD`. */
  date: string;
}

/** A rendered ADR and where to write it. */
export interface NewAdr {
  /** The id `findAdrs` gives the file, e.g. `ADR-0003`. */
  id: string;
  /** Workspace-relative POSIX path. */
  path: string;
  title: string;
  content: string;
}

/** Same id scheme as `findAdrs`: leading file digits, padded to four. */
export function adrIdFor(number: number): string {
  return `ADR-${String(number).padStart(4, '0')}`;
}

/**
 * Picks the folder and number for the next ADR from the markdown files under
 * `docs/`: the folder holding most numbered ADRs, the next number after the
 * highest anywhere (ids are workspace-wide), and their zero-padding.
 */
export function nextAdrSlot(existing: readonly string[]): {
  dir: string;
  number: number;
  width: number;
} {
  const numbered = existing.flatMap((file) => {
    const digits = path.posix.basename(file).match(/^(\d+)/)?.[1];
    return digits ? [{ dir: path.posix.dirname(file), digits }] : [];
  });
  if (numbered.length === 0) {
    return { dir: DEFAULT_ADR_DIR, number: 1, width: DEFAULT_NUMBER_WIDTH };
  }
  const counts = new Map<string, number>();
  for (const { dir } of numbered) {
    counts.set(dir, (counts.get(dir) ?? 0) + 1);
  }
  const [dir] = [...counts.entries()].sort(
    ([a, x], [b, y]) => y - x || a.localeCompare(b),
  )[0];
  return {
    dir,
    number: Math.max(...numbered.map((n) => Number(n.digits))) + 1,
    width: Math.max(...numbered.map((n) => n.digits.length)),
  };
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** One line, so the value fits the scalar frontmatter `findAdrs` reads. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Lowercases a sentence-initial word so the text reads on after a lead-in.
 * Acronyms and identifiers such as `API` or `QuoteService` stay as written,
 * as does `className`, which names the type.
 */
function continueSentence(text: string, className: string): string {
  const first = /^[A-Z][a-z]*\b/.exec(text)?.[0];
  return first && first !== 'I' && first !== className
    ? text[0].toLowerCase() + text.slice(1)
    : text;
}

// The model often restates the lead-in the template already writes.
const CONDITIONS_LEAD_IN =
  /^(?:(?:this|the)\s+(?:benefit|credit)\s+(?:materiali[sz]es|is\s+reali[sz]ed|pays\s+off|applies)\s+)?(?:(?:only\s+)?reali[sz]ed\s+)?when\s+/i;
const CONDITIONAL_START = /^(?:if|once|whenever|after|as\s+soon\s+as)\b/i;

function benefitConsequence(benefit: string, className: string): string {
  const text = oneLine(benefit);
  return text
    ? `Good, because ${continueSentence(text, className)}`
    : 'Good, because the benefit is yet to be described.';
}

function conditionsConsequence(conditions: string, className: string): string {
  const text = oneLine(conditions).replace(CONDITIONS_LEAD_IN, '');
  if (!text) {
    return 'Realised when the conditions are yet to be described.';
  }
  const rest = continueSentence(text, className);
  return CONDITIONAL_START.test(rest)
    ? `Realised ${rest}`
    : `Realised when ${rest}`;
}

/** A double-quoted YAML scalar; JSON string syntax is valid YAML. */
function yamlString(text: string): string {
  return JSON.stringify(oneLine(text));
}

/**
 * Renders a MADR-style ADR whose `tc-*` frontmatter is prefilled from the
 * annotation. `findAdrs` reads the frontmatter back for matching, and the
 * body links to the annotated type.
 */
export function planNewAdr(
  existing: readonly string[],
  input: NewAdrInput,
): NewAdr {
  const { fields, className, javaPath, line, date } = input;
  const slot = nextAdrSlot(existing);
  const id = adrIdFor(slot.number);
  const category = fields.category || 'uncategorised';
  const title = `Technical Credit: ${category} in ${className}`;
  const fileName = `${String(slot.number).padStart(slot.width, '0')}-${slugify(title)}.md`;
  const adrPath = path.posix.join(slot.dir, fileName);
  const codeLink = `${path.posix.relative(slot.dir, javaPath)}#L${line + 1}`;
  const status = fields.status ?? NEW_CREDIT_STATUS;
  const evidence = fields.signals.map(oneLine).filter(Boolean);

  const frontmatter = [
    '---',
    'status: accepted',
    `date: ${date}`,
    `tc-category: ${category}`,
    `tc-benefit: ${yamlString(fields.benefit)}`,
    `tc-conditions: ${yamlString(fields.conditions)}`,
    // Code evidence, not TC-ADR's realisation signals, so a separate key.
    ...(evidence.length > 0
      ? ['tc-evidence:', ...evidence.map((e) => `  - ${yamlString(e)}`)]
      : []),
    ...(fields.confidence !== null
      ? [`tc-confidence: ${fields.confidence}`]
      : []),
    `tc-status: ${status}`,
    `tc-code: ${yamlString(`${javaPath}#${className}`)}`,
    '---',
  ];

  const body = [
    `# ${title}`,
    '',
    '## Context and Problem Statement',
    '',
    `\`${className}\` carries a \`@TechnicalCredit\` annotation in the ${category} category. This record keeps the design decision behind it, and the conditions under which the credit pays off, next to the rest of the architecture decisions.`,
    '',
    '## Decision Outcome',
    '',
    `Keep the design of [\`${className}\`](${codeLink}).`,
    '',
    '### Consequences',
    '',
    `- ${benefitConsequence(fields.benefit, className)}`,
    `- ${conditionsConsequence(fields.conditions, className)}`,
    '',
    '## Technical Credit',
    '',
    `- **Category:** ${category}`,
    `- **Benefit:** ${oneLine(fields.benefit) || '—'}`,
    `- **Conditions:** ${oneLine(fields.conditions) || '—'}`,
    `- **Evidence:** ${evidence.length > 0 ? evidence.map((e) => `\`${e}\``).join(', ') : '—'}`,
    `- **Confidence:** ${fields.confidence !== null ? `${fields.confidence} / ${MAX_CONFIDENCE}` : 'not assessed'}`,
    `- **Status:** ${status}`,
    '',
    '## More Information',
    '',
    `Created from the annotation on [\`${className}\`](${codeLink}), which links back with \`adr = "${id}"\`. Update \`tc-status\` here and \`status\` in the annotation once the credit is realised or fails.`,
    '',
  ];

  return {
    id,
    path: adrPath,
    title,
    content: [...frontmatter, '', ...body].join('\n'),
  };
}
