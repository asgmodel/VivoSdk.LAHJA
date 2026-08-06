import type { AdapterConnectContext, ConversationAdapter } from './ConversationAdapter.js';
export interface GoogleGenAILivePart {
    text?: string;
    inlineData?: {
        data?: string;
        mimeType?: string;
    };
}
export interface GoogleGenAILiveMessage {
    serverContent?: {
        modelTurn?: {
            parts?: GoogleGenAILivePart[];
        };
        inputTranscription?: {
            text?: string;
            finished?: boolean;
        };
        outputTranscription?: {
            text?: string;
            finished?: boolean;
        };
        turnComplete?: boolean;
        interrupted?: boolean;
    };
}
export interface GoogleGenAISession {
    sendRealtimeInput(input: {
        audio?: {
            data: string;
            mimeType: string;
        };
        video?: {
            data: string;
            mimeType: string;
        };
    }): void | Promise<void>;
    close?(): void | Promise<void>;
}
export interface GoogleGenAICompatibleClient {
    live: {
        connect(options: {
            model: string;
            config: Record<string, unknown>;
            callbacks: {
                onopen(): void;
                onmessage(message: GoogleGenAILiveMessage): void;
                onerror(error: unknown): void;
                onclose(event?: unknown): void;
            };
        }): Promise<GoogleGenAISession>;
    };
}
export interface GoogleGenAIAdapterConfig {
    client: GoogleGenAICompatibleClient;
    model?: string;
    voice?: string;
    systemInstruction?: string;
    /** Enable provider input/output transcription when supported. Default true. */
    transcription?: boolean;
}
/**
 * Adapter for an already-created @google/genai compatible client.
 * Provider credentials remain outside the Vivo SDK.
 */
export declare class GoogleGenAIAdapter implements ConversationAdapter {
    private readonly config;
    private session;
    private outputTranscript;
    private inputTranscript;
    constructor(config: GoogleGenAIAdapterConfig);
    connect({ callbacks, session }: AdapterConnectContext): Promise<void>;
    sendAudio(data: Uint8Array, sampleRate: number): Promise<void>;
    sendVideo(data: string, mimeType: string): Promise<void>;
    disconnect(): Promise<void>;
}
//# sourceMappingURL=GoogleGenAIAdapter.d.ts.map