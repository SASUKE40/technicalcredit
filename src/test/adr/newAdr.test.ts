import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { adrIdFor, nextAdrSlot, planNewAdr } from '@/adr/newAdr';
import type { AnnotationFields } from '@/comment/parseAnnotation';
import { findAdrs, listDocsMarkdown } from '@/context/findAdrs';

const FIELDS: AnnotationFields = {
  benefit: 'Callers depend on "Shape",\nnot on Circle.',
  category: 'abstraction',
  conditions: 'New shapes are added.',
  signals: ['interface-contract', 'open-closed'],
  designPatterns: [],
  adr: null,
  confidence: 4,
  status: null,
};

const INPUT = {
  fields: FIELDS,
  className: 'Shape',
  javaPath: 'src/main/java/p/Shape.java',
  line: 11,
  date: '2026-12-02',
};

describe('nextAdrSlot', () => {
  test('starts at docs/adr/0001 when there are no ADRs', () => {
    expect(nextAdrSlot([])).toEqual({ dir: 'docs/adr', number: 1, width: 4 });
    expect(nextAdrSlot(['docs/README.md'])).toEqual({
      dir: 'docs/adr',
      number: 1,
      width: 4,
    });
  });

  test('follows the folder, numbering and padding already in use', () => {
    expect(
      nextAdrSlot([
        'docs/README.md',
        'docs/decisions/001-use-java.md',
        'docs/decisions/002-use-gradle.md',
        'docs/legacy/007-old.md',
      ]),
    ).toEqual({ dir: 'docs/decisions', number: 8, width: 3 });
  });

  test('ids use the findAdrs scheme', () => {
    expect(adrIdFor(8)).toBe('ADR-0008');
  });
});

describe('planNewAdr', () => {
  const adr = planNewAdr(
    ['docs/adr/0001-record-decisions.md', 'docs/adr/0002-use-tree-sitter.md'],
    INPUT,
  );

  test('numbers and names the file after the existing ADRs', () => {
    expect(adr.id).toBe('ADR-0003');
    expect(adr.path).toBe(
      'docs/adr/0003-technical-credit-abstraction-in-shape.md',
    );
    expect(adr.title).toBe('Technical Credit: abstraction in Shape');
  });

  test('prefills tc-* frontmatter, defaulting status to anticipated', () => {
    expect(adr.content).toContain(
      [
        '---',
        'status: accepted',
        'date: 2026-12-02',
        'tc-category: abstraction',
        'tc-benefit: "Callers depend on \\"Shape\\", not on Circle."',
        'tc-conditions: "New shapes are added."',
        'tc-evidence:',
        '  - "interface-contract"',
        '  - "open-closed"',
        'tc-confidence: 4',
        'tc-status: anticipated',
        'tc-code: "src/main/java/p/Shape.java#Shape"',
        '---',
      ].join('\n'),
    );
  });

  test('links back to the declaration relative to the ADR file', () => {
    expect(adr.content).toContain(
      '[`Shape`](../../src/main/java/p/Shape.java#L12)',
    );
    expect(adr.content).toContain('adr = "ADR-0003"');
  });

  test('reads the consequences as one sentence each', () => {
    expect(adr.content).toContain(
      '- Good, because callers depend on "Shape", not on Circle.\n- Realised when new shapes are added.',
    );
  });

  test('drops a restated lead-in and keeps identifiers capitalised', () => {
    const consequences = (benefit: string, conditions: string) =>
      planNewAdr([], {
        ...INPUT,
        className: 'QuoteService',
        fields: { ...FIELDS, benefit, conditions },
      })
        .content.split('\n')
        .filter((l) => /^- (?:Good|Realised)/.test(l));

    expect(
      consequences(
        'The active pricing rule is swappable.',
        'This benefit materialises when a second rule ships.',
      ),
    ).toEqual([
      '- Good, because the active pricing rule is swappable.',
      '- Realised when a second rule ships.',
    ]);
    expect(
      consequences('QuoteService hides the API.', 'When API v2 lands.'),
    ).toEqual([
      '- Good, because QuoteService hides the API.',
      '- Realised when API v2 lands.',
    ]);
    expect(
      consequences('API calls are cached.', 'Once traffic grows.'),
    ).toEqual([
      '- Good, because API calls are cached.',
      '- Realised once traffic grows.',
    ]);
    expect(consequences('', '')).toEqual([
      '- Good, because the benefit is yet to be described.',
      '- Realised when the conditions are yet to be described.',
    ]);
  });

  test('leaves out confidence until it is assessed', () => {
    const unrated = planNewAdr([], {
      ...INPUT,
      fields: { ...FIELDS, confidence: null, signals: [] },
    });
    expect(unrated.content).not.toContain('tc-confidence');
    expect(unrated.content).not.toContain('tc-evidence');
    expect(unrated.content).toContain('**Confidence:** not assessed');
  });

  test('is found by findAdrs with the id the annotation links to', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-adr-'));
    try {
      fs.mkdirSync(path.join(root, 'docs', 'adr'), { recursive: true });
      fs.writeFileSync(
        path.join(root, 'docs', 'adr', '0001-record-decisions.md'),
        '# Record decisions\n',
      );
      const created = planNewAdr(listDocsMarkdown(root), INPUT);
      expect(created.id).toBe('ADR-0002');
      fs.writeFileSync(path.join(root, created.path), created.content);

      const found = findAdrs(root).find((a) => a.id === created.id);
      expect(found?.title).toBe(created.title);
      expect(found?.tcContext).toContain('tc-category: abstraction');
      expect(found?.tcContext).toContain(
        'tc-evidence: "interface-contract", "open-closed"',
      );
      expect(found?.tcContext).toContain('tc-status: anticipated');
      expect(listDocsMarkdown(root)).toEqual([
        'docs/adr/0001-record-decisions.md',
        created.path,
      ]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
