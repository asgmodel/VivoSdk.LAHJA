function pcm16FromFloat32(input) {
    const pcm = new Int16Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
        const sample = Math.max(-1, Math.min(1, input[i]));
        pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }
    return new Uint8Array(pcm.buffer);
}
function float32FromPcm16(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const output = new Float32Array(Math.floor(bytes.byteLength / 2));
    for (let i = 0; i < output.length; i += 1)
        output[i] = view.getInt16(i * 2, true) / 32768;
    return output;
}
export class AudioEngine {
    events;
    inputContext = null;
    outputContext = null;
    inputNode = null;
    processor = null;
    inputAnalyser = null;
    outputAnalyser = null;
    outputGain = null;
    activeSources = new Set();
    nextPlayAt = 0;
    levelFrame = 0;
    assistantSpeechStartedAt = null;
    constructor(events) {
        this.events = events;
    }
    async startInput(stream, onPcm) {
        this.stopInput();
        this.inputContext = new AudioContext({ sampleRate: 16000 });
        if (this.inputContext.state === 'suspended')
            await this.inputContext.resume().catch(() => undefined);
        this.inputNode = this.inputContext.createMediaStreamSource(stream);
        this.inputAnalyser = this.inputContext.createAnalyser();
        this.inputAnalyser.fftSize = 64;
        this.processor = this.inputContext.createScriptProcessor(2048, 1, 1);
        this.processor.onaudioprocess = (event) => {
            const input = event.inputBuffer.getChannelData(0);
            onPcm(pcm16FromFloat32(input), this.inputContext?.sampleRate ?? 16000);
        };
        this.inputNode.connect(this.inputAnalyser);
        this.inputNode.connect(this.processor);
        this.processor.connect(this.inputContext.destination);
        this.startLevelMeter();
    }
    ensureOutput(sampleRate) {
        if (!this.outputContext) {
            this.outputContext = new AudioContext({ sampleRate });
            this.outputGain = this.outputContext.createGain();
            this.outputAnalyser = this.outputContext.createAnalyser();
            this.outputAnalyser.fftSize = 64;
            this.outputGain.connect(this.outputAnalyser);
            this.outputAnalyser.connect(this.outputContext.destination);
            this.nextPlayAt = this.outputContext.currentTime;
            this.startLevelMeter();
        }
        return this.outputContext;
    }
    async playPcm16(bytes, sampleRate) {
        if (!bytes.byteLength)
            return;
        const context = this.ensureOutput(sampleRate);
        if (context.state === 'suspended')
            await context.resume().catch(() => undefined);
        const floats = float32FromPcm16(bytes);
        const buffer = context.createBuffer(1, floats.length, sampleRate);
        buffer.copyToChannel(floats, 0);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(this.outputGain);
        const startAt = Math.max(this.nextPlayAt, context.currentTime + 0.06);
        source.start(startAt);
        this.nextPlayAt = startAt + buffer.duration;
        this.activeSources.add(source);
        source.onended = () => {
            this.activeSources.delete(source);
            if (this.activeSources.size === 0)
                this.finishAssistantSpeech();
        };
    }
    /** Call when provider audio is first received so state changes immediately. */
    beginAssistantSpeech(sessionId) {
        if (this.assistantSpeechStartedAt !== null)
            return;
        this.assistantSpeechStartedAt = Date.now();
        this.events.emit('assistant.speech.started', { sessionId, at: this.assistantSpeechStartedAt });
    }
    stopOutput() {
        const hadSpeech = this.assistantSpeechStartedAt !== null || this.activeSources.size > 0;
        for (const source of this.activeSources) {
            source.onended = null;
            try {
                source.stop();
            }
            catch { /* noop */ }
        }
        this.activeSources.clear();
        this.nextPlayAt = 0;
        if (hadSpeech)
            this.finishAssistantSpeech();
    }
    stopInput() {
        this.processor?.disconnect();
        this.inputNode?.disconnect();
        this.inputAnalyser?.disconnect();
        this.processor = null;
        this.inputNode = null;
        this.inputAnalyser = null;
        this.inputContext?.close().catch(() => undefined);
        this.inputContext = null;
    }
    destroy() {
        this.stopInput();
        this.stopOutput();
        cancelAnimationFrame(this.levelFrame);
        this.outputGain?.disconnect();
        this.outputAnalyser?.disconnect();
        this.outputContext?.close().catch(() => undefined);
        this.outputContext = null;
        this.outputGain = null;
        this.outputAnalyser = null;
    }
    finishAssistantSpeech() {
        if (this.assistantSpeechStartedAt === null)
            return;
        const at = Date.now();
        const started = this.assistantSpeechStartedAt;
        this.assistantSpeechStartedAt = null;
        this.events.emit('assistant.speech.ended', { sessionId: null, at, durationMs: Math.max(0, at - started) });
    }
    startLevelMeter() {
        cancelAnimationFrame(this.levelFrame);
        const tick = () => {
            if (this.inputAnalyser)
                this.events.emit('audio.input.level', { level: this.level(this.inputAnalyser) });
            if (this.outputAnalyser)
                this.events.emit('audio.output.level', { level: this.level(this.outputAnalyser) });
            this.levelFrame = requestAnimationFrame(tick);
        };
        this.levelFrame = requestAnimationFrame(tick);
    }
    level(analyser) {
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        if (!data.length)
            return 0;
        return data.reduce((sum, value) => sum + value, 0) / data.length / 255;
    }
}
//# sourceMappingURL=AudioEngine.js.map