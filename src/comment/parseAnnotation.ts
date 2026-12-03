import { TC_ANNOTATION_NAME } from './annotationType';
import { escapeJavaString } from './formatComment';
import { isConfidence, isTCStatus, type TCStatus } from './tcResult';

type ElementValue = string | number | string[];

interface Token {
  kind: 'ident' | 'string' | 'number' | 'punct';
  /** Unescaped value for strings, the source text otherwise. */
  value: string;
  start: number;
  end: number;
}

interface ParsedElement {
  value: ElementValue;
  nameStart: number;
  /** Offsets `[valueStart, valueEnd)` of the value's source text. */
  valueStart: number;
  valueEnd: number;
}

/** One `@TechnicalCredit(...)` occurrence, with offsets into its own text. */
export interface ParsedAnnotation {
  elements: Map<string, ParsedElement>;
  /** The pre-Java `@TechnicalCredit({ key: 'value' })` form. */
  legacy: boolean;
}

/** The values the extension reads from an annotation. Missing elements are empty. */
export interface AnnotationFields {
  benefit: string;
  category: string;
  conditions: string;
  signals: string[];
  designPatterns: string[];
  adr: string | null;
  confidence: number | null;
  status: TCStatus | null;
}

const ESCAPES: Record<string, string> = {
  b: '\b',
  t: '\t',
  n: '\n',
  f: '\f',
  r: '\r',
  s: ' ',
};

/** Reverses Java (and the legacy form's JavaScript) string escapes. */
function unescapeString(body: string): string {
  return body.replace(
    /\\(u+[0-9a-fA-F]{4}|[0-3][0-7]{2}|[0-7]{1,2}|[\s\S])/g,
    (_, esc: string) => {
      if (esc.startsWith('u')) {
        return String.fromCharCode(parseInt(esc.slice(-4), 16));
      }
      if (/^[0-7]/.test(esc)) {
        return String.fromCharCode(parseInt(esc, 8));
      }
      return ESCAPES[esc] ?? esc;
    },
  );
}

/** Tokenises an annotation's argument list, skipping whitespace and comments. */
function tokenize(text: string, from: number): Token[] | null {
  const tokens: Token[] = [];
  let i = from;
  while (i < text.length) {
    const rest = text.slice(i);
    const skip = /^(\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)/.exec(rest);
    if (skip) {
      i += skip[0].length;
      continue;
    }
    const literal = /^("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/.exec(rest);
    const number = /^-?\d+/.exec(rest);
    const ident = /^[A-Za-z_$][\w$.]*/.exec(rest);
    if (literal) {
      const raw = literal[0];
      tokens.push({
        kind: 'string',
        value: unescapeString(raw.slice(1, -1)),
        start: i,
        end: i + raw.length,
      });
      i += raw.length;
    } else if (number || ident) {
      const raw = (number ?? ident)?.[0] ?? '';
      tokens.push({
        kind: number ? 'number' : 'ident',
        value: raw,
        start: i,
        end: i + raw.length,
      });
      i += raw.length;
    } else if ('=:,+{}[]()'.includes(text[i])) {
      tokens.push({ kind: 'punct', value: text[i], start: i, end: i + 1 });
      i++;
    } else {
      return null;
    }
  }
  return tokens;
}

/**
 * Parses one annotation's text, as returned by `findTCAnnotations`, in both
 * the current Java syntax and the legacy form. Returns `null` for anything
 * else, such as a single unnamed value.
 */
export function parseTCAnnotation(text: string): ParsedAnnotation | null {
  const opening = new RegExp(`^@${TC_ANNOTATION_NAME}\\s*\\(`).exec(text);
  if (!opening) {
    return null;
  }
  const tokens = tokenize(text, opening[0].length);
  if (!tokens) {
    return null;
  }
  let pos = 0;
  const peek = (offset = 0): Token | undefined => tokens[pos + offset];
  const isPunct = (t: Token | undefined, ...values: string[]) =>
    t?.kind === 'punct' && values.includes(t.value);

  const legacy =
    isPunct(peek(), '{') && peek(1)?.kind === 'ident' && isPunct(peek(2), ':');
  if (legacy) {
    pos++;
  }
  const closer = legacy ? '}' : ')';

  /** A string with optional `+` concatenation, a number, or a constant name. */
  const scalar = (): string | number | null => {
    const first = peek();
    if (first?.kind === 'number') {
      pos++;
      return Number(first.value);
    }
    if (first?.kind === 'ident') {
      pos++;
      return first.value;
    }
    if (first?.kind !== 'string') {
      return null;
    }
    let value = first.value;
    pos++;
    while (isPunct(peek(), '+') && peek(1)?.kind === 'string') {
      value += peek(1)?.value ?? '';
      pos += 2;
    }
    return value;
  };

  const elements = new Map<string, ParsedElement>();
  while (!isPunct(peek(), closer)) {
    const name = peek();
    if (name?.kind !== 'ident' || !isPunct(peek(1), '=', ':')) {
      return null;
    }
    pos += 2;
    const valueStart = peek()?.start;
    let value: ElementValue;
    if (isPunct(peek(), '{', '[')) {
      const end = peek()?.value === '{' ? '}' : ']';
      pos++;
      const items: string[] = [];
      while (!isPunct(peek(), end)) {
        const item = scalar();
        if (item === null) {
          return null;
        }
        items.push(String(item));
        if (isPunct(peek(), ',')) {
          pos++;
        }
      }
      pos++;
      value = items;
    } else {
      const item = scalar();
      if (item === null) {
        return null;
      }
      value = item;
    }
    const valueEnd = tokens[pos - 1]?.end;
    if (valueStart === undefined || valueEnd === undefined) {
      return null;
    }
    elements.set(name.value, {
      value,
      nameStart: name.start,
      valueStart,
      valueEnd,
    });
    if (isPunct(peek(), ',')) {
      pos++;
    } else if (!isPunct(peek(), closer)) {
      return null;
    }
  }
  return { elements, legacy };
}

function stringOf(parsed: ParsedAnnotation, name: string): string {
  const value = parsed.elements.get(name)?.value;
  return typeof value === 'string' ? value : '';
}

function listOf(parsed: ParsedAnnotation, name: string): string[] {
  const value = parsed.elements.get(name)?.value;
  if (Array.isArray(value)) {
    return value;
  }
  return typeof value === 'string' && value ? [value] : [];
}

/**
 * Reads the extension's fields. Annotations written before `confidence` and
 * `status` existed parse with both `null`.
 */
export function annotationFields(parsed: ParsedAnnotation): AnnotationFields {
  const confidence = parsed.elements.get('confidence')?.value;
  const status = parsed.elements.get('status')?.value;
  return {
    benefit: stringOf(parsed, 'benefit'),
    category: stringOf(parsed, 'category'),
    conditions: stringOf(parsed, 'conditions'),
    signals: listOf(parsed, 'signals'),
    designPatterns: listOf(parsed, 'designPatterns'),
    adr: stringOf(parsed, 'adr') || null,
    confidence: isConfidence(confidence) ? confidence : null,
    status: isTCStatus(status) ? status : null,
  };
}

/**
 * Returns `text` (one annotation) with element `name` set to `value`,
 * replacing an existing value or appending the element after the last one in
 * the annotation's own layout. Returns `null` when `text` cannot be parsed or
 * has no elements to follow.
 */
export function setAnnotationElement(
  text: string,
  name: string,
  value: string | number,
): string | null {
  const parsed = parseTCAnnotation(text);
  if (!parsed) {
    return null;
  }
  const literal =
    typeof value === 'number'
      ? String(value)
      : parsed.legacy
        ? `'${value.replace(/[\\']/g, (ch) => `\\${ch}`)}'`
        : `"${escapeJavaString(value)}"`;

  const existing = parsed.elements.get(name);
  if (existing) {
    return (
      text.slice(0, existing.valueStart) +
      literal +
      text.slice(existing.valueEnd)
    );
  }

  const last = [...parsed.elements.values()].reduce<ParsedElement | null>(
    (latest, e) =>
      latest === null || e.valueEnd > latest.valueEnd ? e : latest,
    null,
  );
  if (!last) {
    return null;
  }
  const lineStart = text.lastIndexOf('\n', last.nameStart) + 1;
  const indent = text.slice(lineStart, last.nameStart);
  const separator =
    /^[ \t]*$/.test(indent) && lineStart > 0 ? `,\n${indent}` : ', ';
  const element = `${name}${parsed.legacy ? ':' : ' ='} ${literal}`;
  return (
    text.slice(0, last.valueEnd) +
    separator +
    element +
    text.slice(last.valueEnd)
  );
}

/** A type declared in a Java source file. */
export interface DeclaredType {
  name: string;
  /** Zero-based line of the declaration keyword. */
  line: number;
}

const LEADING_MODIFIER = new RegExp(
  [
    String.raw`\s+`,
    String.raw`\/\/[^\n]*`,
    String.raw`\/\*[\s\S]*?\*\/`,
    // An annotation, with arguments whose strings may hold parentheses.
    String.raw`@[\w$.]+(?:\s*\((?:[^()"']|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')*\))?`,
    String.raw`(?:public|protected|private|static|final|abstract|sealed|non-sealed|strictfp)\b`,
  ].join('|'),
  'y',
);

/**
 * Returns the type declared right after `offset`, skipping annotations,
 * comments and modifiers, or `null` when a method, field or anything else
 * comes next.
 */
export function typeDeclaredAfter(
  source: string,
  offset: number,
): DeclaredType | null {
  let i = offset;
  for (;;) {
    LEADING_MODIFIER.lastIndex = i;
    const match = LEADING_MODIFIER.exec(source);
    if (!match || match[0].length === 0) {
      break;
    }
    i += match[0].length;
  }
  const declaration =
    /^(?:class|interface|enum|record|@interface)\s+([A-Za-z_$][\w$]*)/.exec(
      source.slice(i),
    );
  if (!declaration) {
    return null;
  }
  return {
    name: declaration[1],
    line: source.slice(0, i).split('\n').length - 1,
  };
}

/** An annotation linked to its ADR, and the type it sits on once linked. */
export interface LinkedAnnotation {
  text: string;
  declared: DeclaredType | null;
}

/**
 * Sets `adr` (and `confidence`, when given) on the annotation spanning
 * `start`–`end` of `source`. Appending elements can push the declaration down,
 * so `declared` is read from the source as it will be after the edit.
 */
export function linkAnnotation(
  source: string,
  start: number,
  end: number,
  adrId: string,
  confidence: number | null,
): LinkedAnnotation | null {
  let text = setAnnotationElement(source.slice(start, end), 'adr', adrId);
  if (text !== null && confidence !== null) {
    text = setAnnotationElement(text, 'confidence', confidence);
  }
  if (text === null) {
    return null;
  }
  const edited = source.slice(0, start) + text + source.slice(end);
  return { text, declared: typeDeclaredAfter(edited, start + text.length) };
}
