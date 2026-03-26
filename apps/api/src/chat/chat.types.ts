import { Type, Static } from '@sinclair/typebox';

export const ChatBodySchema = Type.Object({
  message: Type.String({ minLength: 1 }),
  sessionId: Type.String({ minLength: 1 }),
});

export type ChatBody = Static<typeof ChatBodySchema>;

const RecipeSchema = Type.Object({
  id: Type.Number(),
  title: Type.String(),
  category: Type.String(),
  totalTime: Type.String(),
  rating: Type.Number(),
  matchedIngredients: Type.Array(Type.String()),
  missingIngredients: Type.Array(Type.String()),
  coverage: Type.Number(),
});

export const ChatResponseSchema = Type.Object({
  reply: Type.String(),
  recipes: Type.Array(RecipeSchema),
  sessionId: Type.String(),
});

export type ChatResponseType = Static<typeof ChatResponseSchema>;
