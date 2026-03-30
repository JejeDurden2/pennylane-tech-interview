import { describe, it, expect, vi } from 'vitest';
import { PrismaClient } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { executeTool } from './tools.js';
import { ToolExecutionError } from '../lib/errors.js';

const mockLog = {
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

const mockPrisma = {
  recipe: {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(null),
  },
} as unknown as PrismaClient;

describe('executeTool', () => {
  it('throws ToolExecutionError for unknown tool name', async () => {
    await expect(executeTool('make_coffee', {}, mockPrisma, mockLog)).rejects.toThrow(
      ToolExecutionError,
    );
    await expect(executeTool('make_coffee', {}, mockPrisma, mockLog)).rejects.toThrow(
      'unknown tool',
    );
  });

  it('throws on invalid search_recipes params (negative maxTime)', async () => {
    await expect(
      executeTool('search_recipes', { maxTime: -5 }, mockPrisma, mockLog),
    ).rejects.toThrow();
  });

  it('throws on invalid get_recipe_details params (missing recipeId)', async () => {
    await expect(
      executeTool('get_recipe_details', {}, mockPrisma, mockLog),
    ).rejects.toThrow();
  });

  it('throws on invalid get_recipe_details params (non-integer recipeId)', async () => {
    await expect(
      executeTool('get_recipe_details', { recipeId: 'abc' }, mockPrisma, mockLog),
    ).rejects.toThrow();
  });

  it('calls searchRecipes for search_recipes tool', async () => {
    const result = await executeTool(
      'search_recipes',
      { ingredients: ['rice'] },
      mockPrisma,
      mockLog,
    );

    expect(result).toHaveProperty('results');
    expect(result).toHaveProperty('totalMatches');
  });
});
