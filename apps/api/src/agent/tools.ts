import { z } from 'zod';
import { PrismaClient } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { Tool } from '@mistralai/mistralai/models/components';
import { searchRecipes, getRecipeById } from '../recipe/recipe.service.js';
import { ToolExecutionError } from '../lib/errors.js';

export const searchRecipesParams = z.object({
  ingredients: z.array(z.string()).optional(),
  maxTime: z.number().int().positive().optional(),
  category: z.string().optional(),
  minRating: z.number().min(0).max(5).optional(),
  maxResults: z.number().int().min(1).max(15).default(15),
});

export const getRecipeDetailsParams = z.object({
  recipeId: z.number().int().positive(),
});

export const updateContextParams = z.object({
  rejectRecipeIds: z.array(z.number().int()).optional(),
  clearIngredients: z.boolean().optional(),
});

// Mistral tool definitions (JSON Schema format)
export const toolDefinitions: Tool[] = [
  {
    type: 'function',
    function: {
      name: 'search_recipes',
      description:
        'Search recipes by ingredients the user has at home, time constraints, category, and minimum rating. Returns ranked results with ingredient coverage scores.',
      parameters: {
        type: 'object',
        properties: {
          ingredients: {
            type: 'array',
            items: { type: 'string' },
            description: 'List of ingredients the user has available (e.g. ["chicken", "garlic", "rice"])',
          },
          maxTime: {
            type: 'integer',
            description: 'Maximum total time (cook + prep) in minutes',
          },
          category: {
            type: 'string',
            description: 'Recipe category (exact match, e.g. "Chicken Recipes", "Pasta Recipes")',
          },
          minRating: {
            type: 'number',
            description: 'Minimum rating (0-5)',
          },
          maxResults: {
            type: 'integer',
            description: 'Max results to return (1-15, default 15)',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_recipe_details',
      description: 'Get full details for a specific recipe by its ID, including all ingredients with quantities and preparation instructions.',
      parameters: {
        type: 'object',
        properties: {
          recipeId: {
            type: 'integer',
            description: 'The recipe ID to look up',
          },
        },
        required: ['recipeId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_context',
      description:
        'Update conversation context: reject recipes the user does not want, or clear ingredients to start over. Call this when the user rejects specific recipes or wants to reset.',
      parameters: {
        type: 'object',
        properties: {
          rejectRecipeIds: {
            type: 'array',
            items: { type: 'integer' },
            description: 'Recipe IDs the user has rejected (will never be shown again)',
          },
          clearIngredients: {
            type: 'boolean',
            description: 'Set to true to clear all previously accumulated ingredients and constraints (for full resets like "forget chicken, try pasta")',
          },
        },
      },
    },
  },
];

// Tool execution — validates LLM params with Zod, then calls the service layer
export async function executeTool(
  toolName: string,
  rawParams: unknown,
  prisma: PrismaClient,
  log: FastifyBaseLogger,
): Promise<unknown> {
  switch (toolName) {
    case 'search_recipes': {
      const params = searchRecipesParams.parse(rawParams);
      log.info({ tool: toolName, params }, 'executing tool');
      return searchRecipes(params, prisma, log);
    }
    case 'get_recipe_details': {
      const params = getRecipeDetailsParams.parse(rawParams);
      log.info({ tool: toolName, params }, 'executing tool');
      return getRecipeById(params.recipeId, prisma, log);
    }
    default:
      throw new ToolExecutionError(toolName, 'unknown tool');
  }
}
