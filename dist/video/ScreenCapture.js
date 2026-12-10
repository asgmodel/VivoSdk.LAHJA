import { VivoConversationError } from '../core/errors.js';
export class ScreenCapture {
    canSend;
    send;
    onChange;
    onError;
    stream = null;
    video = null;
    detachTrackListener = null;
    timer = null;
    opening = false;
    generation = 0;
    status = 'off';
    region;
    constructor(canSend, send, onChange, onError) {
        this.canSend = canSend;
        this.send = send;
        this.onChange = onChange;
        this.onError = onError;
    }
    static isSupported() {
        return typeof document !== 'undefined' && typeof navigator !== 'undefined'
            && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
    }
    getStatus() { return this.status; }
    getStream() { return this.stream; }
    async start(options = {}) {
        if (!ScreenCapture.isSupported()) {
            throw this.error('SCREEN_UNSUPPORTED', 'Screen capture requires a supported browser and a secure page.');
        }
        if (this.opening || this.stream) {
            throw this.error('SCREEN_ALREADY_ACTIVE', 'Screen capture is already active or awaiting permission.');
        }
        const region = this.validateRegion(options.region);
        const generation = ++this.generation;
        this.opening = true;
        try {
            // The picker must be opened directly from a user gesture.
            const display = navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
            this.setStatus('requesting');
            const stream = await display;
            if (generation !== this.generation) {
                stream.getTracks().forEach((track) => track.stop());
                return;
            }
            this.stream = stream;
            const track = stream.getVideoTracks()[0];
            if (!track || track.readyState === 'ended') {
                throw this.error('SCREEN_CAPTURE_FAILED', 'The selected surface has no live video track.');
            }
            const onEnded = () => this.stop();
            track.addEventListener('ended', onEnded);
            this.detachTrackListener = () => track.removeEventListener('ended', onEnded);
            const video = document.createElement('video');
            this.video = video;
            video.muted = true;
            video.playsInline = true;
            video.srcObject = stream;
            await video.play();
            if (generation !== this.generation)
                return;
            this.setStatus('preview');
            if (!options.previewOnly && generation === this.generation)
                this.share(region);
        }
        catch (cause) {
            if (generation !== this.generation)
                return;
            this.stop();
            if (cause instanceof VivoConversationError)
                throw cause;
            const name = cause instanceof Error ? cause.name : '';
            const denied = name === 'NotAllowedError';
            throw this.error(denied ? 'SCREEN_PERMISSION_DENIED' : 'SCREEN_CAPTURE_FAILED', denied ? 'Screen selection was cancelled or permission was denied.'
                : cause instanceof Error ? cause.message : 'Could not start screen capture.', cause);
        }
        finally {
            this.opening = false;
        }
    }
    share(region) {
        if (!this.video || (this.status !== 'preview' && this.status !== 'sharing')) {
            throw this.error('SCREEN_NOT_READY', 'Choose a screen source before sharing.');
        }
        const selection = this.validateRegion(region);
        if (this.status === 'sharing') {
            this.region = selection;
            return;
        }
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context)
            throw this.error('SCREEN_CAPTURE_FAILED', 'Could not initialize screen frame encoding.');
        const generation = this.generation;
        this.region = selection;
        let sending = false;
        const sendFrame = async () => {
            const video = this.video;
            if (generation !== this.generation || sending || !video || video.readyState < 2 || !this.canSend())
                return;
            const track = this.stream?.getVideoTracks()[0];
            if (!track || track.muted || track.readyState !== 'live')
                return;
            const crop = this.region ?? { x: 0, y: 0, width: 1, height: 1 };
            const x = Math.ceil(crop.x * video.videoWidth);
            const y = Math.ceil(crop.y * video.videoHeight);
            const width = Math.floor((crop.x + crop.width) * video.videoWidth) - x;
            const height = Math.floor((crop.y + crop.height) * video.videoHeight) - y;
            if (width <= 0 || height <= 0)
                return;
            const scale = Math.min(1, 1280 / Math.max(width, height));
            sending = true;
            try {
                canvas.width = Math.max(1, Math.round(width * scale));
                canvas.height = Math.max(1, Math.round(height * scale));
                context.drawImage(video, x, y, width, height, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
                await this.send(dataUrl.slice(dataUrl.indexOf(',') + 1));
            }
            catch (cause) {
                if (generation === this.generation) {
                    this.stop();
                    this.onError(this.error('SCREEN_FRAME_FAILED', 'Could not send a screen frame to the provider.', cause));
                }
            }
            finally {
                sending = false;
            }
        };
        this.timer = setInterval(() => void sendFrame(), 1000);
        this.setStatus('sharing');
        if (generation === this.generation)
            void sendFrame();
    }
    stop() {
        ++this.generation;
        if (this.timer !== null)
            clearInterval(this.timer);
        this.timer = null;
        this.detachTrackListener?.();
        this.detachTrackListener = null;
        if (this.video) {
            this.video.pause();
            this.video.srcObject = null;
            this.video = null;
        }
        this.stream?.getTracks().forEach((track) => track.stop());
        this.stream = null;
        this.region = undefined;
        this.setStatus('off');
    }
    setStatus(status) {
        if (this.status === status)
            return;
        this.status = status;
        this.onChange(status);
    }
    validateRegion(region) {
        if (!region)
            return undefined;
        const { x, y, width, height } = region;
        if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0
            || width <= 0 || height <= 0 || x + width > 1 || y + height > 1) {
            throw this.error('SCREEN_INVALID_REGION', 'The screen region must fit within the selected surface.');
        }
        return { x, y, width, height };
    }
    error(code, message, cause) {
        return new VivoConversationError({ code, message, source: 'screen', recoverable: true, cause });
    }
}
//# sourceMappingURL=ScreenCapture.js.map