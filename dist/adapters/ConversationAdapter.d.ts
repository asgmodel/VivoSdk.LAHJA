import type { ChatHistory, ConversationContext, ConversationMode, KeyPassDefinition, KeyPassDetection, SessionRecoveryCheckpoint, TurnTakingConfig } from '../types.js';
export interface AdapterAudioMeta {
    mimeType?: string;
    format?: 'pcm16' | 'wav' | 'mp3' | 'opus' | 'unknown';
    channels?: number;
}
export interface AdapterCallbacks {
    onOpen(): void;
    /** Realtime assistant audio chunk. */
    onAudio(data: Uint8Array, sampleRate: number, meta?: AdapterAudioMeta): void;
    /** Realtime assistant text delta. */
    onTextDelta?(delta: string): void;
    /** Final assistant text for the current provider turn. */
    onTextFinal?(text: string): void;
    /** Realtime transcription of the human microphone input when provider supports it. */
    onUserTranscriptDelta?(delta: string): void;
    /** Final transcription of the human turn. */
    onUserTranscriptFinal?(text: string): void;
    /** Optional provider signal that the current assistant response is complete. */
    onResponseComplete?(): void;
    /** Semantic KeyPass decision returned by a provider/model tool channel. */
    onKeyPass?(detection: KeyPassDetection): void;
    onClose(reason?: unknown): void;
    onError(error: unknown): void;
}
export interface AdapterConnectContext {
    callbacks: AdapterCallbacks;
    session: {
        id: string;
        mode: ConversationMode;
        context: ConversationContext;
        /** Final provider-ready instruction generated from the structured context. */
        systemPrompt: string;
        /** Ordered previous interactions for resumable conversations. */
        chatHistory: ChatHistory;
        /** Semantic interaction definitions for this live session. */
        keyPass?: KeyPassDefinition[];
        /** Current turn-taking/floor policy. */
        turnTaking?: TurnTakingConfig;
        /** Recovery metadata when reconnecting or restoring a browser checkpoint. */
        recovery?: SessionRecoveryCheckpoint | null;
    };
}
export interface ConversationAdapter {
    connect(context: AdapterConnectContext): Promise<void>;
    sendAudio(data: Uint8Array, sampleRate: number): void | Promise<void>;
    sendVideo(data: string, mimeType: string): void | Promise<void>;
    /** Optional provider-side interruption/cancel hook for barge-in. */
    interrupt?(): void | Promise<void>;
    disconnect(): void | Promise<void>;
}
//# sourceMappingURL=ConversationAdapter.d.ts.map