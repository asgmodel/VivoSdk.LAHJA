# @modellahja/vivo

Professional realtime audio/video conversation SDK for **LAHJA Vivo**.

`@modellahja/vivo` is a browser-first TypeScript SDK for building realtime voice and video conversations with an AI provider. It includes a headless client, a framework-free `VivoComponent`, interview configuration, per-session prompts/context, typed streaming text/audio events, turn lifecycle events, voice activity detection, barge-in, media controls, reconnect handling, and provider adapters.

## Install

```bash
npm install @modellahja/vivo
```

The SDK does not bundle provider credentials. Create your provider client in your application and pass it through an adapter.

## Quick start

```ts
import { GoogleGenAI } from '@google/genai';
import {
  createVivoConversation,
  GoogleGenAIAdapter
} from '@modellahja/vivo';

const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY });

const vivo = createVivoConversation({
  mode: 'video',
  adapter: new GoogleGenAIAdapter({ client: ai }),
  context: {
    language: 'ar-SA',
    dialect: 'najdi',
    speaker: { role: 'assistant', voice: 'Aoede' }
  }
});

await vivo.session.start();
```

## VivoComponent

The SDK can be used headlessly, or it can render the built-in framework-free Vivo UI.

```html
<div id="vivo"></div>
```

```ts
const component = await vivo.showVivo({
  container: '#vivo',
  title: 'Vivo',
  subtitle: 'Realtime Voice & Video',
  showTimer: true,
  showLevels: true,
  showTranscript: true
});
```

Equivalent direct API:

```ts
import { VivoComponent } from '@modellahja/vivo';

const component = new VivoComponent({
  client: vivo,
  container: '#vivo'
});
```

Destroy only the UI:

```ts
component.destroy();
```

Destroy the complete conversation client:

```ts
await vivo.destroy();
```

## Interview UI

`VivoComponent` includes a professional interview setup variant.

```ts
await vivo.showVivo({
  container: '#vivo',
  variant: 'interview',
  interview: {
    title: 'Senior Backend Interview',
    position: 'Senior Backend Engineer',
    durationMinutes: 30,
    language: 'ar-SA',
    dialect: 'najdi',
    prompt: `
      Conduct a structured professional interview.
      Ask one question at a time.
      Listen fully before asking a follow-up question.
    `,
    keywords: ['.NET', 'APIs', 'architecture', 'leadership'],
    speaker: {
      role: 'interviewer',
      style: 'professional, concise, attentive',
      voice: 'Aoede'
    },
    objectives: [
      'Assess technical depth',
      'Assess communication',
      'Assess architecture reasoning'
    ],
    evaluationCriteria: [
      'clarity',
      'technical depth',
      'reasoning',
      'communication'
    ]
  }
});
```

## Per-session prompt and context

A single Vivo client can run different conversations. Pass context to each `session.start()` call.

```ts
await vivo.session.start({
  context: {
    prompt: 'Interview the candidate for a senior backend engineering role.',
    language: 'ar-SA',
    dialect: 'najdi',
    keywords: ['REST', 'distributed systems', 'databases'],
    speaker: {
      role: 'interviewer',
      name: 'Vivo',
      style: 'formal and focused',
      voice: 'Aoede'
    },
    interview: {
      position: 'Senior Backend Engineer',
      interviewType: 'technical',
      durationMinutes: 25,
      evaluationCriteria: ['reasoning', 'architecture', 'communication']
    },
    metadata: {
      interviewId: 'INT-1024',
      source: 'recruitment-portal'
    }
  }
});
```

The SDK converts this structured context into a provider-ready system prompt. You can inspect it:

```ts
console.log(vivo.getContext());
console.log(vivo.getSystemPrompt());
```

## Realtime streaming architecture

Vivo exposes both **streaming events** and **final events**. Streaming events are designed for live UI/playback. Final events are designed for storage, analytics, evaluation, reports, and backend persistence.

### Assistant text

```ts
vivo.on('assistant.text.delta', ({ delta, text }) => {
  // delta = only the newest text fragment
  // text  = accumulated assistant text
  document.querySelector('#answer')!.textContent = text;
});

vivo.on('assistant.text.final', ({ text }) => {
  console.log('Final assistant text:', text);
});
```

### User transcription

When the provider supports input transcription:

```ts
vivo.on('user.transcript.delta', ({ delta, text }) => {
  console.log('Live user transcript:', text);
});

vivo.on('user.transcript.final', ({ text }) => {
  console.log('Final user transcript:', text);
});
```

### Assistant audio streaming

```ts
vivo.on('assistant.audio.started', () => {
  console.log('Assistant audio stream started');
});

vivo.on('assistant.audio.chunk', ({ audio, sampleRate, mimeType }) => {
  // audio is Uint8Array. Feed it to your own player, recorder or transport.
  console.log(audio.byteLength, sampleRate, mimeType);
});

vivo.on('assistant.audio.final', ({ audio, durationMs, truncated }) => {
  // Full buffered PCM audio for the assistant turn.
  console.log('Final audio bytes:', audio.byteLength, durationMs, truncated);
});
```

### User audio streaming

```ts
vivo.on('user.audio.chunk', ({ audio, sampleRate }) => {
  // Realtime microphone PCM.
});

vivo.on('user.audio.final', ({ audio, durationMs }) => {
  // Complete buffered user turn audio.
});
```

By default final turn audio is kept in memory with a 16 MiB safety ceiling. Configure it:

```ts
const vivo = createVivoConversation({
  adapter,
  streaming: {
    emitUserAudioChunks: true,
    collectFinalAudio: true,
    maxBufferedAudioBytes: 16 * 1024 * 1024
  }
});
```

For long sessions, persist final turn audio externally rather than increasing the buffer without a limit.

## Turn lifecycle

Every human or assistant interaction receives a `turnId`.

```ts
vivo.on('turn.started', (turn) => {
  console.log(turn.turnId, turn.role);
});

vivo.on('turn.completed', (turn) => {
  console.log({
    role: turn.role,
    text: turn.text,
    audio: turn.audio,
    durationMs: turn.durationMs
  });
});

vivo.on('turn.interrupted', (turn) => {
  console.log('Interrupted assistant turn:', turn.turnId);
});
```

A simplified assistant result is also available:

```ts
vivo.on('response.delta', ({ textDelta, text, audioChunk }) => {
  if (textDelta) console.log(text);
  if (audioChunk) console.log(audioChunk.byteLength);
});

vivo.on('response.completed', ({ text, audio, interrupted }) => {
  console.log({ text, audio, interrupted });
});
```

## Listening, thinking and speaking

The canonical Vivo conversation states are:

```text
idle
  -> connecting
  -> listening
  -> thinking
  -> speaking
  -> listening
```

Events:

```ts
vivo.on('listening.started', () => {});
vivo.on('listening.ended', () => {});

vivo.on('user.speech.started', () => {});
vivo.on('user.speech.ended', () => {});

vivo.on('thinking.started', () => {});
vivo.on('thinking.ended', () => {});

vivo.on('speaking.started', () => {});
vivo.on('speaking.ended', () => {});
```

`listening` means Vivo is ready to receive the human. `user.speech.*` is a finer-grained VAD signal that indicates actual detected human speech.

## Barge-in / interruption

Vivo supports natural interruption. If the assistant is speaking and the human starts speaking:

```ts
vivo.on('bargein.detected', ({ assistantTurnId, userTurnId }) => {
  console.log('Barge-in', assistantTurnId, userTurnId);
});

vivo.on('assistant.interrupted', ({ assistantTurnId }) => {
  console.log('Assistant interrupted:', assistantTurnId);
});
```

Configure duplex behavior:

```ts
const vivo = createVivoConversation({
  adapter,
  duplex: {
    mode: 'full',
    bargeIn: true
  }
});
```

For noisy environments:

```ts
duplex: {
  mode: 'half',
  bargeIn: false
}
```

## AsyncIterable stream API

In addition to callbacks, all SDK events can be consumed as an async stream.

```ts
const controller = new AbortController();

(async () => {
  for await (const event of vivo.stream(undefined, { signal: controller.signal })) {
    console.log(event.type, event.data);
  }
})();
```

Filter to one event:

```ts
for await (const event of vivo.stream('assistant.audio.chunk')) {
  console.log(event.data);
}
```

Stop the iterator:

```ts
controller.abort();
```

## Observe every event

Useful for telemetry and debugging:

```ts
const unsubscribe = vivo.onAny((eventName, payload) => {
  console.log('[Vivo]', eventName, payload);
});

unsubscribe();
```

## Event reference

| Area | Events |
|---|---|
| Session | `session.starting`, `session.started`, `session.paused`, `session.resumed`, `session.ended` |
| Connection | `connection.connecting`, `connection.connected`, `connection.reconnecting`, `connection.disconnected` |
| Listening | `listening.started`, `listening.ended` |
| Human speech | `user.speech.started`, `user.speech.ended` |
| Human audio | `user.audio.started`, `user.audio.chunk`, `user.audio.final` |
| Human transcript | `user.transcript.started`, `user.transcript.delta`, `user.transcript.final` |
| Thinking | `thinking.started`, `thinking.ended` |
| Assistant text | `assistant.text.started`, `assistant.text.delta`, `assistant.text.final` |
| Assistant audio | `assistant.audio.started`, `assistant.audio.chunk`, `assistant.audio.final`, `assistant.audio.ended` |
| Assistant state | `speaking.started`, `speaking.ended`, `assistant.speech.started`, `assistant.speech.ended` |
| Turns | `turn.started`, `turn.updated`, `turn.completed`, `turn.interrupted` |
| Combined response | `response.delta`, `response.completed` |
| Interruption | `bargein.detected`, `assistant.interrupted` |
| Media | `microphone.enabled`, `microphone.disabled`, `camera.enabled`, `camera.disabled` |
| Levels | `audio.input.level`, `audio.output.level` |
| Context | `context.changed` |
| State | `state.changed` |
| Errors | `error` |

## Media controls

```ts
await vivo.microphone.enable();
await vivo.microphone.disable();
await vivo.microphone.toggle();
await vivo.microphone.setDevice(deviceId);

await vivo.camera.enable();
await vivo.camera.disable();
await vivo.camera.toggle();
await vivo.camera.switch();
await vivo.camera.setDevice(deviceId);

const devices = await vivo.devices.list();
```

## Voice activity detection

```ts
voiceActivity: {
  enabled: true,
  threshold: 0.08,
  startHoldMs: 120,
  endSilenceMs: 650
}
```

The start hold helps reject short noise spikes. The end-silence window reduces accidental turn termination between words.

## Browser audio precautions

Default microphone constraints include:

```ts
audio: {
  enabled: true,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  sampleRate: 16000
}
```

Browser autoplay policies may require the session to start from a user gesture. Camera and microphone permissions must be granted by the user.

## Reconnection

```ts
reconnect: {
  enabled: true,
  maxAttempts: 5,
  baseDelayMs: 500,
  maxDelayMs: 8000
}
```

Reconnect uses exponential backoff and does not run after an intentional `session.end()`.

## Custom provider adapters

The core is provider-independent.

```ts
import type {
  ConversationAdapter,
  AdapterConnectContext
} from '@modellahja/vivo';

class MyAdapter implements ConversationAdapter {
  async connect({ callbacks, session }: AdapterConnectContext) {
    // Open your WebSocket/WebRTC/provider connection.
    callbacks.onOpen();

    // During the provider response:
    callbacks.onTextDelta?.('Hello');
    callbacks.onAudio(audioChunk, 24000);

    // At completion:
    callbacks.onTextFinal?.('Hello from Vivo');
    callbacks.onResponseComplete?.();
  }

  async sendAudio(data: Uint8Array, sampleRate: number) {}
  async sendVideo(data: string, mimeType: string) {}
  async interrupt() {}
  async disconnect() {}
}
```

See `docs/ADAPTERS.md` for the adapter contract.

## State

```ts
const state = vivo.getState();

console.log(state.status);
console.log(state.connected);
console.log(state.activity.userSpeaking);
console.log(state.activity.assistantSpeaking);
console.log(state.audio.inputLevel);
console.log(state.audio.outputLevel);
```

## Error handling

```ts
vivo.on('error', (error) => {
  console.error(error.code, error.message, error.recoverable);
});
```

Recoverable provider/network errors are surfaced without unnecessarily destroying an active session. Terminal failures transition state to `error`.

## Security guidance

- Do not ship long-lived provider secrets in public browser bundles.
- Prefer short-lived tokens or a backend-issued ephemeral credential when the provider supports it.
- Request camera/microphone access only when the user starts a conversation.
- Treat transcripts and recorded audio as sensitive application data.
- Use explicit retention rules for stored interview audio/transcripts.
- Do not log raw audio or transcripts by default in production telemetry.

## Build and publish

```bash
npm install
npm run typecheck
npm run build
npm run verify:publish
npm publish --access public
```

Current package:

```text
@modellahja/vivo@1.3.0
```
