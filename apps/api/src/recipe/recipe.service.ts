import { PrismaClient, Prisma, Recipe } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { simplifyIngredient } from './ingredient-utils.js';
import { SearchParams, SearchResult, SearchResponse } from './recipe.types.js';
import { NotFoundError } from '../lib/errors.js';

const POOL_CEILING = 200;
const DEFAULT_MAX_RESULTS = 15;

interface ScoredResult {
  recipe: Recipe;
  matchedIngredients: string[];
  missingIngredients: string[];
  coverage: number;
  score: number;
}

function formatTotalTime(cookTime: number | null, prepTime: number | null): string {
  if (cookTime === null || prepTime === null) {
    return 'time not specified';
  }
  return `${cookTime + prepTime} min`;
}

function computeIngredientMatch(
  recipeIngredients: string[],
  userIngredients: string[],
): { matched: string[]; missing: string[]; coverage: number } {
  const matched: string[] = [];
  const matchedRecipeIndices = new Set<number>();

  for (const userIng of userIngredients) {
    const userLower = userIng.toLowerCase();
    for (let i = 0; i < recipeIngredients.length; i++) {
      if (recipeIngredients[i]!.toLowerCase().includes(userLower)) {
        matched.push(userIng);
        matchedRecipeIndices.add(i);
        break;
      }
    }
  }

  const missing: string[] = [];
  for (let i = 0; i < recipeIngredients.length; i++) {
    if (!matchedRecipeIndices.has(i)) {
      missing.push(simplifyIngredient(recipeIngredients[i]!));
    }
  }

  const coverage =
    recipeIngredients.length > 0 ? matchedRecipeIndices.size / recipeIngredients.length : 0;

  return { matched, missing, coverage };
}

export async function searchRecipes(
  params: SearchParams,
  prisma: PrismaClient,
  log: FastifyBaseLogger,
): Promise<SearchResponse> {
  const { ingredients, maxTime, category, minRating, maxResults = DEFAULT_MAX_RESULTS } = params;

  // Build Prisma where clause
  const conditions: Prisma.RecipeWhereInput[] = [];

  if (category) {
    conditions.push({ category });
  }

  if (minRating !== undefined) {
    conditions.push({ ratings: { gte: minRating } });
  }

  if (maxTime !== undefined) {
    conditions.push({ cookTime: { not: null } });
    conditions.push({ prepTime: { not: null } });
  }

  const where: Prisma.RecipeWhereInput =
    conditions.length > 0 ? { AND: conditions } : {};

  log.info({ where, ingredients, maxTime, maxResults }, 'searching recipes');

  // Fetch ranking pool
  let recipes = await prisma.recipe.findMany({
    where,
    orderBy: { ratings: 'desc' },
    take: POOL_CEILING,
  });

  // Post-filter for maxTime (precise: cookTime + prepTime <= maxTime)
  if (maxTime !== undefined) {
    recipes = recipes.filter((r) => {
      // We already filtered nulls in the Prisma query, but TS needs the check
      if (r.cookTime === null || r.prepTime === null) return false;
      return r.cookTime + r.prepTime <= maxTime;
    });
  }

  // In-memory ingredient matching and scoring
  const hasIngredients = ingredients !== undefined && ingredients.length > 0;

  const scored: ScoredResult[] = [];

  for (const recipe of recipes) {
    if (hasIngredients) {
      const match = computeIngredientMatch(recipe.ingredients, ingredients);

      // Skip recipes with zero matches when user provided ingredients
      if (match.matched.length === 0) continue;

      const simplicity = Math.max(0, 10 - recipe.ingredients.length) / 10;
      const score = match.coverage * 10 + recipe.ratings * 1 + simplicity * 0.5;

      scored.push({
        recipe,
        matchedIngredients: match.matched,
        missingIngredients: match.missing,
        coverage: match.coverage,
        score,
      });
      continue;
    }

    // No ingredients filter: all recipe ingredients are "missing" (unmatched)
    const missingIngredients = recipe.ingredients.map(simplifyIngredient);
    const simplicity = Math.max(0, 10 - recipe.ingredients.length) / 10;
    const score = recipe.ratings * 1 + simplicity * 0.5;

    scored.push({
      recipe,
      matchedIngredients: [],
      missingIngredients,
      coverage: 0,
      score,
    });
  }

  const totalMatches = scored.length;

  // Sort by score descending and take top results
  scored.sort((a, b) => b.score - a.score);
  const topResults = scored.slice(0, maxResults);

  log.info({ totalMatches, returned: topResults.length }, 'search complete');

  const results: SearchResult[] = topResults.map((s) => ({
    id: s.recipe.id,
    title: s.recipe.title,
    category: s.recipe.category,
    totalTime: formatTotalTime(s.recipe.cookTime, s.recipe.prepTime),
    rating: s.recipe.ratings,
    matchedIngredients: s.matchedIngredients.map(simplifyIngredient),
    missingIngredients: s.missingIngredients,
    coverage: Math.round(s.coverage * 100) / 100,
  }));

  return { results, totalMatches };
}

export async function getRecipeById(
  id: number,
  prisma: PrismaClient,
  log: FastifyBaseLogger,
): Promise<Recipe> {
  log.info({ recipeId: id }, 'fetching recipe by id');

  const recipe = await prisma.recipe.findUnique({ where: { id } });

  if (!recipe) {
    throw new NotFoundError('Recipe', id);
  }

  return recipe;
}
