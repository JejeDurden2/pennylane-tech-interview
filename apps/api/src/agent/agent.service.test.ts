import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PrismaClient } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { SearchResponse, SearchResult } from '../recipe/recipe.types.js';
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

// ── Test helpers ─────────────────────────────────────────────────────────────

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

const mockSearchResults: SearchResult[] = [
  {
    id: 1,
    title: 'Chicken Rice',
    category: 'Asian',
    totalTime: '25 min',
    rating: 4.5,
    matchedIngredients: ['chicken', 'rice'],
    missingIngredients: ['soy sauce'],
    coverage: 0.67,
  },
  {
    id: 2,
    title: 'Chicken Soup',
    category: 'Soup',
    totalTime: '45 min',
    rating: 4.2,
    matchedIngredients: ['chicken'],
    missingIngredients: ['celery', 'carrot'],
    coverage: 0.33,
  },
  {
    id: 3,
    title: 'Fried Rice',
    category: 'Asian',
    totalTime: '20 min',
    rating: 4.0,
    matchedIngredients: ['rice'],
    missingIngredients: ['egg', 'soy sauce'],
    coverage: 0.25,
  },
];

const mockSearchResponse: SearchResponse = {
  results: mockSearchResults,
  totalMatches: 3,
};

function makeTextResponse(content: string): ChatCompletionResponse {
  return {
    id: 'resp-1',
    object: 'chat.completion',
    model: 'mistral-small-latest',
    usage: { promptTokens: 100, totalTokens: 150, completionTokens: 50 },
    created: Date.now(),
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content,
          toolCalls: null,
        },
        finishReason: 'stop',
      },
    ],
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
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: '',
          toolCalls: [
            {
              id: callId,
              type: 'function',
              function: {
                name: toolName,
                arguments: JSON.stringify(args),
              },
            },
          ],
        },
        finishReason: 'tool_calls',
      },
    ],
  } as unknown as ChatCompletionResponse;
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('runAgent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Dynamic import to ensure mocks are applied
  async function importRunAgent() {
    const mod = await import('./agent.service.js');
    return mod.runAgent;
  }

  it('returns text response when LLM responds without tool calls', async () => {
    const runAgent = await importRunAgent();

    mockChatComplete.mockResolvedValueOnce(
      makeTextResponse('What ingredients do you have?'),
    );

    const result = await runAgent('Hi!', 'session-1', mockPrisma, mockLog);

    expect(result.reply).toBe('What ingredients do you have?');
    expect(result.recipes).toEqual([]);
    expect(mockChatComplete).toHaveBeenCalledTimes(1);
    expect(mockExecuteTool).not.toHaveBeenCalled();
  });

  it('executes search_recipes tool and returns results', async () => {
    const runAgent = await importRunAgent();

    // First call: LLM requests tool call
    mockChatComplete.mockResolvedValueOnce(
      makeToolCallResponse('search_recipes', {
        ingredients: ['chicken', 'rice'],
      }),
    );

    // Tool execution returns search results
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);

    // Second call: LLM produces text response with the results
    mockChatComplete.mockResolvedValueOnce(
      makeTextResponse('I found some great recipes for you!'),
    );

    const result = await runAgent(
      'I have chicken and rice',
      'session-2',
      mockPrisma,
      mockLog,
    );

    expect(result.reply).toBe('I found some great recipes for you!');
    expect(result.recipes).toHaveLength(3);
    expect(result.recipes[0]!.title).toBe('Chicken Rice');
    expect(mockChatComplete).toHaveBeenCalledTimes(2);
    expect(mockExecuteTool).toHaveBeenCalledTimes(1);
    expect(mockExecuteTool).toHaveBeenCalledWith(
      'search_recipes',
      { ingredients: ['chicken', 'rice'] },
      mockPrisma,
      mockLog,
    );
  });

  it('handles tool call failure with retry', async () => {
    const runAgent = await importRunAgent();

    // LLM requests tool call
    mockChatComplete.mockResolvedValueOnce(
      makeToolCallResponse('search_recipes', {
        ingredients: ['pasta'],
      }),
    );

    // First tool execution fails, retry succeeds
    mockExecuteTool
      .mockRejectedValueOnce(new Error('DB connection timeout'))
      .mockResolvedValueOnce(mockSearchResponse);

    // LLM produces text response after successful retry
    mockChatComplete.mockResolvedValueOnce(
      makeTextResponse('Here are some pasta recipes!'),
    );

    const result = await runAgent(
      'I have pasta',
      'session-3',
      mockPrisma,
      mockLog,
    );

    expect(result.reply).toBe('Here are some pasta recipes!');
    expect(result.recipes).toHaveLength(3);
    expect(mockExecuteTool).toHaveBeenCalledTimes(2);
  });

  it('feeds error back to LLM on double tool failure', async () => {
    const runAgent = await importRunAgent();

    // LLM requests tool call
    mockChatComplete.mockResolvedValueOnce(
      makeToolCallResponse('search_recipes', {
        ingredients: ['tofu'],
      }),
    );

    // Both attempts fail (exceeds MAX_RETRIES = 1)
    mockExecuteTool
      .mockRejectedValueOnce(new Error('DB down'))
      .mockRejectedValueOnce(new Error('DB still down'));

    // LLM responds gracefully after receiving error
    mockChatComplete.mockResolvedValueOnce(
      makeTextResponse(
        "I'm having trouble searching right now. Could you try again?",
      ),
    );

    const result = await runAgent(
      'I have tofu',
      'session-4',
      mockPrisma,
      mockLog,
    );

    expect(result.reply).toBe(
      "I'm having trouble searching right now. Could you try again?",
    );
    expect(result.recipes).toEqual([]);
    expect(mockExecuteTool).toHaveBeenCalledTimes(2);
    expect(mockChatComplete).toHaveBeenCalledTimes(2);
  });

  it('stops at tool call cap (3) and makes final call without tools', async () => {
    const runAgent = await importRunAgent();

    // LLM keeps requesting tool calls — 3 rounds
    mockChatComplete.mockResolvedValueOnce(
      makeToolCallResponse('search_recipes', { ingredients: ['egg'] }, 'call_1'),
    );
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);

    mockChatComplete.mockResolvedValueOnce(
      makeToolCallResponse('search_recipes', { ingredients: ['egg', 'flour'] }, 'call_2'),
    );
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);

    mockChatComplete.mockResolvedValueOnce(
      makeToolCallResponse('search_recipes', { ingredients: ['egg', 'flour', 'sugar'] }, 'call_3'),
    );
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);

    // Final call without tools — the loop has exited after 3 tool calls
    mockChatComplete.mockResolvedValueOnce(
      makeTextResponse('Here are the best recipes I found!'),
    );

    const result = await runAgent(
      'I have eggs',
      'session-5',
      mockPrisma,
      mockLog,
    );

    expect(result.reply).toBe('Here are the best recipes I found!');
    // 3 tool-call rounds + 1 final call
    expect(mockChatComplete).toHaveBeenCalledTimes(4);
    // The final call should NOT include tools
    const lastCallArgs = mockChatComplete.mock.calls[3]![0] as Record<string, unknown>;
    expect(lastCallArgs).not.toHaveProperty('tools');
  });

  it('throws UpstreamError when Mistral API fails', async () => {
    const runAgent = await importRunAgent();

    mockChatComplete.mockRejectedValueOnce(new Error('API rate limit exceeded'));

    const error = await runAgent('Hello', 'session-6', mockPrisma, mockLog).catch(
      (err: unknown) => err,
    );

    expect(error).toBeInstanceOf(UpstreamError);
    expect((error as UpstreamError).message).toContain('Mistral');
  });

  it('updates session context after search', async () => {
    const { getOrCreateSession } = await import('./session.js');
    const runAgent = await importRunAgent();

    const sessionId = 'session-7';

    // LLM requests tool call
    mockChatComplete.mockResolvedValueOnce(
      makeToolCallResponse('search_recipes', {
        ingredients: ['tomato', 'basil'],
      }),
    );

    // Tool returns results
    mockExecuteTool.mockResolvedValueOnce(mockSearchResponse);

    // LLM responds with text
    mockChatComplete.mockResolvedValueOnce(
      makeTextResponse('Here are some tomato basil recipes!'),
    );

    await runAgent('I have tomato and basil', sessionId, mockPrisma, mockLog);

    const context = getOrCreateSession(sessionId);
    expect(context.lastRecipePool).toEqual(mockSearchResults);
    expect(context.lastRecipePool).toHaveLength(3);
  });
});
