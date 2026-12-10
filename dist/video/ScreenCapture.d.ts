import { VivoConversationError } from '../core/errors.js';
import type { ScreenCaptureOptions, ScreenCaptureRegion, ScreenCaptureStatus } from '../types.js';
export declare class ScreenCapture {
    private readonly canSend;
    private readonly send;
    private readonly onChange;
    private readonly onError;
    private stream;
    private video;
    private detachTrackListener;
    private timer;
    private opening;
    private generation;
    private status;
    private region?;
    constructor(canSend: () => boolean, send: (data: string) => void | Promise<void>, onChange: (status: ScreenCaptureStatus) => void, onError: (error: VivoConversationError) => void);
    static isSupported(): boolean;
    getStatus(): ScreenCaptureStatus;
    getStream(): MediaStream | null;
    start(options?: ScreenCaptureOptions): Promise<void>;
    share(region?: ScreenCaptureRegion): void;
    stop(): void;
    private setStatus;
    private validateRegion;
    private error;
}
//# sourceMappingURL=ScreenCapture.d.ts.map