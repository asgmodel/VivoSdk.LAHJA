import type { ErrorPayload } from '../types.js';

export class VivoConversationError extends Error {
  readonly code: string;
  readonly source: ErrorPayload['source'];
  readonly recoverable: boolean;
  readonly cause?: unknown;

  constructor(payload: ErrorPayload) {
    super(payload.message);
    this.name = 'VivoConversationError';
    this.code = payload.code;
    this.source = payload.source;
    this.recoverable = payload.recoverable;
    this.cause = payload.cause;
  }

  toPayload(): ErrorPayload {
    return {
      code: this.code,
      message: this.message,
      source: this.source,
      recoverable: this.recoverable,
      cause: this.cause
    };
  }
}

export function normalizeError(
  error: unknown,
  fallback: Omit<ErrorPayload, 'message' | 'cause'> & { message?: string }
): VivoConversationError {
  if (error instanceof VivoConversationError) return error;
  const message = error instanceof Error ? error.message : fallback.message ?? String(error);
  return new VivoConversationError({ ...fallback, message, cause: error });
}
