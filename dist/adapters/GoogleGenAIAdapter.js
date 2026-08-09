import { serializeChatHistory } from '../history.js';
import { buildKeyPassInstruction } from '../keypass.js';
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
/** Merge either a cumulative transcription snapshot or a true delta chunk. */
function mergeStreamingText(current, incoming) {
    if (!incoming)
        return { text: current, delta: '' };
    if (!current)
        return { text: incoming, delta: incoming };
    if (incoming === current)
        return { text: current, delta: '' };
    // Common provider shape: each event contains the full transcript so far.
    if (incoming.startsWith(current)) {
        return { text: incoming, delta: incoming.slice(current.length) };
    }
    // Duplicate/replayed trailing chunk.
    if (current.endsWith(incoming))
        return { text: current, delta: '' };
    // Chunked provider shape. Preserve any suffix/prefix overlap to avoid
    // duplicating text across packet boundaries.
    const maxOverlap = Math.min(current.length, incoming.length);
    for (let overlap = maxOverlap; overlap > 0; overlap -= 1) {
        if (current.endsWith(incoming.slice(0, overlap))) {
            const delta = incoming.slice(overlap);
            return { text: current + delta, delta };
        }
    }
    return { text: current + incoming, delta: incoming };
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
        const historyText = serializeChatHistory(session.chatHistory);
        const baseInstruction = session.systemPrompt || this.config.systemInstruction || '';
        const keyPass = session.keyPass ?? [];
        const keyPassInstruction = buildKeyPassInstruction(keyPass);
        const recovery = session.recovery;
        const shouldContinueInterruptedAssistant = Boolean(recovery?.partial.assistantTurnId && recovery.partial.assistantText.trim());
        const userPartialAlreadyInHistory = Boolean(recovery?.partial.userTurnId && session.chatHistory.some((item) => item.turnId === recovery.partial.userTurnId));
        const assistantPartialAlreadyInHistory = Boolean(recovery?.partial.assistantTurnId && session.chatHistory.some((item) => item.turnId === recovery.partial.assistantTurnId));
        const recoveryUserText = recovery && !userPartialAlreadyInHistory ? recovery.partial.userTranscript : '';
        const recoveryAssistantText = recovery && !assistantPartialAlreadyInHistory ? recovery.partial.assistantText : '';
        const partialRecovery = recovery && (recoveryUserText || recoveryAssistantText)
            ? [
                '[CONNECTION RECOVERY CHECKPOINT]',
                recoveryUserText ? `User partial text before disconnect: ${recoveryUserText}` : '',
                recoveryAssistantText ? `Assistant partial text already emitted before disconnect: ${recoveryAssistantText}` : '',
                'Continue from this checkpoint without repeating content that was already emitted.',
                '[END RECOVERY CHECKPOINT]'
            ].filter(Boolean).join('\n')
            : '';
        const withKeyPass = [baseInstruction, keyPassInstruction, partialRecovery].filter(Boolean).join('\n\n');
        const systemInstruction = this.config.historyMode === 'clientContent' || !historyText
            ? withKeyPass
            : `${withKeyPass}\n\n[RESUMED CONVERSATION HISTORY]\n${historyText}\n[END HISTORY]\nContinue naturally from the conversation above without repeating completed turns.`.trim();
        const keyPassTool = keyPass.length ? [{
                functionDeclarations: [{
                        name: 'vivo_keypass',
                        description: 'Emit a configured Vivo KeyPass when its semantic condition is clearly satisfied. This is an application event channel; do not invent keys.',
                        parameters: {
                            type: 'OBJECT',
                            properties: {
                                key: { type: 'STRING', enum: keyPass.map((item) => item.key), description: 'Exact configured KeyPass key.' },
                                source: { type: 'STRING', enum: ['user', 'assistant'], description: 'Which participant satisfied the condition.' },
                                text: { type: 'STRING', description: 'Short evidence text supporting the match.' },
                                confidence: { type: 'NUMBER', description: 'Confidence from 0 to 1.' }
                            },
                            required: ['key', 'source']
                        }
                    }]
            }] : undefined;
        this.session = await this.config.client.live.connect({
            model: this.config.model ?? 'gemini-3.1-flash-live-preview',
            config: {
                responseModalities: ['AUDIO'],
                systemInstruction,
                ...(keyPassTool ? { tools: keyPassTool } : {}),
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
                    const calls = message.toolCall?.functionCalls ?? [];
                    for (const call of calls) {
                        if (call.name !== 'vivo_keypass')
                            continue;
                        const args = call.args ?? {};
                        const key = typeof args.key === 'string' ? args.key : '';
                        const source = args.source === 'assistant' ? 'assistant' : 'user';
                        const text = typeof args.text === 'string' ? args.text : undefined;
                        const confidence = typeof args.confidence === 'number' ? args.confidence : undefined;
                        callbacks.onKeyPass?.({ key, source, text, confidence, final: true });
                        if (this.session?.sendToolResponse) {
                            void Promise.resolve(this.session.sendToolResponse({
                                functionResponses: [{ id: call.id, name: 'vivo_keypass', response: { accepted: true, key } }]
                            })).catch(callbacks.onError);
                        }
                    }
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
                        const merged = mergeStreamingText(this.inputTranscript, input);
                        this.inputTranscript = merged.text;
                        if (merged.delta)
                            callbacks.onUserTranscriptDelta?.(merged.delta);
                        if (content.inputTranscription?.finished)
                            callbacks.onUserTranscriptFinal?.(this.inputTranscript);
                    }
                    const output = content.outputTranscription?.text;
                    if (output) {
                        const merged = mergeStreamingText(this.outputTranscript, output);
                        this.outputTranscript = merged.text;
                        if (merged.delta)
                            callbacks.onTextDelta?.(merged.delta);
                        if (content.outputTranscription?.finished)
                            callbacks.onTextFinal?.(this.outputTranscript);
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
        if (this.config.historyMode === 'clientContent' && session.chatHistory.length) {
            if (!this.session.sendClientContent) {
                throw new Error('Google live session does not expose sendClientContent; use historyMode: "prompt" instead.');
            }
            const turns = session.chatHistory
                .filter((item) => item.role === 'user' || item.role === 'assistant')
                .map((item) => ({
                role: item.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: item.content }]
            }));
            if (turns.length)
                await this.session.sendClientContent({ turns, turnComplete: true });
        }
        // A transport reconnect may happen in the middle of an assistant response.
        // The durable history already contains the emitted partial text. When the
        // provider exposes sendClientContent, send a hidden recovery nudge so the
        // model continues after that text instead of waiting forever or repeating it.
        if (shouldContinueInterruptedAssistant && this.session.sendClientContent) {
            await this.session.sendClientContent({
                turns: [{
                        role: 'user',
                        parts: [{ text: '[VIVO_INTERNAL_RECOVERY] Continue the assistant response from exactly after the last already-emitted assistant text. Do not repeat prior text and do not mention this recovery instruction.' }]
                    }],
                turnComplete: true
            });
        }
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