import type { AudioConfig, MediaDeviceSet, VideoConfig } from '../types.js';
export declare class MediaManager {
    private stream;
    get currentStream(): MediaStream | null;
    acquire(audio: AudioConfig, video: VideoConfig): Promise<MediaStream>;
    setAudioEnabled(enabled: boolean): void;
    setVideoEnabled(enabled: boolean): void;
    stopAudio(): void;
    stopVideo(): void;
    stop(): void;
    listDevices(): Promise<MediaDeviceSet>;
}
//# sourceMappingURL=MediaManager.d.ts.map