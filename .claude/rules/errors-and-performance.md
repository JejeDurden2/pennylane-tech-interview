---
paths:
  - "apps/api/src/**"
---

# Error Handling & Performance

## Error classes (src/lib/errors.ts)

| Error class | HTTP status | When to use |
|---|---|---|
| `NotFoundError` | 404 | Recipe ID doesn't exist |
| `ValidationError` | 400 | Invalid input that passed schema validation (business rule violations) |
| `RateLimitError` | 429 | Too many requests from a single IP |
| `ToolExecutionError` | 502 | LLM tool call failed (bad params, DB error during tool execution) |
| `UpstreamError` | 502 | Mistral API unreachable or returned an error |

## Error class pattern

```typescript
export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string | number) {
    super(`${resource} ${id} not found`, 404, 'NOT_FOUND');
  }
}

export class ToolExecutionError extends AppError {
  constructor(toolName: string, reason: string) {
    super(`Tool ${toolName} failed: ${reason}`, 502, 'TOOL_EXECUTION_ERROR');
  }
}
```

## Propagation flow

```
Prisma/Mistral throws
  → Service catches & wraps in typed error (never re-throw raw errors)
  → Fastify errorHandler maps error class → HTTP status + generic message
  → Stack traces and internal details go to Pino logs only, never to the client
```

## Performance budget

**3 seconds total** from user message to response:
- LLM call: ~2s (Mistral API latency)
- DB queries: <200ms total
- Overhead (validation, serialization, network): <800ms

If we exceed 3s consistently, it's a bug — investigate and fix.

## Database query rules

- `search_recipes` must use a **single SQL query** with WHERE + ORDER BY + LIMIT. No N+1. No fetching all 10k recipes and filtering in JS.
- **Ingredient matching:** use SQL `ILIKE` with `ANY()` array, not per-ingredient subqueries. One query, one round-trip.
- **No raw SQL** (`$queryRaw`, `$queryRawUnsafe`). Use Prisma's query builder. If a query can't be expressed in Prisma, rethink the approach.

## Pool and connection limits

- `search_recipes` returns max 15 results. The LLM presents 3. The remaining 12 are kept in session context for soft refinement (re-rank without re-query).
- Prisma connection pool: max 10 connections in dev. In production, configure via `DATABASE_URL` params (`?connection_limit=10&pool_timeout=10`).
