import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import fp from 'fastify-plugin';
import { errorHandler } from '../plugins/error-handler.js';
import { chatRoutes } from './chat.routes.js';

// ── Mock agent ──────────────────────────────────────────────────────────────

const mockRunAgent = vi.fn();

vi.mock('../agent/index.js', () => ({
  runAgent: (...args: unknown[]) => mockRunAgent(...args),
}));

// ── Test app (Fastify + error handler + chat routes, no real DB) ────────────

let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify({ logger: false });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Minimal prisma decorator so the route handler can pass it to handleMessage
  await app.register(
    fp(async (instance) => {
      instance.decorate('prisma', {} as never);
    }, { name: 'prisma' }),
  );

  await errorHandler(app);
  await app.register(chatRoutes);
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

// ── Tests ───────────────────────────────────────────────────────────────────

describe('POST /api/chat', () => {
  it('returns 200 with reply and recipes on success', async () => {
    mockRunAgent.mockResolvedValueOnce({
      reply: 'Here are some recipes!',
      recipes: [
        {
          id: 1,
          title: 'Chicken Rice',
          category: 'Asian',
          totalTime: '25 min',
          rating: 4.5,
          matchedIngredients: ['chicken', 'rice'],
          missingIngredients: ['soy sauce'],
          coverage: 0.67,
        },
      ],
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { message: 'I have chicken and rice', sessionId: 'test-session' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.reply).toBe('Here are some recipes!');
    expect(body.recipes).toHaveLength(1);
    expect(body.recipes[0].title).toBe('Chicken Rice');
    expect(body.sessionId).toBe('test-session');
  });

  it('returns 400 for empty message', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { message: '', sessionId: 'test-session' },
    });

    expect(res.statusCode).toBe(400);
  });

  it('returns 400 for missing sessionId', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { message: 'hello' },
    });

    expect(res.statusCode).toBe(400);
  });

  it('returns 502 when agent throws UpstreamError', async () => {
    const { UpstreamError } = await import('../lib/errors.js');
    mockRunAgent.mockRejectedValueOnce(new UpstreamError('Mistral', 'rate limited'));

    const res = await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { message: 'hello', sessionId: 'test-session' },
    });

    expect(res.statusCode).toBe(502);
    expect(res.json().error).toBe('UPSTREAM_ERROR');
  });

  it('returns 500 for unexpected errors — no internals leaked', async () => {
    mockRunAgent.mockRejectedValueOnce(new Error('secret stack trace'));

    const res = await app.inject({
      method: 'POST',
      url: '/api/chat',
      payload: { message: 'hello', sessionId: 'test-session' },
    });

    expect(res.statusCode).toBe(500);
    const body = res.json();
    expect(body.message).toBe('An unexpected error occurred');
    expect(JSON.stringify(body)).not.toContain('secret stack trace');
  });
});
