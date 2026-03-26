import { FastifyInstance, FastifyError } from 'fastify';
import { AppError } from '../lib/errors.js';

export async function errorHandler(app: FastifyInstance): Promise<void> {
  app.setErrorHandler((error: FastifyError | AppError | Error, request, reply) => {
    if (error instanceof AppError) {
      request.log.error({ err: error, code: error.code }, error.message);
      return reply.status(error.statusCode).send({
        error: error.code,
        message: error.message,
      });
    }

    // Fastify validation errors (schema validation)
    if ('validation' in error && error.validation) {
      request.log.warn({ err: error }, 'validation error');
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Invalid request',
      });
    }

    // Unexpected errors — log full details, send generic message
    request.log.error({ err: error }, 'unhandled error');
    return reply.status(500).send({
      error: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    });
  });
}
