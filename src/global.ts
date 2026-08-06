import {
  createVivoConversation,
  VivoConversationClient,
  GoogleGenAIAdapter,
  VivoComponent,
  createVivoComponent,
  showVivo,
  createVivoConversationUI,
  VivoConversationUI,
  enableLegacyDomBridge
} from './index.js';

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
  (window as any).Vivo = api;
  (window as any).VivoConversation = api;
}

export default api;
