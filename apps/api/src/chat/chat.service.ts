import { PrismaClient } from '../generated/prisma/client.js';
import { FastifyBaseLogger } from 'fastify';
import { runAgent } from '../agent/index.js';
import { ChatBody, ChatResponseType } from './chat.types.js';

export async function handleMessage(
  input: ChatBody,
  prisma: PrismaClient,
  log: FastifyBaseLogger,
): Promise<ChatResponseType> {
  log.info({ sessionId: input.sessionId }, 'processing chat message');

  const agentResult = await runAgent(input.message, input.sessionId, prisma, log);

  return {
    reply: agentResult.reply,
    recipes: agentResult.recipes,
    sessionId: input.sessionId,
  };
}
