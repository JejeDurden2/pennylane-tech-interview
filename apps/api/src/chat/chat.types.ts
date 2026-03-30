import { z } from 'zod';

export const ChatBodySchema = z.object({
  message: z.string().min(1),
  sessionId: z.string().min(1),
});

export type ChatBody = z.infer<typeof ChatBodySchema>;

const RecipeSchema = z.object({
  id: z.number(),
  title: z.string(),
  category: z.string(),
  totalTime: z.string(),
  rating: z.number(),
  matchedIngredients: z.array(z.string()),
  missingIngredients: z.array(z.string()),
  coverage: z.number(),
});

export const ChatResponseSchema = z.object({
  reply: z.string(),
  recipes: z.array(RecipeSchema),
  sessionId: z.string(),
});

export type ChatResponseType = z.infer<typeof ChatResponseSchema>;
