export class VivoConversationError extends Error {
    code;
    source;
    recoverable;
    cause;
    constructor(payload) {
        super(payload.message);
        this.name = 'VivoConversationError';
        this.code = payload.code;
        this.source = payload.source;
        this.recoverable = payload.recoverable;
        this.cause = payload.cause;
    }
    toPayload() {
        return {
            code: this.code,
            message: this.message,
            source: this.source,
            recoverable: this.recoverable,
            cause: this.cause
        };
    }
}
export function normalizeError(error, fallback) {
    if (error instanceof VivoConversationError)
        return error;
    const message = error instanceof Error ? error.message : fallback.message ?? String(error);
    return new VivoConversationError({ ...fallback, message, cause: error });
}
//# sourceMappingURL=errors.js.map