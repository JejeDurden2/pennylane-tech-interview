import { config } from './config.js';
import type { FastifyServerOptions } from 'fastify';

export const logger: FastifyServerOptions['logger'] = {
  level: config.logLevel,
  transport:
    config.nodeEnv === 'development'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
};
