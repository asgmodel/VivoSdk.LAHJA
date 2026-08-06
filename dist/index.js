import { VivoConversationClient } from './VivoConversationClient.js';
export function createVivoConversation(config) {
    return new VivoConversationClient(config);
}
export { VivoConversationClient } from './VivoConversationClient.js';
export { VivoComponent, VivoConversationUI, createVivoComponent, showVivo, createVivoConversationUI } from './ui/VivoConversationUI.js';
export { buildConversationPrompt, mergeConversationContext, normalizeConversationContext, normalizeInterviewContext } from './context.js';
export { enableLegacyDomBridge } from './compat/legacyDomBridge.js';
export { GoogleGenAIAdapter } from './adapters/GoogleGenAIAdapter.js';
export { VivoConversationError } from './core/errors.js';
//# sourceMappingURL=index.js.map