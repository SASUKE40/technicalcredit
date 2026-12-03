import * as path from 'path';

import { buildContextFromSource } from '@/context/buildContext';
import { setExtensionPath } from '@/context/javaParser';
import { baseName, createUserPrompt } from '@/prompts/userPrompts';

/** Requires `node esbuild.js` first so the parser wasm files are in dist/. */
setExtensionPath(path.join(__dirname, '../../'));

describe('baseName', () => {
  test.each([
    ['/home/dev/legacy-hacks/src/app/Quote.java', 'Quote.java'],
    ['C:\\work\\credit-examples\\Quote.java', 'Quote.java'],
    ['Quote.java', 'Quote.java'],
  ])('%s → %s', (input, expected) => {
    expect(baseName(input)).toBe(expected);
  });
});

describe('createUserPrompt', () => {
  test('sends the file name only, never the folders above it', async () => {
    const context = await buildContextFromSource(
      'package app;\n\npublic class Quote {\n  int total() { return 1; }\n}\n',
      2,
      13,
      'java',
      '/home/dev/good-design-examples/src/app/Quote.java',
    );
    expect(context).not.toBeNull();
    const prompt = context ? createUserPrompt(context) : '';
    expect(prompt).toContain('File: Quote.java\n');
    expect(prompt).not.toContain('good-design-examples');
  });
});
