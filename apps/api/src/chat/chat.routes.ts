import { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ChatBodySchema, ChatResponseSchema } from './chat.types.js';
import { handleMessage } from './chat.service.js';

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.withTypeProvider<ZodTypeProvider>().post(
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
