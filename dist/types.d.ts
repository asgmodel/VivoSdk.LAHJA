import type { ConversationAdapter } from './adapters/ConversationAdapter.js';
export type ConversationMode = 'audio' | 'video';
export type SpeakerRole = 'assistant' | 'interviewer' | 'coach' | 'host' | 'custom';
export type ConversationRole = 'user' | 'assistant' | 'system';
export interface ChatHistoryEntry {
    /** Stable application/library message identifier. */
    id: string;
    /** Conversation author. */
    role: ConversationRole;
    /** Final text content for this interaction. */
    content: string;
    /** Vivo turn identifier when the item originated from a live turn. */
    turnId?: string;
    /** Unix timestamp in milliseconds. */
    timestamp: number;
    /** True when an assistant turn was interrupted by barge-in. */
    interrupted?: boolean;
    /** Application-defined values preserved across resume. */
    metadata?: Record<string, string | number | boolean | null>;
}
export type ChatHistoryInputEntry = Omit<ChatHistoryEntry, 'id' | 'timestamp'> & Partial<Pick<ChatHistoryEntry, 'id' | 'timestamp'>>;
/** Input accepted from applications; id/timestamp are generated when omitted. */
export type ChatHistoryInput = ChatHistoryInputEntry[];
/** Normalized ordered interaction array returned by Vivo. */
export type ChatHistory = ChatHistoryEntry[];
/** Select a previous item; the selected item is included and the live session continues after it. */
export interface ChatHistoryResumePoint {
    index?: number;
    id?: string;
    turnId?: string;
}
export type KeyPassSource = 'user' | 'assistant' | 'both';
/**
 * Semantic interaction rule. The application owns `key`; `prompt` explains
 * to the realtime model when that key should be emitted.
 */
export interface KeyPassDefinition<T = unknown> {
    key: string;
    prompt: string;
    /** Which side of the conversation may satisfy this rule. Default: both. */
    source?: KeyPassSource;
    /** Only accept detections based on a completed/final semantic decision. Default: true. */
    finalOnly?: boolean;
    /** Minimum provider/model confidence from 0..1. Default: 0.8. */
    minConfidence?: number;
    /** Suppress repeated matches for this key during this period. Default: 1500ms. */
    cooldownMs?: number;
    /** Match at most once per live session. Default: false. */
    once?: boolean;
    /** Application-owned payload returned unchanged with keypass.matched. */
    data?: T;
}
export type KeyPassInput = KeyPassDefinition[];
export interface KeyPassDetection {
    key: string;
    source: 'user' | 'assistant';
    /** Evidence text associated with the semantic decision when available. */
    text?: string;
    confidence?: number;
    /** Adapter should set true for a completed semantic decision. */
    final?: boolean;
}
export interface KeyPassEventPayload<T = unknown> extends StreamBasePayload {
    key: string;
    source: 'user' | 'assistant';
    text: string;
    confidence?: number;
    data?: T;
}
export interface KeyPassIgnoredPayload extends KeyPassEventPayload {
    reason: 'UNKNOWN_KEY' | 'SOURCE_NOT_ALLOWED' | 'BELOW_CONFIDENCE' | 'FINAL_REQUIRED' | 'COOLDOWN' | 'ONCE_ALREADY_MATCHED';
}
export interface SpeakerProfile {
    /** Semantic role Vivo should use during this conversation. */
    role?: SpeakerRole;
    /** Optional display/persona name. */
    name?: string;
    /** Provider voice identifier when supported by the adapter. */
    voice?: string;
    /** Conversational style, for example: professional, concise, warm. */
    style?: string;
}
export interface InterviewContext {
    title?: string;
    position?: string;
    candidateName?: string;
    interviewType?: 'job' | 'technical' | 'behavioral' | 'screening' | 'practice' | 'custom';
    durationMinutes?: number;
    objectives?: string[];
    questions?: string[];
    evaluationCriteria?: string[];
}
export interface ConversationContext {
    /** Main instruction/prompt for this individual session. */
    prompt?: string;
    /** Human-readable language name or BCP-47 tag, e.g. ar-SA. */
    language?: string;
    /** Dialect label, e.g. najdi, hijazi, gulf, msa. */
    dialect?: string;
    /** Topics and phrases that should receive extra attention. */
    keywords?: string[];
    speaker?: SpeakerProfile;
    interview?: InterviewContext;
    /** Application-defined values forwarded to adapters/events. */
    metadata?: Record<string, string | number | boolean | null>;
}
export interface SessionStartOptions {
    /** Overrides the default client context only for this session. */
    context?: ConversationContext;
    /** Previous ordered interactions to restore for this session. */
    chatHistory?: ChatHistoryInput;
    /** Optional point in chatHistory to resume after. */
    resumeFrom?: ChatHistoryResumePoint;
    /** Semantic interaction keys for this session; overrides the client defaults. */
    keyPass?: KeyPassInput;
    /** Optional turn-taking policy override for this session. */
    turnTaking?: TurnTakingConfig;
}
export type ConversationStatus = 'idle' | 'initializing' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'reconnecting' | 'ended' | 'error';
export interface ReconnectConfig {
    enabled?: boolean;
    /** Maximum retries; null means keep the live session recoverable until explicitly ended. Default null. */
    maxAttempts?: number | null;
    baseDelayMs?: number;
    maxDelayMs?: number;
    /** Buffer microphone PCM during short network outages. Default true. */
    queueInputWhileDisconnected?: boolean;
    /** Safety limit for queued microphone audio while reconnecting. Default 8000ms. */
    maxQueuedInputMs?: number;
}
export interface AudioConfig {
    enabled?: boolean;
    deviceId?: string;
    echoCancellation?: boolean;
    noiseSuppression?: boolean;
    autoGainControl?: boolean;
    sampleRate?: number;
}
export interface VideoConfig {
    enabled?: boolean;
    deviceId?: string;
    width?: number;
    height?: number;
    facingMode?: 'user' | 'environment';
    frameIntervalMs?: number;
    jpegQuality?: number;
}
export type ScreenShareSurface = 'browser' | 'window' | 'monitor';
export interface ScreenShareOptions {
    /** Preferred source in the browser picker. The user makes the final selection. */
    surface?: ScreenShareSurface;
    /** Send frames to the conversation adapter. Default true. */
    sendToAdapter?: boolean;
}
export interface ScreenFramePayload extends ActivityEventPayload {
    base64: string;
    mimeType: 'image/jpeg';
    width: number;
    height: number;
    surface?: ScreenShareSurface;
}
export type ScreenShareStopReason = 'requested' | 'track-ended' | 'session-paused' | 'session-ended' | 'pagehide' | 'error';
/** Voice activity detection for the human speaker. */
export interface VoiceActivityConfig {
    enabled?: boolean;
    /** 0..1 normalized microphone level required to consider speech. */
    threshold?: number;
    /** Speech must remain above threshold for this long before start event. */
    startHoldMs?: number;
    /** Silence must remain below threshold for this long before end event. */
    endSilenceMs?: number;
}
export interface DuplexConfig {
    /** full allows microphone upload while assistant speaks; half suppresses it. */
    mode?: 'full' | 'half';
    /** Stop locally queued assistant audio when human speech begins. */
    bargeIn?: boolean;
}
export type TurnTakingPriority = 'speaker' | 'listener' | 'balanced';
export type ConversationFloorOwner = 'user' | 'assistant' | 'none';
export interface InterruptionConfig {
    /** Enable validated human interruption while the assistant is speaking. Default true. */
    enabled?: boolean;
    /** Continuous speech required before an interruption can be accepted. */
    minSpeechMs?: number;
    /** Minimum heuristic validation score from 0..1. */
    minConfidence?: number;
    /** Minimum normalized microphone level considered meaningful speech. */
    minInputLevel?: number;
    /** Use output/input level comparison plus browser echo cancellation as an echo guard. */
    echoGuard?: boolean;
    /** Reject short/weak transients before interrupting. */
    noiseGuard?: boolean;
    /** Milliseconds of microphone audio retained before a validated interruption. */
    preRollMs?: number;
    /** Small fade/stop window exposed to consumers; local playback stops immediately in the core. */
    fadeOutMs?: number;
}
export interface TurnTakingConfig {
    /**
     * speaker: current speaker owns the floor until completion.
     * listener: listener may interrupt after lightweight validation.
     * balanced: listener may interrupt after stricter validation.
     */
    priority?: TurnTakingPriority;
    interruption?: InterruptionConfig;
}
export interface ConversationFloor {
    owner: ConversationFloorOwner;
    priority: TurnTakingPriority;
    interruptible: boolean;
    since: number | null;
}
export interface SessionPersistenceConfig {
    /** Browser recovery checkpoints. Default true. */
    enabled?: boolean;
    /** Compact cookie containing only the recovery pointer/checkpoint ids. */
    cookieName?: string;
    /** Full JSON recovery checkpoint key in Web Storage. */
    storageKey?: string;
    /** localStorage survives reload/browser restart; sessionStorage survives reload in the same tab. */
    storage?: 'localStorage' | 'sessionStorage';
    /** Cookie lifetime. Default 24 hours. */
    maxAgeSeconds?: number;
    /** Restore data is retained after an unexpected disconnect. Default true. */
    retainOnDisconnect?: boolean;
    /** Persist partial text/turn metadata while streaming. Default true. */
    persistPartialTurns?: boolean;
}
export interface SessionRecoveryCheckpoint {
    version: 1;
    savedAt: number;
    sessionId: string;
    conversationId: string;
    sequence: number;
    startedAt: number | null;
    status: ConversationStatus;
    context: ConversationContext;
    chatHistory: ChatHistory;
    keyPass: KeyPassDefinition[];
    turnTaking: TurnTakingConfig;
    floor: ConversationFloor;
    partial: {
        userTurnId: string | null;
        userTranscript: string;
        assistantTurnId: string | null;
        responseId: string | null;
        assistantText: string;
        assistantInterrupted: boolean;
    };
}
export interface VivoConversationConfig {
    mode?: ConversationMode;
    audio?: AudioConfig;
    video?: VideoConfig;
    reconnect?: ReconnectConfig;
    voiceActivity?: VoiceActivityConfig;
    duplex?: DuplexConfig;
    /** Conversation floor/interruptibility policy. */
    turnTaking?: TurnTakingConfig;
    /** Browser session recovery using a compact cookie + Web Storage checkpoint. */
    sessionPersistence?: SessionPersistenceConfig;
    streaming?: StreamingConfig;
    adapter?: ConversationAdapter;
    /** Default structured context used by every session unless overridden at start(). */
    context?: ConversationContext;
    /** Default ordered interaction history restored for each session unless start() overrides it. */
    chatHistory?: ChatHistoryInput;
    /** Semantic interaction rules. Each rule is a developer key plus a prompt describing when it matches. */
    keyPass?: KeyPassInput;
}
export interface MediaDeviceSet {
    microphones: MediaDeviceInfo[];
    cameras: MediaDeviceInfo[];
    speakers: MediaDeviceInfo[];
}
export interface ConversationState {
    sessionId: string | null;
    mode: ConversationMode;
    status: ConversationStatus;
    initialized: boolean;
    connected: boolean;
    paused: boolean;
    startedAt: number | null;
    endedAt: number | null;
    reconnectAttempts: number;
    context: ConversationContext;
    chatHistory: ChatHistory;
    keyPass: KeyPassDefinition[];
    turnTaking: TurnTakingConfig;
    floor: ConversationFloor;
    recovery: {
        enabled: boolean;
        restorable: boolean;
        lastCheckpointAt: number | null;
        restored: boolean;
    };
    activity: {
        listening: boolean;
        assistantSpeaking: boolean;
        userSpeaking: boolean;
        listeningStartedAt: number | null;
        speakingStartedAt: number | null;
    };
    audio: {
        enabled: boolean;
        deviceId?: string;
        inputLevel: number;
        outputLevel: number;
    };
    video: {
        enabled: boolean;
        deviceId?: string;
        width: number;
        height: number;
    };
}
export type AudioFormat = 'pcm16' | 'wav' | 'mp3' | 'opus' | 'unknown';
export interface StreamingConfig {
    /** Emit microphone PCM chunks to user.audio.chunk. Default true. */
    emitUserAudioChunks?: boolean;
    /** Keep turn audio in memory and emit *.audio.final. Default true. */
    collectFinalAudio?: boolean;
    /** Safety ceiling for accumulated audio per turn. Default 16 MiB. */
    maxBufferedAudioBytes?: number;
}
export interface StreamBasePayload {
    sessionId: string | null;
    conversationId: string | null;
    turnId: string | null;
    responseId?: string | null;
    sequence: number;
    at: number;
}
export interface TextDeltaPayload extends StreamBasePayload {
    role: ConversationRole;
    delta: string;
    text: string;
}
export interface TextFinalPayload extends StreamBasePayload {
    role: ConversationRole;
    text: string;
    language?: string;
    dialect?: string;
}
export interface AudioChunkPayload extends StreamBasePayload {
    role: 'user' | 'assistant';
    audio: Uint8Array;
    format: AudioFormat;
    mimeType: string;
    sampleRate: number;
    channels: number;
    durationMs?: number;
}
export interface AudioFinalPayload extends StreamBasePayload {
    role: 'user' | 'assistant';
    audio: Uint8Array;
    format: AudioFormat;
    mimeType: string;
    sampleRate: number;
    channels: number;
    durationMs: number;
    truncated?: boolean;
}
export interface TurnPayload extends StreamBasePayload {
    role: 'user' | 'assistant';
    startedAt: number;
    completedAt?: number;
    durationMs?: number;
    text?: string;
    audio?: Uint8Array;
    interrupted?: boolean;
}
export interface ResponseDeltaPayload extends StreamBasePayload {
    textDelta?: string;
    text?: string;
    audioChunk?: Uint8Array;
    sampleRate?: number;
}
export interface ResponseCompletedPayload extends StreamBasePayload {
    text: string;
    audio?: Uint8Array;
    startedAt: number;
    completedAt: number;
    durationMs: number;
    interrupted: boolean;
}
export interface VivoStreamEvent<K extends EventName = EventName> {
    eventId: string;
    type: K;
    sequence: number;
    timestamp: number;
    sessionId: string | null;
    data: ConversationEventMap[K];
}
export interface ErrorPayload {
    code: string;
    message: string;
    source: 'session' | 'connection' | 'microphone' | 'camera' | 'audio' | 'video' | 'provider' | 'unknown';
    recoverable: boolean;
    cause?: unknown;
}
export interface ActivityEventPayload {
    sessionId: string | null;
    at: number;
}
export interface ActivityEndedEventPayload extends ActivityEventPayload {
    durationMs: number;
}
export interface ConversationEventMap {
    'state.changed': ConversationState;
    'session.starting': {
        sessionId: string;
        context: ConversationContext;
        systemPrompt: string;
        chatHistory: ChatHistory;
        keyPass: KeyPassDefinition[];
        turnTaking: TurnTakingConfig;
    };
    'session.started': {
        sessionId: string;
        startedAt: number;
        context: ConversationContext;
        chatHistory: ChatHistory;
        keyPass: KeyPassDefinition[];
        turnTaking: TurnTakingConfig;
    };
    'context.changed': {
        context: ConversationContext;
        systemPrompt: string;
    };
    'history.changed': {
        chatHistory: ChatHistory;
    };
    'history.item.added': {
        item: ChatHistoryEntry;
        chatHistory: ChatHistory;
    };
    'history.cleared': {
        chatHistory: ChatHistory;
    };
    'keypass.changed': {
        keyPass: KeyPassDefinition[];
    };
    'keypass.detected': KeyPassEventPayload;
    'keypass.matched': KeyPassEventPayload;
    'keypass.ignored': KeyPassIgnoredPayload;
    'session.paused': {
        sessionId: string | null;
        at: number;
    };
    'session.resumed': {
        sessionId: string | null;
        at: number;
    };
    'session.recovery.saved': {
        sessionId: string | null;
        conversationId: string | null;
        sequence: number;
        at: number;
    };
    'session.recovery.available': {
        sessionId: string;
        conversationId: string;
        sequence: number;
        savedAt: number;
    };
    'session.recovery.restored': {
        sessionId: string;
        conversationId: string;
        sequence: number;
        savedAt: number;
    };
    'session.recovery.cleared': {
        at: number;
    };
    'session.ended': {
        sessionId: string | null;
        endedAt: number;
        reason: string;
    };
    'connection.connecting': {
        attempt: number;
    };
    'connection.connected': {
        sessionId: string | null;
    };
    'connection.reconnecting': {
        attempt: number;
        delayMs: number;
        sessionId: string | null;
        conversationId: string | null;
        sequence: number;
    };
    'connection.resumed': {
        sessionId: string | null;
        conversationId: string | null;
        attempt: number;
        sequence: number;
    };
    'connection.disconnected': {
        reason?: unknown;
    };
    'microphone.enabled': {
        stream: MediaStream;
    };
    'microphone.disabled': undefined;
    'camera.enabled': {
        stream: MediaStream;
    };
    'camera.disabled': undefined;
    'screen.started': ActivityEventPayload & {
        stream: MediaStream;
        surface?: ScreenShareSurface;
    };
    'screen.stopped': ActivityEventPayload & {
        reason: ScreenShareStopReason;
    };
    'onScreen': ScreenFramePayload;
    'audio.input.level': {
        level: number;
    };
    'audio.output.level': {
        level: number;
    };
    /** Canonical Vivo states: Vivo is waiting/listening to the human. */
    'listening.started': ActivityEventPayload;
    'listening.ended': ActivityEndedEventPayload;
    /** Canonical Vivo states: assistant audio is actively being played. */
    'speaking.started': ActivityEventPayload;
    'speaking.ended': ActivityEndedEventPayload;
    /** Fine-grained human VAD; does not replace the canonical listening state. */
    'user.speech.started': ActivityEventPayload;
    'user.speech.ended': ActivityEndedEventPayload;
    /** Backward-compatible assistant speech names. */
    'assistant.speech.started': ActivityEventPayload;
    'assistant.speech.ended': ActivityEndedEventPayload;
    /** Streaming user media and transcription. */
    'user.audio.started': StreamBasePayload;
    'user.audio.chunk': AudioChunkPayload;
    'user.audio.final': AudioFinalPayload;
    'user.transcript.started': StreamBasePayload;
    'user.transcript.delta': TextDeltaPayload;
    'user.transcript.final': TextFinalPayload;
    /** Provider/assistant streaming response. */
    'thinking.started': StreamBasePayload;
    'thinking.ended': StreamBasePayload;
    'assistant.text.started': StreamBasePayload;
    'assistant.text.delta': TextDeltaPayload;
    'assistant.text.final': TextFinalPayload;
    'assistant.audio.started': StreamBasePayload;
    'assistant.audio.chunk': AudioChunkPayload;
    'assistant.audio.final': AudioFinalPayload;
    'assistant.audio.ended': StreamBasePayload & {
        durationMs: number;
    };
    /** Turn and response lifecycle. */
    'turn.started': TurnPayload;
    'turn.updated': TurnPayload;
    'turn.completed': TurnPayload;
    'turn.interrupted': TurnPayload;
    'response.delta': ResponseDeltaPayload;
    'response.completed': ResponseCompletedPayload;
    'floor.changed': {
        previous: ConversationFloor;
        current: ConversationFloor;
        reason: string;
        at: number;
    };
    'turntaking.priority.changed': {
        previous: TurnTakingPriority;
        current: TurnTakingPriority;
        at: number;
    };
    'interruption.detected': StreamBasePayload & {
        from: 'user';
        interrupted: 'assistant';
        priority: TurnTakingPriority;
        speechDurationMs: number;
        inputLevel: number;
        outputLevel: number;
    };
    'interruption.validating': StreamBasePayload & {
        from: 'user';
        interrupted: 'assistant';
        priority: TurnTakingPriority;
        speechDurationMs: number;
        confidence: number;
        inputLevel: number;
        outputLevel: number;
    };
    'interruption.accepted': StreamBasePayload & {
        from: 'user';
        interrupted: 'assistant';
        priority: TurnTakingPriority;
        speechDurationMs: number;
        confidence: number;
        interruptedTurnId: string | null;
    };
    'interruption.rejected': StreamBasePayload & {
        from: 'user';
        interrupted: 'assistant';
        priority: TurnTakingPriority;
        reason: 'SPEECH_TOO_SHORT' | 'LOW_CONFIDENCE' | 'POSSIBLE_ECHO' | 'LOW_INPUT_LEVEL' | 'DISABLED';
        speechDurationMs: number;
        confidence: number;
    };
    'interruption.blocked': StreamBasePayload & {
        from: 'user';
        interrupted: 'assistant';
        priority: TurnTakingPriority;
        reason: 'SPEAKER_PRIORITY';
        speechDurationMs: number;
    };
    'bargein.detected': StreamBasePayload & {
        assistantTurnId: string | null;
        userTurnId: string | null;
    };
    'assistant.interrupted': StreamBasePayload & {
        assistantTurnId: string | null;
    };
    'error': ErrorPayload;
}
export type EventName = keyof ConversationEventMap;
//# sourceMappingURL=types.d.ts.map