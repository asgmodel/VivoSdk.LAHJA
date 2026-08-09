import type { ChatHistory, ChatHistoryEntry, ChatHistoryInput, ChatHistoryInputEntry, ChatHistoryResumePoint } from './types.js';

const clone = <T>(value: T): T => structuredClone(value);

/** Normalize application supplied chat history into a safe immutable shape. */
export function normalizeChatHistory(history: ChatHistoryInput | ChatHistory = []): ChatHistory {
  return history
    .filter((item) => item && typeof item.content === 'string' && item.content.trim().length > 0)
    .map((item, index) => ({
      id: item.id || `history_${index + 1}`,
      role: item.role,
      content: item.content,
      turnId: item.turnId,
      timestamp: typeof item.timestamp === 'number' && Number.isFinite(item.timestamp) ? item.timestamp : Date.now(),
      interrupted: item.interrupted,
      metadata: item.metadata ? clone(item.metadata) : undefined
    }));
}

/**
 * Return the portion of chat history that should be restored before a new live session.
 * The selected item is included, so the next live turn continues after that point.
 */
export function resumeChatHistory(history: ChatHistoryInput | ChatHistory, point?: ChatHistoryResumePoint): ChatHistory {
  const normalized = normalizeChatHistory(history);
  if (!point) return normalized;

  let index = -1;
  if (typeof point.index === 'number') index = point.index;
  else if (point.id) index = normalized.findIndex((item) => item.id === point.id);
  else if (point.turnId) index = normalized.findIndex((item) => item.turnId === point.turnId);

  if (index < 0) return normalized;
  return normalized.slice(0, Math.min(index + 1, normalized.length));
}

export function createChatHistoryEntry(input: ChatHistoryInputEntry): ChatHistoryEntry {
  return {
    id: input.id || `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    role: input.role,
    content: input.content,
    turnId: input.turnId,
    timestamp: input.timestamp ?? Date.now(),
    interrupted: input.interrupted,
    metadata: input.metadata ? clone(input.metadata) : undefined
  };
}

/** Human-readable fallback for providers that cannot accept structured previous turns. */
export function serializeChatHistory(history: ChatHistory): string {
  const normalized = normalizeChatHistory(history);
  if (!normalized.length) return '';
  return normalized.map((item) => `${item.role.toUpperCase()}: ${item.content}`).join('\n');
}
