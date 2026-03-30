import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { config } from './lib/config.js';
import { logger } from './lib/logger.js';
import { registerPlugins } from './plugins/index.js';
import { chatRoutes } from './chat/index.js';
import { recipeRoutes } from './recipe/index.js';

const app = Fastify({ logger });
app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

app.get('/health', async () => {
  return { status: 'ok' };
});

const start = async () => {
  try {
    await registerPlugins(app);
    await app.register(chatRoutes);
    await app.register(recipeRoutes);
    await app.listen({ port: config.port, host: '::' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
