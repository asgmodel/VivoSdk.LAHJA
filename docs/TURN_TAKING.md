# Turn-Taking & Interruption Priority

Turn-taking determines who owns the conversation floor and when the listening participant may interrupt the current speaker.

## Priority modes

```ts
turnTaking: {
  priority: 'speaker' | 'listener' | 'balanced'
}
```

### `speaker`

The current speaker owns the floor until completion.

When Vivo is speaking, detected user speech does not cut the assistant response. An interruption attempt produces `interruption.blocked` with `SPEAKER_PRIORITY`.

Use this for interview questions, announcements, or situations where the speaker must finish.

### `listener`

The listening human may interrupt after a validation window. This mode is more interruption-friendly.

### `balanced`

Natural conversational mode. The listener may interrupt, but Vivo uses stricter interruption validation to reduce false positives from short noise, echo, or weak input.

## Recommended setup

```ts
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
}
```

## Interruption pipeline

```text
assistant speaking
      ↓
user speech detected
      ↓
interruption.detected
      ↓
interruption.validating
      ↓
 ┌────┴───────────┐
 │                │
accepted        rejected/blocked
 │                │
 ▼                ▼
stop output     keep speaking
mark turn
interrupted
transfer floor
```

## Accepted interruption

```ts
vivo.on('interruption.accepted', ({
  confidence,
  speechDurationMs,
  interruptedTurnId
}) => {
  console.log('Accepted interruption');
});
```

On acceptance Vivo preserves assistant text already emitted, stops local assistant playback, calls the adapter's `interrupt()` hook when available, marks the assistant turn interrupted, and transfers the floor to the user.

## Rejected reasons

```text
SPEECH_TOO_SHORT
LOW_CONFIDENCE
POSSIBLE_ECHO
LOW_INPUT_LEVEL
DISABLED
```

## Blocked reason

In `speaker` priority:

```text
SPEAKER_PRIORITY
```

## Floor state

```ts
const state = vivo.getState();
console.log(state.floor);
```

Example:

```ts
{
  owner: 'assistant',
  priority: 'speaker',
  interruptible: false,
  since: 1786200000000
}
```

Observe ownership changes:

```ts
vivo.on('floor.changed', ({ previous, current, reason }) => {
  console.log(previous.owner, '→', current.owner, reason);
});
```

## Change priority live

```ts
vivo.turnTaking.setPriority('speaker');

// later
vivo.turnTaking.setPriority('listener');
```

This is useful in interviews: lock the floor while Vivo asks a question, then allow interruption during clarification/discussion.

## Turn-taking and reconnect

The recovery checkpoint persists the turn-taking configuration and current floor state. After a browser recovery, Vivo reconstructs the conversation policy before reconnecting.

See [Session Recovery](./SESSION_RECOVERY.md).
