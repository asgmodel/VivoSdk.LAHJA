export declare class VideoFrameProducer {
    private video;
    private canvas;
    private timer;
    start(stream: MediaStream, options: {
        width: number;
        height: number;
        intervalMs: number;
        quality: number;
        preserveAspectRatio?: boolean;
    }, onFrame: (base64: string, mimeType: 'image/jpeg', width: number, height: number) => void, onPlaybackError?: (error: unknown) => void): void;
    stop(): void;
}
//# sourceMappingURL=VideoFrameProducer.d.ts.map