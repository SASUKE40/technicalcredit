import { findTCAnnotations } from '@/comment/existingAnnotations';
import { formatTCComment } from '@/comment/formatComment';
import {
  annotationFields,
  linkAnnotation,
  parseTCAnnotation,
  setAnnotationElement,
  typeDeclaredAfter,
} from '@/comment/parseAnnotation';
import type { TCResult } from '@/comment/tcResult';

const RESULT: TCResult = {
  is_tc_candidate: true,
  category: 'abstraction',
  benefit:
    'Callers depend on the "Shape" interface (not Circle), so new shapes can be added without touching any of the call sites.',
  conditions: "When it's extended\twith new shapes \\ variants.\u0001",
  signals: ['interface-contract', 'polymorphic-collections', 'open-closed'],
  not_tc_reason: null,
};

function fieldsOf(text: string) {
  const parsed = parseTCAnnotation(text);
  if (!parsed) {
    throw new Error(`unparseable: ${text}`);
  }
  return annotationFields(parsed);
}

/** Written before confidence and status existed. */
const OLD = [
  '@TechnicalCredit(',
  '    benefit = "Callers depend on Shape." +',
  '        " A \\"quoted\\" word.",',
  '    category = "abstraction",',
  '    conditions = "New shapes",',
  '    signals = {"interface-contract"})',
].join('\n');

const LEGACY = [
  '@TechnicalCredit({',
  "benefit: 'It\\'s modular (really)',",
  "category: 'modularity',",
  "signals: ['a', 'b'],",
  '})',
].join('\n');

describe('parseTCAnnotation', () => {
  test('round-trips everything formatTCComment writes', () => {
    const text = formatTCComment(
      { ...RESULT, adr: 'ADR-0002', confidence: 4 },
      '  ',
    ).trimStart();
    expect(fieldsOf(text)).toEqual({
      benefit: RESULT.benefit,
      category: 'abstraction',
      conditions: RESULT.conditions,
      signals: RESULT.signals,
      designPatterns: [],
      adr: 'ADR-0002',
      confidence: 4,
      status: 'anticipated',
    });
  });

  test('still reads annotations written before confidence and status', () => {
    expect(fieldsOf(OLD)).toMatchObject({
      benefit: 'Callers depend on Shape. A "quoted" word.',
      signals: ['interface-contract'],
      adr: null,
      confidence: null,
      status: null,
    });
  });

  test('reads the legacy form', () => {
    expect(fieldsOf(LEGACY)).toMatchObject({
      benefit: "It's modular (really)",
      category: 'modularity',
      signals: ['a', 'b'],
    });
  });

  test('ignores out-of-range confidence and unknown status', () => {
    expect(
      fieldsOf(
        '@TechnicalCredit(benefit = "b", category = "c", confidence = 0, status = "maybe")',
      ),
    ).toMatchObject({ confidence: null, status: null });
  });

  test('skips comments and reads designPatterns', () => {
    expect(
      fieldsOf(
        '@TechnicalCredit(\n  // why\n  benefit = "b", /* x */ category = "c",\n  designPatterns = {"Strategy"})',
      ),
    ).toMatchObject({ benefit: 'b', designPatterns: ['Strategy'] });
  });

  test('rejects text that is not a named-element annotation', () => {
    expect(parseTCAnnotation('@TechnicalCredit("just a value")')).toBeNull();
    expect(parseTCAnnotation('@Other(benefit = "b")')).toBeNull();
  });
});

describe('setAnnotationElement', () => {
  test('appends an element in the annotation layout and keeps it scannable', () => {
    const linked = setAnnotationElement(OLD, 'adr', 'ADR-0003');
    expect(linked).toBe(
      OLD.replace(
        'signals = {"interface-contract"})',
        'signals = {"interface-contract"},\n    adr = "ADR-0003")',
      ),
    );
    const source = `${linked}\nclass Shape {}`;
    expect(findTCAnnotations(source)).toHaveLength(1);
    expect(fieldsOf(linked ?? '').adr).toBe('ADR-0003');
  });

  test('replaces an existing value, including a number', () => {
    const text = formatTCComment({ ...RESULT, confidence: 2 }, '').trimStart();
    const updated = setAnnotationElement(text, 'confidence', 5);
    expect(fieldsOf(updated ?? '').confidence).toBe(5);
    const restatused = setAnnotationElement(text, 'status', 'realised');
    expect(fieldsOf(restatused ?? '').status).toBe('realised');
  });

  test('escapes the value for Java', () => {
    const updated = setAnnotationElement(OLD, 'adr', 'a "b"');
    expect(updated).toContain('adr = "a \\"b\\"")');
  });

  test('writes the legacy syntax into a legacy annotation', () => {
    const updated = setAnnotationElement(LEGACY, 'adr', "ADR-0001's");
    expect(updated).toContain("signals: ['a', 'b'],\nadr: 'ADR-0001\\'s',\n})");
    expect(fieldsOf(updated ?? '').adr).toBe("ADR-0001's");
  });

  test('appends inline to a single-line annotation', () => {
    expect(
      setAnnotationElement(
        '@TechnicalCredit(benefit = "b", category = "c")',
        'adr',
        'ADR-0001',
      ),
    ).toBe('@TechnicalCredit(benefit = "b", category = "c", adr = "ADR-0001")');
  });
});

describe('typeDeclaredAfter', () => {
  test('skips other annotations, comments and modifiers', () => {
    const source = [
      'package p;',
      '',
      OLD,
      '/** Docs (with parens). */',
      '@SuppressWarnings({"a", ")"})',
      'public final class Shape implements Comparable<Shape> {',
      '}',
    ].join('\n');
    const end = findTCAnnotations(source)[0].end;
    expect(typeDeclaredAfter(source, end)).toEqual({ name: 'Shape', line: 10 });
  });

  test('finds records, enums and interfaces', () => {
    expect(typeDeclaredAfter(' record Point(int x) {}', 0)?.name).toBe('Point');
    expect(typeDeclaredAfter('\nsealed interface S {}', 0)).toEqual({
      name: 'S',
      line: 1,
    });
  });

  test('returns null for a method or field', () => {
    expect(typeDeclaredAfter('\n  public void run() {}', 0)).toBeNull();
    expect(typeDeclaredAfter('\n  private int count;', 0)).toBeNull();
  });
});

describe('linkAnnotation', () => {
  const source = ['package p;', '', OLD, 'public class Shape {', '}'].join(
    '\n',
  );
  const span = findTCAnnotations(source)[0];

  test('reports the declaration below the adr and confidence lines it adds', () => {
    expect(typeDeclaredAfter(source, span.end)?.line).toBe(8);
    const linked = linkAnnotation(source, span.start, span.end, 'ADR-0003', 4);
    expect(linked?.text).toContain(
      'signals = {"interface-contract"},\n    adr = "ADR-0003",\n    confidence = 4)',
    );
    expect(linked?.declared).toEqual({ name: 'Shape', line: 10 });
    const edited =
      source.slice(0, span.start) + linked?.text + source.slice(span.end);
    expect(edited.split('\n')[10]).toBe('public class Shape {');
  });

  test('leaves confidence alone when none is given', () => {
    const linked = linkAnnotation(
      source,
      span.start,
      span.end,
      'ADR-0003',
      null,
    );
    expect(linked?.text).not.toContain('confidence');
    expect(linked?.declared?.line).toBe(9);
  });
});
