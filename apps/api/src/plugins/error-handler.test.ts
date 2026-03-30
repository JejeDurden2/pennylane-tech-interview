import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { errorHandler } from './error-handler.js';
import { NotFoundError, UpstreamError, ValidationError, ToolExecutionError } from '../lib/errors.js';

async function buildApp() {
  const app = Fastify({ logger: false });
  await errorHandler(app);
  return app;
}

describe('errorHandler', () => {
  it('maps NotFoundError to 404', async () => {
    const app = await buildApp();
    app.get('/test', () => {
      throw new NotFoundError('Recipe', 42);
    });

    const res = await app.inject({ method: 'GET', url: '/test' });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      error: 'NOT_FOUND',
      message: 'Recipe 42 not found',
    });
  });

  it('maps ValidationError to 400', async () => {
    const app = await buildApp();
    app.get('/test', () => {
      throw new ValidationError('bad input');
    });

    const res = await app.inject({ method: 'GET', url: '/test' });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('VALIDATION_ERROR');
  });

  it('maps ToolExecutionError to 502', async () => {
    const app = await buildApp();
    app.get('/test', () => {
      throw new ToolExecutionError('search_recipes', 'DB timeout');
    });

    const res = await app.inject({ method: 'GET', url: '/test' });

    expect(res.statusCode).toBe(502);
    expect(res.json().error).toBe('TOOL_EXECUTION_ERROR');
  });

  it('maps UpstreamError to 502', async () => {
    const app = await buildApp();
    app.get('/test', () => {
      throw new UpstreamError('Mistral', 'rate limited');
    });

    const res = await app.inject({ method: 'GET', url: '/test' });

    expect(res.statusCode).toBe(502);
    expect(res.json().error).toBe('UPSTREAM_ERROR');
  });

  it('returns generic 500 for unexpected errors — no stack trace leaked', async () => {
    const app = await buildApp();
    app.get('/test', () => {
      throw new Error('secret internal details');
    });

    const res = await app.inject({ method: 'GET', url: '/test' });

    expect(res.statusCode).toBe(500);
    const body = res.json();
    expect(body.message).toBe('An unexpected error occurred');
    expect(body.error).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(body)).not.toContain('secret internal details');
  });
});
