import type { VivoConversationClient } from '../VivoConversationClient.js';
import type { ConversationState } from '../types.js';
export declare const SCREEN_SHARE_STYLE = "\n.vivo-screen-toggle{width:auto;padding:0 12px;font:inherit;font-size:13px}\n.vivo-screen-panel{position:absolute;inset:0;z-index:5;display:grid;place-content:center;justify-items:center;gap:12px;padding:16px;background:var(--vivo-panel);overflow:auto;text-align:center}\n.vivo-screen-panel[hidden],.vivo-screen-message:empty{display:none}\n.vivo-screen-preview{position:relative;max-width:100%;touch-action:none;cursor:crosshair;user-select:none}\n.vivo-screen-preview video{display:block;width:auto;height:auto;max-width:100%;max-height:min(45vh,300px);pointer-events:none}\n.vivo-screen-region{position:absolute;pointer-events:none;border:2px solid #fff;background:rgba(80,150,255,.24)}\n.vivo-screen-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}\n.vivo-screen-panel button:disabled{opacity:.45;cursor:not-allowed}\n.vivo-screen-message{position:absolute;inset:auto 8px 0;z-index:4;text-align:center;color:#f7f7f8;font-size:12px}\n";
export declare const SCREEN_SHARE_BUTTON = "<button type=\"button\" class=\"vivo-btn vivo-screen-toggle\" data-action=\"screen\">Share screen</button>";
export declare const SCREEN_SHARE_PANEL = "\n  <div class=\"vivo-screen-panel\" role=\"region\" aria-label=\"Screen sharing preview\" hidden>\n    <div>Drag to select an area, or share the full source.</div>\n    <div class=\"vivo-screen-preview\">\n      <video autoplay playsinline muted aria-label=\"Local screen preview\"></video>\n      <div class=\"vivo-screen-region\" hidden></div>\n    </div>\n    <div class=\"vivo-screen-actions\">\n      <button type=\"button\" class=\"vivo-secondary\" data-action=\"screen-cancel\">Cancel</button>\n      <button type=\"button\" class=\"vivo-secondary\" data-action=\"screen-full\">Share full source</button>\n      <button type=\"button\" class=\"vivo-primary\" data-action=\"screen-area\" disabled>Share selected area</button>\n    </div>\n  </div>\n  <div class=\"vivo-screen-message\" role=\"status\"></div>";
export declare class ScreenShareControls {
    private readonly client;
    private readonly button;
    private readonly panel;
    private readonly preview;
    private readonly video;
    private readonly selection;
    private readonly shareArea;
    private readonly shareFull;
    private readonly cancel;
    private readonly message;
    private readonly unsubscribe;
    private drag?;
    private region?;
    private ownsCapture;
    constructor(root: HTMLElement, client: VivoConversationClient);
    render(state: Readonly<ConversationState>): void;
    destroy(): void;
    private confirm;
    private point;
    private extendSelection;
    private updateRegion;
}
//# sourceMappingURL=ScreenShareControls.d.ts.map