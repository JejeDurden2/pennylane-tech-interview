import { ConversationContext } from './agent.types.js';

const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

interface SessionEntry {
  context: ConversationContext;
  lastAccessedAt: number;
}

const sessions = new Map<string, SessionEntry>();

setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of sessions) {
    if (now - entry.lastAccessedAt > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
}, CLEANUP_INTERVAL_MS).unref();

export function getOrCreateSession(sessionId: string): ConversationContext {
  const existing = sessions.get(sessionId);
  if (existing) {
    existing.lastAccessedAt = Date.now();
    return existing.context;
  }

  const context: ConversationContext = {
    ingredients: [],
    constraints: {},
    rejectedRecipeIds: [],
    shownRecipeIds: [],
    lastRecipePool: [],
  };
  sessions.set(sessionId, { context, lastAccessedAt: Date.now() });
  return context;
}
