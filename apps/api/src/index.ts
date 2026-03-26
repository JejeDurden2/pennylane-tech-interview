import Fastify from 'fastify';
import { config } from './lib/config.js';
import { logger } from './lib/logger.js';

const app = Fastify({ logger });

app.get('/health', async () => {
  return { status: 'ok' };
});

const start = async () => {
  try {
    await app.listen({ port: config.port, host: '::' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
