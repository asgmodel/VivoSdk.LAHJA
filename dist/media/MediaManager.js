import { VivoConversationError } from '../core/errors.js';
export class MediaManager {
    stream = null;
    get currentStream() {
        return this.stream;
    }
    async acquire(audio, video) {
        if (audio.enabled === false && video.enabled === false) {
            this.stop();
            this.stream = new MediaStream();
            return this.stream;
        }
        if (!navigator.mediaDevices?.getUserMedia) {
            throw new VivoConversationError({
                code: 'MEDIA_UNSUPPORTED',
                message: 'MediaDevices.getUserMedia is not available in this browser.',
                source: 'unknown',
                recoverable: false
            });
        }
        this.stop();
        try {
            this.stream = await navigator.mediaDevices.getUserMedia({
                audio: audio.enabled === false ? false : {
                    deviceId: audio.deviceId ? { exact: audio.deviceId } : undefined,
                    echoCancellation: audio.echoCancellation ?? true,
                    noiseSuppression: audio.noiseSuppression ?? true,
                    autoGainControl: audio.autoGainControl ?? true,
                    sampleRate: audio.sampleRate ?? 16000
                },
                video: video.enabled === false ? false : {
                    deviceId: video.deviceId ? { exact: video.deviceId } : undefined,
                    width: { ideal: video.width ?? 480 },
                    height: { ideal: video.height ?? 270 },
                    facingMode: video.deviceId ? undefined : video.facingMode ?? 'user'
                }
            });
            return this.stream;
        }
        catch (cause) {
            throw new VivoConversationError({
                code: 'MEDIA_PERMISSION_OR_DEVICE_ERROR',
                message: cause instanceof Error ? cause.message : 'Unable to access camera or microphone.',
                source: 'unknown',
                recoverable: true,
                cause
            });
        }
    }
    setAudioEnabled(enabled) {
        this.stream?.getAudioTracks().forEach((track) => { track.enabled = enabled; });
    }
    setVideoEnabled(enabled) {
        this.stream?.getVideoTracks().forEach((track) => { track.enabled = enabled; });
    }
    stopAudio() {
        this.stream?.getAudioTracks().forEach((track) => track.stop());
    }
    stopVideo() {
        this.stream?.getVideoTracks().forEach((track) => track.stop());
    }
    stop() {
        this.stream?.getTracks().forEach((track) => track.stop());
        this.stream = null;
    }
    async listDevices() {
        const devices = await navigator.mediaDevices.enumerateDevices();
        return {
            microphones: devices.filter((d) => d.kind === 'audioinput'),
            cameras: devices.filter((d) => d.kind === 'videoinput'),
            speakers: devices.filter((d) => d.kind === 'audiooutput')
        };
    }
}
//# sourceMappingURL=MediaManager.js.map