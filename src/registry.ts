import * as vscode from 'vscode';

import { analyseForTC } from '@/analyse';
import { registerClaudeSettings } from '@/claudeSettings';
import { PendingAnnotation } from '@/comment/pendingAnnotation';
import {
  AdrCodeLensProvider,
  CREATE_ADR_COMMAND,
  createAdrFromAnnotation,
} from '@/createAdr';

/** Registers all commands, providers, and subscriptions for the extension. */
export function register(context: vscode.ExtensionContext): void {
  const annotationController = new PendingAnnotation(context.workspaceState);

  context.subscriptions.push(
    // Disposes the pending annotation decoration and event emitter on deactivation.
    annotationController,

    // Surfaces Accept / Dismiss CodeLenses above any in-flight annotation preview.
    vscode.languages.registerCodeLensProvider(
      { scheme: 'file' },
      annotationController,
    ),

    // Finalizes the annotation: keeps the text and ensures the annotation type exists so it compiles.
    vscode.commands.registerCommand(
      'technicalcredit.acceptTCComment',
      async (id: string) => await annotationController.accept(id),
    ),

    // Discards the annotation by deleting the inserted lines.
    vscode.commands.registerCommand(
      'technicalcredit.dismissTCComment',
      async (id: string) => await annotationController.dismiss(id),
    ),

    // Analyses the active editor selection for Technical Credit patterns.
    vscode.commands.registerCommand(
      'technicalcredit.analyseForTC',
      async () => await analyseForTC(annotationController),
    ),

    // Surfaces "Create ADR" above accepted annotations that link no ADR yet.
    vscode.languages.registerCodeLensProvider(
      { scheme: 'file', language: 'java' },
      new AdrCodeLensProvider(annotationController),
    ),

    // Writes an ADR prefilled from an annotation and links the annotation to it.
    vscode.commands.registerCommand(
      CREATE_ADR_COMMAND,
      async (uri?: unknown, line?: unknown) =>
        await createAdrFromAnnotation(annotationController, uri, line),
    ),
  );

  // Feeds settings and the stored API key into the Claude client; registers the key commands.
  context.subscriptions.push(...registerClaudeSettings(context));
}
