import {
  categoriesToAnalyse,
  detectCredit,
  type ClaudeCall,
} from '@/detectCredit';
import {
  createHeuristicPrompt,
  HEURISTIC_CATEGORIES,
  type HeuristicCategory,
} from '@/prompts/heuristics';
import {
  createSingleModePrompt,
  orderCategories,
  SINGLE_MODE_CATEGORIES,
} from '@/prompts/singleModePrompt';
import { SYSTEM_PROMPT } from '@/prompts/systemPrompt';

const TYPE_NAME = 'X';
const USER_PROMPT = 'Class source:\nclass X {}';

function answer(overrides: Record<string, unknown> = {}) {
  return {
    is_tc_candidate: true,
    category: 'configurability',
    benefit: 'b',
    conditions: 'c',
    signals: ['s'],
    rationale: 'r',
    not_tc_reason: null,
    alternatives: [],
    ...overrides,
  };
}

/** Records every call and answers with `reply(systemPrompt)`. */
function fakeClaude(reply: (systemPrompt: string) => unknown) {
  const calls: { system: string; user: string }[] = [];
  const call: ClaudeCall = async (system, user) => {
    calls.push({ system, user });
    return reply(system);
  };
  return { call, calls };
}

describe('single mode', () => {
  test('makes one call over the six in-scope categories and returns one candidate', async () => {
    const claude = fakeClaude(() => answer());
    const results = await detectCredit(
      'single',
      categoriesToAnalyse('single', []),
      TYPE_NAME,
      USER_PROMPT,
      claude.call,
    );

    expect(claude.calls).toEqual([
      { system: createSingleModePrompt(TYPE_NAME), user: USER_PROMPT },
    ]);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      is_tc_candidate: true,
      category: 'configurability',
    });
  });

  test('inserts at most one annotation even when alternatives are listed', async () => {
    const claude = fakeClaude(() =>
      answer({
        alternatives: [
          { category: 'abstraction', rationale: 'a' },
          { category: 'configurability', rationale: 'same as primary' },
          { category: 'abstraction', rationale: 'duplicate' },
          { category: 'automation', rationale: 'out of scope' },
          { category: 'modularity', rationale: 'm' },
          { category: 'reusability', rationale: 'third' },
        ],
      }),
    );
    const results = await detectCredit(
      'single',
      SINGLE_MODE_CATEGORIES,
      TYPE_NAME,
      USER_PROMPT,
      claude.call,
    );

    expect(results).toHaveLength(1);
    expect(results[0].alternatives).toEqual([
      { category: 'abstraction', rationale: 'a' },
      { category: 'modularity', rationale: 'm' },
    ]);
  });

  test('claims only anticipated credit and keeps a valid confidence', async () => {
    const results = await detectCredit(
      'single',
      SINGLE_MODE_CATEGORIES,
      TYPE_NAME,
      USER_PROMPT,
      fakeClaude(() => answer({ confidence: 3, status: 'realised' })).call,
    );
    expect(results[0]).toMatchObject({ status: 'anticipated', confidence: 3 });

    const unrated = await detectCredit(
      'single',
      SINGLE_MODE_CATEGORIES,
      TYPE_NAME,
      USER_PROMPT,
      fakeClaude(() => answer({ confidence: 7 })).call,
    );
    expect(unrated[0].confidence).toBeNull();
  });

  test('returns nothing when the model finds no credit', async () => {
    const claude = fakeClaude(() =>
      answer({
        is_tc_candidate: false,
        category: null,
        not_tc_reason: 'structure present, credit unrealised',
      }),
    );
    await expect(
      detectCredit(
        'single',
        SINGLE_MODE_CATEGORIES,
        TYPE_NAME,
        USER_PROMPT,
        claude.call,
      ),
    ).resolves.toEqual([]);
  });

  test('rejects a positive answer for a category it was not offered', async () => {
    const claude = fakeClaude(() => answer({ category: 'automation' }));
    await expect(
      detectCredit(
        'single',
        SINGLE_MODE_CATEGORIES,
        TYPE_NAME,
        USER_PROMPT,
        claude.call,
      ),
    ).rejects.toThrow(/category "automation"/);
  });

  test('rejects an answer without is_tc_candidate', async () => {
    const claude = fakeClaude(() => ({ category: 'abstraction' }));
    await expect(
      detectCredit(
        'single',
        SINGLE_MODE_CATEGORIES,
        TYPE_NAME,
        USER_PROMPT,
        claude.call,
      ),
    ).rejects.toThrow(/is_tc_candidate/);
  });

  test('leaves out categories the declaration already carries', async () => {
    const categories = categoriesToAnalyse('single', [
      'configurability',
      'automation',
    ]);
    expect(categories).toEqual([
      'abstraction',
      'modularity',
      'api-stability',
      'observability',
      'reusability',
    ]);

    const claude = fakeClaude(() => answer({ category: 'configurability' }));
    await expect(
      detectCredit('single', categories, TYPE_NAME, USER_PROMPT, claude.call),
    ).rejects.toThrow(/not one of/);
    expect(claude.calls[0].system).not.toContain('`configurability`');
  });

  test('makes no call when every in-scope category is already annotated', async () => {
    const claude = fakeClaude(() => answer());
    await expect(
      detectCredit(
        'single',
        ['automation'],
        TYPE_NAME,
        USER_PROMPT,
        claude.call,
      ),
    ).resolves.toEqual([]);
    expect(claude.calls).toHaveLength(0);
  });
});

describe('per-category mode', () => {
  test('makes one call per heuristic with the unchanged per-category prompt', async () => {
    const fires = new Set<HeuristicCategory>(['abstraction', 'observability']);
    const claude = fakeClaude((system) => {
      const heuristic = HEURISTIC_CATEGORIES.find((h) =>
        system.endsWith(createHeuristicPrompt(h)),
      );
      // The model's category is ignored: each result keeps its heuristic.
      return answer({
        is_tc_candidate: heuristic !== undefined && fires.has(heuristic),
        category: 'reusability',
        alternatives: [{ category: 'modularity', rationale: 'ignored' }],
      });
    });
    const results = await detectCredit(
      'per-category',
      categoriesToAnalyse('per-category', []),
      TYPE_NAME,
      USER_PROMPT,
      claude.call,
    );

    expect(claude.calls.map((c) => c.system)).toEqual(
      HEURISTIC_CATEGORIES.map(
        (h) => SYSTEM_PROMPT + '\n\n' + createHeuristicPrompt(h),
      ),
    );
    expect(claude.calls.every((c) => c.user === USER_PROMPT)).toBe(true);
    expect(results.map((r) => r.category)).toEqual([
      'abstraction',
      'observability',
    ]);
  });

  test('marks results anticipated and drops an invalid confidence', async () => {
    const claude = fakeClaude(() => answer({ confidence: 'high' }));
    const results = await detectCredit(
      'per-category',
      ['abstraction'],
      TYPE_NAME,
      USER_PROMPT,
      claude.call,
    );
    expect(results[0]).toMatchObject({
      status: 'anticipated',
      confidence: null,
    });
  });

  test('still covers all eight categories, skipping annotated ones', () => {
    expect(categoriesToAnalyse('per-category', ['modularity'])).toEqual(
      HEURISTIC_CATEGORIES.filter((h) => h !== 'modularity'),
    );
  });
});

describe('single-mode prompt', () => {
  test('embeds every in-scope criterion and asks the payoff test', () => {
    const prompt = createSingleModePrompt(TYPE_NAME);
    for (const category of SINGLE_MODE_CATEGORIES) {
      expect(prompt).toContain(`(\`${category}\`)`);
    }
    expect(prompt).not.toContain('`automation`');
    expect(prompt).not.toContain('`compliance-readiness`');
    expect(prompt).toContain('Which change does this design make cheaper?');
    expect(prompt).toContain('Is the mechanism used?');
    expect(prompt).toContain('Structure present, credit unrealised');
    expect(prompt).not.toContain('undefined');
  });

  test('lists categories in the per-type order, in criteria and response format alike', () => {
    const order = orderCategories(SINGLE_MODE_CATEGORIES, 'QuoteService');
    const prompt = createSingleModePrompt('QuoteService');
    const positions = order.map((c) => prompt.indexOf(`(\`${c}\`)`));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(prompt).toContain(order.map((c) => `"${c}"`).join('|'));
  });
});

describe('category order', () => {
  test('is a permutation of the offered categories', () => {
    expect(
      [...orderCategories(SINGLE_MODE_CATEGORIES, 'PriceList')].sort(),
    ).toEqual([...SINGLE_MODE_CATEGORIES].sort());
  });

  test('is fixed for a type, so repeats see the same prompt', () => {
    expect(createSingleModePrompt('RateLimiter')).toBe(
      createSingleModePrompt('RateLimiter'),
    );
  });

  test('varies between types, so no category is always listed first', () => {
    const names = Array.from({ length: 60 }, (_, i) => `Type${i}`);
    const firsts = new Set(
      names.map((n) => orderCategories(SINGLE_MODE_CATEGORIES, n)[0]),
    );
    expect(firsts).toEqual(new Set(SINGLE_MODE_CATEGORIES));
  });

  test('keeps the relative order of a reduced category set', () => {
    const full = orderCategories(SINGLE_MODE_CATEGORIES, 'StockLevels');
    const reduced = orderCategories(
      SINGLE_MODE_CATEGORIES.filter((c) => c !== 'modularity'),
      'StockLevels',
    );
    expect(reduced).toEqual(full.filter((c) => c !== 'modularity'));
  });
});
