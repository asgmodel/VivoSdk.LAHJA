# General Usage Guide

This is the end-to-end guide for using `@modellahja/vivo@1.7.0` in a real application.

## 1. Install

```bash
npm install @modellahja/vivo@1.7.0
```

## 2. Create the provider adapter

Provider credentials stay in your application. Vivo receives an already-created provider client through an adapter.

```ts
import {
  createVivoConversation,
  GoogleGenAIAdapter
} from '@modellahja/vivo';

const adapter = new GoogleGenAIAdapter({
  client: googleClient,
  historyMode: 'prompt'
});
```

## 3. Create one Vivo client

```ts
const vivo = createVivoConversation({
  mode: 'video',
  adapter,

  context: {
    prompt: 'Conduct a professional realtime conversation.',
    language: 'ar-SA',
    dialect: 'najdi',
    keywords: ['customer support', 'billing'],
    speaker: {
      role: 'assistant',
      style: 'professional, concise, attentive',
      voice: 'Aoede'
    }
  },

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
      preRollMs: 240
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
    retainOnDisconnect: true,
    persistPartialTurns: true
  }
});
```

## 4. Define semantic KeyPass rules

```ts
vivo.keyPass.set([
  {
    key: 'END_CONVERSATION',
    prompt: 'Match only when either participant clearly intends to end the current conversation.',
    source: 'both',
    finalOnly: true,
    minConfidence: 0.9,
    once: true
  },
  {
    key: 'REPEAT_QUESTION',
    prompt: 'Match when the user asks to hear the current question again.',
    source: 'user'
  }
]);
```

The SDK reports the configured key. Your application decides what action to take.

```ts
vivo.on('keypass.matched', async ({ key }) => {
  if (key === 'END_CONVERSATION') {
    await vivo.session.end('keypass:END_CONVERSATION');
  }
});
```

## 5. Register conversation events

```ts
vivo.on('user.transcript.delta', ({ text }) => {
  renderLiveUserText(text);
});

vivo.on('user.transcript.final', ({ text }) => {
  console.log('User final:', text);
});

vivo.on('assistant.text.delta', ({ text }) => {
  renderLiveAssistantText(text);
});

vivo.on('assistant.text.final', ({ text }) => {
  console.log('Assistant final:', text);
});

vivo.on('history.changed', ({ chatHistory }) => {
  saveHistoryToBackend(chatHistory);
});

vivo.on('connection.reconnecting', ({ attempt, delayMs }) => {
  showReconnectState(attempt, delayMs);
});

vivo.on('connection.resumed', () => {
  hideReconnectState();
});
```

## 6. Optionally render the built-in UI

```ts
await vivo.showVivo({
  container: '#vivo',
  variant: 'conversation',
  title: 'Vivo',
  subtitle: 'Realtime AI Conversation',
  showTranscript: true,
  showLevels: true,
  showTimer: true
});
```

## 7. Start or restore

```ts
if (vivo.session.hasRecovery()) {
  await vivo.session.restore();
} else {
  await vivo.session.start();
}
```

For an application-owned previous conversation:

```ts
await vivo.session.start({
  chatHistory: previousHistory,
  context: {
    prompt: 'Continue naturally from the previous conversation.',
    language: 'ar-SA',
    dialect: 'najdi'
  }
});
```

Resume only through a selected historical point:

```ts
await vivo.session.start({
  chatHistory: previousHistory,
  resumeFrom: { turnId: 'turn_12' }
});
```

## 8. Runtime controls

```ts
await vivo.microphone.disable();
await vivo.microphone.enable();

await vivo.camera.disable();
await vivo.camera.enable();
await vivo.camera.switch();

vivo.session.pause();
vivo.session.resume();

vivo.turnTaking.setPriority('speaker');
vivo.turnTaking.setPriority('listener');
vivo.turnTaking.setPriority('balanced');
```

## 9. End correctly

```ts
await vivo.session.end('completed');
```

A normal explicit end clears the recovery checkpoint because that conversation is complete.

When permanently removing the client:

```ts
await vivo.destroy();
```

## Production data flow

```text
Application/backend history
        │
        ▼
 session.start / restore
        │
        ▼
      Vivo Core
  ┌─────┼───────────┐
  │     │           │
Media  Events    Recovery
  │     │           │
  ▼     ▼           ▼
Adapter Streaming  Checkpoint
  │
  ▼
Realtime AI provider
```

## Next

- [Chat History](./CHAT_HISTORY.md)
- [KeyPass](./KEYPASS.md)
- [Turn-Taking](./TURN_TAKING.md)
- [Session Recovery](./SESSION_RECOVERY.md)
- [Events](./EVENTS.md)
