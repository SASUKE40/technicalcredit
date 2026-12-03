import * as path from 'path';
import * as vscode from 'vscode';

import { adrIdFor, nextAdrSlot, planNewAdr } from '@/adr/newAdr';
import { ensureAnnotationType } from '@/comment/ensureAnnotationType';
import { findTCAnnotations } from '@/comment/existingAnnotations';
import {
  annotationFields,
  linkAnnotation,
  parseTCAnnotation,
  typeDeclaredAfter,
} from '@/comment/parseAnnotation';
import { PendingAnnotation } from '@/comment/pendingAnnotation';
import { MAX_CONFIDENCE, MIN_CONFIDENCE } from '@/comment/tcResult';
import { listDocsMarkdown } from '@/context/findAdrs';

export const CREATE_ADR_COMMAND = 'technicalcredit.createAdrFromAnnotation';

const TITLE = 'Create ADR from annotation';

interface Span {
  start: number;
  end: number;
}

/** Offers "Create ADR" above every accepted annotation that links no ADR yet. */
export class AdrCodeLensProvider implements vscode.CodeLensProvider {
  readonly onDidChangeCodeLenses: vscode.Event<void>;

  constructor(private readonly pending: PendingAnnotation) {
    // Accepting a preview is what makes its lens appear.
    this.onDidChangeCodeLenses = pending.onDidChangeCodeLenses;
  }

  provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
    const text = document.getText();
    return findTCAnnotations(text).flatMap((span) => {
      const line = document.positionAt(span.start).line;
      const parsed = parseTCAnnotation(text.slice(span.start, span.end));
      if (
        !parsed ||
        annotationFields(parsed).adr ||
        this.pending.isPending(document.uri, line)
      ) {
        return [];
      }
      return [
        new vscode.CodeLens(new vscode.Range(line, 0, line, 0), {
          title: '$(file-add) Create ADR',
          tooltip:
            'Write an ADR prefilled from this annotation and link it back',
          command: CREATE_ADR_COMMAND,
          arguments: [document.uri.toString(), line],
        }),
      ];
    });
  }
}

/** The annotation starting on `line`, else the one under the cursor, else the only one. */
function pickAnnotation(
  document: vscode.TextDocument,
  line: number | null,
): Span | null {
  const spans = findTCAnnotations(document.getText());
  if (line !== null) {
    return (
      spans.find((s) => document.positionAt(s.start).line === line) ?? null
    );
  }
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document === document) {
    const cursor = document.offsetAt(editor.selection.active);
    const underCursor = spans.find((s) => s.start <= cursor && cursor <= s.end);
    if (underCursor) {
      return underCursor;
    }
  }
  return spans.length === 1 ? spans[0] : null;
}

/** Asks for a 1–5 confidence; `null` means not assessed, `undefined` cancelled. */
async function askConfidence(): Promise<number | null | undefined> {
  const labels: Record<number, string> = {
    [MAX_CONFIDENCE]: 'high',
    [MIN_CONFIDENCE]: 'low',
  };
  const items = [
    ...Array.from(
      { length: MAX_CONFIDENCE - MIN_CONFIDENCE + 1 },
      (_, i) => MAX_CONFIDENCE - i,
    ).map((n) => ({
      label: String(n),
      description: labels[n],
      value: n as number | null,
    })),
    { label: 'Not assessed', description: '', value: null },
  ];
  const picked = await vscode.window.showQuickPick(items, {
    title: TITLE,
    placeHolder: `How confident are you that this credit will be realised? (${MIN_CONFIDENCE}–${MAX_CONFIDENCE})`,
  });
  return picked === undefined ? undefined : picked.value;
}

function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/**
 * Writes an ADR prefilled from an accepted `@TechnicalCredit` annotation into
 * the workspace's ADR folder, then links the annotation to it with `adr`.
 * Called from the CodeLens with the document and line, or from the Command
 * Palette for the annotation under the cursor.
 */
export async function createAdrFromAnnotation(
  pending: PendingAnnotation,
  uriArg?: unknown,
  lineArg?: unknown,
): Promise<void> {
  const document =
    typeof uriArg === 'string'
      ? await vscode.workspace.openTextDocument(vscode.Uri.parse(uriArg))
      : vscode.window.activeTextEditor?.document;
  if (!document || document.languageId !== 'java') {
    vscode.window.showErrorMessage(`${TITLE}: open a Java file first.`);
    return;
  }
  // ADRs go where analysis looks for them when matching.
  const root = vscode.workspace.workspaceFolders?.[0]?.uri;
  if (!root || root.scheme !== 'file') {
    vscode.window.showErrorMessage(`${TITLE}: open a workspace folder first.`);
    return;
  }

  const span = pickAnnotation(
    document,
    typeof lineArg === 'number' ? lineArg : null,
  );
  if (!span) {
    vscode.window.showErrorMessage(
      `${TITLE}: place the cursor on a @TechnicalCredit annotation.`,
    );
    return;
  }
  if (pending.isPending(document.uri, document.positionAt(span.start).line)) {
    vscode.window.showErrorMessage(
      `${TITLE}: accept the annotation before creating its ADR.`,
    );
    return;
  }
  const source = document.getText();
  const annotation = source.slice(span.start, span.end);
  const parsed = parseTCAnnotation(annotation);
  if (!parsed) {
    vscode.window.showErrorMessage(
      `${TITLE}: could not read this annotation's values.`,
    );
    return;
  }
  const fields = annotationFields(parsed);
  if (fields.adr) {
    vscode.window.showInformationMessage(
      `${TITLE}: this annotation already links ${fields.adr}.`,
    );
    return;
  }

  let confidence = fields.confidence;
  if (confidence === null) {
    const answer = await askConfidence();
    if (answer === undefined) {
      return;
    }
    confidence = answer;
  }

  const existing = listDocsMarkdown(root.fsPath);
  const linked = linkAnnotation(
    source,
    span.start,
    span.end,
    adrIdFor(nextAdrSlot(existing).number),
    fields.confidence === null ? confidence : null,
  );
  // The code link must point at the declaration where the edit leaves it.
  const declared = linked
    ? linked.declared
    : typeDeclaredAfter(source, span.end);
  const javaPath = path
    .relative(root.fsPath, document.uri.fsPath)
    .split(path.sep)
    .join('/');
  const adr = planNewAdr(existing, {
    fields: { ...fields, confidence },
    className: declared?.name ?? path.basename(document.uri.fsPath, '.java'),
    javaPath,
    line: declared?.line ?? document.positionAt(span.start).line,
    date: today(),
  });

  const adrUri = vscode.Uri.joinPath(root, adr.path);
  if (await exists(adrUri)) {
    vscode.window.showErrorMessage(`${TITLE}: ${adr.path} already exists.`);
    return;
  }
  await vscode.workspace.fs.writeFile(adrUri, Buffer.from(adr.content, 'utf8'));

  // The document may have changed while the quick pick was open.
  const stillThere =
    document.getText().slice(span.start, span.end) === annotation;
  if (linked !== null && stillThere) {
    const edit = new vscode.WorkspaceEdit();
    edit.replace(
      document.uri,
      new vscode.Range(
        document.positionAt(span.start),
        document.positionAt(span.end),
      ),
      linked.text,
    );
    await vscode.workspace.applyEdit(edit);
    await ensureAnnotationType(document.uri);
    vscode.window.showInformationMessage(
      `Technical Credit: created ${adr.path} and linked the annotation to ${adr.id}.`,
    );
  } else {
    vscode.window.showWarningMessage(
      `Technical Credit: created ${adr.path}, but could not update the annotation; add adr = "${adr.id}" to it.`,
    );
  }
  await vscode.window.showTextDocument(adrUri, {
    preview: false,
    viewColumn: vscode.ViewColumn.Beside,
  });
}
