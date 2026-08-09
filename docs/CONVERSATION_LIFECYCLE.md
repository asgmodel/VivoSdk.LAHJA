# Conversation Lifecycle

Vivo maintains one logical conversation session and exposes lifecycle events around media, provider connectivity, speaking/listening state, turns, and responses.

## Typical lifecycle

```text
idle
  ↓
session.starting
  ↓
connection.connecting
  ↓
session.started + connection.connected
  ↓
listening
  ↓
user.speech.started
  ↓
user.transcript.delta / user.audio.chunk
  ↓
user.transcript.final
  ↓
thinking
  ↓
assistant.text.delta / assistant.audio.chunk
  ↓
assistant.text.final / assistant.audio.final
  ↓
response.completed
  ↓
listening
```

## Start

```ts
await vivo.session.start({
  context: { language: 'ar-SA' },
  chatHistory,
  keyPass,
  turnTaking
});
```

A second active session is rejected. End the current session first.

## Pause and resume

```ts
vivo.session.pause();
vivo.session.resume();
```

Pause disables live media flow and gives the floor to `none`. Resume returns to listening.

## Reconnect is not end

A transient provider/network disconnect moves the SDK to reconnecting. It does not intentionally complete the conversation.

```text
connected → disconnected → reconnecting → resumed
```

See [Session Recovery](./SESSION_RECOVERY.md).

## Explicit end

```ts
await vivo.session.end('completed');
```

Explicit end finalizes pending turns, stops local playback/media, disconnects the adapter, clears the recovery checkpoint, and emits `session.ended`.

## Destroy

```ts
await vivo.destroy();
```

Use only when the client itself will no longer be reused.
