import type { ErrorPayload } from '../types.js';
export declare class VivoConversationError extends Error {
    readonly code: string;
    readonly source: ErrorPayload['source'];
    readonly recoverable: boolean;
    readonly cause?: unknown;
    constructor(payload: ErrorPayload);
    toPayload(): ErrorPayload;
}
export declare function normalizeError(error: unknown, fallback: Omit<ErrorPayload, 'message' | 'cause'> & {
    message?: string;
}): VivoConversationError;
//# sourceMappingURL=errors.d.ts.map