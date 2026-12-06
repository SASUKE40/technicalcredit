import * as path from 'path';
import * as vscode from 'vscode';

import { analyseForTC } from '@/analyse';
import { setExtensionPath } from '@/context/javaParser';
import { callClaude } from '@/utils/claude';

jest.mock(
  'vscode',
  () => ({
    window: {
      showInformationMessage: jest.fn(),
      showErrorMessage: jest.fn(),
      withProgress: (_options: unknown, run: () => Promise<void>) => run(),
    },
    workspace: { getConfiguration: () => ({ get: () => undefined }) },
    ProgressLocation: { Notification: 15 },
  }),
  { virtual: true },
);

jest.mock('@/utils/claude', () => ({
  ...jest.requireActual('@/utils/claude'),
  callClaude: jest.fn(),
}));

setExtensionPath(path.resolve(__dirname, '../..'));
const controller = { dismissGroup: jest.fn(), previewAll: jest.fn() };
const model = jest.mocked(callClaude);
const noCredit = { is_tc_candidate: false };
const source =
  'class First {\n  class Nested {}\n}\nclass Second {\n  class Nested {}\n}';

function select(file: string, line: number) {
  Object.assign(vscode.window, {
    activeTextEditor: {
      document: {
        languageId: 'java',
        fileName: file,
        uri: { toString: () => file },
        getText: () => source,
      },
      selection: { isEmpty: true, active: { line, character: 9 } },
    },
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  model.mockReset().mockResolvedValue(noCredit);
  select('A.java', 1);
});

test('overlapping clicks share one detector run and leave unrelated declarations available', async () => {
  let started!: () => void;
  let finish!: (value: unknown) => void;
  const requested = new Promise<void>((resolve) => {
    started = resolve;
  });
  model.mockImplementationOnce(() => {
    started();
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  const first = analyseForTC(controller);
  await requested;
  try {
    await analyseForTC(controller);
    expect(model).toHaveBeenCalledTimes(1);
    expect(controller.dismissGroup).toHaveBeenCalledTimes(1);
    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('already being analysed'),
    );
    select('A.java', 4);
    await analyseForTC(controller);
    select('B.java', 1);
    await analyseForTC(controller);
    expect(model).toHaveBeenCalledTimes(3);
  } finally {
    finish(noCredit);
    await first;
  }
  select('A.java', 1);
  await analyseForTC(controller);
  expect(model).toHaveBeenCalledTimes(4);
});

test('a failed model call does not block a retry', async () => {
  model.mockRejectedValueOnce(new Error('timeout'));
  await analyseForTC(controller);
  expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
    expect.stringContaining('timeout'),
  );
  await analyseForTC(controller);
  expect(model).toHaveBeenCalledTimes(2);
});
