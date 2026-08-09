# Configuration Reference

`createVivoConversation(config)` accepts `VivoConversationConfig`.

```ts
const vivo = createVivoConversation({
  mode,
  adapter,
  context,
  chatHistory,
  keyPass,
  audio,
  video,
  voiceActivity,
  duplex,
  turnTaking,
  reconnect,
  sessionPersistence,
  streaming
});
```

## `mode`

```ts
mode: 'audio' | 'video'
```

## `context`

```ts
context: {
  prompt?: string;
  language?: string;
  dialect?: string;
  keywords?: string[];
  speaker?: {
    role?: 'assistant' | 'interviewer' | 'coach' | 'host' | 'custom';
    name?: string;
    voice?: string;
    style?: string;
  };
  interview?: {
    title?: string;
    position?: string;
    candidateName?: string;
    interviewType?: 'job' | 'technical' | 'behavioral' | 'screening' | 'practice' | 'custom';
    durationMinutes?: number;
    objectives?: string[];
    questions?: string[];
    evaluationCriteria?: string[];
  };
  metadata?: Record<string, string | number | boolean | null>;
}
```

## `chatHistory`

Ordered previous interactions. `id` and `timestamp` may be omitted on input.

See [Chat History](./CHAT_HISTORY.md).

## `keyPass`

Semantic event definitions.

```ts
keyPass: [{
  key: 'END_CONVERSATION',
  prompt: 'Match a clear request to end the conversation.',
  source: 'both',
  finalOnly: true,
  minConfidence: 0.9,
  cooldownMs: 1500,
  once: true,
  data: { action: 'end' }
}]
```

See [KeyPass](./KEYPASS.md).

## `audio`

```ts
audio: {
  enabled?: boolean;
  deviceId?: string;
  echoCancellation?: boolean;
  noiseSuppression?: boolean;
  autoGainControl?: boolean;
  sampleRate?: number;
}
```

## `video`

```ts
video: {
  enabled?: boolean;
  deviceId?: string;
  width?: number;
  height?: number;
  facingMode?: 'user' | 'environment';
  frameIntervalMs?: number;
  jpegQuality?: number;
}
```

## `voiceActivity`

```ts
voiceActivity: {
  enabled?: boolean;
  threshold?: number;
  startHoldMs?: number;
  endSilenceMs?: number;
}
```

## `duplex`

```ts
duplex: {
  mode?: 'full' | 'half';
  bargeIn?: boolean;
}
```

`turnTaking` is the higher-level policy for interruption ownership. `duplex` controls lower-level upload/playback behavior.

## `turnTaking`

```ts
turnTaking: {
  priority?: 'speaker' | 'listener' | 'balanced';
  interruption?: {
    enabled?: boolean;
    minSpeechMs?: number;
    minConfidence?: number;
    minInputLevel?: number;
    echoGuard?: boolean;
    noiseGuard?: boolean;
    preRollMs?: number;
    fadeOutMs?: number;
  }
}
```

See [Turn-Taking](./TURN_TAKING.md).

## `reconnect`

```ts
reconnect: {
  enabled?: boolean;
  maxAttempts?: number | null;
  baseDelayMs?: number;
  maxDelayMs?: number;
  queueInputWhileDisconnected?: boolean;
  maxQueuedInputMs?: number;
}
```

`maxAttempts: null` keeps retrying until the application explicitly ends the session.

## `sessionPersistence`

```ts
sessionPersistence: {
  enabled?: boolean;
  cookieName?: string;
  storageKey?: string;
  storage?: 'localStorage' | 'sessionStorage';
  maxAgeSeconds?: number;
  retainOnDisconnect?: boolean;
  persistPartialTurns?: boolean;
}
```

See [Session Recovery](./SESSION_RECOVERY.md).

## `streaming`

```ts
streaming: {
  emitUserAudioChunks?: boolean;
  collectFinalAudio?: boolean;
  maxBufferedAudioBytes?: number;
}
```

See [Streaming](./STREAMING.md).
