import { describe, it, expect } from 'vitest';
import { buildSystemPrompt } from './system-prompt.js';
import { ConversationContext } from './agent.types.js';

function emptyContext(): ConversationContext {
  return {
    ingredients: [],
    constraints: {},
    rejectedRecipeIds: [],
    shownRecipeIds: [],
    lastRecipePool: [],
  };
}

describe('buildSystemPrompt', () => {
  it('returns base prompt for empty context', () => {
    const prompt = buildSystemPrompt(emptyContext());

    expect(prompt).toContain('recipe search assistant');
    expect(prompt).toContain('search_recipes');
    expect(prompt).not.toContain('Current conversation context');
  });

  it('includes accumulated ingredients', () => {
    const ctx = emptyContext();
    ctx.ingredients = ['chicken', 'garlic'];

    const prompt = buildSystemPrompt(ctx);

    expect(prompt).toContain('**Ingredients the user has:** chicken, garlic');
  });

  it('includes all constraint types', () => {
    const ctx = emptyContext();
    ctx.constraints = { maxTime: 30, category: 'Pasta Recipes', minRating: 4 };

    const prompt = buildSystemPrompt(ctx);

    expect(prompt).toContain('max time: 30 minutes');
    expect(prompt).toContain('category: Pasta Recipes');
    expect(prompt).toContain('min rating: 4');
  });

  it('includes rejected recipe titles from pool', () => {
    const ctx = emptyContext();
    ctx.lastRecipePool = [
      { id: 1, title: 'Bad Soup', category: '', totalTime: '', rating: 0, matchedIngredients: [], missingIngredients: [], coverage: 0 },
      { id: 2, title: 'Good Pasta', category: '', totalTime: '', rating: 0, matchedIngredients: [], missingIngredients: [], coverage: 0 },
    ];
    ctx.rejectedRecipeIds = [1];

    const prompt = buildSystemPrompt(ctx);

    expect(prompt).toContain('Bad Soup (id: 1)');
    expect(prompt).toContain('NEVER suggest again');
  });

  it('shows remaining pool count and titles', () => {
    const ctx = emptyContext();
    ctx.lastRecipePool = [
      { id: 1, title: 'Recipe A', category: '', totalTime: '', rating: 0, matchedIngredients: [], missingIngredients: [], coverage: 0 },
      { id: 2, title: 'Recipe B', category: '', totalTime: '', rating: 0, matchedIngredients: [], missingIngredients: [], coverage: 0 },
    ];
    ctx.shownRecipeIds = [1];

    const prompt = buildSystemPrompt(ctx);

    expect(prompt).toContain('Recipes remaining in pool (1)');
    expect(prompt).toContain('Recipe B (id: 2)');
    expect(prompt).not.toContain('Recipe A (id: 1)');
  });

  it('shows pool exhausted message when all recipes shown or rejected', () => {
    const ctx = emptyContext();
    ctx.lastRecipePool = [
      { id: 1, title: 'Only Recipe', category: '', totalTime: '', rating: 0, matchedIngredients: [], missingIngredients: [], coverage: 0 },
    ];
    ctx.shownRecipeIds = [1];

    const prompt = buildSystemPrompt(ctx);

    expect(prompt).toContain('Pool exhausted');
    expect(prompt).toContain('try different ingredients');
  });

  it('includes tool descriptions in base prompt', () => {
    const prompt = buildSystemPrompt(emptyContext());

    expect(prompt).toContain('search_recipes');
    expect(prompt).toContain('get_recipe_details');
    expect(prompt).toContain('update_context');
  });
});
