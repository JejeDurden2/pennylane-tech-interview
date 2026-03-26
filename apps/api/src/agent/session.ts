import { ConversationContext } from './agent.types.js';

const sessions = new Map<string, ConversationContext>();

export function getOrCreateSession(sessionId: string): ConversationContext {
  const existing = sessions.get(sessionId);
  if (existing) return existing;

  const fresh: ConversationContext = {
    ingredients: [],
    constraints: {},
    rejections: [],
    lastRecipePool: [],
  };
  sessions.set(sessionId, fresh);
  return fresh;
}

export function updateSession(sessionId: string, context: ConversationContext): void {
  sessions.set(sessionId, context);
}
