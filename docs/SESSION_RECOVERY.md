# Session Recovery & Reconnect

Vivo separates **logical conversation continuity** from the underlying provider connection.

A temporary network/provider disconnect should not automatically mean that the interview or conversation has ended.

## Two recovery layers

### 1. Reconnect in the same page

```ts
reconnect: {
  enabled: true,
  maxAttempts: null,
  baseDelayMs: 500,
  maxDelayMs: 15000,
  queueInputWhileDisconnected: true,
  maxQueuedInputMs: 8000
}
```

`maxAttempts: null` keeps retrying until the application explicitly ends the session.

### 2. Browser/page recovery

```ts
sessionPersistence: {
  enabled: true,
  cookieName: 'vivo_session_recovery',
  storageKey: 'modellahja:vivo:session-recovery',
  storage: 'localStorage',
  maxAgeSeconds: 86400,
  retainOnDisconnect: true,
  persistPartialTurns: true
}
```

## Why cookie + Web Storage

A cookie is intentionally small. Vivo does **not** place `chatHistory` or audio into the cookie.

The cookie is a compact recovery pointer. The full JSON checkpoint is saved to browser Web Storage.

```text
Cookie
├─ recovery pointer / ids
└─ expiry

Web Storage checkpoint
├─ sessionId
├─ conversationId
├─ sequence
├─ startedAt/status
├─ context
├─ chatHistory
├─ keyPass
├─ turnTaking
├─ floor
└─ partial turn metadata/text
```

Raw long-form audio is not persisted as part of the recovery checkpoint.

## Restore on application boot

```ts
if (vivo.session.hasRecovery()) {
  await vivo.session.restore();
} else {
  await vivo.session.start();
}
```

## Recovery events

```ts
vivo.on('session.recovery.available', console.log);
vivo.on('session.recovery.saved', console.log);
vivo.on('session.recovery.restored', console.log);
vivo.on('session.recovery.cleared', console.log);
```

## Network events

```ts
vivo.on('connection.reconnecting', ({
  attempt,
  delayMs,
  sessionId,
  conversationId,
  sequence
}) => {
  showReconnect(attempt, delayMs);
});

vivo.on('connection.resumed', ({
  sessionId,
  conversationId,
  sequence
}) => {
  hideReconnect();
});
```

## Identity continuity

Reconnect/recovery preserves the logical identifiers stored in the checkpoint rather than deliberately creating a brand-new application conversation record.

```text
Before interruption
sessionId       ses_123
conversationId  conv_789
sequence        81

After recovery
sessionId       ses_123
conversationId  conv_789
sequence        continues
```

## Partial turns

When enabled, partial text is checkpointed. On restore, Vivo can preserve unfinished user/assistant text in history metadata and provide the recovery checkpoint to the adapter.

If assistant output was interrupted by connection loss, restored assistant content is marked as interrupted/recovered rather than represented as a normal fully completed turn.

## Queued microphone input during reconnect

For short transient network loss, Vivo can hold a bounded amount of microphone PCM in memory:

```ts
queueInputWhileDisconnected: true,
maxQueuedInputMs: 8000
```

This is intentionally bounded. It is not an unlimited offline recorder.

## Explicit completion clears recovery

```ts
await vivo.session.end('completed');
```

An explicit end clears the browser checkpoint because the logical conversation is complete.

Manual cleanup:

```ts
vivo.session.clearRecovery();
```

## Important limitation

Vivo can preserve conversation/session identity, history, partial text, turn metadata, sequence and recovery context. It cannot recreate remote audio bytes that the AI provider never delivered before the network interruption. Exact provider-side continuation depends on the realtime provider's own resume capabilities.

## Production recommendation

Use browser persistence for continuity and a backend/database as the durable record of completed conversation history and business state.
