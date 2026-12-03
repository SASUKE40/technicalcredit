import * as path from 'path';
import * as vscode from 'vscode';

import {
  javaPackageOf,
  renderAnnotationTypeSource,
  requiredImport,
  TC_ANNOTATION_FILE,
  TC_ANNOTATION_NAME,
  upgradeAnnotationTypeSource,
} from './annotationType';

const DECLARES_ANNOTATION = new RegExp(
  `@interface\\s+${TC_ANNOTATION_NAME}\\b`,
);

interface AnnotationTypeFile {
  uri: vscode.Uri;
  source: string;
  pkg: string | null;
}

/** Returns every `@interface TechnicalCredit` in the workspace. */
async function existingAnnotationTypes(): Promise<AnnotationTypeFile[]> {
  const files = await vscode.workspace.findFiles(
    `**/${TC_ANNOTATION_FILE}`,
    '**/{node_modules,build,target,out,.git}/**',
    20,
  );
  const types: AnnotationTypeFile[] = [];
  for (const uri of files) {
    const source = Buffer.from(
      await vscode.workspace.fs.readFile(uri),
    ).toString('utf8');
    if (DECLARES_ANNOTATION.test(source)) {
      types.push({ uri, source, pkg: javaPackageOf(source) });
    }
  }
  return types;
}

/** Adds elements newer annotations use to a type an older version generated. */
async function upgrade(type: AnnotationTypeFile): Promise<void> {
  const upgraded = upgradeAnnotationTypeSource(type.source);
  if (upgraded === null) {
    return;
  }
  await vscode.workspace.fs.writeFile(type.uri, Buffer.from(upgraded, 'utf8'));
  vscode.window.showInformationMessage(
    `Technical Credit: added confidence and status to ${vscode.workspace.asRelativePath(type.uri)} so new annotations compile.`,
  );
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
 * Makes an accepted `@TechnicalCredit` annotation in `uri` compile: reuses an
 * existing annotation type in the same package, imports one from another
 * package, or generates `TechnicalCredit.java` next to the file. A reused type
 * that an older version generated gains the elements it lacks.
 */
export async function ensureAnnotationType(uri: vscode.Uri): Promise<void> {
  if (uri.scheme !== 'file' || !uri.fsPath.endsWith('.java')) {
    return;
  }
  const document = await vscode.workspace.openTextDocument(uri);
  const source = document.getText();
  const ownPackage = javaPackageOf(source);
  const types = await existingAnnotationTypes();

  const samePackage = types.find((t) => t.pkg === ownPackage);
  if (samePackage) {
    await upgrade(samePackage);
    return;
  }

  const importable = types.find((t) => t.pkg !== null);
  if (importable?.pkg) {
    await upgrade(importable);
    const insertion = requiredImport(source, importable.pkg);
    if (insertion) {
      const edit = new vscode.WorkspaceEdit();
      edit.insert(uri, new vscode.Position(insertion.line, 0), insertion.text);
      await vscode.workspace.applyEdit(edit);
    }
    return;
  }

  const target = vscode.Uri.file(
    path.join(path.dirname(uri.fsPath), TC_ANNOTATION_FILE),
  );
  if (await exists(target)) {
    vscode.window.showWarningMessage(
      `Technical Credit: ${vscode.workspace.asRelativePath(target)} exists but does not declare @interface ${TC_ANNOTATION_NAME}; the accepted annotation will not compile until it does.`,
    );
    return;
  }
  await vscode.workspace.fs.writeFile(
    target,
    Buffer.from(renderAnnotationTypeSource(ownPackage), 'utf8'),
  );
  vscode.window.showInformationMessage(
    `Technical Credit: created ${vscode.workspace.asRelativePath(target)} so accepted annotations compile.`,
  );
}
