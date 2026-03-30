import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PrismaClient } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { SearchResponse, SearchResult } from '../recipe/recipe.types.js';
import { ConversationContext } from './agent.types.js';
import { UpstreamError } from '../lib/errors.js';
import { ChatCompletionResponse } from '@mistralai/mistralai/models/components/chatcompletionresponse.js';

// ── Mock setup ───────────────────────────────────────────────────────────────

const mockChatComplete = vi.fn();
const mockExecuteTool = vi.fn();

vi.mock('@mistralai/mistralai', () => ({
  Mistral: vi.fn().mockImplementation(function () {
    return {
      chat: {
        complete: mockChatComplete,
      },
    };
  }),
}));

vi.mock('../lib/config.js', () => ({
  config: {
    mistralApiKey: 'test-key',
    databaseUrl: 'postgresql://test:test@localhost:5432/test',
    port: 3001,
    nodeEnv: 'test',
    logLevel: 'info',
  },
}));

vi.mock('./tools.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./tools.js')>();
  return {
    ...actual,
    executeTool: mockExecuteTool,
  };
});

// ── Shared helpers ──────────────────────────────────────────────────────────

const mockPrisma = {} as unknown as PrismaClient;

const mockLog: FastifyBaseLogger = {
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
  fatal: vi.fn(),
  trace: vi.fn(),
  child: vi.fn().mockReturnThis(),
  silent: vi.fn(),
  level: 'info',
} as unknown as FastifyBaseLogger;

function emptyContext(): ConversationContext {
  return {
    ingredients: [],
    constraints: {},
    rejectedRecipeIds: [],
    shownRecipeIds: [],
    lastRecipePool: [],
  };
}

const mockSearchResults: SearchResult[] = [
  { id: 1, title: 'Chicken Rice', category: 'Asian', totalTime: '25 min', rating: 4.5, matchedIngredients: ['chicken', 'rice'], missingIngredients: ['soy sauce'], coverage: 0.67 },
  { id: 2, title: 'Chicken Soup', category: 'Soup', totalTime: '45 min', rating: 4.2, matchedIngredients: ['chicken'], missingIngredients: ['celery', 'carrot'], coverage: 0.33 },
  { id: 3, title: 'Fried Rice', category: 'Asian', totalTime: '20 min', rating: 4.0, matchedIngredients: ['rice'], missingIngredients: ['egg', 'soy sauce'], coverage: 0.25 },
  { id: 4, title: 'Chicken Stir Fry', category: 'Asian', totalTime: '30 min', rating: 3.8, matchedIngredients: ['chicken'], missingIngredients: ['bell pepper', 'soy sauce'], coverage: 0.2 },
  { id: 5, title: 'Rice Pudding', category: 'Dessert', totalTime: '60 min', rating: 3.5, matchedIngredients: ['rice'], missingIngredients: ['milk', 'sugar'], coverage: 0.15 },
  { id: 6, title: 'Egg Fried Rice', category: 'Asian', totalTime: '15 min', rating: 3.2, matchedIngredients: ['rice'], missingIngredients: ['egg'], coverage: 0.1 },
];

const mockSearchResponse: SearchResponse = {
  results: mockSearchResults,
  totalMatches: 6,
};

function makeTextResponse(content: string): ChatCompletionResponse {
  return {
    id: 'resp-1',
    object: 'chat.completion',
    model: 'mistral-small-latest',
    usage: { promptTokens: 100, totalTokens: 150, completionTokens: 50 },
    created: Date.now(),
    choices: [{ index: 0, message: { role: 'assistant', content, toolCalls: null }, finishReason: 'stop' }],
  } as unknown as ChatCompletionResponse;
}

function makeToolCallResponse(
  toolName: string,
  args: Record<string, unknown>,
  callId: string = 'call_1',
): ChatCompletionResponse {
  return {
    id: 'resp-tc',
    object: 'chat.completion',
    model: 'mistral-small-latest',
    usage: { promptTokens: 100, totalTokens: 150, completionTokens: 50 },
    created: Date.now(),
    choices: [{
      index: 0,
      message: {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: callId, type: 'function', function: { name: toolName, arguments: JSON.stringify(args) } }],
      },
      finishReason: 'tool_calls',
    }],
  } as unknown as ChatCompletionResponse;
}

// ── Unit tests: extracted helpers ───────────────────────────────────────────

describe('parseToolArguments', () => {
  async function importHelper() {
    return (await import('./agent.service.js')).parseToolArguments;
  }

  it('parses valid JSON string', async () => {
    const parse = await importHelper();
    expect(parse('{"ingredients":["rice"]}', 'search_recipes', mockLog)).toEqual({ ingredients: ['rice'] });
  });

  it('returns empty object for malformed JSON string', async () => {
    const parse = await importHelper();
    expect(parse('not json', 'search_recipes', mockLog)).toEqual({});
  });

  it('passes through non-string args as-is', async () => {
    const parse = await importHelper();
    const obj = { ingredients: ['rice'] };
    expect(parse(obj, 'search_recipes', mockLog)).toBe(obj);
  });
});

describe('handleUpdateContext', () => {
  async function importHelper() {
    return (await import('./agent.service.js')).handleUpdateContext;
  }

  it('adds rejected recipe IDs without duplicates', async () => {
    const handle = await importHelper();
    const context = emptyContext();
    context.rejectedRecipeIds = [1];

    handle({ rejectRecipeIds: [1, 2, 3] }, context, mockLog);

    expect(context.rejectedRecipeIds).toEqual([1, 2, 3]);
  });

  it('clears all context on clearIngredients', async () => {
    const handle = await importHelper();
    const context = emptyContext();
    context.ingredients = ['chicken'];
    context.constraints = { maxTime: 30 };
    context.rejectedRecipeIds = [1];
    context.shownRecipeIds = [1, 2];
    context.lastRecipePool = mockSearchResults;

    handle({ clearIngredients: true }, context, mockLog);

    expect(context.ingredients).toEqual([]);
    expect(context.constraints).toEqual({});
    expect(context.rejectedRecipeIds).toEqual([]);
    expect(context.shownRecipeIds).toEqual([]);
    expect(context.lastRecipePool).toEqual([]);
  });

  it('returns acknowledged', async () => {
    const handle = await importHelper();
    expect(handle({}, emptyContext(), mockLog)).toEqual({ acknowledged: true });
  });
});

describe('updateContextFromSearch', () => {
  async function importHelper() {
    return (await import('./agent.service.js')).updateContextFromSearch;
  }

  it('accumulates ingredients in lowercase without duplicates', async () => {
    const update = await importHelper();
    const context = emptyContext();
    context.ingredients = ['chicken'];

    update({ ingredients: ['Chicken', 'Garlic'] }, context);

    expect(context.ingredients).toEqual(['chicken', 'garlic']);
  });

  it('sets all constraint types', async () => {
    const update = await importHelper();
    const context = emptyContext();

    update({ maxTime: 30, category: 'Pasta Recipes', minRating: 4 }, context);

    expect(context.constraints).toEqual({ maxTime: 30, category: 'Pasta Recipes', minRating: 4 });
  });

  it('does nothing when no params provided', async () => {
    const update = await importHelper();
    const context = emptyContext();

    update({}, context);

    expect(context.ingredients).toEqual([]);
    expect(context.constraints).toEqual({});
  });
});

// ── Orchestration tests: runAgent ───────────────────────────────────────────

describe('runAgent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function importRunAgent() {
    return (await import('./agent.service.js')).runAgent;
  }

  it('returns text response when LLM responds without tool calls', async () => {
    const runAgent = await importRunAgent();
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('What ingredients do you have?'));

    const result = await runAgent('Hi!', 'session-1', mockPrisma, mockLog);

    expect(result.reply).toBe('What ingredients do you have?');
    expect(result.recipes).toEqual([]);
    expect(mockExecuteTool).not.toHaveBeenCalled();
  });

  it('executes search_recipes tool and returns top 3 results', async () => {
    const runAgent = await importRunAgent();
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['chicken', 'rice'] }));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('I found some great recipes for you!'));

    const result = await runAgent('I have chicken and rice', 'session-2', mockPrisma, mockLog);

    expect(result.reply).toBe('I found some great recipes for you!');
    expect(result.recipes).toHaveLength(3);
    expect(result.recipes[0]!.title).toBe('Chicken Rice');
  });

  it('retries once on tool failure then succeeds', async () => {
    const runAgent = await importRunAgent();
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['pasta'] }));
    mockExecuteTool
      .mockRejectedValueOnce(new Error('DB connection timeout'))
      .mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Here are some pasta recipes!'));

    const result = await runAgent('I have pasta', 'session-3', mockPrisma, mockLog);

    expect(result.reply).toBe('Here are some pasta recipes!');
    expect(result.recipes).toHaveLength(3);
    expect(mockExecuteTool).toHaveBeenCalledTimes(2);
  });

  it('feeds error back to LLM on double tool failure', async () => {
    const runAgent = await importRunAgent();
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['tofu'] }));
    mockExecuteTool
      .mockRejectedValueOnce(new Error('DB down'))
      .mockRejectedValueOnce(new Error('DB still down'));
    mockChatComplete.mockResolvedValueOnce(makeTextResponse("I'm having trouble searching right now."));

    const result = await runAgent('I have tofu', 'session-4', mockPrisma, mockLog);

    expect(result.reply).toBe("I'm having trouble searching right now.");
    expect(result.recipes).toEqual([]);
  });

  it('stops at tool call cap (3) and makes final call without tools', async () => {
    const runAgent = await importRunAgent();

    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['egg'] }, 'call_1'));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['egg', 'flour'] }, 'call_2'));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['egg', 'flour', 'sugar'] }, 'call_3'));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Here are the best recipes I found!'));

    const result = await runAgent('I have eggs', 'session-5', mockPrisma, mockLog);

    expect(result.reply).toBe('Here are the best recipes I found!');
    expect(mockChatComplete).toHaveBeenCalledTimes(4);
    const lastCallArgs = mockChatComplete.mock.calls[3]![0] as Record<string, unknown>;
    expect(lastCallArgs).not.toHaveProperty('tools');
  });

  it('throws UpstreamError when Mistral API fails', async () => {
    const runAgent = await importRunAgent();
    mockChatComplete.mockRejectedValueOnce(new Error('API rate limit exceeded'));

    await expect(runAgent('Hello', 'session-6', mockPrisma, mockLog)).rejects.toThrow(UpstreamError);
  });
});

// ── Multi-turn tests: pool advancement & context across messages ────────────

describe('runAgent — multi-turn', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function importAll() {
    const { runAgent } = await import('./agent.service.js');
    const { getOrCreateSession } = await import('./session.js');
    return { runAgent, getOrCreateSession };
  }

  it('advances pool on "show me more"', async () => {
    const { runAgent, getOrCreateSession } = await importAll();
    const sessionId = 'session-8';

    // First: search
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['chicken', 'rice'] }));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Here are some recipes!'));

    const result1 = await runAgent('I have chicken and rice', sessionId, mockPrisma, mockLog);
    expect(result1.recipes.map((r) => r.id)).toEqual([1, 2, 3]);

    // Second: show more (no tool call)
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Here are more options!'));

    const result2 = await runAgent('Show me more', sessionId, mockPrisma, mockLog);
    expect(result2.recipes.map((r) => r.id)).toEqual([4, 5, 6]);
    expect(getOrCreateSession(sessionId).shownRecipeIds).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('excludes rejected recipes from results', async () => {
    const { runAgent, getOrCreateSession } = await importAll();
    const sessionId = 'session-9';

    // First: search
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['chicken'] }));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Here are some recipes!'));
    await runAgent('I have chicken', sessionId, mockPrisma, mockLog);

    // Second: reject recipe 4
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('update_context', { rejectRecipeIds: [4] }));
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Got it, here are different options!'));

    const result2 = await runAgent('Not the stir fry', sessionId, mockPrisma, mockLog);

    expect(result2.recipes.map((r) => r.id)).not.toContain(4);
    expect(getOrCreateSession(sessionId).rejectedRecipeIds).toContain(4);
  });

  it('accumulates ingredients across searches', async () => {
    const { runAgent, getOrCreateSession } = await importAll();
    const sessionId = 'session-10';

    // First search: chicken
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['chicken'] }));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Chicken recipes!'));
    await runAgent('I have chicken', sessionId, mockPrisma, mockLog);

    // Second search: adds garlic
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['chicken', 'garlic'] }));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Updated with garlic!'));
    await runAgent('I also have garlic', sessionId, mockPrisma, mockLog);

    expect(getOrCreateSession(sessionId).ingredients).toEqual(['chicken', 'garlic']);
  });

  it('clears context with clearIngredients then searches fresh', async () => {
    const { runAgent, getOrCreateSession } = await importAll();
    const sessionId = 'session-11';

    // Pre-populate via search
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['chicken'], category: 'Asian Recipes' }));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Chicken recipes!'));
    await runAgent('I have chicken', sessionId, mockPrisma, mockLog);
    expect(getOrCreateSession(sessionId).ingredients).toEqual(['chicken']);

    // Clear and search pasta
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('update_context', { clearIngredients: true }));
    mockChatComplete.mockResolvedValueOnce(makeToolCallResponse('search_recipes', { ingredients: ['pasta'] }));
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);
    mockChatComplete.mockResolvedValueOnce(makeTextResponse('Pasta recipes!'));
    await runAgent('Forget chicken, try pasta', sessionId, mockPrisma, mockLog);

    const context = getOrCreateSession(sessionId);
    expect(context.ingredients).toEqual(['pasta']);
    expect(context.constraints).toEqual({});
  });
});
