import type { VivoConversationClient } from '../VivoConversationClient.js';
import type { ConversationState, ScreenCaptureRegion } from '../types.js';

export const SCREEN_SHARE_STYLE = `
.vivo-screen-toggle{width:auto;padding:0 12px;font:inherit;font-size:13px}
.vivo-screen-panel{position:absolute;inset:0;z-index:5;display:grid;place-content:center;justify-items:center;gap:12px;padding:16px;background:var(--vivo-panel);overflow:auto;text-align:center}
.vivo-screen-panel[hidden],.vivo-screen-message:empty{display:none}
.vivo-screen-preview{position:relative;max-width:100%;touch-action:none;cursor:crosshair;user-select:none}
.vivo-screen-preview video{display:block;width:auto;height:auto;max-width:100%;max-height:min(45vh,300px);pointer-events:none}
.vivo-screen-region{position:absolute;pointer-events:none;border:2px solid #fff;background:rgba(80,150,255,.24)}
.vivo-screen-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.vivo-screen-panel button:disabled{opacity:.45;cursor:not-allowed}
.vivo-screen-message{position:absolute;inset:auto 8px 0;z-index:4;text-align:center;color:#f7f7f8;font-size:12px}
`;

export const SCREEN_SHARE_BUTTON = '<button type="button" class="vivo-btn vivo-screen-toggle" data-action="screen">Share screen</button>';

export const SCREEN_SHARE_PANEL = `
  <div class="vivo-screen-panel" role="region" aria-label="Screen sharing preview" hidden>
    <div>Drag to select an area, or share the full source.</div>
    <div class="vivo-screen-preview">
      <video autoplay playsinline muted aria-label="Local screen preview"></video>
      <div class="vivo-screen-region" hidden></div>
    </div>
    <div class="vivo-screen-actions">
      <button type="button" class="vivo-secondary" data-action="screen-cancel">Cancel</button>
      <button type="button" class="vivo-secondary" data-action="screen-full">Share full source</button>
      <button type="button" class="vivo-primary" data-action="screen-area" disabled>Share selected area</button>
    </div>
  </div>
  <div class="vivo-screen-message" role="status"></div>`;

type Point = { x: number; y: number };

export class ScreenShareControls {
  private readonly button: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly preview: HTMLElement;
  private readonly video: HTMLVideoElement;
  private readonly selection: HTMLElement;
  private readonly shareArea: HTMLButtonElement;
  private readonly shareFull: HTMLButtonElement;
  private readonly cancel: HTMLButtonElement;
  private readonly message: HTMLElement;
  private readonly unsubscribe: Array<() => void>;
  private drag?: { start: Point; pointerId: number };
  private region?: ScreenCaptureRegion;
  private ownsCapture = false;

  constructor(root: HTMLElement, private readonly client: VivoConversationClient) {
    this.button = root.querySelector('[data-action="screen"]')!;
    this.panel = root.querySelector('.vivo-screen-panel')!;
    this.preview = root.querySelector('.vivo-screen-preview')!;
    this.video = this.preview.querySelector('video')!;
    this.selection = this.preview.querySelector('.vivo-screen-region')!;
    this.shareArea = root.querySelector('[data-action="screen-area"]')!;
    this.shareFull = root.querySelector('[data-action="screen-full"]')!;
    this.cancel = root.querySelector('[data-action="screen-cancel"]')!;
    this.message = root.querySelector('.vivo-screen-message')!;
    this.unsubscribe = [
      client.on('screen.changed', ({ status }) => {
        if (status === 'off') this.ownsCapture = false;
        this.message.textContent = '';
        this.render(client.getState());
      }),
      client.on('error', (error) => {
        if (error.source === 'screen') this.message.textContent = error.message;
      })
    ];

    this.button.addEventListener('click', () => {
      if (client.screen.getStatus() !== 'off') {
        client.screen.stop();
        return;
      }
      this.message.textContent = '';
      this.ownsCapture = true;
      void client.screen.start({ previewOnly: true }).catch(() => {
        if (client.screen.getStatus() === 'off') this.ownsCapture = false;
      });
    });
    this.cancel.addEventListener('click', () => { client.screen.stop(); this.button.focus(); });
    this.shareFull.addEventListener('click', () => this.confirm());
    this.shareArea.addEventListener('click', () => { if (this.region) this.confirm(this.region); });
    this.preview.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || this.drag || !this.video.videoWidth) return;
      this.preview.setPointerCapture(event.pointerId);
      this.drag = { start: this.point(event), pointerId: event.pointerId };
      this.updateRegion(undefined);
    });
    this.preview.addEventListener('pointermove', (event) => this.extendSelection(event));
    this.preview.addEventListener('pointerup', (event) => {
      this.extendSelection(event);
      if (this.drag?.pointerId === event.pointerId) this.drag = undefined;
    });
    this.preview.addEventListener('lostpointercapture', (event) => {
      if (this.drag?.pointerId === event.pointerId) this.drag = undefined;
    });
    this.preview.addEventListener('pointercancel', (event) => {
      if (this.drag?.pointerId !== event.pointerId) return;
      this.drag = undefined;
      this.updateRegion(undefined);
    });
    this.video.addEventListener('resize', () => {
      this.drag = undefined;
      this.updateRegion(undefined);
    });
  }

  render(state: Readonly<ConversationState>): void {
    const status = this.client.screen.getStatus();
    const previewing = status === 'preview';
    const connected = state.connected && !state.paused && state.status !== 'error';
    this.button.textContent = status === 'off' ? 'Share screen'
      : status === 'requesting' ? 'Cancel screen selection' : 'Stop screen sharing';
    this.button.disabled = status === 'off' && (!connected || !this.client.screen.isSupported());
    this.button.title = this.client.screen.isSupported() ? '' : 'Screen sharing is unavailable in this browser or page.';
    this.shareFull.disabled = !connected;
    this.shareArea.disabled = !connected || !this.region;
    if (this.panel.hidden === !previewing) return;
    this.panel.hidden = !previewing;
    this.video.srcObject = previewing ? this.client.screen.getStream() : null;
    this.drag = undefined;
    this.updateRegion(undefined);
    if (previewing) this.cancel.focus();
  }

  destroy(): void {
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    this.video.srcObject = null;
    if (this.ownsCapture) this.client.screen.stop();
  }

  private confirm(region?: ScreenCaptureRegion): void {
    try {
      this.client.screen.share(region);
      this.button.focus();
    } catch {
      // The SDK error event supplies the user-facing message.
    }
  }

  private point(event: PointerEvent): Point {
    const box = this.video.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)),
      y: Math.max(0, Math.min(1, (event.clientY - box.top) / box.height))
    };
  }

  private extendSelection(event: PointerEvent): void {
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;
    const start = this.drag.start;
    const end = this.point(event);
    const width = Math.abs(start.x - end.x);
    const height = Math.abs(start.y - end.y);
    this.updateRegion(width >= 0.01 && height >= 0.01
      ? { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width, height }
      : undefined);
  }

  private updateRegion(region?: ScreenCaptureRegion): void {
    this.region = region;
    const { connected, paused } = this.client.getState();
    this.shareArea.disabled = !region || !connected || paused;
    this.selection.hidden = !region;
    if (!region) return;
    this.selection.style.left = `${region.x * 100}%`;
    this.selection.style.top = `${region.y * 100}%`;
    this.selection.style.width = `${region.width * 100}%`;
    this.selection.style.height = `${region.height * 100}%`;
  }
}
