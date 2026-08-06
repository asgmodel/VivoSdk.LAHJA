import { EventBus } from './core/EventBus.js';
import { normalizeError, VivoConversationError } from './core/errors.js';
import { MediaManager } from './media/MediaManager.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { VideoFrameProducer } from './video/VideoFrameProducer.js';
import { buildConversationPrompt, mergeConversationContext, normalizeConversationContext } from './context.js';
const uid = (prefix = 'vivo') => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
function concatBytes(chunks) {
    const size = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
    const out = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return out;
}
export class VivoConversationClient {
    events = new EventBus();
    media = new MediaManager();
    audioEngine = new AudioEngine(this.events);
    videoProducer = new VideoFrameProducer();
    adapter;
    config;
    destroyed = false;
    intentionallyStopping = false;
    reconnectTimer = null;
    vadAboveSince = null;
    vadBelowSince = null;
    userSpeechStartedAt = null;
    listeningStartedAt = null;
    speakingStartedAt = null;
    conversationId = null;
    userTurnId = null;
    assistantTurnId = null;
    responseId = null;
    userTurnStartedAt = null;
    assistantTurnStartedAt = null;
    streamSequence = 0;
    assistantText = '';
    userTranscript = '';
    assistantAudioChunks = [];
    userAudioChunks = [];
    preRollAudio = [];
    assistantAudioBytes = 0;
    userAudioBytes = 0;
    assistantAudioSampleRate = 24000;
    userAudioSampleRate = 16000;
    assistantAudioTruncated = false;
    userAudioTruncated = false;
    assistantInterrupted = false;
    assistantAudioStarted = false;
    assistantTextFinalEmitted = false;
    assistantAudioFinalEmitted = false;
    assistantFinalizeTimer = null;
    userFinalizeTimer = null;
    state;
    constructor(config) {
        this.config = this.normalizeConfig(config);
        this.adapter = config.adapter ?? this.createAdapter();
        this.state = this.createInitialState(this.config.mode ?? 'video');
        this.bindInternalEvents();
    }
    session = {
        start: (options) => this.start(options),
        end: (reason = 'user') => this.end(reason),
        pause: () => this.pause(),
        resume: () => this.resume()
    };
    microphone = {
        enable: () => this.setMicrophone(true),
        disable: () => this.setMicrophone(false),
        toggle: () => this.setMicrophone(!this.state.audio.enabled),
        setDevice: (deviceId) => this.setAudioDevice(deviceId)
    };
    camera = {
        enable: () => this.setCamera(true),
        disable: () => this.setCamera(false),
        toggle: () => this.setCamera(!this.state.video.enabled),
        switch: () => this.switchCamera(),
        setDevice: (deviceId) => this.setVideoDevice(deviceId)
    };
    devices = { list: () => this.listDevices() };
    async initialize() {
        this.assertAlive();
        if (this.state.initialized)
            return;
        this.patchState({ status: 'initializing' });
        if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
            throw this.fail(new VivoConversationError({
                code: 'MEDIA_UNSUPPORTED', message: 'This browser does not support media capture.',
                source: 'unknown', recoverable: false
            }));
        }
        this.patchState({ initialized: true, status: 'idle' });
    }
    async start(options = {}) {
        this.assertAlive();
        if (this.isActive()) {
            throw this.report(new VivoConversationError({
                code: 'SESSION_ALREADY_ACTIVE', message: 'A conversation session is already active.',
                source: 'session', recoverable: true
            }));
        }
        if (!this.state.initialized)
            await this.initialize();
        this.intentionallyStopping = false;
        const sessionId = uid('ses');
        const context = mergeConversationContext(this.config.context, options.context);
        const systemPrompt = buildConversationPrompt(context);
        this.resetActivity();
        this.resetStreaming(sessionId);
        this.patchState({ sessionId, status: 'connecting', startedAt: null, endedAt: null, reconnectAttempts: 0, context });
        this.events.emit('session.starting', { sessionId, context: structuredClone(context), systemPrompt });
        await this.openMediaAndConnect();
    }
    async end(reason = 'user') {
        if (this.destroyed)
            return;
        this.intentionallyStopping = true;
        this.clearFinalizeTimers();
        if (this.reconnectTimer !== null && typeof window !== 'undefined')
            window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        this.leaveListening();
        this.finishUserSpeech();
        this.finalizeUserTurn(Date.now());
        this.finalizeAssistantTurn(Date.now(), this.assistantInterrupted);
        this.audioEngine.stopOutput();
        await Promise.resolve(this.adapter.disconnect()).catch(() => undefined);
        this.videoProducer.stop();
        this.audioEngine.destroy();
        this.media.stop();
        const endedAt = Date.now();
        const previousId = this.state.sessionId;
        this.patchState({
            status: 'ended', connected: false, paused: false, endedAt,
            activity: { listening: false, assistantSpeaking: false, userSpeaking: false, listeningStartedAt: null, speakingStartedAt: null },
            audio: { ...this.state.audio, enabled: false, inputLevel: 0, outputLevel: 0 },
            video: { ...this.state.video, enabled: false }
        });
        this.events.emit('session.ended', { sessionId: previousId, endedAt, reason });
    }
    pause() {
        this.assertActive();
        this.leaveListening();
        this.finishUserSpeech();
        this.audioEngine.stopOutput();
        this.media.setAudioEnabled(false);
        this.media.setVideoEnabled(false);
        this.patchState({ paused: true, status: 'paused' });
        this.events.emit('session.paused', { sessionId: this.state.sessionId, at: Date.now() });
    }
    resume() {
        this.assertActive();
        this.media.setAudioEnabled(this.state.audio.enabled);
        this.media.setVideoEnabled(this.state.mode === 'video' && this.state.video.enabled);
        this.patchState({ paused: false });
        this.enterListening();
        this.events.emit('session.resumed', { sessionId: this.state.sessionId, at: Date.now() });
    }
    async setMicrophone(enabled) {
        this.assertAlive();
        this.assertActive();
        this.media.setAudioEnabled(enabled);
        if (!enabled)
            this.finishUserSpeech();
        this.patchState({ audio: { ...this.state.audio, enabled } });
        this.events.emit(enabled ? 'microphone.enabled' : 'microphone.disabled', enabled ? { stream: this.media.currentStream } : undefined);
    }
    async setCamera(enabled) {
        this.assertAlive();
        this.assertActive();
        if (this.state.mode === 'audio' && enabled) {
            throw this.report(new VivoConversationError({
                code: 'VIDEO_DISABLED_BY_MODE', message: 'Camera cannot be enabled while conversation mode is audio.',
                source: 'camera', recoverable: true
            }));
        }
        this.media.setVideoEnabled(enabled);
        this.patchState({ video: { ...this.state.video, enabled } });
        this.events.emit(enabled ? 'camera.enabled' : 'camera.disabled', enabled ? { stream: this.media.currentStream } : undefined);
    }
    async switchCamera() {
        this.assertAlive();
        const facing = this.config.video?.facingMode === 'environment' ? 'user' : 'environment';
        this.config = { ...this.config, video: { ...this.config.video, deviceId: undefined, facingMode: facing } };
        if (this.isActive())
            await this.restartMedia();
    }
    async setAudioDevice(deviceId) {
        this.config = { ...this.config, audio: { ...this.config.audio, deviceId } };
        this.patchState({ audio: { ...this.state.audio, deviceId } });
        if (this.isActive())
            await this.restartMedia();
    }
    async setVideoDevice(deviceId) {
        this.config = { ...this.config, video: { ...this.config.video, deviceId } };
        this.patchState({ video: { ...this.state.video, deviceId } });
        if (this.isActive())
            await this.restartMedia();
    }
    async listDevices() {
        this.assertAlive();
        return this.media.listDevices();
    }
    setContext(context) {
        this.assertAlive();
        if (this.isActive()) {
            throw this.report(new VivoConversationError({
                code: 'CONTEXT_LOCKED_DURING_SESSION', message: 'Conversation context cannot be replaced while a session is active. Pass context to the next session.start() call instead.',
                source: 'session', recoverable: true
            }));
        }
        const normalized = normalizeConversationContext(context);
        this.config = { ...this.config, context: normalized };
        this.patchState({ context: normalized });
        this.events.emit('context.changed', { context: structuredClone(normalized), systemPrompt: buildConversationPrompt(normalized) });
    }
    getContext() { return structuredClone(this.state.context); }
    getSystemPrompt() { return buildConversationPrompt(this.state.context); }
    async showVivo(options) {
        this.assertAlive();
        const { VivoComponent } = await import('./ui/VivoConversationUI.js');
        return new VivoComponent({ ...options, client: this });
    }
    getState() { return structuredClone(this.state); }
    getStream() { return this.media.currentStream; }
    on(event, handler) {
        return this.events.on(event, handler);
    }
    once(event, handler) {
        return this.events.once(event, handler);
    }
    onAny(handler) {
        return this.events.onAny(handler);
    }
    /** AsyncIterable event stream. Optionally filter to one event type. */
    stream(event, options = {}) {
        const client = this;
        return {
            [Symbol.asyncIterator]() {
                const queue = [];
                const waiters = [];
                let done = false;
                let outerSequence = 0;
                const finish = () => {
                    if (done)
                        return;
                    done = true;
                    off();
                    while (waiters.length)
                        waiters.shift()({ done: true, value: undefined });
                };
                const off = client.events.onAny((name, payload) => {
                    if (event && name !== event)
                        return;
                    const wrapped = {
                        eventId: uid('evt'), type: name, sequence: ++outerSequence, timestamp: Date.now(),
                        sessionId: client.state.sessionId, data: payload
                    };
                    const waiter = waiters.shift();
                    if (waiter)
                        waiter({ done: false, value: wrapped });
                    else
                        queue.push(wrapped);
                });
                options.signal?.addEventListener('abort', finish, { once: true });
                return {
                    next() {
                        if (queue.length)
                            return Promise.resolve({ done: false, value: queue.shift() });
                        if (done)
                            return Promise.resolve({ done: true, value: undefined });
                        return new Promise((resolve) => waiters.push(resolve));
                    },
                    return() { finish(); return Promise.resolve({ done: true, value: undefined }); }
                };
            }
        };
    }
    async destroy() {
        if (this.destroyed)
            return;
        await this.end('destroy');
        this.destroyed = true;
        this.events.clear();
    }
    async openMediaAndConnect() {
        const audioConfig = this.config.audio;
        const videoConfig = this.config.video;
        const stream = await this.media.acquire(audioConfig, videoConfig).catch((e) => { throw this.fail(e); });
        this.patchState({
            audio: { ...this.state.audio, enabled: stream.getAudioTracks().length > 0 },
            video: { ...this.state.video, enabled: stream.getVideoTracks().length > 0 }
        });
        if (stream.getAudioTracks().length)
            this.events.emit('microphone.enabled', { stream });
        if (stream.getVideoTracks().length)
            this.events.emit('camera.enabled', { stream });
        await this.audioEngine.startInput(stream, (data, rate) => this.handleMicrophonePcm(data, rate));
        if (this.state.mode === 'video' && stream.getVideoTracks().length)
            this.startVideoProducer(stream);
        this.events.emit('connection.connecting', { attempt: this.state.reconnectAttempts });
        await this.connectAdapter(true);
    }
    async connectAdapter(firstConnection) {
        await this.adapter.connect({
            session: {
                id: this.state.sessionId, mode: this.state.mode,
                context: structuredClone(this.state.context), systemPrompt: buildConversationPrompt(this.state.context)
            },
            callbacks: {
                onOpen: () => {
                    this.reconnectTimer = null;
                    const startedAt = this.state.startedAt ?? Date.now();
                    this.patchState({ connected: true, startedAt, reconnectAttempts: 0 });
                    this.events.emit('connection.connected', { sessionId: this.state.sessionId });
                    this.enterListening();
                    if (firstConnection)
                        this.events.emit('session.started', { sessionId: this.state.sessionId, startedAt, context: structuredClone(this.state.context) });
                },
                onAudio: (data, sampleRate, meta) => this.handleAssistantAudio(data, sampleRate, meta),
                onTextDelta: (delta) => this.handleAssistantTextDelta(delta),
                onTextFinal: (text) => this.handleAssistantTextFinal(text),
                onUserTranscriptDelta: (delta) => this.handleUserTranscriptDelta(delta),
                onUserTranscriptFinal: (text) => this.handleUserTranscriptFinal(text),
                onResponseComplete: () => this.finalizeAssistantTurn(Date.now(), this.assistantInterrupted),
                onClose: (reason) => {
                    this.leaveListening();
                    this.patchState({ connected: false });
                    this.events.emit('connection.disconnected', { reason });
                    if (!this.intentionallyStopping)
                        this.scheduleReconnect(reason);
                },
                onError: (error) => {
                    this.leaveListening();
                    this.patchState({ connected: false });
                    this.events.emit('connection.disconnected', { reason: error });
                    this.emitRecoverableError(normalizeError(error, { code: 'PROVIDER_CONNECTION_ERROR', source: 'provider', recoverable: true }));
                    if (!this.intentionallyStopping)
                        this.scheduleReconnect(error);
                }
            }
        }).catch((error) => {
            throw this.fail(normalizeError(error, { code: 'CONNECTION_FAILED', source: 'connection', recoverable: true }));
        });
    }
    handleMicrophonePcm(data, sampleRate) {
        const canUpload = !this.state.paused && this.state.connected && this.state.audio.enabled;
        const halfDuplexBlocked = this.config.duplex?.mode === 'half' && this.state.activity.assistantSpeaking;
        if (canUpload && !halfDuplexBlocked)
            void this.adapter.sendAudio(data, sampleRate);
        this.userAudioSampleRate = sampleRate;
        if (!this.state.activity.userSpeaking) {
            this.preRollAudio.push({ data: data.slice(), sampleRate });
            if (this.preRollAudio.length > 3)
                this.preRollAudio.shift();
            return;
        }
        this.pushUserAudioChunk(data, sampleRate);
    }
    handleAssistantAudio(data, sampleRate, meta) {
        if (this.state.paused || this.intentionallyStopping)
            return;
        this.ensureAssistantTurn();
        this.endThinking();
        this.assistantAudioSampleRate = sampleRate;
        const base = this.streamBase(this.assistantTurnId, this.responseId);
        if (!this.assistantAudioStarted) {
            this.assistantAudioStarted = true;
            this.events.emit('assistant.audio.started', base);
        }
        this.bufferAudio('assistant', data);
        const payload = {
            ...base, role: 'assistant', audio: data.slice(), format: meta?.format ?? 'pcm16',
            mimeType: meta?.mimeType ?? `audio/pcm;rate=${sampleRate}`, sampleRate, channels: meta?.channels ?? 1
        };
        this.events.emit('assistant.audio.chunk', payload);
        this.events.emit('response.delta', { ...base, audioChunk: data.slice(), sampleRate });
        this.audioEngine.beginAssistantSpeech(this.state.sessionId);
        void this.audioEngine.playPcm16(data, sampleRate);
    }
    handleAssistantTextDelta(delta) {
        if (!delta)
            return;
        this.ensureAssistantTurn();
        this.endThinking();
        const base = this.streamBase(this.assistantTurnId, this.responseId);
        if (!this.assistantText)
            this.events.emit('assistant.text.started', base);
        this.assistantText += delta;
        this.events.emit('assistant.text.delta', { ...base, role: 'assistant', delta, text: this.assistantText });
        this.events.emit('response.delta', { ...base, textDelta: delta, text: this.assistantText });
    }
    handleAssistantTextFinal(text) {
        this.ensureAssistantTurn();
        this.endThinking();
        if (text)
            this.assistantText = text;
        const base = this.streamBase(this.assistantTurnId, this.responseId);
        if (!this.assistantTextFinalEmitted) {
            this.assistantTextFinalEmitted = true;
            this.events.emit('assistant.text.final', {
                ...base, role: 'assistant', text: this.assistantText,
                language: this.state.context.language, dialect: this.state.context.dialect
            });
        }
    }
    handleUserTranscriptDelta(delta) {
        if (!delta)
            return;
        this.ensureUserTurn();
        const base = this.streamBase(this.userTurnId);
        if (!this.userTranscript)
            this.events.emit('user.transcript.started', base);
        this.userTranscript += delta;
        this.events.emit('user.transcript.delta', { ...base, role: 'user', delta, text: this.userTranscript });
    }
    handleUserTranscriptFinal(text) {
        this.ensureUserTurn();
        if (text)
            this.userTranscript = text;
        const base = this.streamBase(this.userTurnId);
        this.events.emit('user.transcript.final', {
            ...base, role: 'user', text: this.userTranscript,
            language: this.state.context.language, dialect: this.state.context.dialect
        });
        if (this.userFinalizeTimer)
            clearTimeout(this.userFinalizeTimer);
        this.userFinalizeTimer = null;
        this.finalizeUserTurn(Date.now());
    }
    startVideoProducer(stream) {
        this.videoProducer.start(stream, {
            width: this.config.video?.width ?? 480, height: this.config.video?.height ?? 270,
            intervalMs: this.config.video?.frameIntervalMs ?? 1000, quality: this.config.video?.jpegQuality ?? 0.55
        }, (base64, mimeType) => {
            if (!this.state.paused && this.state.connected && this.state.video.enabled)
                void this.adapter.sendVideo(base64, mimeType);
        });
    }
    async restartMedia() {
        this.videoProducer.stop();
        this.audioEngine.stopInput();
        const stream = await this.media.acquire(this.config.audio ?? {}, this.config.video ?? {});
        await this.audioEngine.startInput(stream, (data, rate) => this.handleMicrophonePcm(data, rate));
        if (this.state.mode === 'video' && stream.getVideoTracks().length)
            this.startVideoProducer(stream);
    }
    scheduleReconnect(reason) {
        const cfg = this.config.reconnect;
        if (!cfg.enabled || this.intentionallyStopping || this.reconnectTimer !== null)
            return;
        const attempt = this.state.reconnectAttempts + 1;
        if (attempt > (cfg.maxAttempts ?? 5)) {
            this.fail(new VivoConversationError({
                code: 'RECONNECT_EXHAUSTED', message: 'Maximum reconnect attempts reached.',
                source: 'connection', recoverable: false, cause: reason
            }));
            return;
        }
        const delay = Math.min((cfg.baseDelayMs ?? 500) * 2 ** (attempt - 1), cfg.maxDelayMs ?? 8000);
        this.patchState({ status: 'reconnecting', reconnectAttempts: attempt });
        this.events.emit('connection.reconnecting', { attempt, delayMs: delay });
        this.reconnectTimer = window.setTimeout(async () => {
            try {
                await this.connectAdapter(false);
            }
            catch (error) {
                this.scheduleReconnect(error);
            }
        }, delay);
    }
    bindInternalEvents() {
        this.events.on('assistant.speech.started', ({ at }) => {
            if (this.intentionallyStopping)
                return;
            this.leaveListening();
            this.ensureAssistantTurn(at);
            this.endThinking();
            if (this.speakingStartedAt === null)
                this.speakingStartedAt = at;
            this.patchState({
                status: 'speaking',
                activity: { ...this.state.activity, assistantSpeaking: true, speakingStartedAt: this.speakingStartedAt }
            });
            this.events.emit('speaking.started', { sessionId: this.state.sessionId, at });
        });
        this.events.on('assistant.speech.ended', ({ at }) => {
            if (this.speakingStartedAt === null && !this.state.activity.assistantSpeaking)
                return;
            const started = this.speakingStartedAt ?? at;
            this.speakingStartedAt = null;
            this.patchState({ activity: { ...this.state.activity, assistantSpeaking: false, speakingStartedAt: null } });
            this.events.emit('speaking.ended', { sessionId: this.state.sessionId, at, durationMs: Math.max(0, at - started) });
            if (this.assistantTurnId) {
                this.events.emit('assistant.audio.ended', { ...this.streamBase(this.assistantTurnId, this.responseId), durationMs: Math.max(0, at - started) });
                this.scheduleAssistantFinalize(at);
            }
            if (this.state.connected && !this.state.paused && !this.intentionallyStopping)
                this.enterListening();
        });
        this.events.on('audio.input.level', ({ level }) => {
            this.patchState({ audio: { ...this.state.audio, inputLevel: level } }, false);
            this.updateVoiceActivity(level);
        });
        this.events.on('audio.output.level', ({ level }) => this.patchState({ audio: { ...this.state.audio, outputLevel: level } }, false));
    }
    updateVoiceActivity(level) {
        const cfg = this.config.voiceActivity;
        if (!cfg.enabled || !this.isActive() || this.state.paused || !this.state.audio.enabled)
            return;
        const now = Date.now();
        const threshold = cfg.threshold ?? 0.08;
        if (level >= threshold) {
            this.vadBelowSince = null;
            this.vadAboveSince ??= now;
            if (!this.state.activity.userSpeaking && now - this.vadAboveSince >= (cfg.startHoldMs ?? 120)) {
                this.userSpeechStartedAt = now;
                this.ensureUserTurn(now);
                this.patchState({ activity: { ...this.state.activity, userSpeaking: true } });
                this.events.emit('user.speech.started', { sessionId: this.state.sessionId, at: now });
                this.events.emit('user.audio.started', this.streamBase(this.userTurnId));
                for (const item of this.preRollAudio)
                    this.pushUserAudioChunk(item.data, item.sampleRate);
                this.preRollAudio = [];
                if (this.state.activity.assistantSpeaking && this.config.duplex?.bargeIn) {
                    this.assistantInterrupted = true;
                    const base = this.streamBase(this.userTurnId);
                    this.events.emit('bargein.detected', { ...base, assistantTurnId: this.assistantTurnId, userTurnId: this.userTurnId });
                    this.events.emit('assistant.interrupted', { ...this.streamBase(this.assistantTurnId, this.responseId), assistantTurnId: this.assistantTurnId });
                    this.finalizeAssistantTurn(now, true);
                    this.audioEngine.stopOutput();
                    void Promise.resolve(this.adapter.interrupt?.()).catch(() => undefined);
                }
            }
            return;
        }
        this.vadAboveSince = null;
        if (!this.state.activity.userSpeaking)
            return;
        this.vadBelowSince ??= now;
        if (now - this.vadBelowSince >= (cfg.endSilenceMs ?? 650))
            this.finishUserSpeech(now);
    }
    finishUserSpeech(at = Date.now()) {
        if (!this.state.activity.userSpeaking && this.userSpeechStartedAt === null) {
            this.vadAboveSince = null;
            this.vadBelowSince = null;
            return;
        }
        const started = this.userSpeechStartedAt ?? at;
        this.userSpeechStartedAt = null;
        this.vadAboveSince = null;
        this.vadBelowSince = null;
        this.patchState({ activity: { ...this.state.activity, userSpeaking: false } });
        this.events.emit('user.speech.ended', { sessionId: this.state.sessionId, at, durationMs: Math.max(0, at - started) });
        this.emitUserAudioFinal(at);
        this.beginThinking(at);
        if (this.userFinalizeTimer)
            clearTimeout(this.userFinalizeTimer);
        this.userFinalizeTimer = setTimeout(() => this.finalizeUserTurn(Date.now()), 500);
    }
    ensureUserTurn(at = Date.now()) {
        if (this.userTurnId)
            return;
        this.userTurnId = uid('turn_user');
        this.userTurnStartedAt = at;
        this.userTranscript = '';
        this.userAudioChunks = [];
        this.userAudioBytes = 0;
        this.userAudioTruncated = false;
        this.events.emit('turn.started', { ...this.streamBase(this.userTurnId), role: 'user', startedAt: at });
    }
    ensureAssistantTurn(at = Date.now()) {
        if (this.assistantTurnId)
            return;
        if (this.assistantFinalizeTimer) {
            clearTimeout(this.assistantFinalizeTimer);
            this.assistantFinalizeTimer = null;
        }
        this.assistantTurnId = uid('turn_assistant');
        this.responseId = uid('resp');
        this.assistantTurnStartedAt = at;
        this.assistantText = '';
        this.assistantAudioChunks = [];
        this.assistantAudioBytes = 0;
        this.assistantAudioTruncated = false;
        this.assistantInterrupted = false;
        this.assistantAudioStarted = false;
        this.assistantTextFinalEmitted = false;
        this.assistantAudioFinalEmitted = false;
        this.events.emit('turn.started', { ...this.streamBase(this.assistantTurnId, this.responseId), role: 'assistant', startedAt: at });
    }
    pushUserAudioChunk(data, sampleRate) {
        if (!this.userTurnId)
            return;
        this.bufferAudio('user', data);
        if (this.config.streaming?.emitUserAudioChunks !== false) {
            this.events.emit('user.audio.chunk', {
                ...this.streamBase(this.userTurnId), role: 'user', audio: data.slice(), format: 'pcm16',
                mimeType: `audio/pcm;rate=${sampleRate}`, sampleRate, channels: 1
            });
        }
    }
    bufferAudio(role, data) {
        if (this.config.streaming?.collectFinalAudio === false)
            return;
        const max = this.config.streaming?.maxBufferedAudioBytes ?? 16 * 1024 * 1024;
        if (role === 'user') {
            if (this.userAudioBytes + data.byteLength > max) {
                this.userAudioTruncated = true;
                return;
            }
            this.userAudioChunks.push(data.slice());
            this.userAudioBytes += data.byteLength;
        }
        else {
            if (this.assistantAudioBytes + data.byteLength > max) {
                this.assistantAudioTruncated = true;
                return;
            }
            this.assistantAudioChunks.push(data.slice());
            this.assistantAudioBytes += data.byteLength;
        }
    }
    emitUserAudioFinal(at) {
        if (!this.userTurnId || this.config.streaming?.collectFinalAudio === false)
            return;
        const audio = concatBytes(this.userAudioChunks);
        const durationMs = audio.byteLength ? Math.round((audio.byteLength / 2 / this.userAudioSampleRate) * 1000) : 0;
        this.events.emit('user.audio.final', {
            ...this.streamBase(this.userTurnId), role: 'user', audio, format: 'pcm16',
            mimeType: `audio/pcm;rate=${this.userAudioSampleRate}`, sampleRate: this.userAudioSampleRate, channels: 1,
            durationMs, truncated: this.userAudioTruncated
        });
    }
    emitAssistantAudioFinal(at) {
        if (!this.assistantTurnId || this.config.streaming?.collectFinalAudio === false || this.assistantAudioFinalEmitted)
            return null;
        this.assistantAudioFinalEmitted = true;
        const audio = concatBytes(this.assistantAudioChunks);
        const durationMs = audio.byteLength ? Math.round((audio.byteLength / 2 / this.assistantAudioSampleRate) * 1000) : 0;
        const payload = {
            ...this.streamBase(this.assistantTurnId, this.responseId), role: 'assistant', audio, format: 'pcm16',
            mimeType: `audio/pcm;rate=${this.assistantAudioSampleRate}`, sampleRate: this.assistantAudioSampleRate, channels: 1,
            durationMs, truncated: this.assistantAudioTruncated
        };
        this.events.emit('assistant.audio.final', payload);
        return payload;
    }
    finalizeUserTurn(at) {
        if (!this.userTurnId || this.userTurnStartedAt === null)
            return;
        const id = this.userTurnId;
        const startedAt = this.userTurnStartedAt;
        const audio = this.config.streaming?.collectFinalAudio === false ? undefined : concatBytes(this.userAudioChunks);
        this.events.emit('turn.completed', {
            ...this.streamBase(id), role: 'user', startedAt, completedAt: at, durationMs: Math.max(0, at - startedAt),
            text: this.userTranscript || undefined, audio
        });
        this.userTurnId = null;
        this.userTurnStartedAt = null;
        this.userTranscript = '';
        this.userAudioChunks = [];
        this.userAudioBytes = 0;
    }
    finalizeAssistantTurn(at, interrupted) {
        if (!this.assistantTurnId || this.assistantTurnStartedAt === null)
            return;
        if (this.assistantFinalizeTimer) {
            clearTimeout(this.assistantFinalizeTimer);
            this.assistantFinalizeTimer = null;
        }
        const id = this.assistantTurnId;
        const responseId = this.responseId;
        const startedAt = this.assistantTurnStartedAt;
        const base = this.streamBase(id, responseId);
        const finalAudio = this.emitAssistantAudioFinal(at)?.audio;
        if (this.assistantText && !this.assistantTextFinalEmitted) {
            this.assistantTextFinalEmitted = true;
            this.events.emit('assistant.text.final', {
                ...base, role: 'assistant', text: this.assistantText,
                language: this.state.context.language, dialect: this.state.context.dialect
            });
        }
        const turn = {
            ...base, role: 'assistant', startedAt, completedAt: at, durationMs: Math.max(0, at - startedAt),
            text: this.assistantText || undefined, audio: finalAudio, interrupted
        };
        this.events.emit(interrupted ? 'turn.interrupted' : 'turn.completed', turn);
        this.events.emit('response.completed', {
            ...base, text: this.assistantText, audio: finalAudio, startedAt, completedAt: at,
            durationMs: Math.max(0, at - startedAt), interrupted
        });
        this.assistantTurnId = null;
        this.responseId = null;
        this.assistantTurnStartedAt = null;
        this.assistantText = '';
        this.assistantAudioChunks = [];
        this.assistantAudioBytes = 0;
        this.assistantInterrupted = false;
    }
    scheduleAssistantFinalize(at) {
        if (this.assistantFinalizeTimer)
            clearTimeout(this.assistantFinalizeTimer);
        this.assistantFinalizeTimer = setTimeout(() => this.finalizeAssistantTurn(at, this.assistantInterrupted), 180);
    }
    beginThinking(at = Date.now()) {
        if (!this.state.connected || this.intentionallyStopping || this.state.paused)
            return;
        this.leaveListening(at);
        this.patchState({ status: 'thinking' });
        this.events.emit('thinking.started', this.streamBase(this.userTurnId));
    }
    endThinking(at = Date.now()) {
        if (this.state.status !== 'thinking')
            return;
        this.events.emit('thinking.ended', this.streamBase(this.assistantTurnId, this.responseId));
    }
    enterListening() {
        if (this.intentionallyStopping || this.state.paused || !this.state.connected)
            return;
        if (this.state.activity.listening) {
            if (this.state.status !== 'listening')
                this.patchState({ status: 'listening' });
            return;
        }
        const at = Date.now();
        this.listeningStartedAt = at;
        this.patchState({
            status: 'listening',
            activity: { ...this.state.activity, listening: true, listeningStartedAt: at, assistantSpeaking: false, speakingStartedAt: null }
        });
        this.events.emit('listening.started', { sessionId: this.state.sessionId, at });
    }
    leaveListening(at = Date.now()) {
        if (!this.state.activity.listening && this.listeningStartedAt === null)
            return;
        const started = this.listeningStartedAt ?? at;
        this.listeningStartedAt = null;
        this.patchState({ activity: { ...this.state.activity, listening: false, listeningStartedAt: null } });
        this.events.emit('listening.ended', { sessionId: this.state.sessionId, at, durationMs: Math.max(0, at - started) });
    }
    streamBase(turnId, responseId = null) {
        return {
            sessionId: this.state.sessionId,
            conversationId: this.conversationId,
            turnId,
            responseId,
            sequence: ++this.streamSequence,
            at: Date.now()
        };
    }
    resetStreaming(sessionId) {
        this.clearFinalizeTimers();
        this.conversationId = uid('conv');
        this.streamSequence = 0;
        this.userTurnId = null;
        this.assistantTurnId = null;
        this.responseId = null;
        this.userTurnStartedAt = null;
        this.assistantTurnStartedAt = null;
        this.assistantText = '';
        this.userTranscript = '';
        this.assistantAudioChunks = [];
        this.userAudioChunks = [];
        this.preRollAudio = [];
        this.assistantAudioBytes = 0;
        this.userAudioBytes = 0;
        this.assistantAudioTruncated = false;
        this.userAudioTruncated = false;
        this.assistantAudioStarted = false;
        this.assistantTextFinalEmitted = false;
        this.assistantAudioFinalEmitted = false;
        void sessionId;
    }
    clearFinalizeTimers() {
        if (this.assistantFinalizeTimer)
            clearTimeout(this.assistantFinalizeTimer);
        if (this.userFinalizeTimer)
            clearTimeout(this.userFinalizeTimer);
        this.assistantFinalizeTimer = null;
        this.userFinalizeTimer = null;
    }
    resetActivity() {
        this.vadAboveSince = null;
        this.vadBelowSince = null;
        this.userSpeechStartedAt = null;
        this.listeningStartedAt = null;
        this.speakingStartedAt = null;
        this.state = {
            ...this.state,
            activity: { listening: false, assistantSpeaking: false, userSpeaking: false, listeningStartedAt: null, speakingStartedAt: null }
        };
    }
    normalizeConfig(config) {
        const mode = config.mode ?? 'video';
        return {
            ...config,
            mode,
            context: normalizeConversationContext(config.context),
            reconnect: { enabled: true, maxAttempts: 5, baseDelayMs: 500, maxDelayMs: 8000, ...config.reconnect },
            voiceActivity: { enabled: true, threshold: 0.08, startHoldMs: 120, endSilenceMs: 650, ...config.voiceActivity },
            duplex: { mode: 'full', bargeIn: true, ...config.duplex },
            streaming: { emitUserAudioChunks: true, collectFinalAudio: true, maxBufferedAudioBytes: 16 * 1024 * 1024, ...config.streaming },
            audio: { enabled: true, echoCancellation: true, noiseSuppression: true, autoGainControl: true, sampleRate: 16000, ...config.audio },
            video: {
                enabled: mode === 'video' ? config.video?.enabled ?? true : false,
                width: 480, height: 270, facingMode: 'user', frameIntervalMs: 1000, jpegQuality: 0.55,
                ...config.video,
                ...(mode === 'audio' ? { enabled: false } : {})
            }
        };
    }
    createAdapter() {
        throw new VivoConversationError({
            code: 'ADAPTER_REQUIRED', message: 'A realtime ConversationAdapter is required.',
            source: 'provider', recoverable: false
        });
    }
    createInitialState(mode) {
        return {
            sessionId: null, mode, status: 'idle', initialized: false, connected: false,
            paused: false, startedAt: null, endedAt: null, reconnectAttempts: 0, context: normalizeConversationContext(this.config.context),
            activity: { listening: false, assistantSpeaking: false, userSpeaking: false, listeningStartedAt: null, speakingStartedAt: null },
            audio: { enabled: false, inputLevel: 0, outputLevel: 0 },
            video: { enabled: false, width: this.config.video?.width ?? 480, height: this.config.video?.height ?? 270 }
        };
    }
    patchState(patch, emit = true) {
        this.state = { ...this.state, ...patch };
        if (emit)
            this.events.emit('state.changed', this.getState());
    }
    isActive() {
        return ['connecting', 'listening', 'thinking', 'speaking', 'paused', 'reconnecting'].includes(this.state.status);
    }
    assertActive() {
        if (!this.isActive())
            throw this.report(new VivoConversationError({
                code: 'SESSION_NOT_ACTIVE', message: 'No active conversation session.', source: 'session', recoverable: true
            }));
    }
    assertAlive() {
        if (this.destroyed)
            throw new VivoConversationError({
                code: 'CLIENT_DESTROYED', message: 'This client has been destroyed.', source: 'session', recoverable: false
            });
    }
    report(error) {
        const normalized = normalizeError(error, { code: 'UNKNOWN_ERROR', source: 'unknown', recoverable: true });
        this.events.emit('error', normalized.toPayload());
        return normalized;
    }
    emitRecoverableError(error) {
        this.events.emit('error', error.toPayload());
    }
    fail(error) {
        const normalized = normalizeError(error, { code: 'UNKNOWN_ERROR', source: 'unknown', recoverable: false });
        this.patchState({ status: 'error' });
        this.events.emit('error', normalized.toPayload());
        return normalized;
    }
}
//# sourceMappingURL=VivoConversationClient.js.map