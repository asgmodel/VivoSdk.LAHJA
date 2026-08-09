import { VivoConversationClient } from './VivoConversationClient.js';
import type { VivoConversationConfig } from './types.js';

export function createVivoConversation(config: VivoConversationConfig): VivoConversationClient {
  return new VivoConversationClient(config);
}

export { VivoConversationClient } from './VivoConversationClient.js';
export { VivoComponent, VivoConversationUI, createVivoComponent, showVivo, createVivoConversationUI } from './ui/VivoConversationUI.js';
export type { VivoComponentOptions, VivoConversationUIOptions, VivoComponentInterviewDefaults } from './ui/VivoConversationUI.js';
export { buildConversationPrompt, mergeConversationContext, normalizeConversationContext, normalizeInterviewContext } from './context.js';
export { normalizeChatHistory, resumeChatHistory, createChatHistoryEntry, serializeChatHistory } from './history.js';
export { normalizeKeyPass, buildKeyPassInstruction } from './keypass.js';
export { normalizeTurnTaking, createFloor } from './turnTaking.js';
export { SessionRecoveryStore, normalizeSessionPersistence } from './sessionPersistence.js';
export { enableLegacyDomBridge } from './compat/legacyDomBridge.js';
export type { LegacyDomBridgeOptions } from './compat/legacyDomBridge.js';
export { GoogleGenAIAdapter } from './adapters/GoogleGenAIAdapter.js';
export type { GoogleGenAIAdapterConfig, GoogleGenAICompatibleClient } from './adapters/GoogleGenAIAdapter.js';
export { VivoConversationError } from './core/errors.js';
export type { ConversationAdapter, AdapterCallbacks, AdapterConnectContext } from './adapters/ConversationAdapter.js';
export type * from './types.js';
