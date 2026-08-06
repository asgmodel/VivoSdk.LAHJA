import type { VivoConversationClient } from '../VivoConversationClient.js';
export interface LegacyDomBridgeOptions {
    target?: Window;
    prefix?: string;
}
/**
 * Mirrors Vivo typed events as browser CustomEvents for non-module/legacy integrations.
 * Defaults to `vivo:*`, e.g. vivo:listening-started and vivo:speaking-ended.
 */
export declare function enableLegacyDomBridge(client: VivoConversationClient, options?: LegacyDomBridgeOptions): () => void;
//# sourceMappingURL=legacyDomBridge.d.ts.map