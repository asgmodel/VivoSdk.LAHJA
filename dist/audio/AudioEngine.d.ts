import type { EventBus } from '../core/EventBus.js';
export declare class AudioEngine {
    private readonly events;
    private inputContext;
    private outputContext;
    private inputNode;
    private processor;
    private inputAnalyser;
    private outputAnalyser;
    private outputGain;
    private activeSources;
    private nextPlayAt;
    private levelFrame;
    private assistantSpeechStartedAt;
    constructor(events: EventBus);
    startInput(stream: MediaStream, onPcm: (data: Uint8Array, sampleRate: number) => void): Promise<void>;
    private ensureOutput;
    playPcm16(bytes: Uint8Array, sampleRate: number): Promise<void>;
    /** Call when provider audio is first received so state changes immediately. */
    beginAssistantSpeech(sessionId: string | null): void;
    stopOutput(): void;
    stopInput(): void;
    destroy(): void;
    private finishAssistantSpeech;
    private startLevelMeter;
    private level;
}
//# sourceMappingURL=AudioEngine.d.ts.map