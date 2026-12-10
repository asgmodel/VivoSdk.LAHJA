import type { VivoConversationClient } from '../VivoConversationClient.js';
import type { ConversationContext, InterviewContext, SpeakerProfile } from '../types.js';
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
export declare class VivoComponent {
    private readonly options;
    private readonly client;
    private readonly root;
    private readonly video;
    private readonly statusEl;
    private readonly subtitleEl;
    private readonly timerEl;
    private readonly micBtn;
    private readonly cameraBtn;
    private readonly switchBtn;
    private readonly screenBtn;
    private readonly screenStatus;
    private readonly endBtn;
    private readonly startBtn;
    private readonly inputMeter;
    private readonly outputMeter;
    private readonly setupEl;
    private readonly liveTextEl;
    private readonly liveRoleEl;
    private readonly unsubs;
    private timer;
    private screenPickerOpen;
    private destroyed;
    constructor(options: VivoComponentOptions);
    /** Programmatically opens the interview creation form when enabled. */
    showSetup(): void;
    hideSetup(): void;
    destroy(): void;
    private setupMarkup;
    private field;
    private buildContextFromSetup;
    private startWithContext;
    private bindControls;
    private bindClient;
    private attachStream;
    private render;
    private renderScreenShare;
    private updateTimer;
}
/** @deprecated Use VivoComponent. */
export declare class VivoConversationUI extends VivoComponent {
}
export declare function createVivoComponent(options: VivoComponentOptions): VivoComponent;
export declare function showVivo(options: VivoComponentOptions): VivoComponent;
/** @deprecated Use createVivoComponent or showVivo. */
export declare function createVivoConversationUI(options: VivoConversationUIOptions): VivoConversationUI;
//# sourceMappingURL=VivoConversationUI.d.ts.map