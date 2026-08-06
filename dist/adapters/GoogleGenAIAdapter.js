function decodeBase64(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1)
        bytes[i] = binary.charCodeAt(i);
    return bytes;
}
function encodeBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk)
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    return btoa(binary);
}
/**
 * Adapter for an already-created @google/genai compatible client.
 * Provider credentials remain outside the Vivo SDK.
 */
export class GoogleGenAIAdapter {
    config;
    session = null;
    outputTranscript = '';
    inputTranscript = '';
    constructor(config) {
        this.config = config;
    }
    async connect({ callbacks, session }) {
        this.outputTranscript = '';
        this.inputTranscript = '';
        const transcription = this.config.transcription !== false;
        this.session = await this.config.client.live.connect({
            model: this.config.model ?? 'gemini-3.1-flash-live-preview',
            config: {
                responseModalities: ['AUDIO'],
                systemInstruction: session.systemPrompt || this.config.systemInstruction,
                ...(transcription ? { inputAudioTranscription: {}, outputAudioTranscription: {} } : {}),
                speechConfig: {
                    voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: session.context.speaker?.voice ?? this.config.voice ?? 'Aoede' }
                    }
                }
            },
            callbacks: {
                onopen: callbacks.onOpen,
                onmessage: (message) => {
                    const content = message.serverContent;
                    if (!content)
                        return;
                    const parts = content.modelTurn?.parts ?? [];
                    const hasOutputTranscription = Boolean(content.outputTranscription?.text);
                    for (const part of parts) {
                        if (part.text && !hasOutputTranscription)
                            callbacks.onTextDelta?.(part.text);
                        const inline = part.inlineData;
                        if (!inline?.data || !inline.mimeType?.startsWith('audio/'))
                            continue;
                        const match = /rate=(\d+)/.exec(inline.mimeType);
                        callbacks.onAudio(decodeBase64(inline.data), match ? Number(match[1]) : 24000, { mimeType: inline.mimeType, format: inline.mimeType.includes('pcm') ? 'pcm16' : 'unknown', channels: 1 });
                    }
                    const input = content.inputTranscription?.text;
                    if (input) {
                        const delta = input.startsWith(this.inputTranscript) ? input.slice(this.inputTranscript.length) : input;
                        this.inputTranscript = input;
                        if (delta)
                            callbacks.onUserTranscriptDelta?.(delta);
                        if (content.inputTranscription?.finished)
                            callbacks.onUserTranscriptFinal?.(input);
                    }
                    const output = content.outputTranscription?.text;
                    if (output) {
                        const delta = output.startsWith(this.outputTranscript) ? output.slice(this.outputTranscript.length) : output;
                        this.outputTranscript = output;
                        if (delta)
                            callbacks.onTextDelta?.(delta);
                        if (content.outputTranscription?.finished)
                            callbacks.onTextFinal?.(output);
                    }
                    if (content.turnComplete) {
                        if (this.outputTranscript)
                            callbacks.onTextFinal?.(this.outputTranscript);
                        if (this.inputTranscript)
                            callbacks.onUserTranscriptFinal?.(this.inputTranscript);
                        callbacks.onResponseComplete?.();
                        this.outputTranscript = '';
                        this.inputTranscript = '';
                    }
                },
                onerror: callbacks.onError,
                onclose: callbacks.onClose
            }
        });
    }
    async sendAudio(data, sampleRate) {
        if (!this.session)
            return;
        await this.session.sendRealtimeInput({ audio: { data: encodeBase64(data), mimeType: `audio/pcm;rate=${sampleRate}` } });
    }
    async sendVideo(data, mimeType) {
        if (!this.session)
            return;
        await this.session.sendRealtimeInput({ video: { data, mimeType } });
    }
    async disconnect() {
        try {
            await this.session?.close?.();
        }
        finally {
            this.session = null;
        }
    }
}
//# sourceMappingURL=GoogleGenAIAdapter.js.map