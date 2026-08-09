import type { VivoConversationClient } from '../VivoConversationClient.js';

export interface LegacyDomBridgeOptions {
  target?: Window;
  prefix?: string;
}

/**
 * Mirrors every typed Vivo SDK event as a browser CustomEvent.
 * Dots are converted to hyphens:
 * `assistant.text.final` -> `vivo:assistant-text-final`
 * `keypass.matched` -> `vivo:keypass-matched`
 *
 * This keeps non-module and embedded integrations aligned with the complete
 * typed event surface without maintaining a second hand-written event list.
 */
export function enableLegacyDomBridge(client: VivoConversationClient, options: LegacyDomBridgeOptions = {}): () => void {
  const target = options.target ?? window;
  const prefix = options.prefix ?? 'vivo';
  return client.onAny((name, detail) => {
    const domName = `${prefix}:${String(name).replace(/\./g, '-')}`;
    target.dispatchEvent(new CustomEvent(domName, { detail }));
  });
}
