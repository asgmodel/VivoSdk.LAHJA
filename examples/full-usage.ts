import {
  createVivoConversation,
  GoogleGenAIAdapter,
  enableLegacyDomBridge
} from '@modellahja/vivo';

// `googleClient` is created by your application/provider integration.
declare const googleClient: any;
declare function saveConversation(history: unknown): Promise<void>;
declare function renderUserText(text: string): void;
declare function renderAssistantText(text: string): void;

const adapter = new GoogleGenAIAdapter({
  client: googleClient,
  historyMode: 'prompt',
  transcription: true
});

const vivo = createVivoConversation({
  mode: 'video',
  adapter,

  context: {
    prompt: 'Run a professional realtime conversation.',
    language: 'ar-SA',
    dialect: 'najdi',
    keywords: ['support', 'account'],
    speaker: {
      role: 'assistant',
      style: 'professional, concise, attentive',
      voice: 'Aoede'
    }
  },

  chatHistory: [],

  keyPass: [
    {
      key: 'END_CONVERSATION',
      prompt: 'Match only when either participant clearly intends to end the current conversation.',
      source: 'both',
      finalOnly: true,
      minConfidence: 0.9,
      cooldownMs: 3000,
      once: true
    },
    {
      key: 'REPEAT_REQUEST',
      prompt: 'Match when the user asks Vivo to repeat the latest question or statement.',
      source: 'user'
    }
  ],

  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true
  },

  voiceActivity: {
    threshold: 0.08,
    startHoldMs: 120,
    endSilenceMs: 650
  },

  streaming: {
    emitUserAudioChunks: true,
    collectFinalAudio: true,
    maxBufferedAudioBytes: 16 * 1024 * 1024
  },

  turnTaking: {
    priority: 'balanced',
    interruption: {
      enabled: true,
      minSpeechMs: 420,
      minConfidence: 0.78,
      minInputLevel: 0.09,
      echoGuard: true,
      noiseGuard: true,
      preRollMs: 240,
      fadeOutMs: 80
    }
  },

  reconnect: {
    enabled: true,
    maxAttempts: null,
    baseDelayMs: 500,
    maxDelayMs: 15000,
    queueInputWhileDisconnected: true,
    maxQueuedInputMs: 8000
  },

  sessionPersistence: {
    enabled: true,
    cookieName: 'vivo_session_recovery',
    storageKey: 'modellahja:vivo:session-recovery',
    storage: 'localStorage',
    maxAgeSeconds: 86400,
    retainOnDisconnect: true,
    persistPartialTurns: true
  }
});

// Optional plain-browser compatibility events.
enableLegacyDomBridge(vivo);

vivo.on('user.transcript.delta', ({ text }) => {
  renderUserText(text);
});

vivo.on('assistant.text.delta', ({ text }) => {
  renderAssistantText(text);
});

vivo.on('assistant.text.final', ({ text }) => {
  console.log('Assistant final:', text);
});

vivo.on('response.completed', ({ text, durationMs, interrupted }) => {
  console.log({ text, durationMs, interrupted });
});

vivo.on('history.changed', ({ chatHistory }) => {
  void saveConversation(chatHistory);
});

vivo.on('keypass.matched', async ({ key }) => {
  if (key === 'END_CONVERSATION') {
    await vivo.session.end('keypass:END_CONVERSATION');
  }
});

vivo.on('floor.changed', ({ current }) => {
  console.log('Floor owner:', current.owner, current.priority);
});

vivo.on('interruption.accepted', ({ confidence }) => {
  console.log('Interruption accepted:', confidence);
});

vivo.on('connection.reconnecting', ({ attempt, delayMs }) => {
  console.log('Reconnecting:', attempt, delayMs);
});

vivo.on('connection.resumed', ({ sessionId, conversationId }) => {
  console.log('Resumed:', sessionId, conversationId);
});

vivo.on('error', ({ code, message, recoverable }) => {
  console.error(code, message, { recoverable });
});

await vivo.showVivo({
  container: '#vivo',
  variant: 'conversation',
  title: 'Vivo',
  subtitle: 'Realtime AI Conversation',
  showTranscript: true,
  showLevels: true,
  showTimer: true
});

if (vivo.session.hasRecovery()) {
  await vivo.session.restore();
} else {
  await vivo.session.start();
}

// Runtime examples:
// vivo.turnTaking.setPriority('speaker');
// vivo.turnTaking.setPriority('listener');
// await vivo.microphone.disable();
// await vivo.camera.switch();
// vivo.session.pause();
// vivo.session.resume();
// await vivo.session.end('completed');
