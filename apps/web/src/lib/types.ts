export type MessageRole = 'user' | 'assistant';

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

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  recipes?: SearchResult[];
}

export interface ChatResponse {
  reply: string;
  recipes: SearchResult[];
  sessionId: string;
}
