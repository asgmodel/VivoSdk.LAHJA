import { VivoConversationClient } from './VivoConversationClient.js';
export function createVivoConversation(config) {
    return new VivoConversationClient(config);
}
export { VivoConversationClient } from './VivoConversationClient.js';
export { VivoComponent, VivoConversationUI, createVivoComponent, showVivo, createVivoConversationUI } from './ui/VivoConversationUI.js';
export { buildConversationPrompt, mergeConversationContext, normalizeConversationContext, normalizeInterviewContext } from './context.js';
export { normalizeChatHistory, resumeChatHistory, createChatHistoryEntry, serializeChatHistory } from './history.js';
export { normalizeKeyPass, buildKeyPassInstruction } from './keypass.js';
export { normalizeTurnTaking, createFloor } from './turnTaking.js';
export { SessionRecoveryStore, normalizeSessionPersistence } from './sessionPersistence.js';
export { enableLegacyDomBridge } from './compat/legacyDomBridge.js';
export { GoogleGenAIAdapter } from './adapters/GoogleGenAIAdapter.js';
export { VivoConversationError } from './core/errors.js';
//# sourceMappingURL=index.js.map