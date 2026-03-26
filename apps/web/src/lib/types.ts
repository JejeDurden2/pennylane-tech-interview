export type MessageRole = 'user' | 'assistant';

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
}

export interface Recipe {
  id: number;
  title: string;
  ingredients: string[];
  cookTime: number;
  prepTime: number;
  rating: number;
  category: string;
  image: string;
}

export interface ChatResponse {
  reply: string;
  recipes: Recipe[];
  sessionId: string;
}
