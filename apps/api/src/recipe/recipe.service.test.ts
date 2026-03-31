import { describe, it, expect, vi } from 'vitest';
import { PrismaClient } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { searchRecipes, getRecipeById } from './recipe.service.js';

const mockLogger = {
  info: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
  debug: vi.fn(),
  fatal: vi.fn(),
  trace: vi.fn(),
  child: vi.fn().mockReturnThis(),
  silent: vi.fn(),
  level: 'info',
} as unknown as FastifyBaseLogger;

interface MockRecipe {
  id: number;
  title: string;
  cookTime: number | null;
  prepTime: number | null;
  ingredients: string[];
  ingredientsText: string;
  ratings: number;
  category: string;
  author: string;
  image: string;
}

function createMockPrisma(recipes: MockRecipe[]) {
  return {
    recipe: {
      findMany: vi.fn().mockResolvedValue(recipes),
      findUnique: vi.fn().mockImplementation(({ where }: { where: { id: number } }) => {
        return Promise.resolve(recipes.find((r) => r.id === where.id) ?? null);
      }),
    },
  } as unknown as PrismaClient;
}

function makeRecipe(overrides: Partial<MockRecipe> & { id: number; title: string }): MockRecipe {
  const ingredients = overrides.ingredients ?? [];
  return {
    cookTime: 10,
    prepTime: 5,
    ingredients,
    ingredientsText: ingredients.join('|||').toLowerCase(),
    ratings: 4.0,
    category: 'Dinner',
    author: 'Chef',
    image: 'https://example.com/img.jpg',
    ...overrides,
  };
}

describe('searchRecipes', () => {
  it('ranks by ingredient coverage — higher coverage ranks first', async () => {
    const highCoverage = makeRecipe({
      id: 1,
      title: 'Simple Garlic Rice',
      ingredients: ['2 cloves garlic, minced', '1 cup rice', '1 tablespoon butter'],
      ratings: 3.0,
    });
    const lowCoverage = makeRecipe({
      id: 2,
      title: 'Complex Dish',
      ingredients: [
        '2 cloves garlic, minced',
        '1 cup rice',
        '1 lb chicken breast, cubed',
        '2 cups broccoli florets',
        '1 tablespoon soy sauce',
        '1 teaspoon sesame oil',
        '1 cup bell pepper, diced',
        '1 onion, chopped',
        '2 tablespoons cornstarch',
        '1 cup carrots, sliced',
      ],
      ratings: 3.0,
    });

    const prisma = createMockPrisma([highCoverage, lowCoverage]);
    const result = await searchRecipes(
      { ingredients: ['garlic', 'rice'] },
      prisma,
      mockLogger,
    );

    expect(result.results.length).toBe(2);
    expect(result.results[0]!.id).toBe(1);
    expect(result.results[1]!.id).toBe(2);
    // 2/3 = 0.67, 2/10 = 0.2
    expect(result.results[0]!.coverage).toBeGreaterThan(result.results[1]!.coverage);
  });

  it('filters by ingredients at the database level', async () => {
    const recipe = makeRecipe({
      id: 1,
      title: 'Egg Potato Bake',
      ingredients: ['2 eggs', '3 potatoes, diced', '1 cup cheese'],
    });

    const prisma = createMockPrisma([recipe]);
    await searchRecipes(
      { ingredients: ['egg', 'potato'] },
      prisma,
      mockLogger,
    );

    const findManyCall = vi.mocked(prisma.recipe.findMany).mock.calls[0]![0]!;
    const where = findManyCall.where as { AND?: Array<Record<string, unknown>> };
    expect(where.AND).toEqual(
      expect.arrayContaining([
        {
          OR: [
            { ingredientsText: { contains: 'egg', mode: 'insensitive' } },
            { ingredientsText: { contains: 'potato', mode: 'insensitive' } },
          ],
        },
      ]),
    );
  });

  it('filters by category — only matching recipes returned', async () => {
    const dessert = makeRecipe({
      id: 1,
      title: 'Chocolate Cake',
      category: 'Dessert',
      ingredients: ['2 cups flour', '1 cup sugar', '3 eggs'],
      ratings: 4.5,
    });
    const dinner = makeRecipe({
      id: 2,
      title: 'Garlic Chicken',
      category: 'Dinner',
      ingredients: ['1 lb chicken breast, cubed', '2 cloves garlic, minced'],
      ratings: 4.0,
    });

    // When category is set, findMany should only return matching recipes
    const prisma = createMockPrisma([dessert]);
    const result = await searchRecipes(
      { category: 'Dessert' },
      prisma,
      mockLogger,
    );

    // Verify the Prisma where clause included the category filter
    const findManyCall = vi.mocked(prisma.recipe.findMany).mock.calls[0]![0]!;
    expect(findManyCall).toHaveProperty('where');
    const where = findManyCall.where as { AND?: Array<Record<string, unknown>> };
    expect(where.AND).toEqual(expect.arrayContaining([{ category: 'Dessert' }]));

    // The result should only contain the dessert (since findMany returned only that)
    expect(result.results.length).toBe(1);
    expect(result.results[0]!.title).toBe('Chocolate Cake');

    // Confirm the dinner recipe was not part of the mock return
    expect(result.results.find((r) => r.id === dinner.id)).toBeUndefined();
  });

  it('filters by minRating — only high-rated recipes returned', async () => {
    const highRated = makeRecipe({
      id: 1,
      title: 'Perfect Pasta',
      ratings: 4.8,
      ingredients: ['1 lb pasta', '2 cups marinara sauce'],
    });

    const prisma = createMockPrisma([highRated]);
    const result = await searchRecipes(
      { minRating: 4.5 },
      prisma,
      mockLogger,
    );

    const findManyCall = vi.mocked(prisma.recipe.findMany).mock.calls[0]![0]!;
    const where = findManyCall.where as { AND?: Array<Record<string, unknown>> };
    expect(where.AND).toEqual(expect.arrayContaining([{ ratings: { gte: 4.5 } }]));

    expect(result.results.length).toBe(1);
    expect(result.results[0]!.rating).toBe(4.8);
  });

  it('filters by maxTime — excludes recipes over budget and those with null cookTime', async () => {
    const quick = makeRecipe({
      id: 1,
      title: 'Quick Stir Fry',
      cookTime: 10,
      prepTime: 5,
      ingredients: ['1 lb chicken breast, cubed', '1 cup rice'],
      ratings: 4.0,
    });
    const slow = makeRecipe({
      id: 2,
      title: 'Slow Braise',
      cookTime: 120,
      prepTime: 30,
      ingredients: ['1 lb beef chuck', '2 cups red wine'],
      ratings: 4.5,
    });
    const nullTime = makeRecipe({
      id: 3,
      title: 'Mystery Timing',
      cookTime: null,
      prepTime: 10,
      ingredients: ['1 cup flour', '2 eggs'],
      ratings: 4.2,
    });

    // Prisma would have already filtered out nulls, but we test the post-filter for maxTime
    // Simulate that Prisma returned only non-null time recipes
    const prisma = createMockPrisma([quick, slow]);
    const result = await searchRecipes(
      { maxTime: 30 },
      prisma,
      mockLogger,
    );

    // quick: 10 + 5 = 15 <= 30 -> included
    // slow: 120 + 30 = 150 > 30 -> excluded
    expect(result.results.length).toBe(1);
    expect(result.results[0]!.id).toBe(1);

    // Also verify the Prisma where clause requires non-null times
    const findManyCall = vi.mocked(prisma.recipe.findMany).mock.calls[0]![0]!;
    const where = findManyCall.where as { AND?: Array<Record<string, unknown>> };
    expect(where.AND).toEqual(
      expect.arrayContaining([
        { cookTime: { not: null } },
        { prepTime: { not: null } },
      ]),
    );

    // Verify nullTime would also be excluded
    const prisma2 = createMockPrisma([quick, slow, nullTime]);
    const result2 = await searchRecipes(
      { maxTime: 30 },
      prisma2,
      mockLogger,
    );
    expect(result2.results.find((r) => r.id === 3)).toBeUndefined();
  });

  it('respects maxResults cap', async () => {
    const recipes = Array.from({ length: 10 }, (_, i) =>
      makeRecipe({
        id: i + 1,
        title: `Recipe ${i + 1}`,
        ingredients: ['1 cup rice', '2 cloves garlic, minced'],
        ratings: 4.0 - i * 0.1,
      }),
    );

    const prisma = createMockPrisma(recipes);
    const result = await searchRecipes(
      { ingredients: ['rice'], maxResults: 3 },
      prisma,
      mockLogger,
    );

    expect(result.results.length).toBe(3);
    expect(result.totalMatches).toBe(10);
  });

  it('returns empty results when no ingredients match', async () => {
    const recipe = makeRecipe({
      id: 1,
      title: 'Chocolate Cake',
      ingredients: ['2 cups flour', '1 cup sugar', '3 eggs', '1 cup cocoa powder'],
      ratings: 4.5,
    });

    const prisma = createMockPrisma([recipe]);
    const result = await searchRecipes(
      { ingredients: ['salmon', 'avocado'] },
      prisma,
      mockLogger,
    );

    expect(result.results).toEqual([]);
    expect(result.totalMatches).toBe(0);
  });

  it('returns results ranked by rating when no ingredients provided', async () => {
    const lowRated = makeRecipe({
      id: 1,
      title: 'Okay Pasta',
      ratings: 3.0,
      ingredients: ['1 lb pasta'],
    });
    const highRated = makeRecipe({
      id: 2,
      title: 'Amazing Soup',
      ratings: 4.9,
      ingredients: ['2 cups broth', '1 onion, chopped'],
    });

    // findMany returns them in ratings desc order (as per the orderBy in the service)
    const prisma = createMockPrisma([highRated, lowRated]);
    const result = await searchRecipes({}, prisma, mockLogger);

    expect(result.results.length).toBe(2);
    // With no ingredients, coverage = 0 for all, so score is purely ratings + simplicity
    // highRated: 0 + 4.9 + (10-2)/10*0.5 = 4.9 + 0.4 = 5.3
    // lowRated: 0 + 3.0 + (10-1)/10*0.5 = 3.0 + 0.45 = 3.45
    expect(result.results[0]!.id).toBe(2);
    expect(result.results[1]!.id).toBe(1);
  });

  it('reports matched and missing ingredients correctly', async () => {
    const recipe = makeRecipe({
      id: 1,
      title: 'Garlic Rice Bowl',
      ingredients: [
        '2 cloves garlic, minced',
        '1 cup rice',
        '1 lb chicken breast, cubed',
        '2 tablespoons soy sauce',
      ],
      ratings: 4.0,
    });

    const prisma = createMockPrisma([recipe]);
    const result = await searchRecipes(
      { ingredients: ['garlic', 'rice'] },
      prisma,
      mockLogger,
    );

    expect(result.results.length).toBe(1);
    const found = result.results[0]!;

    // matched should be simplified versions of the user's ingredient terms
    expect(found.matchedIngredients).toEqual(['garlic', 'rice']);

    // missing should be simplified names of unmatched recipe ingredients
    expect(found.missingIngredients).toEqual(
      expect.arrayContaining(['chicken breast', 'soy sauce']),
    );
    expect(found.missingIngredients.length).toBe(2);

    // coverage = 2 matched out of 4 total = 0.5
    expect(found.coverage).toBe(0.5);
  });

  it('pre-computes totalTime — "25 min" for known times, "time not specified" for null', async () => {
    const knownTime = makeRecipe({
      id: 1,
      title: 'Quick Rice',
      cookTime: 15,
      prepTime: 10,
      ingredients: ['1 cup rice'],
      ratings: 4.0,
    });
    const unknownTime = makeRecipe({
      id: 2,
      title: 'Mystery Dish',
      cookTime: null,
      prepTime: null,
      ingredients: ['1 cup flour'],
      ratings: 4.0,
    });

    const prisma = createMockPrisma([knownTime, unknownTime]);
    const result = await searchRecipes({}, prisma, mockLogger);

    const quickResult = result.results.find((r) => r.id === 1);
    const mysteryResult = result.results.find((r) => r.id === 2);

    expect(quickResult!.totalTime).toBe('25 min');
    expect(mysteryResult!.totalTime).toBe('time not specified');
  });

  it('simplifies ingredient names in output — not raw strings', async () => {
    const recipe = makeRecipe({
      id: 1,
      title: 'Garlic Bread',
      ingredients: [
        '2 cloves garlic, minced',
        '1 cup all-purpose flour',
        '½ cup milk',
        'salt and pepper to taste',
      ],
      ratings: 4.0,
    });

    const prisma = createMockPrisma([recipe]);
    const result = await searchRecipes(
      { ingredients: ['garlic', 'flour'] },
      prisma,
      mockLogger,
    );

    const found = result.results[0]!;

    // matched ingredients come from user input, simplified
    expect(found.matchedIngredients).toEqual(['garlic', 'flour']);

    // missing ingredients should be simplified (no quantities, units, or prep notes)
    expect(found.missingIngredients).toContain('milk');
    expect(found.missingIngredients).toContain('salt and pepper');
    // Should NOT contain raw strings
    expect(found.missingIngredients).not.toContain('½ cup milk');
    expect(found.missingIngredients).not.toContain('salt and pepper to taste');
  });
});

describe('getRecipeById', () => {
  it('returns recipe when found', async () => {
    const recipe = makeRecipe({
      id: 42,
      title: 'Found Recipe',
      ingredients: ['1 cup rice', '2 cloves garlic, minced'],
      ratings: 4.5,
    });

    const prisma = createMockPrisma([recipe]);
    const result = await getRecipeById(42, prisma, mockLogger);

    expect(result).toEqual(recipe);
    expect(vi.mocked(prisma.recipe.findUnique)).toHaveBeenCalledWith({
      where: { id: 42 },
    });
  });

  it('throws NotFoundError when recipe does not exist', async () => {
    const prisma = createMockPrisma([]);

    await expect(getRecipeById(999, prisma, mockLogger)).rejects.toThrow(
      expect.objectContaining({
        name: 'NotFoundError',
        message: 'Recipe 999 not found',
      }),
    );
  });
});
