import { createVivoConversation, VivoConversationClient, GoogleGenAIAdapter, VivoComponent, createVivoComponent, showVivo, createVivoConversationUI, VivoConversationUI, enableLegacyDomBridge } from './index.js';
const api = {
    create: createVivoConversation,
    createVivoConversation,
    VivoConversationClient,
    GoogleGenAIAdapter,
    VivoComponent,
    createComponent: createVivoComponent,
    createVivoComponent,
    showVivo,
    createUI: createVivoConversationUI,
    createVivoConversationUI,
    VivoConversationUI,
    enableLegacyDomBridge
};
if (typeof window !== 'undefined') {
    window.Vivo = api;
    window.VivoConversation = api;
}
export default api;
//# sourceMappingURL=global.js.map