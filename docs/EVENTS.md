# Events Reference

Use typed events:

```ts
const off = vivo.on('assistant.text.final', ({ text }) => {
  console.log(text);
});

off();
```

Listen to every event:

```ts
const offAny = vivo.onAny((name, payload) => {
  console.log(name, payload);
});
```

## State & session

| Event | Purpose |
|---|---|
| `state.changed` | Complete current SDK state changed |
| `session.starting` | Session preparation with context/history/keyPass/turnTaking |
| `session.started` | Logical session started |
| `session.paused` | Session paused |
| `session.resumed` | Paused session resumed |
| `session.ended` | Session intentionally/terminally ended |
| `context.changed` | Default context updated |

## Recovery

| Event | Purpose |
|---|---|
| `session.recovery.available` | Browser checkpoint exists |
| `session.recovery.saved` | Checkpoint saved |
| `session.recovery.restored` | Checkpoint restored |
| `session.recovery.cleared` | Checkpoint cleared |

## Connection

| Event | Purpose |
|---|---|
| `connection.connecting` | Provider connection attempt |
| `connection.connected` | Provider connected |
| `connection.reconnecting` | Retry scheduled |
| `connection.resumed` | Connection restored after retry |
| `connection.disconnected` | Provider/network disconnected |

## History

| Event | Purpose |
|---|---|
| `history.changed` | Full normalized history changed |
| `history.item.added` | One normalized item appended |
| `history.cleared` | History cleared |

## KeyPass

| Event | Purpose |
|---|---|
| `keypass.changed` | Configured definitions changed |
| `keypass.detected` | Adapter/model reported a semantic key candidate |
| `keypass.matched` | Candidate passed Vivo policy validation |
| `keypass.ignored` | Candidate rejected by rule policy |

## Listening & speech state

| Event | Purpose |
|---|---|
| `listening.started` | Vivo is waiting/listening to the human |
| `listening.ended` | Listening interval ended |
| `speaking.started` | Assistant audio playback started |
| `speaking.ended` | Assistant audio playback ended |
| `user.speech.started` | Human VAD detected speech |
| `user.speech.ended` | Human speech ended |
| `assistant.speech.started` | Backward-compatible alias |
| `assistant.speech.ended` | Backward-compatible alias |
| `thinking.started` | Assistant processing/response turn begins |
| `thinking.ended` | Thinking interval ends |

## User streaming

| Event | Important payload |
|---|---|
| `user.audio.started` | stream identifiers |
| `user.audio.chunk` | `audio`, format, sample rate, channels |
| `user.audio.final` | final aggregated audio, duration, truncation |
| `user.transcript.started` | stream identifiers |
| `user.transcript.delta` | `delta`, accumulated `text` |
| `user.transcript.final` | complete final `text` |

## Assistant streaming

| Event | Important payload |
|---|---|
| `assistant.text.started` | stream identifiers |
| `assistant.text.delta` | `delta`, accumulated `text` |
| `assistant.text.final` | complete final `text` |
| `assistant.audio.started` | stream identifiers |
| `assistant.audio.chunk` | realtime audio chunk |
| `assistant.audio.final` | aggregated final audio |
| `assistant.audio.ended` | output duration |

## Turns & responses

| Event | Purpose |
|---|---|
| `turn.started` | User/assistant turn begins |
| `turn.updated` | Turn receives more content |
| `turn.completed` | Turn finalized |
| `turn.interrupted` | Turn finalized as interrupted |
| `response.delta` | Unified assistant text/audio response delta |
| `response.completed` | Unified completed assistant response |

## Turn-taking

| Event | Purpose |
|---|---|
| `floor.changed` | Conversation floor owner changed |
| `turntaking.priority.changed` | Priority changed at runtime |
| `interruption.detected` | Human speech detected while assistant speaks |
| `interruption.validating` | Interruption validation in progress |
| `interruption.accepted` | Valid interruption accepted |
| `interruption.rejected` | Candidate rejected |
| `interruption.blocked` | Policy forbids interruption |
| `bargein.detected` | Compatibility/semantic barge-in event |
| `assistant.interrupted` | Assistant turn was interrupted |

## Media

| Event | Purpose |
|---|---|
| `microphone.enabled` | Microphone enabled |
| `microphone.disabled` | Microphone disabled |
| `camera.enabled` | Camera enabled |
| `camera.disabled` | Camera disabled |
| `screen.started` | Screen sharing started with the selected stream and its surface type, when available |
| `screen.stopped` | Screen sharing stopped with the reason |
| `onScreen` | A screen JPEG was captured as `base64` with `mimeType`, dimensions, timestamp, and surface type when available |
| `audio.input.level` | Normalized microphone level |
| `audio.output.level` | Normalized assistant output level |

## Errors

```ts
vivo.on('error', ({
  code,
  message,
  source,
  recoverable,
  cause
}) => {
  console.error(code, message);
});
```

See [Troubleshooting](./TROUBLESHOOTING.md).
