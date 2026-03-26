---
paths:
  - "apps/api/src/agent/**"
  - "apps/api/src/chat/**"
---

# Agent Orchestration Rules

The agent loop is the core of the product. These rules are non-negotiable.

## Tools

### search_recipes
Parameters: `ingredients?: string[]`, `maxTime?: number`, `category?: string`, `minRating?: number`, `maxResults?: number`

Execution: Filter (SQL WHERE) → Match (count ingredient hits) → Rank (coverage score) → Return top N.

### get_recipe_details
Parameters: `recipeId: number`

Returns full recipe data.

## Loop constraints

- **Max 3 tool calls per user message.** If the LLM requests a 4th, stop and respond with results collected so far.
- **Max 1 retry per failed tool call.** Feed the validation error back to the LLM once. If the retry fails, respond gracefully: *"I couldn't find recipes matching that — could you rephrase?"*. Log double failures at `warn` level.
- **No infinite loops.** The orchestration function must have a hard iteration cap.

## Context management

Maintain a structured context object per session — not raw message history:

```typescript
interface ConversationContext {
  ingredients: string[];       // accumulated across turns
  constraints: {               // filters the user has mentioned
    maxTime?: number;
    category?: string;
    minRating?: number;
  };
  rejections: string[];        // "not that one", "too complex", etc.
  lastRecipePool: Recipe[];    // last 15 results for soft refinement
}
```

Pass this context summary in the system prompt on each turn. This keeps token usage constant regardless of conversation length.

## Soft vs hard refinement

- **Soft refinement:** user says "not that one" or "something simpler" → re-rank `lastRecipePool` in memory. No DB query, instant response.
- **Hard refinement:** user adds new ingredients or changes filters → new `search_recipes` call with updated parameters.

## Response integrity

- The agent MUST include recipe data from tool results only. It must NEVER invent recipe names, ingredients, or ratings.
- Present top 3 recipes from the pool. Include: title, time, which user ingredients match, what's missing, rating.
- If no results match, say so honestly. Never hallucinate recipes.

## Streaming

Initial version uses request/response (no SSE). The frontend shows a loading state during the full round-trip. Streaming can be added later without changing the agent logic.
