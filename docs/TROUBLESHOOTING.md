# Errors & Troubleshooting

## Listen for SDK errors

```ts
vivo.on('error', ({ code, message, source, recoverable, cause }) => {
  console.error({ code, message, source, recoverable, cause });
});
```

## Session already active

If `session.start()` is called while another session is active, Vivo rejects the second start.

Correct flow:

```ts
await vivo.session.end('replace');
await vivo.session.start();
```

## Camera cannot enable in audio mode

Use:

```ts
mode: 'video'
```

before enabling camera.

## `assistant.text.final` seems incomplete

Use `@modellahja/vivo@1.6.1`. The streaming layer accumulates deltas and cumulative provider snapshots before finalizing text.

For UI streaming use `assistant.text.delta`; for database persistence use `assistant.text.final` or `history.changed`.

## Repeated reconnects

Observe:

```ts
vivo.on('connection.reconnecting', console.log);
vivo.on('connection.disconnected', console.log);
```

Check provider credentials/session lifetime and network stability. `maxAttempts: null` means Vivo intentionally continues trying until explicit end.

## False interruptions

Use `balanced` or increase validation thresholds:

```ts
turnTaking: {
  priority: 'balanced',
  interruption: {
    minSpeechMs: 500,
    minConfidence: 0.85,
    minInputLevel: 0.1,
    echoGuard: true,
    noiseGuard: true
  }
}
```

## Recovery is not found

Confirm:

- `sessionPersistence.enabled` is true;
- browser storage is available;
- the checkpoint has not expired;
- the previous session was not explicitly ended;
- application code has not called `clearRecovery()`.

## Media permissions

Microphone/camera capture requires browser permission and a secure browser context in normal production deployment.

## KeyPass not matching

Check:

- provider adapter supports semantic detection/tool calls;
- the configured `key` is exact;
- source is allowed;
- confidence meets `minConfidence`;
- `finalOnly` is satisfied;
- cooldown/once policy has not suppressed it.

Observe `keypass.ignored` for the exact reason.
