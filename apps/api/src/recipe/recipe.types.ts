export interface SearchParams {
  ingredients?: string[];
  maxTime?: number;
  category?: string;
  minRating?: number;
  maxResults?: number;
}

/** Optimized for LLM consumption */
export interface SearchResult {
  id: number;
  title: string;
  category: string;
  totalTime: string;
  rating: number;
  matchedIngredients: string[];
  missingIngredients: string[];
  coverage: number;
}

export interface SearchResponse {
  results: SearchResult[];
  totalMatches: number;
}
