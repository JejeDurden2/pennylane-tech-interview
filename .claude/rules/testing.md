---
paths:
  - "**/*.test.ts"
  - "**/*.spec.ts"
---

# Testing Strategy

## Philosophy

Test **our code**, not frameworks. Don't test Fastify routing mechanics, Prisma query syntax, or Mistral's language understanding. DO test the boundary: "given this input, does our service produce the right output?"

## Unit tests (services)

- Pass dependencies (Prisma client, logger) as function arguments — makes mocking trivial.
- Mock Prisma with a plain object matching the client interface. Mock the Mistral SDK — never call the real LLM in tests.
- Test each service function's happy path + at least one error case.

```typescript
// src/recipe/recipe.service.test.ts
import { describe, it, expect, vi } from 'vitest';
import { searchRecipes } from './recipe.service.js';

describe('searchRecipes', () => {
  it('ranks by ingredient coverage, not absolute match count', async () => {
    const mockPrisma = {
      recipe: {
        findMany: vi.fn().mockResolvedValue([
          { id: 1, title: 'Simple Chicken Rice', ingredients: ['chicken', 'rice', 'salt'] },
          { id: 2, title: 'Complex Stew', ingredients: ['chicken', 'rice', 'beef', 'potato', 'carrot', 'onion', 'garlic', 'thyme', 'stock', 'wine'] },
        ]),
      },
    };

    const results = await searchRecipes(
      { ingredients: ['chicken', 'rice'] },
      mockPrisma as unknown as PrismaClient,
      mockLogger,
    );

    // Recipe 1: 2/3 match = 67% coverage → ranks first
    // Recipe 2: 2/10 match = 20% coverage → ranks second
    expect(results[0].id).toBe(1);
  });

  it('returns empty array when no ingredients match', async () => {
    const mockPrisma = {
      recipe: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const results = await searchRecipes(
      { ingredients: ['unicorn_meat'] },
      mockPrisma as unknown as PrismaClient,
      mockLogger,
    );

    expect(results).toEqual([]);
  });
});
```

## Integration tests (search + ranking — the core)

- Seed a test DB with a small, known fixture (~50 recipes covering edge cases).
- Run against a real Postgres via Docker Compose test service.
- Test ranking order, filter correctness, and empty result handling.

```typescript
// src/recipe/recipe.integration.test.ts
describe('searchRecipes (integration)', () => {
  beforeAll(async () => {
    await seedTestFixtures(prisma); // 50 known recipes
  });

  it('filters by maxTime correctly', async () => {
    const results = await searchRecipes(
      { ingredients: ['pasta'], maxTime: 20 },
      prisma,
      mockLogger,
    );

    for (const r of results) {
      expect(r.cookTime + r.prepTime).toBeLessThanOrEqual(20);
    }
  });

  it('respects maxResults cap', async () => {
    const results = await searchRecipes(
      { ingredients: ['chicken'], maxResults: 5 },
      prisma,
      mockLogger,
    );

    expect(results.length).toBeLessThanOrEqual(5);
  });
});
```

## Agent orchestration tests

- Mock the Mistral SDK to return canned tool-call sequences.
- Test: valid tool call → correct execution → formatted response.
- Test: invalid tool call → retry → success.
- Test: double failure → graceful user-facing message.
- Test: iteration cap (>3 tool calls) → early stop.

## What NOT to test

- Fastify route registration or plugin loading.
- Prisma migration mechanics.
- LLM natural language understanding (that's Mistral's problem).
- CSS / visual layout (no snapshot tests unless explicitly needed).
