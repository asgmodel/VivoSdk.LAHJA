import { EventBus } from './core/EventBus.js';
import { normalizeError, VivoConversationError } from './core/errors.js';
import { MediaManager } from './media/MediaManager.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { VideoFrameProducer } from './video/VideoFrameProducer.js';
import { buildConversationPrompt, mergeConversationContext, normalizeConversationContext } from './context.js';
import { createChatHistoryEntry, normalizeChatHistory, resumeChatHistory } from './history.js';
import { normalizeKeyPass } from './keypass.js';
import { createFloor, normalizeTurnTaking } from './turnTaking.js';
import { SessionRecoveryStore } from './sessionPersistence.js';
const uid = (prefix = 'vivo') => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
/**
 * Merge a provider's final text with text already accumulated from deltas.
 *
 * Providers are inconsistent: final may be a complete snapshot or only the
 * last chunk. This helper guarantees that a shorter trailing final chunk never
 * replaces a complete streamed transcript.
 */
function mergeFinalText(accumulated, finalText) {
    if (!finalText)
        return accumulated;
    if (!accumulated)
        return finalText;
    if (finalText === accumulated)
        return accumulated;
    // Provider sent a cumulative final snapshot.
    if (finalText.startsWith(accumulated))
        return finalText;
    // Provider sent only the last chunk (the bug fixed in 1.3.1).
    if (accumulated.endsWith(finalText))
        return accumulated;
    // A shorter final value is much more likely to be a trailing chunk than a
    // complete replacement. The streamed aggregate remains the source of truth.
    if (finalText.length < accumulated.length)
        return accumulated;
    // If the longer provider final looks like a complete corrected snapshot,
    // prefer it. This also permits punctuation/casing corrections at turn end.
    return finalText;
}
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
    screenProducer = new VideoFrameProducer();
    screenCapture = null;
    screenRequest = null;
    adapter;
    recoveryStore;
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
    keyPassLastMatchedAt = new Map();
    keyPassMatchedOnce = new Set();
    interruptionCandidateStartedAt = null;
    interruptionPeakLevel = 0;
    interruptionDetectedEmitted = false;
    interruptionAccepted = false;
    interruptionBlockedForCurrentSpeech = false;
    interruptionAudioBuffer = [];
    interruptionAudioBytes = 0;
    offlineInputQueue = [];
    offlineInputBytes = 0;
    deferredAssistantAudio = [];
    assistantResponseCompletePending = false;
    checkpointTimer = null;
    restoredCheckpoint = null;
    reconnectingFromAttempt = 0;
    pageHideHandler = () => {
        this.stopScreenShare('pagehide');
        if (this.isActive())
            this.persistRecoveryCheckpoint();
    };
    offlineHandler = () => { if (this.isActive())
        this.persistRecoveryCheckpoint(); };
    onlineHandler = () => {
        if (this.intentionallyStopping || this.state.connected || this.state.status !== 'reconnecting')
            return;
        if (this.reconnectTimer !== null && typeof window !== 'undefined')
            window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        void this.connectAdapter(false).catch((error) => this.scheduleReconnect(error));
    };
    state;
    constructor(config) {
        this.config = this.normalizeConfig(config);
        this.recoveryStore = new SessionRecoveryStore(this.config.sessionPersistence);
        this.adapter = config.adapter ?? this.createAdapter();
        this.state = this.createInitialState(this.config.mode ?? 'video');
        this.bindInternalEvents();
        if (typeof window !== 'undefined') {
            window.addEventListener('pagehide', this.pageHideHandler);
            window.addEventListener('offline', this.offlineHandler);
            window.addEventListener('online', this.onlineHandler);
        }
    }
    session = {
        start: (options) => this.start(options),
        end: (reason = 'user') => this.end(reason),
        pause: () => this.pause(),
        resume: () => this.resume(),
        /** Restore the most recent unexpected browser/network checkpoint. */
        restore: () => this.restorePersistedSession(),
        hasRecovery: () => this.hasPersistedSession(),
        clearRecovery: () => this.clearPersistedSession()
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
    screen = {
        start: (options) => this.startScreenShare(options),
        stop: () => this.stopScreenShare('requested'),
        getStream: () => this.screenCapture?.stream ?? null
    };
    devices = { list: () => this.listDevices() };
    history = {
        get: () => this.getChatHistory(),
        set: (chatHistory) => this.setChatHistory(chatHistory),
        append: (item) => this.appendChatHistory(item),
        clear: () => this.clearChatHistory()
    };
    /** Conversation-floor and interruption policy. May be changed during a live session. */
    turnTaking = {
        get: () => this.getTurnTaking(),
        set: (config) => this.setTurnTaking(config),
        setPriority: (priority) => this.setTurnTakingPriority(priority)
    };
    /** Manage default KeyPass semantic interaction rules between sessions. */
    keyPass = {
        get: () => this.getKeyPass(),
        set: (definitions) => this.setKeyPass(definitions),
        clear: () => this.clearKeyPass()
    };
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
        const recovery = this.recoveryStore.load();
        if (recovery) {
            this.patchState({ recovery: { ...this.state.recovery, restorable: true } });
            this.events.emit('session.recovery.available', { sessionId: recovery.sessionId, conversationId: recovery.conversationId, sequence: recovery.sequence, savedAt: recovery.savedAt });
        }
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
        const sourceHistory = options.chatHistory ?? this.config.chatHistory ?? this.state.chatHistory;
        const chatHistory = resumeChatHistory(sourceHistory, options.resumeFrom);
        const keyPass = normalizeKeyPass(options.keyPass ?? this.config.keyPass ?? this.state.keyPass);
        const turnTaking = normalizeTurnTaking(options.turnTaking ?? this.config.turnTaking ?? this.state.turnTaking);
        const systemPrompt = buildConversationPrompt(context);
        this.keyPassLastMatchedAt.clear();
        this.keyPassMatchedOnce.clear();
        this.restoredCheckpoint = null;
        this.resetActivity();
        this.resetStreaming(sessionId);
        this.patchState({
            sessionId, status: 'connecting', startedAt: null, endedAt: null, reconnectAttempts: 0, context, chatHistory, keyPass, turnTaking,
            floor: createFloor('none', turnTaking, null), recovery: { ...this.state.recovery, restored: false }
        });
        this.events.emit('session.starting', { sessionId, context: structuredClone(context), systemPrompt, chatHistory: structuredClone(chatHistory), keyPass: structuredClone(keyPass), turnTaking: structuredClone(turnTaking) });
        this.persistRecoveryCheckpoint();
        await this.openMediaAndConnect(true);
    }
    async end(reason = 'user') {
        if (this.destroyed)
            return;
        this.intentionallyStopping = true;
        this.stopScreenShare('session-ended');
        this.clearFinalizeTimers();
        if (this.checkpointTimer) {
            clearTimeout(this.checkpointTimer);
            this.checkpointTimer = null;
        }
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
        this.setFloor('none', 'session-ended', endedAt);
        this.recoveryStore.clear();
        this.patchState({
            status: 'ended', connected: false, paused: false, endedAt,
            activity: { listening: false, assistantSpeaking: false, userSpeaking: false, listeningStartedAt: null, speakingStartedAt: null },
            audio: { ...this.state.audio, enabled: false, inputLevel: 0, outputLevel: 0 },
            video: { ...this.state.video, enabled: false },
            recovery: { ...this.state.recovery, restorable: false, lastCheckpointAt: null, restored: false }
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
        this.stopScreenShare('session-paused');
        this.setFloor('none', 'session-paused');
        this.persistRecoveryCheckpoint();
        this.events.emit('session.paused', { sessionId: this.state.sessionId, at: Date.now() });
    }
    resume() {
        this.assertActive();
        this.media.setAudioEnabled(this.state.audio.enabled);
        this.media.setVideoEnabled(this.state.mode === 'video' && this.state.video.enabled);
        this.patchState({ paused: false });
        this.enterListening();
        this.events.emit('session.resumed', { sessionId: this.state.sessionId, at: Date.now() });
        this.persistRecoveryCheckpoint();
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
    async startScreenShare(options = {}) {
        this.assertAlive();
        if (this.intentionallyStopping || this.state.paused || !this.state.connected) {
            throw this.report(new VivoConversationError({
                code: 'SCREEN_SHARE_SESSION_UNAVAILABLE', message: 'Screen sharing requires a connected, unpaused conversation.',
                source: 'video', recoverable: true
            }));
        }
        if (this.screenCapture)
            return this.screenCapture.stream;
        if (this.screenRequest) {
            throw this.report(new VivoConversationError({
                code: 'SCREEN_SHARE_PENDING', message: 'The screen sharing picker is already open.',
                source: 'video', recoverable: true
            }));
        }
        const mediaDevices = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
        if (!mediaDevices?.getDisplayMedia) {
            throw this.report(new VivoConversationError({
                code: 'SCREEN_SHARE_UNSUPPORTED', message: 'Screen sharing requires a supported browser in a secure context.',
                source: 'video', recoverable: false
            }));
        }
        const request = Symbol();
        this.screenRequest = request;
        let stream;
        try {
            stream = await mediaDevices.getDisplayMedia({
                audio: false,
                video: options.surface ? { displaySurface: options.surface } : true
            });
        }
        catch (error) {
            if (this.screenRequest !== request)
                return null;
            this.screenRequest = null;
            throw this.report(normalizeError(error, { code: 'SCREEN_SHARE_FAILED', source: 'video', recoverable: true }));
        }
        if (this.screenRequest !== request) {
            stream.getTracks().forEach((track) => track.stop());
            return null;
        }
        this.screenRequest = null;
        const track = stream.getVideoTracks()[0];
        if (!track || track.readyState === 'ended') {
            stream.getTracks().forEach((item) => item.stop());
            throw this.report(new VivoConversationError({
                code: 'SCREEN_SHARE_FAILED', message: 'The selected source has no live video track.',
                source: 'video', recoverable: true
            }));
        }
        const surface = track.getSettings().displaySurface;
        const capture = {
            stream, track, sendToAdapter: options.sendToAdapter ?? true, sending: false,
            onEnded: () => this.stopScreenShare('track-ended')
        };
        this.screenCapture = capture;
        track.addEventListener('ended', capture.onEnded, { once: true });
        const onPlaybackError = (error) => {
            if (this.screenCapture !== capture)
                return;
            this.stopScreenShare('error');
            return this.report(normalizeError(error, { code: 'SCREEN_SHARE_FAILED', source: 'video', recoverable: true }));
        };
        try {
            this.screenProducer.start(stream, {
                width: 1280, height: 720, intervalMs: 1000, quality: 0.8, preserveAspectRatio: true
            }, (base64, mimeType, width, height) => {
                if (track.readyState === 'ended') {
                    this.stopScreenShare('track-ended');
                    return;
                }
                if (track.muted)
                    return;
                this.events.emit('onScreen', { sessionId: this.state.sessionId, at: Date.now(), base64, mimeType, width, height, surface });
                if (this.screenCapture === capture && capture.sendToAdapter && this.state.connected && !capture.sending) {
                    void this.sendScreenFrame(capture, base64, mimeType);
                }
            }, onPlaybackError);
        }
        catch (error) {
            throw onPlaybackError(error);
        }
        this.events.emit('screen.started', { sessionId: this.state.sessionId, at: Date.now(), stream, surface });
        return this.screenCapture === capture ? stream : null;
    }
    stopScreenShare(reason) {
        this.screenRequest = null;
        const capture = this.screenCapture;
        if (!capture)
            return;
        this.screenCapture = null;
        capture.track.removeEventListener('ended', capture.onEnded);
        this.screenProducer.stop();
        capture.stream.getTracks().forEach((track) => track.stop());
        this.events.emit('screen.stopped', { sessionId: this.state.sessionId, at: Date.now(), reason });
    }
    async sendScreenFrame(capture, base64, mimeType) {
        capture.sending = true;
        try {
            await this.adapter.sendVideo(base64, mimeType);
        }
        catch (error) {
            if (this.screenCapture === capture) {
                this.report(normalizeError(error, { code: 'SCREEN_SHARE_SEND_FAILED', source: 'video', recoverable: true }));
            }
        }
        finally {
            capture.sending = false;
        }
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
    getChatHistory() { return structuredClone(this.state.chatHistory); }
    setChatHistory(chatHistory) {
        this.assertAlive();
        if (this.isActive()) {
            throw this.report(new VivoConversationError({
                code: 'HISTORY_LOCKED_DURING_SESSION',
                message: 'chatHistory cannot be replaced while a session is active. Pass chatHistory to the next session.start() call instead.',
                source: 'session', recoverable: true
            }));
        }
        const normalized = normalizeChatHistory(chatHistory);
        this.config = { ...this.config, chatHistory: normalized };
        this.patchState({ chatHistory: normalized });
        this.events.emit('history.changed', { chatHistory: structuredClone(normalized) });
    }
    appendChatHistory(item) {
        this.assertAlive();
        const normalized = normalizeChatHistory([item])[0];
        if (!normalized)
            throw this.report(new VivoConversationError({
                code: 'INVALID_HISTORY_ITEM', message: 'chatHistory item must contain a non-empty content string.', source: 'session', recoverable: true
            }));
        const next = [...this.state.chatHistory, normalized];
        this.patchState({ chatHistory: next });
        this.events.emit('history.item.added', { item: structuredClone(normalized), chatHistory: structuredClone(next) });
        this.events.emit('history.changed', { chatHistory: structuredClone(next) });
        return structuredClone(normalized);
    }
    clearChatHistory() {
        this.assertAlive();
        if (this.isActive()) {
            throw this.report(new VivoConversationError({
                code: 'HISTORY_LOCKED_DURING_SESSION', message: 'chatHistory cannot be cleared while a session is active.', source: 'session', recoverable: true
            }));
        }
        this.config = { ...this.config, chatHistory: [] };
        this.patchState({ chatHistory: [] });
        this.events.emit('history.cleared', { chatHistory: [] });
        this.events.emit('history.changed', { chatHistory: [] });
    }
    getKeyPass() { return structuredClone(this.state.keyPass); }
    setKeyPass(definitions) {
        this.assertAlive();
        if (this.isActive()) {
            throw this.report(new VivoConversationError({
                code: 'KEYPASS_LOCKED_DURING_SESSION',
                message: 'keyPass cannot be replaced while a session is active. Pass keyPass to the next session.start() call instead.',
                source: 'session', recoverable: true
            }));
        }
        const normalized = normalizeKeyPass(definitions);
        this.config = { ...this.config, keyPass: normalized };
        this.patchState({ keyPass: normalized });
        this.events.emit('keypass.changed', { keyPass: structuredClone(normalized) });
    }
    clearKeyPass() {
        this.setKeyPass([]);
    }
    getTurnTaking() { return structuredClone(this.state.turnTaking); }
    setTurnTaking(config) {
        this.assertAlive();
        const previousPriority = normalizeTurnTaking(this.state.turnTaking).priority;
        const normalized = normalizeTurnTaking(config);
        this.config = { ...this.config, turnTaking: normalized };
        const previousFloor = structuredClone(this.state.floor);
        const currentFloor = createFloor(this.state.floor.owner, normalized, this.state.floor.since);
        this.patchState({ turnTaking: normalized, floor: currentFloor });
        const at = Date.now();
        if (previousPriority !== normalized.priority) {
            this.events.emit('turntaking.priority.changed', { previous: previousPriority, current: normalized.priority, at });
        }
        if (previousFloor.priority !== currentFloor.priority || previousFloor.interruptible !== currentFloor.interruptible) {
            this.events.emit('floor.changed', { previous: previousFloor, current: structuredClone(currentFloor), reason: 'turntaking-policy-changed', at });
        }
        this.persistRecoveryCheckpointSoon();
    }
    setTurnTakingPriority(priority) {
        this.setTurnTaking({ ...this.state.turnTaking, priority });
    }
    hasPersistedSession() {
        return this.recoveryStore.load() !== null;
    }
    clearPersistedSession() {
        this.recoveryStore.clear();
        this.restoredCheckpoint = null;
        this.patchState({ recovery: { ...this.state.recovery, restorable: false, lastCheckpointAt: null, restored: false } });
        this.events.emit('session.recovery.cleared', { at: Date.now() });
    }
    async restorePersistedSession() {
        this.assertAlive();
        if (this.isActive()) {
            throw this.report(new VivoConversationError({ code: 'SESSION_ALREADY_ACTIVE', message: 'Cannot restore while another conversation is active.', source: 'session', recoverable: true }));
        }
        const checkpoint = this.recoveryStore.load();
        if (!checkpoint) {
            throw this.report(new VivoConversationError({ code: 'NO_RECOVERY_CHECKPOINT', message: 'No recoverable Vivo browser session was found.', source: 'session', recoverable: true }));
        }
        if (!this.state.initialized)
            await this.initialize();
        this.intentionallyStopping = false;
        this.restoredCheckpoint = structuredClone(checkpoint);
        const context = normalizeConversationContext(checkpoint.context);
        const history = normalizeChatHistory(checkpoint.chatHistory);
        // Materialize text that was already visible before a reload/crash so the
        // resumed provider never has to repeat it. Audio is intentionally not put
        // into cookies/storage.
        if (checkpoint.partial.userTranscript.trim() && checkpoint.partial.userTurnId && !history.some((h) => h.turnId === checkpoint.partial.userTurnId)) {
            history.push(createChatHistoryEntry({ role: 'user', content: checkpoint.partial.userTranscript, turnId: checkpoint.partial.userTurnId, timestamp: checkpoint.savedAt, metadata: { recoveredPartial: true } }));
        }
        if (checkpoint.partial.assistantText.trim() && checkpoint.partial.assistantTurnId && !history.some((h) => h.turnId === checkpoint.partial.assistantTurnId)) {
            history.push(createChatHistoryEntry({ role: 'assistant', content: checkpoint.partial.assistantText, turnId: checkpoint.partial.assistantTurnId, timestamp: checkpoint.savedAt, interrupted: true, metadata: { recoveredPartial: true } }));
        }
        const turnTaking = normalizeTurnTaking(checkpoint.turnTaking);
        this.config = { ...this.config, context, chatHistory: history, keyPass: normalizeKeyPass(checkpoint.keyPass), turnTaking };
        this.keyPassLastMatchedAt.clear();
        this.keyPassMatchedOnce.clear();
        this.resetActivity();
        this.resetStreaming(checkpoint.sessionId, checkpoint.conversationId, checkpoint.sequence);
        this.patchState({
            sessionId: checkpoint.sessionId, status: 'connecting', connected: false, paused: false,
            startedAt: checkpoint.startedAt, endedAt: null, reconnectAttempts: 0, context, chatHistory: history, keyPass: normalizeKeyPass(checkpoint.keyPass), turnTaking,
            floor: createFloor('none', turnTaking, null),
            recovery: { enabled: this.recoveryStore.isAvailable(), restorable: true, lastCheckpointAt: checkpoint.savedAt, restored: true }
        });
        this.events.emit('session.recovery.restored', { sessionId: checkpoint.sessionId, conversationId: checkpoint.conversationId, sequence: checkpoint.sequence, savedAt: checkpoint.savedAt });
        await this.openMediaAndConnect(false);
    }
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
        if (typeof window !== 'undefined') {
            window.removeEventListener('pagehide', this.pageHideHandler);
            window.removeEventListener('offline', this.offlineHandler);
            window.removeEventListener('online', this.onlineHandler);
        }
        this.events.clear();
    }
    async openMediaAndConnect(firstConnection = true) {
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
        if (stream.getAudioTracks().length) {
            await this.audioEngine.startInput(stream, (data, rate) => this.handleMicrophonePcm(data, rate));
        }
        if (this.state.mode === 'video' && stream.getVideoTracks().length)
            this.startVideoProducer(stream);
        this.events.emit('connection.connecting', { attempt: this.state.reconnectAttempts });
        await this.connectAdapter(firstConnection);
    }
    async connectAdapter(firstConnection) {
        await this.adapter.connect({
            session: {
                id: this.state.sessionId, mode: this.state.mode,
                context: structuredClone(this.state.context), systemPrompt: buildConversationPrompt(this.state.context),
                chatHistory: structuredClone(this.state.chatHistory),
                keyPass: structuredClone(this.state.keyPass),
                turnTaking: structuredClone(this.state.turnTaking),
                recovery: this.restoredCheckpoint ? structuredClone(this.restoredCheckpoint) : this.buildRecoveryCheckpoint()
            },
            callbacks: {
                onOpen: () => {
                    this.reconnectTimer = null;
                    const startedAt = this.state.startedAt ?? Date.now();
                    const resumeAttempt = this.reconnectingFromAttempt || this.state.reconnectAttempts;
                    this.patchState({ connected: true, startedAt, reconnectAttempts: 0 });
                    this.events.emit('connection.connected', { sessionId: this.state.sessionId });
                    void this.flushOfflineInputQueue();
                    this.enterListening();
                    if (firstConnection) {
                        this.events.emit('session.started', { sessionId: this.state.sessionId, startedAt, context: structuredClone(this.state.context), chatHistory: structuredClone(this.state.chatHistory), keyPass: structuredClone(this.state.keyPass), turnTaking: structuredClone(this.state.turnTaking) });
                    }
                    else {
                        this.events.emit('connection.resumed', { sessionId: this.state.sessionId, conversationId: this.conversationId, attempt: resumeAttempt, sequence: this.streamSequence });
                    }
                    this.reconnectingFromAttempt = 0;
                    this.restoredCheckpoint = null;
                    this.persistRecoveryCheckpoint();
                },
                onAudio: (data, sampleRate, meta) => this.handleAssistantAudio(data, sampleRate, meta),
                onTextDelta: (delta) => this.handleAssistantTextDelta(delta),
                onTextFinal: (text) => this.handleAssistantTextFinal(text),
                onUserTranscriptDelta: (delta) => this.handleUserTranscriptDelta(delta),
                onUserTranscriptFinal: (text) => this.handleUserTranscriptFinal(text),
                onResponseComplete: () => this.handleAssistantResponseComplete(),
                onKeyPass: (detection) => this.handleKeyPassDetection(detection),
                onClose: (reason) => {
                    this.handleConnectionLoss(reason);
                },
                onError: (error) => {
                    this.handleConnectionLoss(error);
                    this.emitRecoverableError(normalizeError(error, { code: 'PROVIDER_CONNECTION_ERROR', source: 'provider', recoverable: true }));
                }
            }
        }).catch((error) => {
            const normalized = normalizeError(error, { code: 'CONNECTION_FAILED', source: 'connection', recoverable: true });
            // A failed reconnect attempt is not a terminal session failure. Keep the
            // client in the reconnecting state so the next backoff attempt can run
            // without flashing an incorrect `error` lifecycle state.
            if (!firstConnection) {
                this.emitRecoverableError(normalized);
                throw normalized;
            }
            throw this.fail(normalized);
        });
    }
    handleMicrophonePcm(data, sampleRate) {
        const canUpload = !this.state.paused && this.state.connected && this.state.audio.enabled;
        const tt = normalizeTurnTaking(this.state.turnTaking);
        if (!this.state.connected && !this.state.paused && this.config.reconnect?.queueInputWhileDisconnected !== false
            && (this.state.status === 'reconnecting' || this.state.status === 'connecting')) {
            this.bufferOfflineInput(data, sampleRate);
            return;
        }
        const assistantOwnsFloor = this.state.activity.assistantSpeaking;
        // Gate microphone packets while the assistant owns the floor. This is
        // essential: otherwise a realtime provider may barge-in before Vivo has
        // validated the interruption locally.
        if (assistantOwnsFloor && !this.interruptionAccepted) {
            this.bufferInterruptionAudio(data, sampleRate);
        }
        else {
            const halfDuplexBlocked = this.config.duplex?.mode === 'half' && assistantOwnsFloor;
            if (canUpload && !halfDuplexBlocked)
                void Promise.resolve(this.adapter.sendAudio(data, sampleRate)).catch(() => undefined);
        }
        this.userAudioSampleRate = sampleRate;
        if (!this.state.activity.userSpeaking) {
            this.preRollAudio.push({ data: data.slice(), sampleRate });
            const preRollMs = tt.interruption.preRollMs;
            const approxChunkMs = Math.max(1, Math.round((data.byteLength / 2 / sampleRate) * 1000));
            const maxChunks = Math.max(2, Math.ceil(preRollMs / approxChunkMs) + 1);
            while (this.preRollAudio.length > maxChunks)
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
        // Speaker-priority is symmetric: if the human already owns the floor,
        // assistant audio is queued locally and may not cut them off.
        if (normalizeTurnTaking(this.state.turnTaking).priority === 'speaker' && this.state.activity.userSpeaking) {
            this.deferredAssistantAudio.push({ data: data.slice(), sampleRate, meta });
            this.persistRecoveryCheckpointSoon();
            return;
        }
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
        this.persistRecoveryCheckpointSoon();
    }
    handleAssistantTextFinal(text) {
        this.ensureAssistantTurn();
        this.endThinking();
        // Providers differ in what they call "final": some send the complete
        // transcript, while others send only the last chunk. Never discard text
        // already accumulated through assistant.text.delta.
        this.assistantText = mergeFinalText(this.assistantText, text);
        const base = this.streamBase(this.assistantTurnId, this.responseId);
        if (!this.assistantTextFinalEmitted) {
            this.assistantTextFinalEmitted = true;
            this.events.emit('assistant.text.final', {
                ...base, role: 'assistant', text: this.assistantText,
                language: this.state.context.language, dialect: this.state.context.dialect
            });
        }
        this.persistRecoveryCheckpointSoon();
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
        this.persistRecoveryCheckpointSoon();
    }
    handleUserTranscriptFinal(text) {
        this.ensureUserTurn();
        // Same protection as assistant text: a provider may report the final
        // callback as only the last STT chunk. Preserve the complete transcript.
        this.userTranscript = mergeFinalText(this.userTranscript, text);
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
    handleKeyPassDetection(detection) {
        const key = detection.key?.trim();
        if (!key)
            return;
        const definition = this.state.keyPass.find((item) => item.key === key);
        const source = detection.source;
        const now = Date.now();
        if (source === 'user' && !this.userTurnId)
            this.ensureUserTurn(now);
        if (source === 'assistant' && !this.assistantTurnId)
            this.ensureAssistantTurn(now);
        const base = this.streamBase(source === 'user' ? this.userTurnId : this.assistantTurnId, source === 'assistant' ? this.responseId : null);
        const payload = {
            ...base,
            key,
            source,
            text: detection.text?.trim() ?? '',
            confidence: detection.confidence,
            data: definition?.data === undefined ? undefined : structuredClone(definition.data)
        };
        this.events.emit('keypass.detected', payload);
        if (!definition) {
            this.events.emit('keypass.ignored', { ...payload, reason: 'UNKNOWN_KEY' });
            return;
        }
        if (definition.source !== 'both' && definition.source !== source) {
            this.events.emit('keypass.ignored', { ...payload, reason: 'SOURCE_NOT_ALLOWED' });
            return;
        }
        if (definition.finalOnly !== false && detection.final === false) {
            this.events.emit('keypass.ignored', { ...payload, reason: 'FINAL_REQUIRED' });
            return;
        }
        const confidence = detection.confidence ?? 1;
        if (confidence < (definition.minConfidence ?? 0.8)) {
            this.events.emit('keypass.ignored', { ...payload, reason: 'BELOW_CONFIDENCE' });
            return;
        }
        if (definition.once && this.keyPassMatchedOnce.has(key)) {
            this.events.emit('keypass.ignored', { ...payload, reason: 'ONCE_ALREADY_MATCHED' });
            return;
        }
        const previousAt = this.keyPassLastMatchedAt.get(key) ?? 0;
        if (now - previousAt < (definition.cooldownMs ?? 1500)) {
            this.events.emit('keypass.ignored', { ...payload, reason: 'COOLDOWN' });
            return;
        }
        this.keyPassLastMatchedAt.set(key, now);
        if (definition.once)
            this.keyPassMatchedOnce.add(key);
        this.events.emit('keypass.matched', payload);
        this.persistRecoveryCheckpointSoon();
    }
    handleAssistantResponseComplete() {
        if (this.deferredAssistantAudio.length > 0 || (normalizeTurnTaking(this.state.turnTaking).priority === 'speaker' && this.state.activity.userSpeaking)) {
            this.assistantResponseCompletePending = true;
            this.persistRecoveryCheckpointSoon();
            return;
        }
        this.finalizeAssistantTurn(Date.now(), this.assistantInterrupted);
    }
    bufferOfflineInput(data, sampleRate) {
        const maxMs = this.config.reconnect?.maxQueuedInputMs ?? 8000;
        const maxBytes = Math.max(32_768, Math.round(sampleRate * 2 * (maxMs / 1000)));
        const copy = data.slice();
        this.offlineInputQueue.push({ data: copy, sampleRate });
        this.offlineInputBytes += copy.byteLength;
        while (this.offlineInputBytes > maxBytes && this.offlineInputQueue.length > 1) {
            const removed = this.offlineInputQueue.shift();
            this.offlineInputBytes -= removed.data.byteLength;
        }
    }
    async flushOfflineInputQueue() {
        if (!this.state.connected || !this.offlineInputQueue.length)
            return;
        const queued = this.offlineInputQueue.splice(0);
        this.offlineInputBytes = 0;
        for (const item of queued) {
            if (!this.state.connected || this.intentionallyStopping)
                break;
            await Promise.resolve(this.adapter.sendAudio(item.data, item.sampleRate)).catch(() => undefined);
        }
    }
    bufferInterruptionAudio(data, sampleRate) {
        const tt = normalizeTurnTaking(this.state.turnTaking);
        const maxMs = tt.interruption.preRollMs + tt.interruption.minSpeechMs + 1200;
        const maxBytes = Math.max(16_384, Math.round(sampleRate * 2 * (maxMs / 1000)));
        const copy = data.slice();
        this.interruptionAudioBuffer.push({ data: copy, sampleRate });
        this.interruptionAudioBytes += copy.byteLength;
        while (this.interruptionAudioBytes > maxBytes && this.interruptionAudioBuffer.length > 1) {
            const removed = this.interruptionAudioBuffer.shift();
            this.interruptionAudioBytes -= removed.data.byteLength;
        }
    }
    resetInterruptionCandidate() {
        this.interruptionCandidateStartedAt = null;
        this.interruptionPeakLevel = 0;
        this.interruptionDetectedEmitted = false;
        this.interruptionAccepted = false;
        this.interruptionBlockedForCurrentSpeech = false;
        this.interruptionAudioBuffer = [];
        this.interruptionAudioBytes = 0;
    }
    flushDeferredAssistantPlayback() {
        if (this.state.activity.userSpeaking || !this.state.connected || !this.deferredAssistantAudio.length || this.intentionallyStopping)
            return;
        const pending = this.deferredAssistantAudio.splice(0);
        this.audioEngine.beginAssistantSpeech(this.state.sessionId);
        for (const item of pending)
            void this.audioEngine.playPcm16(item.data, item.sampleRate);
        this.persistRecoveryCheckpointSoon();
    }
    setFloor(owner, reason, at = Date.now()) {
        const previous = structuredClone(this.state.floor);
        const current = createFloor(owner, this.state.turnTaking, owner === 'none' ? null : at);
        if (previous.owner === current.owner && previous.priority === current.priority && previous.interruptible === current.interruptible)
            return;
        this.patchState({ floor: current });
        this.events.emit('floor.changed', { previous, current: structuredClone(current), reason, at });
        this.persistRecoveryCheckpointSoon();
    }
    handleConnectionLoss(reason) {
        if (this.intentionallyStopping)
            return;
        if (!this.state.connected && (this.state.status === 'reconnecting' || this.reconnectTimer !== null))
            return;
        const at = Date.now();
        // Keep the pre-finalization partial turn in memory for the next adapter
        // transport. This allows capable adapters to actively continue a response
        // that was cut by the network, while chatHistory still receives a durable
        // interrupted checkpoint below.
        this.restoredCheckpoint = this.buildRecoveryCheckpoint();
        this.leaveListening(at);
        this.patchState({ connected: false });
        // Freeze visible partial turns at the exact point reached. They are added to
        // chatHistory before reconnect so a fresh provider transport continues from
        // the same semantic point instead of starting a new conversation.
        if (this.state.activity.userSpeaking)
            this.finishUserSpeech(at);
        if (this.userTurnId)
            this.finalizeUserTurn(at);
        if (this.assistantTurnId) {
            this.assistantInterrupted = true;
            this.finalizeAssistantTurn(at, true);
        }
        this.audioEngine.stopOutput();
        this.deferredAssistantAudio = [];
        this.assistantResponseCompletePending = false;
        this.resetInterruptionCandidate();
        this.setFloor('none', 'connection-lost', at);
        this.events.emit('connection.disconnected', { reason });
        if (this.recoveryStore.config.retainOnDisconnect) {
            this.persistRecoveryCheckpoint();
        }
        else {
            this.recoveryStore.clear();
            this.patchState({ recovery: { ...this.state.recovery, restorable: false, lastCheckpointAt: null } }, false);
            this.events.emit('session.recovery.cleared', { at });
        }
        this.scheduleReconnect(reason);
    }
    buildRecoveryCheckpoint() {
        if (!this.state.sessionId || !this.conversationId || !this.recoveryStore.config.enabled)
            return null;
        const persistPartial = this.recoveryStore.config.persistPartialTurns;
        return {
            version: 1,
            savedAt: Date.now(),
            sessionId: this.state.sessionId,
            conversationId: this.conversationId,
            sequence: this.streamSequence,
            startedAt: this.state.startedAt,
            status: this.state.status,
            context: structuredClone(this.state.context),
            chatHistory: structuredClone(this.state.chatHistory),
            keyPass: structuredClone(this.state.keyPass),
            turnTaking: structuredClone(this.state.turnTaking),
            floor: structuredClone(this.state.floor),
            partial: {
                userTurnId: persistPartial ? this.userTurnId : null,
                userTranscript: persistPartial ? this.userTranscript : '',
                assistantTurnId: persistPartial ? this.assistantTurnId : null,
                responseId: persistPartial ? this.responseId : null,
                assistantText: persistPartial ? this.assistantText : '',
                assistantInterrupted: persistPartial ? this.assistantInterrupted : false
            }
        };
    }
    persistRecoveryCheckpoint() {
        if (!this.recoveryStore.config.enabled || !this.isActive())
            return;
        // `retainOnDisconnect: false` explicitly opts out of durable recovery once
        // transport is gone. In-memory reconnect may still proceed for this page.
        if (!this.state.connected && !this.recoveryStore.config.retainOnDisconnect)
            return;
        const checkpoint = this.buildRecoveryCheckpoint();
        if (!checkpoint || !this.recoveryStore.save(checkpoint))
            return;
        this.patchState({ recovery: { enabled: true, restorable: true, lastCheckpointAt: checkpoint.savedAt, restored: this.state.recovery.restored } }, false);
        this.events.emit('session.recovery.saved', { sessionId: checkpoint.sessionId, conversationId: checkpoint.conversationId, sequence: checkpoint.sequence, at: checkpoint.savedAt });
    }
    persistRecoveryCheckpointSoon() {
        if (!this.recoveryStore.config.enabled || !this.isActive() || this.checkpointTimer)
            return;
        this.checkpointTimer = setTimeout(() => {
            this.checkpointTimer = null;
            this.persistRecoveryCheckpoint();
        }, 120);
    }
    startVideoProducer(stream) {
        this.videoProducer.start(stream, {
            width: this.config.video?.width ?? 480, height: this.config.video?.height ?? 270,
            intervalMs: this.config.video?.frameIntervalMs ?? 1000, quality: this.config.video?.jpegQuality ?? 0.55
        }, (base64, mimeType) => {
            if (!this.state.paused && this.state.connected && this.state.video.enabled && !this.screenCapture?.sendToAdapter) {
                void this.adapter.sendVideo(base64, mimeType);
            }
        });
    }
    async restartMedia() {
        this.videoProducer.stop();
        this.audioEngine.stopInput();
        const stream = await this.media.acquire(this.config.audio ?? {}, this.config.video ?? {});
        if (stream.getAudioTracks().length) {
            await this.audioEngine.startInput(stream, (data, rate) => this.handleMicrophonePcm(data, rate));
        }
        if (this.state.mode === 'video' && stream.getVideoTracks().length)
            this.startVideoProducer(stream);
    }
    scheduleReconnect(reason) {
        const cfg = this.config.reconnect;
        if (!cfg.enabled) {
            this.stopScreenShare('error');
            return;
        }
        if (this.intentionallyStopping || this.reconnectTimer !== null)
            return;
        const attempt = this.state.reconnectAttempts + 1;
        const maxAttempts = cfg.maxAttempts;
        if (typeof maxAttempts === 'number' && Number.isFinite(maxAttempts) && attempt > maxAttempts) {
            this.fail(new VivoConversationError({
                code: 'RECONNECT_EXHAUSTED', message: 'Maximum reconnect attempts reached.',
                source: 'connection', recoverable: false, cause: reason
            }));
            return;
        }
        const delay = Math.min((cfg.baseDelayMs ?? 500) * 2 ** (attempt - 1), cfg.maxDelayMs ?? 8000);
        this.reconnectingFromAttempt = attempt;
        this.patchState({ status: 'reconnecting', reconnectAttempts: attempt });
        this.events.emit('connection.reconnecting', { attempt, delayMs: delay, sessionId: this.state.sessionId, conversationId: this.conversationId, sequence: this.streamSequence });
        this.persistRecoveryCheckpoint();
        this.reconnectTimer = window.setTimeout(async () => {
            this.reconnectTimer = null;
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
            this.setFloor('assistant', 'assistant-speech-started', at);
            this.events.emit('speaking.started', { sessionId: this.state.sessionId, at });
            this.persistRecoveryCheckpointSoon();
        });
        this.events.on('assistant.speech.ended', ({ at }) => {
            if (this.speakingStartedAt === null && !this.state.activity.assistantSpeaking)
                return;
            const started = this.speakingStartedAt ?? at;
            this.speakingStartedAt = null;
            this.patchState({ activity: { ...this.state.activity, assistantSpeaking: false, speakingStartedAt: null } });
            this.events.emit('speaking.ended', { sessionId: this.state.sessionId, at, durationMs: Math.max(0, at - started) });
            this.resetInterruptionCandidate();
            this.vadAboveSince = null;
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
        if (!cfg.enabled || !this.isActive() || this.state.paused || !this.state.audio.enabled || !this.state.connected)
            return;
        const now = Date.now();
        const threshold = cfg.threshold ?? 0.08;
        if (level >= threshold) {
            this.vadBelowSince = null;
            this.vadAboveSince ??= now;
            if (this.state.activity.assistantSpeaking && !this.state.activity.userSpeaking) {
                if (now - this.vadAboveSince >= (cfg.startHoldMs ?? 120))
                    this.evaluateInterruptionCandidate(now, level);
                return;
            }
            if (!this.state.activity.userSpeaking && now - this.vadAboveSince >= (cfg.startHoldMs ?? 120)) {
                this.startUserSpeech(this.vadAboveSince ?? now);
            }
            return;
        }
        this.vadAboveSince = null;
        if (this.interruptionCandidateStartedAt !== null || this.interruptionBlockedForCurrentSpeech) {
            const duration = this.interruptionCandidateStartedAt === null ? 0 : Math.max(0, now - this.interruptionCandidateStartedAt);
            if (this.interruptionCandidateStartedAt !== null && !this.interruptionAccepted && !this.interruptionBlockedForCurrentSpeech) {
                const confidence = this.computeInterruptionConfidence(duration, this.interruptionPeakLevel);
                this.events.emit('interruption.rejected', {
                    ...this.streamBase(this.userTurnId), from: 'user', interrupted: 'assistant', priority: normalizeTurnTaking(this.state.turnTaking).priority,
                    reason: 'SPEECH_TOO_SHORT', speechDurationMs: duration, confidence
                });
            }
            this.resetInterruptionCandidate();
        }
        if (!this.state.activity.userSpeaking)
            return;
        this.vadBelowSince ??= now;
        if (now - this.vadBelowSince >= (cfg.endSilenceMs ?? 650))
            this.finishUserSpeech(now);
    }
    startUserSpeech(at = Date.now()) {
        if (this.state.activity.userSpeaking)
            return;
        this.userSpeechStartedAt = at;
        this.ensureUserTurn(at);
        this.patchState({ activity: { ...this.state.activity, userSpeaking: true } });
        this.setFloor('user', 'user-speech-started', at);
        this.events.emit('user.speech.started', { sessionId: this.state.sessionId, at });
        this.events.emit('user.audio.started', this.streamBase(this.userTurnId));
        for (const item of this.preRollAudio)
            this.pushUserAudioChunk(item.data, item.sampleRate);
        this.preRollAudio = [];
        this.persistRecoveryCheckpointSoon();
    }
    evaluateInterruptionCandidate(now, level) {
        const tt = normalizeTurnTaking(this.state.turnTaking);
        const priority = tt.priority;
        this.interruptionCandidateStartedAt ??= this.vadAboveSince ?? now;
        this.interruptionPeakLevel = Math.max(this.interruptionPeakLevel, level);
        const duration = Math.max(0, now - this.interruptionCandidateStartedAt);
        const base = this.streamBase(this.userTurnId);
        if (!this.interruptionDetectedEmitted) {
            this.interruptionDetectedEmitted = true;
            this.events.emit('interruption.detected', {
                ...base, from: 'user', interrupted: 'assistant', priority, speechDurationMs: duration, inputLevel: level, outputLevel: this.state.audio.outputLevel
            });
        }
        if (priority === 'speaker') {
            if (!this.interruptionBlockedForCurrentSpeech) {
                this.interruptionBlockedForCurrentSpeech = true;
                this.events.emit('interruption.blocked', {
                    ...base, from: 'user', interrupted: 'assistant', priority, reason: 'SPEAKER_PRIORITY', speechDurationMs: duration
                });
            }
            return;
        }
        if (!tt.interruption.enabled || this.config.duplex?.bargeIn === false) {
            if (!this.interruptionBlockedForCurrentSpeech) {
                this.interruptionBlockedForCurrentSpeech = true;
                this.events.emit('interruption.rejected', {
                    ...base, from: 'user', interrupted: 'assistant', priority, reason: 'DISABLED', speechDurationMs: duration, confidence: 0
                });
            }
            return;
        }
        if (duration < tt.interruption.minSpeechMs || this.interruptionAccepted || this.interruptionBlockedForCurrentSpeech)
            return;
        const confidence = this.computeInterruptionConfidence(duration, this.interruptionPeakLevel);
        this.events.emit('interruption.validating', {
            ...base, from: 'user', interrupted: 'assistant', priority, speechDurationMs: duration, confidence,
            inputLevel: this.interruptionPeakLevel, outputLevel: this.state.audio.outputLevel
        });
        if (tt.interruption.noiseGuard && this.interruptionPeakLevel < tt.interruption.minInputLevel) {
            this.rejectInterruption('LOW_INPUT_LEVEL', duration, confidence);
            return;
        }
        // This is intentionally a conservative heuristic, not an acoustic echo
        // classifier. Browser echoCancellation remains the primary defence.
        const possibleEcho = tt.interruption.echoGuard
            && this.state.audio.outputLevel >= 0.08
            && this.interruptionPeakLevel < Math.max(tt.interruption.minInputLevel, this.state.audio.outputLevel * 0.55);
        if (possibleEcho) {
            this.rejectInterruption('POSSIBLE_ECHO', duration, confidence);
            return;
        }
        if (confidence < tt.interruption.minConfidence) {
            this.rejectInterruption('LOW_CONFIDENCE', duration, confidence);
            return;
        }
        this.acceptInterruption(now, duration, confidence);
    }
    computeInterruptionConfidence(durationMs, peakLevel) {
        const tt = normalizeTurnTaking(this.state.turnTaking);
        const durationScore = Math.min(1, durationMs / Math.max(1, tt.interruption.minSpeechMs));
        const levelTarget = Math.max(tt.interruption.minInputLevel * 2, (this.config.voiceActivity?.threshold ?? 0.08) * 2);
        const levelScore = Math.min(1, peakLevel / Math.max(0.01, levelTarget));
        return Math.max(0, Math.min(1, durationScore * 0.58 + levelScore * 0.42));
    }
    rejectInterruption(reason, duration, confidence) {
        this.interruptionBlockedForCurrentSpeech = true;
        this.events.emit('interruption.rejected', {
            ...this.streamBase(this.userTurnId), from: 'user', interrupted: 'assistant', priority: normalizeTurnTaking(this.state.turnTaking).priority,
            reason, speechDurationMs: duration, confidence
        });
    }
    acceptInterruption(now, duration, confidence) {
        if (this.interruptionAccepted)
            return;
        this.interruptionAccepted = true;
        const interruptedTurnId = this.assistantTurnId;
        this.preRollAudio = [];
        this.startUserSpeech(this.interruptionCandidateStartedAt ?? now);
        // Deliver the buffered beginning only after the local policy accepts the
        // interruption, preventing provider-side premature barge-in.
        const buffered = this.interruptionAudioBuffer.splice(0);
        this.interruptionAudioBytes = 0;
        for (const item of buffered) {
            if (this.state.connected)
                void Promise.resolve(this.adapter.sendAudio(item.data, item.sampleRate)).catch(() => undefined);
            this.pushUserAudioChunk(item.data, item.sampleRate);
        }
        this.preRollAudio = [];
        const base = this.streamBase(this.userTurnId);
        this.events.emit('interruption.accepted', {
            ...base, from: 'user', interrupted: 'assistant', priority: normalizeTurnTaking(this.state.turnTaking).priority,
            speechDurationMs: duration, confidence, interruptedTurnId
        });
        this.events.emit('bargein.detected', { ...base, assistantTurnId: interruptedTurnId, userTurnId: this.userTurnId });
        if (interruptedTurnId) {
            this.assistantInterrupted = true;
            this.events.emit('assistant.interrupted', { ...this.streamBase(interruptedTurnId, this.responseId), assistantTurnId: interruptedTurnId });
            this.finalizeAssistantTurn(now, true);
        }
        this.audioEngine.stopOutput();
        void Promise.resolve(this.adapter.interrupt?.()).catch(() => undefined);
        this.setFloor('user', 'validated-interruption', now);
        this.persistRecoveryCheckpoint();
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
        this.resetInterruptionCandidate();
        this.beginThinking(at);
        this.flushDeferredAssistantPlayback();
        if (this.assistantResponseCompletePending && !this.state.activity.assistantSpeaking && this.deferredAssistantAudio.length === 0) {
            this.assistantResponseCompletePending = false;
            this.finalizeAssistantTurn(at, this.assistantInterrupted);
        }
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
        if (this.userTranscript.trim())
            this.appendHistoryFromTurn('user', this.userTranscript, id, at, false);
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
        if (this.assistantText.trim())
            this.appendHistoryFromTurn('assistant', this.assistantText, id, at, interrupted);
        this.assistantTurnId = null;
        this.responseId = null;
        this.assistantTurnStartedAt = null;
        this.assistantText = '';
        this.assistantAudioChunks = [];
        this.assistantAudioBytes = 0;
        this.assistantInterrupted = false;
        this.deferredAssistantAudio = [];
        this.assistantResponseCompletePending = false;
        this.persistRecoveryCheckpointSoon();
    }
    appendHistoryFromTurn(role, content, turnId, timestamp, interrupted) {
        const item = createChatHistoryEntry({ role, content, turnId, timestamp, interrupted: interrupted || undefined });
        // Avoid accidental duplicate provider finalization for the same live turn.
        if (this.state.chatHistory.some((entry) => entry.turnId === turnId && entry.role === role))
            return;
        const next = [...this.state.chatHistory, item];
        this.patchState({ chatHistory: next });
        this.events.emit('history.item.added', { item: structuredClone(item), chatHistory: structuredClone(next) });
        this.events.emit('history.changed', { chatHistory: structuredClone(next) });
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
        this.setFloor('none', 'thinking', at);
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
        this.setFloor('user', 'listening', at);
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
    resetStreaming(sessionId, conversationId, sequence = 0) {
        this.clearFinalizeTimers();
        this.conversationId = conversationId ?? uid('conv');
        this.streamSequence = sequence;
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
        this.offlineInputQueue = [];
        this.offlineInputBytes = 0;
        this.assistantAudioBytes = 0;
        this.userAudioBytes = 0;
        this.assistantAudioTruncated = false;
        this.userAudioTruncated = false;
        this.assistantAudioStarted = false;
        this.assistantTextFinalEmitted = false;
        this.assistantAudioFinalEmitted = false;
        this.assistantResponseCompletePending = false;
        this.deferredAssistantAudio = [];
        this.resetInterruptionCandidate();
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
            chatHistory: normalizeChatHistory(config.chatHistory),
            keyPass: normalizeKeyPass(config.keyPass),
            turnTaking: normalizeTurnTaking(config.turnTaking),
            sessionPersistence: config.sessionPersistence,
            reconnect: { enabled: true, maxAttempts: null, baseDelayMs: 500, maxDelayMs: 15000, queueInputWhileDisconnected: true, maxQueuedInputMs: 8000, ...config.reconnect },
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
            chatHistory: normalizeChatHistory(this.config.chatHistory),
            keyPass: normalizeKeyPass(this.config.keyPass),
            turnTaking: normalizeTurnTaking(this.config.turnTaking),
            floor: createFloor('none', this.config.turnTaking ?? {}, null),
            recovery: { enabled: this.recoveryStore.isAvailable(), restorable: this.recoveryStore.load() !== null, lastCheckpointAt: null, restored: false },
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
        this.stopScreenShare('error');
        this.events.emit('error', normalized.toPayload());
        return normalized;
    }
}
//# sourceMappingURL=VivoConversationClient.js.map