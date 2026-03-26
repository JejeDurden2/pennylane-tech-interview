---
paths:
  - "apps/api/**/*.ts"
---

# Backend Patterns

Follow these examples exactly. Every new route/service/tool must match this structure.

## Route → Service (golden path)

```typescript
// src/chat/chat.routes.ts — thin handler, no logic
import { Type, Static } from '@sinclair/typebox';
import { FastifyInstance } from 'fastify';
import { handleMessage } from './chat.service.js';

const ChatBodySchema = Type.Object({
  message: Type.String({ minLength: 1 }),
  sessionId: Type.String({ format: 'uuid' }),
});

const ChatResponseSchema = Type.Object({
  reply: Type.String(),
  recipes: Type.Array(RecipeSchema),
  sessionId: Type.String(),
});

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: Static<typeof ChatBodySchema> }>(
    '/api/chat',
    {
      schema: {
        body: ChatBodySchema,
        response: { 200: ChatResponseSchema },
      },
    },
    async (request, reply) => {
      const result = await handleMessage(request.body, request.log);
      return reply.send(result);
    },
  );
}
```

```typescript
// src/chat/chat.service.ts — all business logic lives here
import { Logger } from 'pino';
import { ChatInput, ChatResponse } from './chat.types.js';

export async function handleMessage(
  input: ChatInput,
  log: Logger,
): Promise<ChatResponse> {
  log.info({ sessionId: input.sessionId }, 'processing chat message');
  // orchestrate agent, call tools, build response
}
```

## Tool definition

```typescript
// src/agent/tools/search-recipes.tool.ts
import { z } from 'zod';

export const searchRecipesParams = z.object({
  ingredients: z.array(z.string()).optional(),
  maxTime: z.number().int().positive().optional(),
  category: z.string().optional(),
  minRating: z.number().min(0).max(5).optional(),
  maxResults: z.number().int().min(1).max(15).default(15),
});

export type SearchRecipesParams = z.infer<typeof searchRecipesParams>;

export const searchRecipesTool = {
  name: 'search_recipes',
  description: 'Search recipes by ingredients, time, category, and rating.',
  parameters: searchRecipesParams,
  execute: async (params: SearchRecipesParams, log: Logger) => {
    const validated = searchRecipesParams.parse(params); // validate LLM output
    return recipeService.search(validated, log);
  },
};
```

## Key conventions

- Pass dependencies (Prisma client, logger) as function arguments — no global singletons.
- Use Fastify plugins for CORS, rate limiting, etc. Don't reinvent the wheel.
- Use the Mistral SDK as documented — don't wrap it in custom abstractions.
