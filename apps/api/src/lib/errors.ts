export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500,
    public readonly code: string = 'INTERNAL_ERROR',
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string | number) {
    super(`${resource} ${id} not found`, 404, 'NOT_FOUND');
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400, 'VALIDATION_ERROR');
  }
}

export class ToolExecutionError extends AppError {
  constructor(toolName: string, reason: string) {
    super(`Tool ${toolName} failed: ${reason}`, 502, 'TOOL_EXECUTION_ERROR');
  }
}

export class UpstreamError extends AppError {
  constructor(service: string, reason: string) {
    super(`${service} error: ${reason}`, 502, 'UPSTREAM_ERROR');
  }
}

export function extractErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'unknown error';
}
