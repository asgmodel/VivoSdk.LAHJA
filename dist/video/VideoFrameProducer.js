export class VideoFrameProducer {
    video = null;
    canvas = null;
    timer = null;
    start(stream, options, onFrame, onPlaybackError) {
        this.stop();
        this.video = document.createElement('video');
        this.video.muted = true;
        this.video.playsInline = true;
        this.video.srcObject = stream;
        void this.video.play().catch(onPlaybackError ?? (() => undefined));
        this.canvas = document.createElement('canvas');
        this.canvas.width = options.width;
        this.canvas.height = options.height;
        this.timer = window.setInterval(() => {
            if (!this.video || !this.canvas || this.video.readyState < 2)
                return;
            const ctx = this.canvas.getContext('2d');
            if (!ctx)
                return;
            if (options.preserveAspectRatio) {
                const { videoWidth, videoHeight } = this.video;
                if (!videoWidth || !videoHeight)
                    return;
                const scale = Math.min(1, options.width / videoWidth, options.height / videoHeight);
                const width = Math.max(1, Math.round(videoWidth * scale));
                const height = Math.max(1, Math.round(videoHeight * scale));
                if (this.canvas.width !== width)
                    this.canvas.width = width;
                if (this.canvas.height !== height)
                    this.canvas.height = height;
            }
            const { width, height } = this.canvas;
            ctx.drawImage(this.video, 0, 0, width, height);
            const base64 = this.canvas.toDataURL('image/jpeg', options.quality).split(',')[1];
            if (base64)
                onFrame(base64, 'image/jpeg', width, height);
        }, options.intervalMs);
    }
    stop() {
        if (this.timer !== null)
            window.clearInterval(this.timer);
        this.timer = null;
        if (this.video) {
            this.video.pause();
            this.video.srcObject = null;
        }
        this.video = null;
        this.canvas = null;
    }
}
//# sourceMappingURL=VideoFrameProducer.js.map