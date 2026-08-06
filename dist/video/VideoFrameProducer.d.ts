export declare class VideoFrameProducer {
    private video;
    private canvas;
    private timer;
    start(stream: MediaStream, options: {
        width: number;
        height: number;
        intervalMs: number;
        quality: number;
    }, onFrame: (base64: string, mimeType: string) => void): void;
    stop(): void;
}
//# sourceMappingURL=VideoFrameProducer.d.ts.map