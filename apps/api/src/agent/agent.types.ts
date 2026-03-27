import { SearchResult } from '../recipe/recipe.types.js';

export interface ConversationContext {
  ingredients: string[];
  constraints: {
    maxTime?: number;
    category?: string;
    minRating?: number;
  };
  rejectedRecipeIds: number[];
  shownRecipeIds: number[];
  lastRecipePool: SearchResult[];
}

export interface AgentResponse {
  reply: string;
  recipes: SearchResult[];
}

export function getAvailablePool(context: ConversationContext): SearchResult[] {
  const excluded = new Set([...context.shownRecipeIds, ...context.rejectedRecipeIds]);
  return context.lastRecipePool.filter((r) => !excluded.has(r.id));
}
