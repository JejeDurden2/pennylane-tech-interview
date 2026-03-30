import { describe, it, expect, vi, beforeEach } from 'vitest';

// Use dynamic import to isolate session state between tests
async function importSession() {
  // Reset module cache so each test group gets a fresh sessions Map
  vi.resetModules();
  return import('./session.js');
}

describe('getOrCreateSession', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a new session with empty context', async () => {
    const { getOrCreateSession } = await importSession();

    const ctx = getOrCreateSession('new-session');

    expect(ctx.ingredients).toEqual([]);
    expect(ctx.constraints).toEqual({});
    expect(ctx.rejectedRecipeIds).toEqual([]);
    expect(ctx.shownRecipeIds).toEqual([]);
    expect(ctx.lastRecipePool).toEqual([]);
  });

  it('returns the same context for the same session ID', async () => {
    const { getOrCreateSession } = await importSession();

    const ctx1 = getOrCreateSession('same-id');
    ctx1.ingredients.push('chicken');

    const ctx2 = getOrCreateSession('same-id');
    expect(ctx2.ingredients).toEqual(['chicken']);
    expect(ctx1).toBe(ctx2);
  });

  it('returns different contexts for different session IDs', async () => {
    const { getOrCreateSession } = await importSession();

    const ctx1 = getOrCreateSession('session-a');
    const ctx2 = getOrCreateSession('session-b');

    ctx1.ingredients.push('garlic');
    expect(ctx2.ingredients).toEqual([]);
  });
});
