import type { ChatHistory, ChatHistoryEntry, ChatHistoryInput, ChatHistoryInputEntry, ChatHistoryResumePoint } from './types.js';
/** Normalize application supplied chat history into a safe immutable shape. */
export declare function normalizeChatHistory(history?: ChatHistoryInput | ChatHistory): ChatHistory;
/**
 * Return the portion of chat history that should be restored before a new live session.
 * The selected item is included, so the next live turn continues after that point.
 */
export declare function resumeChatHistory(history: ChatHistoryInput | ChatHistory, point?: ChatHistoryResumePoint): ChatHistory;
export declare function createChatHistoryEntry(input: ChatHistoryInputEntry): ChatHistoryEntry;
/** Human-readable fallback for providers that cannot accept structured previous turns. */
export declare function serializeChatHistory(history: ChatHistory): string;
//# sourceMappingURL=history.d.ts.map