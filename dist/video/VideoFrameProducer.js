export class VideoFrameProducer {
    video = null;
    canvas = null;
    timer = null;
    start(stream, options, onFrame) {
        this.stop();
        this.video = document.createElement('video');
        this.video.muted = true;
        this.video.playsInline = true;
        this.video.srcObject = stream;
        void this.video.play();
        this.canvas = document.createElement('canvas');
        this.canvas.width = options.width;
        this.canvas.height = options.height;
        this.timer = window.setInterval(() => {
            if (!this.video || !this.canvas || this.video.readyState < 2)
                return;
            const ctx = this.canvas.getContext('2d');
            if (!ctx)
                return;
            ctx.drawImage(this.video, 0, 0, options.width, options.height);
            const dataUrl = this.canvas.toDataURL('image/jpeg', options.quality);
            onFrame(dataUrl.split(',')[1], 'image/jpeg');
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