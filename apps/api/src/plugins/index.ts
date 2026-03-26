import { FastifyInstance } from 'fastify';
import prismaPlugin from './prisma.js';
import corsPlugin from './cors.js';
import rateLimitPlugin from './rate-limit.js';
import { errorHandler } from './error-handler.js';

export async function registerPlugins(app: FastifyInstance): Promise<void> {
  await app.register(prismaPlugin);
  await app.register(corsPlugin);
  await app.register(rateLimitPlugin);
  await errorHandler(app);
}
