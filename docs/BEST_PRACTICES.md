# Production Best Practices

## 1. Create one client per active conversation surface

Do not create a new Vivo client on every render. Keep one stable client instance and unsubscribe events when the owning page/component is destroyed.

## 2. Register events before starting

```ts
const off = vivo.on('assistant.text.final', saveAssistantText);
await vivo.session.start();
```

## 3. Use delta events only for live rendering

Use `*.delta` for UI. Persist final/history events for durable records.

## 4. Persist history to your backend

```ts
vivo.on('history.changed', ({ chatHistory }) => {
  queueHistorySave(chatHistory);
});
```

Debounce/coalesce frequent server writes according to your product requirements.

## 5. Use browser recovery only for continuity

Do not replace backend persistence with cookies/localStorage.

## 6. Keep reconnect queues bounded

Use a practical `maxQueuedInputMs` to avoid unlimited memory during long offline periods.

## 7. Tune interruption policy for the environment

- quiet support call: `listener` can feel natural;
- formal interview question: temporary `speaker` priority;
- general conversation: `balanced`.

## 8. Prefer semantic KeyPass over scattered string checks

Define centralized intent rules and route application behavior from `keypass.matched`.

## 9. End sessions explicitly

When your workflow finishes:

```ts
await vivo.session.end('completed');
```

This stops resources and clears stale recovery data.

## 10. Destroy on permanent teardown

```ts
await vivo.destroy();
```

## 11. Treat provider adapters as infrastructure

Keep provider-specific message formats out of your page/UI code.

## 12. Test failure modes

Before production, test:

- microphone permission denied;
- camera permission denied;
- network offline/online;
- provider websocket close;
- browser refresh during user speech;
- browser refresh during assistant response;
- KeyPass duplicate/cooldown cases;
- false interruption from noise/echo;
- explicit session end after recovery.
