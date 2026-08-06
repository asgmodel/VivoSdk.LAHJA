import type { ConversationAdapter } from './adapters/ConversationAdapter.js';
export type ConversationMode = 'audio' | 'video';
export type SpeakerRole = 'assistant' | 'interviewer' | 'coach' | 'host' | 'custom';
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
}
export type ConversationStatus = 'idle' | 'initializing' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'reconnecting' | 'ended' | 'error';
export interface ReconnectConfig {
    enabled?: boolean;
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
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
export interface VivoConversationConfig {
    mode?: ConversationMode;
    audio?: AudioConfig;
    video?: VideoConfig;
    reconnect?: ReconnectConfig;
    voiceActivity?: VoiceActivityConfig;
    duplex?: DuplexConfig;
    streaming?: StreamingConfig;
    adapter?: ConversationAdapter;
    /** Default structured context used by every session unless overridden at start(). */
    context?: ConversationContext;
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
export type ConversationRole = 'user' | 'assistant' | 'system';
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
    };
    'session.started': {
        sessionId: string;
        startedAt: number;
        context: ConversationContext;
    };
    'context.changed': {
        context: ConversationContext;
        systemPrompt: string;
    };
    'session.paused': {
        sessionId: string | null;
        at: number;
    };
    'session.resumed': {
        sessionId: string | null;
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