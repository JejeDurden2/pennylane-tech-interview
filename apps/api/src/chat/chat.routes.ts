import { FastifyInstance } from 'fastify';
import { ChatBodySchema, ChatResponseSchema, ChatBody } from './chat.types.js';
import { handleMessage } from './chat.service.js';

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: ChatBody }>(
    '/api/chat',
    {
      schema: {
        body: ChatBodySchema,
        response: { 200: ChatResponseSchema },
      },
    },
    async (request, reply) => {
      const result = await handleMessage(request.body, app.prisma, request.log);
      return reply.send(result);
    },
  );
}
