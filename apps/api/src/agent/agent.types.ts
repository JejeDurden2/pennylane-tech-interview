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
