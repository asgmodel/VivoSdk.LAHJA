import { createVivoConversation, GoogleGenAIAdapter } from '@modellahja/vivo';

declare const googleClient: any;

const vivo = createVivoConversation({
  mode: 'video',
  adapter: new GoogleGenAIAdapter({ client: googleClient }),

  turnTaking: {
    priority: 'balanced',
    interruption: {
      minSpeechMs: 420,
      minConfidence: 0.78,
      echoGuard: true,
      noiseGuard: true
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
    storage: 'localStorage',
    maxAgeSeconds: 86400
  }
});

vivo.on('floor.changed', ({ current }) => console.log('floor:', current));
vivo.on('interruption.accepted', (event) => console.log('interrupted:', event));
vivo.on('interruption.blocked', (event) => console.log('blocked:', event));
vivo.on('connection.reconnecting', (event) => console.log('reconnecting:', event));
vivo.on('connection.resumed', (event) => console.log('resumed:', event));

if (vivo.session.hasRecovery()) {
  await vivo.session.restore();
} else {
  await vivo.session.start({
    context: { language: 'ar-SA', dialect: 'najdi' }
  });
}
