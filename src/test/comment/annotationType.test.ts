import {
  javaPackageOf,
  renderAnnotationTypeSource,
  requiredImport,
  upgradeAnnotationTypeSource,
} from '@/comment/annotationType';

describe('javaPackageOf', () => {
  test('reads the package declaration', () => {
    expect(javaPackageOf('/* x */\npackage com.acme.shop;\nclass A {}')).toBe(
      'com.acme.shop',
    );
  });

  test('returns null for the default package', () => {
    expect(javaPackageOf('class A {}')).toBeNull();
  });
});

describe('renderAnnotationTypeSource', () => {
  test('declares the annotation type in the given package', () => {
    const source = renderAnnotationTypeSource('com.acme');
    expect(source.startsWith('package com.acme;\n')).toBe(true);
    expect(source).toContain('public @interface TechnicalCredit {');
    expect(source).toContain('String[] designPatterns() default {};');
    expect(source).toContain('@Repeatable(TechnicalCredit.List.class)');
  });

  test('omits the package line for the default package', () => {
    expect(renderAnnotationTypeSource(null)).not.toContain('package');
  });

  test('declares confidence and status with defaults', () => {
    const source = renderAnnotationTypeSource(null);
    expect(source).toContain('int confidence() default 0;');
    expect(source).toContain('String status() default "anticipated";');
  });
});

describe('upgradeAnnotationTypeSource', () => {
  const current = renderAnnotationTypeSource('com.acme');
  // What versions before confidence and status generated.
  const older = current
    .replace(/ {2}\/\*\* 1 \(low\)[^\n]*\n {2}int confidence[^\n]*\n\n/, '')
    .replace(/ {2}\/\*\* anticipated,[^\n]*\n {2}String status[^\n]*\n\n/, '');

  test('adds the missing elements to a type an older version generated', () => {
    expect(older).not.toContain('confidence');
    const upgraded = upgradeAnnotationTypeSource(older);
    expect(upgraded).toContain('  int confidence() default 0;');
    expect(upgraded).toContain('  String status() default "anticipated";');
    expect(upgraded).toContain('String adr() default "";');
    expect(upgradeAnnotationTypeSource(upgraded ?? '')).toBeNull();
  });

  test('leaves a current or hand-written type alone', () => {
    expect(upgradeAnnotationTypeSource(current)).toBeNull();
    expect(
      upgradeAnnotationTypeSource(
        'public @interface TechnicalCredit {\n  String benefit();\n}\n',
      ),
    ).toBeNull();
  });
});

describe('requiredImport', () => {
  const FILE = [
    'package com.acme.shop;',
    '',
    'import java.util.List;',
    '',
    'class A {}',
  ].join('\n');

  test('needs no import in the same package', () => {
    expect(requiredImport(FILE, 'com.acme.shop')).toBeNull();
  });

  test('adds an import after the last import', () => {
    expect(requiredImport(FILE, 'com.acme.tc')).toEqual({
      line: 3,
      text: 'import com.acme.tc.TechnicalCredit;\n',
    });
  });

  test('skips an existing explicit or wildcard import', () => {
    expect(
      requiredImport(
        `${FILE}\nimport com.acme.tc.TechnicalCredit;`,
        'com.acme.tc',
      ),
    ).toBeNull();
    expect(
      requiredImport(`${FILE}\nimport com.acme.tc.*;`, 'com.acme.tc'),
    ).toBeNull();
  });

  test('adds an import after the package line when there are no imports', () => {
    expect(
      requiredImport('package com.acme.shop;\n\nclass A {}', 'com.acme.tc'),
    ).toEqual({ line: 1, text: '\nimport com.acme.tc.TechnicalCredit;\n' });
  });
});
