import * as vscode from 'vscode';

import { showAnalysisError } from '@/claudeSettings';
import { buildContext, indentOfLine } from '@/context/buildContext';
import {
  type TypeDeclarationTarget,
  describeTypeDeclaration,
  locateTypeDeclaration,
} from '@/context/javaParser';
import { findAdrs } from '@/context/findAdrs';
import { callClaude } from '@/utils/claude';
import {
  formatAlternativesNote,
  formatTCComment,
} from '@/comment/formatComment';
import { PendingAnnotation } from '@/comment/pendingAnnotation';
import { createUserPrompt } from '@/prompts/userPrompts';
import { ADR_SYSTEM_PROMPT, createAdrUserPrompt } from '@/prompts/adrPrompt';
import {
  categoriesToAnalyse,
  DEFAULT_ANALYSIS_MODE,
  detectCredit,
  isAnalysisMode,
  type AnalysisMode,
} from '@/detectCredit';

type PreviewController = Pick<PendingAnnotation, 'dismissGroup' | 'previewAll'>;
const activeAnalyses = new Set<string>();

function configuredAnalysisMode(): AnalysisMode {
  const value = vscode.workspace
    .getConfiguration('technicalcredit')
    .get<unknown>('analysisMode');
  return isAnalysisMode(value) ? value : DEFAULT_ANALYSIS_MODE;
}

/** Analyses the active editor selection for Technical Credit patterns and previews an annotation if found. */
export async function analyseForTC(controller: PreviewController) {
  // Check for active editor
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showErrorMessage('Analyse for TC: no active editor.');
    return;
  }

  if (editor.document.languageId !== 'java') {
    vscode.window.showErrorMessage(
      'Analyse for TC: only Java files are supported.',
    );
    return;
  }

  const initial = await buildContext(editor);
  if (!initial?.target) {
    vscode.window.showErrorMessage(
      'Analyse for TC: place the cursor inside a class, interface, enum or record.',
    );
    return;
  }

  const target = initial.target;
  const key = JSON.stringify([
    editor.document.uri.toString(),
    target.kind,
    target.name,
    target.occurrence,
  ]);
  if (activeAnalyses.has(key)) {
    vscode.window.showInformationMessage(
      `Analyse for TC: ${target.name} is already being analysed.`,
    );
    return;
  }
  activeAnalyses.add(key);
  try {
    await analyseTarget(editor, controller, target);
  } finally {
    activeAnalyses.delete(key);
  }
}

async function analyseTarget(
  editor: vscode.TextEditor,
  controller: PreviewController,
  target: TypeDeclarationTarget,
) {
  const document = editor.document;
  // Re-analysing a declaration replaces its earlier previews; previews elsewhere stay.
  const { kind, name } = target;
  const groupKey = `${kind}:${name}`;
  await controller.dismissGroup(document.uri, groupKey);

  const context = await buildContext(editor);
  if (
    context?.target?.kind !== kind ||
    context.target.name !== name ||
    context.target.occurrence !== target.occurrence
  ) {
    vscode.window.showErrorMessage(
      'Analyse for TC: could not re-read the declaration after clearing previews.',
    );
    return;
  }

  const mode = configuredAnalysisMode();
  const categories = categoriesToAnalyse(
    mode,
    context.target.existingCategories,
  );
  if (categories.length === 0) {
    vscode.window.showInformationMessage(
      `Analyse for TC: ${name} is already annotated for every category.`,
    );
    return;
  }

  const workspaceRoot =
    vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
  const adrs = workspaceRoot ? findAdrs(workspaceRoot) : [];
  const userPrompt = createUserPrompt(context);

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: 'Analysing for TC…',
      cancellable: false,
    },
    async () => {
      try {
        const candidates = await detectCredit(
          mode,
          categories,
          name,
          userPrompt,
          (system, user) => callClaude<unknown>(system, user),
        );

        if (candidates.length === 0) {
          vscode.window.showInformationMessage(
            `Analyse for TC: no TC detected in ${describeTypeDeclaration({ kind, name })}.`,
          );
          return;
        }

        if (adrs.length > 0) {
          await Promise.all(
            candidates.map(async (r) => {
              const match = await callClaude<{ adr: string | null }>(
                ADR_SYSTEM_PROMPT,
                createAdrUserPrompt(r, adrs),
              );
              r.adr = match.adr;
            }),
          );
        }

        // The document may have changed while waiting on the model, so find the
        // declaration again and insert above where it is now.
        const source = document.getText();
        const current = await locateTypeDeclaration(
          source,
          kind,
          name,
          context.insertLine,
        );
        if (!current) {
          vscode.window.showErrorMessage(
            `Analyse for TC: ${name} is no longer in the file; nothing was inserted.`,
          );
          return;
        }
        const indent = indentOfLine(source, current.startRow);
        const previews = candidates.map((r) => ({
          text: formatTCComment(r, indent),
          note: formatAlternativesNote(r.alternatives),
        }));
        await controller.previewAll(
          document.uri,
          previews,
          current.startRow,
          groupKey,
        );
      } catch (e) {
        showAnalysisError(e);
      }
    },
  );
}
