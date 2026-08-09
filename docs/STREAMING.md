# Streaming Text & Audio

Vivo exposes realtime partial and final events for both sides of the conversation.

## User transcript

```ts
vivo.on('user.transcript.delta', ({ delta, text }) => {
  // delta = newly received text
  // text  = complete accumulated text so far
});

vivo.on('user.transcript.final', ({ text }) => {
  // complete final user transcript
});
```

## Assistant text

```ts
vivo.on('assistant.text.delta', ({ delta, text }) => {
  // delta = latest new fragment
  // text  = accumulated assistant response
});

vivo.on('assistant.text.final', ({ text }) => {
  // full final text, not only the last chunk
});
```

The SDK merges cumulative provider snapshots and true delta chunks to preserve full text.

## Assistant audio

```ts
vivo.on('assistant.audio.chunk', ({
  audio,
  format,
  mimeType,
  sampleRate,
  channels
}) => {
  // realtime Uint8Array chunk
});

vivo.on('assistant.audio.final', ({
  audio,
  durationMs,
  truncated
}) => {
  // aggregated turn audio when collectFinalAudio is enabled
});
```

## User audio

```ts
vivo.on('user.audio.chunk', ({ audio }) => {
  // microphone PCM chunk when enabled
});

vivo.on('user.audio.final', ({ audio, truncated }) => {
  // aggregated user-turn audio
});
```

## Buffer limits

```ts
streaming: {
  emitUserAudioChunks: true,
  collectFinalAudio: true,
  maxBufferedAudioBytes: 16 * 1024 * 1024
}
```

When the configured buffer ceiling is reached, final audio may be marked `truncated` rather than allowing unbounded memory growth.

## Unified response lifecycle

```ts
vivo.on('response.delta', (payload) => {
  // textDelta and/or audioChunk may be present
});

vivo.on('response.completed', ({
  text,
  audio,
  durationMs,
  interrupted
}) => {
  // one complete assistant response summary
});
```

## Async iterator

```ts
for await (const event of vivo.stream()) {
  console.log(event.type, event.data);
}
```

Filter to one event:

```ts
const controller = new AbortController();

for await (const event of vivo.stream('assistant.audio.chunk', {
  signal: controller.signal
})) {
  consume(event.data);
}
```

See [Events](./EVENTS.md).
