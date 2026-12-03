import { TcContext } from '@/context/buildContext';

/**
 * Strips directories from a path written with either separator. Folder names
 * are left out of the prompt because one flipped a verdict in testing.
 */
export function baseName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() ?? filePath;
}

export function createUserPrompt(context: TcContext) {
  return [
    `Analyse the following code construct for Technical Credit patterns.`,
    `File: ${baseName(context.fileName)}`,
    `Language: ${context.language}`,
    context.importLines.length > 0
      ? `Imports:\n${context.importLines.join('\n')}`
      : null,
    `Pre-extracted construct metrics (tree-sitter):\n${JSON.stringify(context.constructMetrics, null, 2)}`,
    `Class source:\n${context.constructMetrics.classSource}`,
  ]
    .filter(Boolean)
    .join('\n');
}
