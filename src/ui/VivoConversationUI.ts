import type { VivoConversationClient } from '../VivoConversationClient.js';
import type { ConversationContext, ConversationState, InterviewContext, SpeakerProfile } from '../types.js';
import { mergeConversationContext } from '../context.js';

export interface VivoComponentInterviewDefaults extends InterviewContext {
  prompt?: string;
  language?: string;
  dialect?: string;
  keywords?: string[];
  speaker?: SpeakerProfile;
}

export interface VivoComponentOptions {
  client: VivoConversationClient;
  container: HTMLElement | string;
  title?: string;
  subtitle?: string;
  showTimer?: boolean;
  showLevels?: boolean;
  /** Show live user/assistant streaming transcript in the component. Default true. */
  showTranscript?: boolean;
  /** Show the screen sharing control and indicator. Default false. */
  showScreenShare?: boolean;
  autoAttachStream?: boolean;
  startLabel?: string;
  endLabel?: string;
  /** conversation = direct call UI, interview = professional interview setup + call UI. */
  variant?: 'conversation' | 'interview';
  /** Show the interview creation panel before the live session. */
  showInterviewSetup?: boolean;
  /** Initial structured settings for the interview form/session. */
  interview?: VivoComponentInterviewDefaults;
  /** Optional context merged into every session launched by this component. */
  context?: ConversationContext;
  /** Called immediately before a session starts with the final merged context. */
  onBeforeStart?: (context: ConversationContext) => void | Promise<void>;
}

/** @deprecated Use VivoComponentOptions. */
export type VivoConversationUIOptions = VivoComponentOptions;

function resolveContainer(value: HTMLElement | string): HTMLElement {
  if (typeof value !== 'string') return value;
  const element = document.querySelector<HTMLElement>(value);
  if (!element) throw new Error(`Vivo container not found: ${value}`);
  return element;
}

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function parseList(value: string): string[] {
  return value.split(/[\n,]/g).map((item) => item.trim()).filter(Boolean);
}

function esc(value?: string): string {
  return (value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]!));
}

function icon(name: 'mic' | 'video' | 'end' | 'switch'): string {
  const common = 'width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  if (name === 'mic') return `<svg ${common}><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/></svg>`;
  if (name === 'video') return `<svg ${common}><path d="m16 10 4.5-2.5v9L16 14"/><rect x="3" y="6" width="13" height="12" rx="2"/></svg>`;
  if (name === 'switch') return `<svg ${common}><path d="M7 7h11l-3-3"/><path d="m18 7-3 3"/><path d="M17 17H6l3 3"/><path d="m6 17 3-3"/></svg>`;
  return `<svg ${common}><path d="M6.6 6.6c3-3 7.8-3 10.8 0l1.4 1.4-3.5 3.5-1.4-1.4a2.7 2.7 0 0 0-3.8 0L8.7 11.5 5.2 8Z"/><path d="m5.2 8-2 2c4.9 6.7 12.7 6.7 17.6 0l-2-2"/></svg>`;
}

const STYLE = `
.vivo-ui{--vivo-bg:#0c0d10;--vivo-panel:#15171b;--vivo-line:rgba(255,255,255,.10);--vivo-text:#f7f7f8;--vivo-muted:#a6a9b0;--vivo-danger:#ef4444;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:var(--vivo-bg);color:var(--vivo-text);border:1px solid var(--vivo-line);border-radius:24px;overflow:hidden;min-height:560px;position:relative;box-shadow:0 24px 60px rgba(0,0,0,.25)}
.vivo-ui *{box-sizing:border-box}.vivo-stage{position:relative;min-height:560px;background:radial-gradient(circle at 50% 25%,#22252b 0,#111318 40%,#0c0d10 75%);display:flex;align-items:center;justify-content:center}.vivo-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1);opacity:.72}.vivo-overlay{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.18),rgba(0,0,0,.05) 50%,rgba(0,0,0,.68))}.vivo-top{position:absolute;left:0;right:0;top:0;padding:22px 24px;display:flex;justify-content:space-between;align-items:center;z-index:4}.vivo-brand{display:flex;gap:10px;align-items:center}.vivo-dot{width:10px;height:10px;border-radius:999px;background:#737780;box-shadow:0 0 0 6px rgba(255,255,255,.05)}.vivo-brand strong{font-size:15px;letter-spacing:.2px}.vivo-brand span{display:block;color:var(--vivo-muted);font-size:12px;margin-top:2px}.vivo-time{font-variant-numeric:tabular-nums;color:#d5d7db;font-size:13px;background:rgba(10,10,12,.48);border:1px solid var(--vivo-line);padding:8px 11px;border-radius:999px;backdrop-filter:blur(14px)}
.vivo-center{position:relative;z-index:2;text-align:center;padding:32px}.vivo-orb{width:128px;height:128px;border-radius:999px;margin:0 auto 22px;display:grid;place-items:center;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.13);backdrop-filter:blur(18px);transition:.25s ease;box-shadow:inset 0 0 40px rgba(255,255,255,.03)}.vivo-orb::before{content:"";width:58px;height:58px;border-radius:999px;background:rgba(255,255,255,.82);transform:scale(var(--vivo-level,.7));transition:transform 80ms linear,opacity .2s;opacity:.92}.vivo-ui[data-status="listening"] .vivo-orb{box-shadow:0 0 0 14px rgba(255,255,255,.025),0 0 0 30px rgba(255,255,255,.015)}.vivo-ui[data-status="speaking"] .vivo-orb{box-shadow:0 0 0 14px rgba(255,255,255,.055),0 0 60px rgba(255,255,255,.13)}.vivo-status{font-size:25px;font-weight:600;letter-spacing:-.02em}.vivo-status-sub{color:var(--vivo-muted);font-size:13px;margin-top:8px}.vivo-live-text{max-width:620px;margin:16px auto 0;min-height:42px;color:#eceef1;font-size:14px;line-height:1.65;padding:10px 14px;border-radius:14px;background:rgba(0,0,0,.20);border:1px solid rgba(255,255,255,.07);backdrop-filter:blur(12px)}.vivo-live-text small{display:block;color:var(--vivo-muted);font-size:10px;text-transform:uppercase;letter-spacing:.08em;margin-bottom:3px}.vivo-levels{display:flex;gap:8px;justify-content:center;margin-top:18px}.vivo-meter{width:90px;height:4px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}.vivo-meter>i{display:block;height:100%;width:0;background:#fff;border-radius:99px;transition:width 80ms linear}.vivo-bottom{position:absolute;left:0;right:0;bottom:0;padding:24px;z-index:3;display:flex;justify-content:center}.vivo-controls{display:flex;gap:10px;padding:8px;background:rgba(13,14,17,.68);border:1px solid var(--vivo-line);border-radius:999px;backdrop-filter:blur(16px)}.vivo-btn{appearance:none;border:0;width:48px;height:48px;border-radius:999px;display:grid;place-items:center;background:rgba(255,255,255,.09);color:#fff;cursor:pointer;transition:.18s ease}.vivo-btn:hover{background:rgba(255,255,255,.16);transform:translateY(-1px)}.vivo-btn[aria-pressed="false"]{opacity:.55}.vivo-btn.vivo-end{background:var(--vivo-danger)}.vivo-btn.vivo-start{width:auto;padding:0 20px;font-weight:600;background:#fff;color:#101114}.vivo-btn:disabled{opacity:.38;cursor:not-allowed;transform:none}.vivo-hidden{display:none!important}
.vivo-setup{position:absolute;inset:0;z-index:6;padding:76px 22px 22px;background:linear-gradient(180deg,rgba(12,13,16,.94),rgba(12,13,16,.99));overflow:auto}.vivo-setup-card{max-width:820px;margin:0 auto;background:rgba(255,255,255,.045);border:1px solid var(--vivo-line);border-radius:20px;padding:22px}.vivo-setup-head{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;margin-bottom:18px}.vivo-setup-head h3{margin:0;font-size:20px}.vivo-setup-head p{margin:6px 0 0;color:var(--vivo-muted);font-size:13px}.vivo-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.vivo-field{display:flex;flex-direction:column;gap:7px}.vivo-field.vivo-span{grid-column:1/-1}.vivo-field label{font-size:12px;color:#d9dbe0}.vivo-field input,.vivo-field select,.vivo-field textarea{width:100%;border:1px solid var(--vivo-line);border-radius:11px;background:#101216;color:#f7f7f8;padding:11px 12px;outline:none;font:inherit;font-size:13px}.vivo-field textarea{resize:vertical;min-height:82px}.vivo-field input:focus,.vivo-field select:focus,.vivo-field textarea:focus{border-color:rgba(255,255,255,.28)}.vivo-form-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:17px}.vivo-secondary{background:rgba(255,255,255,.08);color:#fff;border:1px solid var(--vivo-line);border-radius:11px;padding:11px 15px;cursor:pointer}.vivo-primary{background:#fff;color:#111;border:0;border-radius:11px;padding:11px 17px;font-weight:650;cursor:pointer}.vivo-context-chip{display:inline-flex;align-items:center;border:1px solid var(--vivo-line);border-radius:999px;padding:5px 9px;font-size:11px;color:#d9dbe0;margin:4px 4px 0 0;background:rgba(255,255,255,.04)}
@media(max-width:640px){.vivo-ui,.vivo-stage{min-height:520px;border-radius:0}.vivo-top{padding:18px}.vivo-orb{width:108px;height:108px}.vivo-status{font-size:22px}.vivo-bottom{padding:18px}.vivo-btn{width:46px;height:46px}.vivo-form-grid{grid-template-columns:1fr}.vivo-setup{padding:70px 12px 12px}.vivo-setup-card{padding:16px}.vivo-field.vivo-span{grid-column:auto}}
.vivo-controls.vivo-screen-controls{flex-wrap:wrap;justify-content:center}.vivo-btn.vivo-screen-share{width:auto;padding:0 12px;white-space:nowrap}.vivo-screen-share[data-sharing="true"]{background:#8b2626}.vivo-screen-status:not(:empty){display:inline-block;margin-top:12px;padding:6px 10px;border-radius:999px;background:#8b2626;color:#fff;font-size:13px;font-weight:600}
`;

export class VivoComponent {
  private readonly client: VivoConversationClient;
  private readonly root: HTMLElement;
  private readonly video: HTMLVideoElement;
  private readonly statusEl: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private readonly timerEl: HTMLElement;
  private readonly micBtn: HTMLButtonElement;
  private readonly cameraBtn: HTMLButtonElement;
  private readonly switchBtn: HTMLButtonElement;
  private readonly screenBtn: HTMLButtonElement | null;
  private readonly screenStatus: HTMLElement | null;
  private readonly endBtn: HTMLButtonElement;
  private readonly startBtn: HTMLButtonElement;
  private readonly inputMeter: HTMLElement;
  private readonly outputMeter: HTMLElement;
  private readonly setupEl: HTMLElement | null;
  private readonly liveTextEl: HTMLElement;
  private readonly liveRoleEl: HTMLElement;
  private readonly unsubs: Array<() => void> = [];
  private timer: number | null = null;
  private screenPickerOpen = false;
  private destroyed = false;

  constructor(private readonly options: VivoComponentOptions) {
    this.client = options.client;
    const container = resolveContainer(options.container);
    const style = document.createElement('style');
    style.textContent = STYLE;
    const withSetup = (options.variant === 'interview' || options.showInterviewSetup === true) && options.showInterviewSetup !== false;
    this.root = document.createElement('section');
    this.root.className = 'vivo-ui';
    this.root.dataset.status = 'idle';
    const screenStatus = options.showScreenShare ? '<div class="vivo-screen-status" role="status"></div>' : '';
    const screenButton = options.showScreenShare ? '<button type="button" class="vivo-btn vivo-screen-share vivo-hidden" data-action="screen">Share screen</button>' : '';
    this.root.innerHTML = `
      <div class="vivo-stage">
        <video class="vivo-video" autoplay playsinline muted></video><div class="vivo-overlay"></div>
        <header class="vivo-top"><div class="vivo-brand"><i class="vivo-dot"></i><div><strong data-vivo-title></strong><span data-vivo-subtitle></span></div></div><div class="vivo-time">00:00:00</div></header>
        <main class="vivo-center"><div class="vivo-orb"></div><div class="vivo-status">Ready</div><div class="vivo-status-sub">Start a conversation</div>${screenStatus}<div class="vivo-live-text ${options.showTranscript === false ? 'vivo-hidden' : ''}"><small data-vivo-live-role>Live transcript</small><span data-vivo-live-text>Waiting for speech…</span></div><div class="vivo-levels ${options.showLevels === false ? 'vivo-hidden' : ''}"><div class="vivo-meter"><i data-meter="input"></i></div><div class="vivo-meter"><i data-meter="output"></i></div></div></main>
        <footer class="vivo-bottom"><div class="vivo-controls${options.showScreenShare ? ' vivo-screen-controls' : ''}"><button class="vivo-btn" data-action="mic" aria-label="Microphone" aria-pressed="true">${icon('mic')}</button><button class="vivo-btn" data-action="camera" aria-label="Camera" aria-pressed="true">${icon('video')}</button><button class="vivo-btn" data-action="switch" aria-label="Switch camera">${icon('switch')}</button>${screenButton}<button class="vivo-btn vivo-end vivo-hidden" data-action="end" aria-label="End conversation">${icon('end')}</button><button class="vivo-btn vivo-start" data-action="start">${esc(options.startLabel ?? (withSetup ? 'Configure interview' : 'Start'))}</button></div></footer>
        <input id="LAHJA.C.ID.SESSION" type="hidden" value="00:00" /><input id="LAHJA.C.ID.SPEAKING" type="hidden" value="00:00" />
        ${withSetup ? this.setupMarkup() : ''}
      </div>`;
    container.replaceChildren(style, this.root);
    this.root.querySelector<HTMLElement>('[data-vivo-title]')!.textContent = options.title ?? 'Vivo';
    this.root.querySelector<HTMLElement>('[data-vivo-subtitle]')!.textContent = options.subtitle ?? (options.variant === 'interview' ? 'AI Interview' : 'Voice & Video Conversation');

    this.video = this.root.querySelector('.vivo-video')!;
    this.statusEl = this.root.querySelector('.vivo-status')!;
    this.subtitleEl = this.root.querySelector('.vivo-status-sub')!;
    this.timerEl = this.root.querySelector('.vivo-time')!;
    this.micBtn = this.root.querySelector('[data-action="mic"]')!;
    this.cameraBtn = this.root.querySelector('[data-action="camera"]')!;
    this.switchBtn = this.root.querySelector('[data-action="switch"]')!;
    this.screenBtn = this.root.querySelector('[data-action="screen"]');
    this.screenStatus = this.root.querySelector('.vivo-screen-status');
    this.endBtn = this.root.querySelector('[data-action="end"]')!;
    this.startBtn = this.root.querySelector('[data-action="start"]')!;
    this.inputMeter = this.root.querySelector('[data-meter="input"]')!;
    this.outputMeter = this.root.querySelector('[data-meter="output"]')!;
    this.setupEl = this.root.querySelector('.vivo-setup');
    this.liveTextEl = this.root.querySelector('[data-vivo-live-text]')!;
    this.liveRoleEl = this.root.querySelector('[data-vivo-live-role]')!;

    this.bindControls();
    this.bindClient();
    this.render(this.client.getState());
  }

  /** Programmatically opens the interview creation form when enabled. */
  showSetup(): void { this.setupEl?.classList.remove('vivo-hidden'); }
  hideSetup(): void { this.setupEl?.classList.add('vivo-hidden'); }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const off of this.unsubs) off();
    if (this.timer !== null) window.clearInterval(this.timer);
    this.video.srcObject = null;
    this.root.remove();
  }

  private setupMarkup(): string {
    const i = this.options.interview ?? {};
    return `<div class="vivo-setup"><div class="vivo-setup-card">
      <div class="vivo-setup-head"><div><h3>Create Vivo Interview</h3><p>Configure the prompt, dialect, interviewer persona and interview focus for this session.</p></div></div>
      <div class="vivo-form-grid">
        <div class="vivo-field"><label>Interview title</label><input data-vivo-field="title" value="${esc(i.title)}" placeholder="Senior Software Engineer" /></div>
        <div class="vivo-field"><label>Position / topic</label><input data-vivo-field="position" value="${esc(i.position)}" placeholder="Backend Engineering" /></div>
        <div class="vivo-field"><label>Language</label><input data-vivo-field="language" value="${esc(i.language ?? 'ar-SA')}" placeholder="ar-SA" /></div>
        <div class="vivo-field"><label>Dialect</label><input data-vivo-field="dialect" value="${esc(i.dialect ?? 'najdi')}" placeholder="najdi" /></div>
        <div class="vivo-field"><label>Speaker role</label><select data-vivo-field="role"><option value="interviewer">Interviewer</option><option value="assistant">Assistant</option><option value="coach">Coach</option><option value="host">Host</option><option value="custom">Custom</option></select></div>
        <div class="vivo-field"><label>Voice / speaker ID</label><input data-vivo-field="voice" value="${esc(i.speaker?.voice)}" placeholder="Provider voice name" /></div>
        <div class="vivo-field"><label>Duration (minutes)</label><input data-vivo-field="duration" type="number" min="1" max="240" value="${i.durationMinutes ?? 30}" /></div>
        <div class="vivo-field"><label>Interview type</label><select data-vivo-field="type"><option value="job">Job</option><option value="technical">Technical</option><option value="behavioral">Behavioral</option><option value="screening">Screening</option><option value="practice">Practice</option><option value="custom">Custom</option></select></div>
        <div class="vivo-field vivo-span"><label>Session prompt</label><textarea data-vivo-field="prompt" placeholder="Describe how Vivo should conduct this interview...">${esc(i.prompt)}</textarea></div>
        <div class="vivo-field vivo-span"><label>Keywords</label><input data-vivo-field="keywords" value="${esc((i.keywords ?? []).join(', '))}" placeholder="leadership, .NET, architecture, communication" /></div>
        <div class="vivo-field vivo-span"><label>Objectives</label><textarea data-vivo-field="objectives" placeholder="One objective per line">${esc((i.objectives ?? []).join('\n'))}</textarea></div>
        <div class="vivo-field vivo-span"><label>Suggested questions</label><textarea data-vivo-field="questions" placeholder="One question per line">${esc((i.questions ?? []).join('\n'))}</textarea></div>
        <div class="vivo-field vivo-span"><label>Evaluation criteria</label><input data-vivo-field="criteria" value="${esc((i.evaluationCriteria ?? []).join(', '))}" placeholder="clarity, technical depth, problem solving" /></div>
      </div>
      <div class="vivo-form-actions"><button class="vivo-secondary" data-action="setup-close">Close</button><button class="vivo-primary" data-action="setup-start">Start interview</button></div>
    </div></div>`;
  }

  private field(name: string): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null {
    return this.root.querySelector(`[data-vivo-field="${name}"]`);
  }

  private buildContextFromSetup(): ConversationContext {
    const value = (name: string) => this.field(name)?.value.trim() ?? '';
    const duration = Number(value('duration'));
    const interview: InterviewContext = {
      title: value('title') || undefined,
      position: value('position') || undefined,
      interviewType: (value('type') || 'job') as InterviewContext['interviewType'],
      durationMinutes: Number.isFinite(duration) && duration > 0 ? duration : undefined,
      objectives: parseList(value('objectives')),
      questions: parseList(value('questions')),
      evaluationCriteria: parseList(value('criteria'))
    };
    const setup: ConversationContext = {
      prompt: value('prompt') || undefined,
      language: value('language') || undefined,
      dialect: value('dialect') || undefined,
      keywords: parseList(value('keywords')),
      speaker: {
        role: (value('role') || 'interviewer') as SpeakerProfile['role'],
        voice: value('voice') || undefined,
        style: this.options.interview?.speaker?.style ?? 'professional, concise, attentive'
      },
      interview
    };
    return mergeConversationContext(mergeConversationContext(this.options.context, this.client.getContext()), setup);
  }

  private async startWithContext(context: ConversationContext): Promise<void> {
    await this.options.onBeforeStart?.(context);
    this.hideSetup();
    await this.client.session.start({ context });
  }

  private bindControls(): void {
    this.startBtn.addEventListener('click', () => {
      if (this.setupEl) this.showSetup();
      else void this.startWithContext(mergeConversationContext(this.client.getContext(), this.options.context)).catch(() => undefined);
    });
    this.endBtn.addEventListener('click', () => void this.client.session.end('ui').catch(() => undefined));
    this.micBtn.addEventListener('click', () => void this.client.microphone.toggle().catch(() => undefined));
    this.cameraBtn.addEventListener('click', () => void this.client.camera.toggle().catch(() => undefined));
    this.switchBtn.addEventListener('click', () => void this.client.camera.switch().catch(() => undefined));
    this.screenBtn?.addEventListener('click', () => {
      if (this.client.screen.getStream()) {
        this.client.screen.stop();
        return;
      }
      this.screenPickerOpen = true;
      this.renderScreenShare(this.client.getState());
      void this.client.screen.start().catch(() => undefined).finally(() => {
        this.screenPickerOpen = false;
        this.renderScreenShare(this.client.getState());
      });
    });
    this.root.querySelector('[data-action="setup-close"]')?.addEventListener('click', () => this.hideSetup());
    this.root.querySelector('[data-action="setup-start"]')?.addEventListener('click', () => void this.startWithContext(this.buildContextFromSetup()).catch(() => undefined));
  }

  private bindClient(): void {
    this.unsubs.push(this.client.on('state.changed', (state) => this.render(state)));
    if (this.screenBtn) {
      this.unsubs.push(this.client.on('screen.started', () => this.renderScreenShare(this.client.getState())));
      this.unsubs.push(this.client.on('screen.stopped', () => this.renderScreenShare(this.client.getState())));
    }
    this.unsubs.push(this.client.on('microphone.enabled', ({ stream }) => this.attachStream(stream)));
    this.unsubs.push(this.client.on('camera.enabled', ({ stream }) => this.attachStream(stream)));
    this.unsubs.push(this.client.on('audio.input.level', ({ level }) => {
      this.inputMeter.style.width = `${Math.min(100, level * 180)}%`;
      if (this.client.getState().status === 'listening') this.root.style.setProperty('--vivo-level', String(.72 + Math.min(.42, level * 1.7)));
    }));
    this.unsubs.push(this.client.on('audio.output.level', ({ level }) => {
      this.outputMeter.style.width = `${Math.min(100, level * 180)}%`;
      if (this.client.getState().status === 'speaking') this.root.style.setProperty('--vivo-level', String(.72 + Math.min(.55, level * 2)));
    }));
    this.unsubs.push(this.client.on('error', ({ message }) => { this.subtitleEl.textContent = message; }));
    this.unsubs.push(this.client.on('user.transcript.delta', ({ text }) => { this.liveRoleEl.textContent = 'You'; this.liveTextEl.textContent = text; }));
    this.unsubs.push(this.client.on('user.transcript.final', ({ text }) => { this.liveRoleEl.textContent = 'You'; this.liveTextEl.textContent = text; }));
    this.unsubs.push(this.client.on('assistant.text.delta', ({ text }) => { this.liveRoleEl.textContent = 'Vivo'; this.liveTextEl.textContent = text; }));
    this.unsubs.push(this.client.on('assistant.text.final', ({ text }) => { this.liveRoleEl.textContent = 'Vivo'; this.liveTextEl.textContent = text; }));
    this.timer = window.setInterval(() => this.updateTimer(), 250);
  }

  private attachStream(stream: MediaStream): void {
    if (this.options.autoAttachStream === false) return;
    if (this.video.srcObject !== stream) this.video.srcObject = stream;
  }

  private render(state: Readonly<ConversationState>): void {
    this.root.dataset.status = state.status;
    const active = ['connecting', 'listening', 'thinking', 'speaking', 'paused', 'reconnecting'].includes(state.status);
    this.startBtn.classList.toggle('vivo-hidden', active);
    this.endBtn.classList.toggle('vivo-hidden', !active);
    this.renderScreenShare(state);
    this.micBtn.disabled = !active; this.cameraBtn.disabled = !active || state.mode === 'audio'; this.switchBtn.disabled = !active || state.mode === 'audio';
    this.micBtn.setAttribute('aria-pressed', String(state.audio.enabled)); this.cameraBtn.setAttribute('aria-pressed', String(state.video.enabled));
    this.video.classList.toggle('vivo-hidden', state.mode === 'audio' || !state.video.enabled);
    const labels: Record<string, [string, string]> = {
      idle: ['Ready', this.options.variant === 'interview' ? 'Configure and start the interview' : 'Start a conversation'], initializing: ['Preparing', 'Checking media devices'], connecting: ['Connecting', 'Opening the live session'],
      listening: [state.activity.userSpeaking ? 'Listening to you' : 'Listening', state.activity.userSpeaking ? 'Your voice is being detected' : 'Vivo is ready for you'], thinking: ['Thinking', 'Vivo is preparing the response'], speaking: ['Speaking', 'Vivo is responding'], paused: ['Paused', 'Microphone and camera are paused'], reconnecting: ['Reconnecting', 'Restoring the live connection'], ended: ['Conversation ended', 'You can start a new session'], error: ['Something went wrong', 'Check permissions or connection']
    };
    const [title, subtitle] = labels[state.status] ?? ['Vivo', state.status]; this.statusEl.textContent = title; this.subtitleEl.textContent = subtitle;
    if (!active) this.root.style.setProperty('--vivo-level', '.7'); this.updateTimer();
  }

  private renderScreenShare(state: Readonly<ConversationState>): void {
    if (!this.screenBtn || !this.screenStatus || this.destroyed) return;
    const sharing = this.client.screen.getStream() !== null;
    const status = sharing ? 'Screen sharing is active' : '';
    if (this.screenStatus.textContent !== status) this.screenStatus.textContent = status;
    this.screenBtn.classList.toggle('vivo-hidden', !state.connected && !sharing);
    this.screenBtn.disabled = !sharing && (state.paused || this.screenPickerOpen);
    this.screenBtn.dataset.sharing = String(sharing);
    this.screenBtn.textContent = sharing ? 'Stop sharing' : 'Share screen';
  }

  private updateTimer(): void {
    if (this.options.showTimer === false) { this.timerEl.classList.add('vivo-hidden'); return; }
    const state = this.client.getState(); const end = state.endedAt ?? Date.now(); const elapsed = state.startedAt ? end - state.startedAt : 0; this.timerEl.textContent = formatDuration(elapsed);
    const listening = this.root.querySelector<HTMLInputElement>('#LAHJA\\.C\\.ID\\.SESSION'); const speaking = this.root.querySelector<HTMLInputElement>('#LAHJA\\.C\\.ID\\.SPEAKING');
    const lMs = state.activity.listeningStartedAt ? Date.now() - state.activity.listeningStartedAt : 0; const sMs = state.activity.speakingStartedAt ? Date.now() - state.activity.speakingStartedAt : 0;
    if (listening) listening.value = formatDuration(lMs).slice(3); if (speaking) speaking.value = formatDuration(sMs).slice(3);
  }
}

/** @deprecated Use VivoComponent. */
export class VivoConversationUI extends VivoComponent {}

export function createVivoComponent(options: VivoComponentOptions): VivoComponent { return new VivoComponent(options); }
export function showVivo(options: VivoComponentOptions): VivoComponent { return new VivoComponent(options); }
/** @deprecated Use createVivoComponent or showVivo. */
export function createVivoConversationUI(options: VivoConversationUIOptions): VivoConversationUI { return new VivoConversationUI(options); }
