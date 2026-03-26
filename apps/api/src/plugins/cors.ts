import { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fp from 'fastify-plugin';
import { config } from '../lib/config.js';

async function corsPlugin(app: FastifyInstance): Promise<void> {
  await app.register(cors, {
    origin:
      config.nodeEnv === 'production'
        ? config.corsOrigin ?? false
        : 'http://localhost:3000',
    methods: ['GET', 'POST'],
  });
}

export default fp(corsPlugin, { name: 'cors' });
