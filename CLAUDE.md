# CLAUDE.md — Project Guidelines

## What is this project?

A conversational recipe search agent. Users describe what ingredients they have at home via a chat interface, and an AI agent finds the most relevant recipes from a 10k recipe database.

PRDs and design rationale: @docs/prd-01-conversational-search.md, @docs/prd-02-recipe-ranking.md, @docs/prd-03-conversation-refinement.md

## Architecture

```
apps/
  web/          # Next.js frontend — chat UI
  api/          # Fastify backend — agent orchestration, search, data layer
```

Monorepo managed by pnpm workspaces. Frontend deploys to Vercel. Backend deploys to Railway (Fastify + PostgreSQL).

### Backend (apps/api/src/)
- `recipe/` — Prisma model, search/ranking query logic
- `agent/` — LLM orchestration (Mistral AI SDK), tool definitions, system prompt
- `chat/` — Fastify routes, session/context management
- `lib/` — Shared utilities (logger, errors, config)
- `plugins/` — Fastify plugins (prisma, cors, etc.)

### Frontend (apps/web/src/)
- `app/` — Next.js app router pages
- `components/` — React components (chat, recipe card, message)
- `lib/` — API client, types, utils

## Tech Stack

- **Runtime:** Node.js 20 LTS, TypeScript strict mode
- **Backend:** Fastify, Prisma, PostgreSQL, Mistral AI SDK, Pino logger
- **Frontend:** Next.js (app router), React, Tailwind CSS, shadcn/ui
- **Testing:** Vitest
- **Linting:** ESLint + Prettier
- **CI:** GitHub Actions — lint, typecheck, test on every PR

## Commands

```bash
# Install
pnpm install

# Dev
docker compose up -d                  # Start local Postgres
pnpm --filter api dev                 # Fastify on :3001
pnpm --filter web dev                 # Next.js on :3000

# Database
pnpm --filter api db:migrate          # Run Prisma migrations
pnpm --filter api db:seed             # Seed 10k recipes
pnpm --filter api prisma generate     # Regenerate Prisma client after schema changes

# Quality
pnpm lint                             # ESLint across all packages
pnpm typecheck                        # tsc --noEmit across all packages
pnpm test                             # Vitest across all packages
pnpm --filter api exec vitest run src/path/to/file.test.ts  # Single test file

# CI (runs all three — any failure blocks merge)
pnpm ci:check                         # lint + typecheck + test
```

## Environment Variables

```
# apps/api/.env.example
DATABASE_URL=postgresql://user:password@localhost:5432/recipe_agent
MISTRAL_API_KEY=your-api-key-here
PORT=3001

# apps/web/.env.example
NEXT_PUBLIC_API_URL=http://localhost:3001
```

Never commit `.env` files. Use `.env.example` with placeholders only.

## API Contract

### POST /api/chat
```typescript
// Request
{ message: string; sessionId: string; }
// Response
{ reply: string; recipes: Recipe[]; sessionId: string; }
```

### GET /api/recipes/:id
```typescript
// Response
{ id: number; title: string; ingredients: string[]; cookTime: number; prepTime: number; rating: number; category: string; image: string; }
```

## Coding Rules

- No `any`. No `@ts-ignore`. No `as` casts unless absolutely necessary (with a comment explaining why).
- No `console.log` — ever. Use Pino logger (`request.log` in routes, injected logger in services).
- No unused imports, variables, or dead code.
- Every route must have JSON schema validation (TypeBox or Zod) on request and response.
- Business logic lives in service functions, not route handlers. Handlers are thin: parse request, call service, return response.
- Never use `$queryRawUnsafe`. Prisma parameterized queries only.
- Every `findMany` must have a `take` clause. No unbounded queries.
- Use Prisma migrations (`prisma migrate dev`). Never `prisma db push` in production.
- Validate all LLM-generated tool parameters with Zod before execution. Raw LLM output never touches Prisma.
- Frontend API calls centralized in `lib/api.ts`. No fetch calls scattered in components.
- shadcn/ui components used as-is. No style overrides unless strictly necessary.
- No client-side state management library. React state + context is sufficient.

## Git

- Conventional commits: `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`
- One concern per commit.
- Never force push to main.
- PRs must pass CI before merge.

## Security

- **Prompt injection** is the main attack surface. Defense in depth: Prisma parameterized queries, Zod validation on tool params, system prompt boundaries.
- **CORS** locked to Vercel frontend domain only. No wildcards in production.
- **Rate limiting** via `@fastify/rate-limit` per IP.
- **No stack traces in responses.** Generic 500 messages to clients; details to Pino logs only.
- `.env` files in `.gitignore`. Production secrets via Railway/Vercel env var UIs only.

## Infrastructure Gotchas

- **Fastify must listen on `host: '::'`** (not `localhost` or `0.0.0.0`) or Railway returns 502s.
- **Railway watch paths:** Configure so only `apps/api/` changes trigger API rebuilds.
- **Railpack** handles builds (no Dockerfile needed). Add `apps/api/Dockerfile` only if custom build steps are required.
- **PostgreSQL** is a hard requirement (per Pennylane assignment constraints).
- **Docker Compose** at repo root provides local Postgres only. The app runs natively via `pnpm dev`.

## Data

- Source: `recipes-en.json` (10,013 recipes from allrecipes.com)
- Seed script loads JSON into PostgreSQL via Prisma
- Fields: title, ingredients (string[]), cook_time, prep_time, ratings, category, cuisine (always empty — ignore), author, image
- ~15% of recipes lack cook_time. Ingredients are raw strings with quantities ("2 cloves garlic, minced").
