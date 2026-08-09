# KeyPass Semantic Interaction Events

`keyPass` lets the application define semantic conversation conditions as **developer-owned keys** plus prompts explaining when each key should match.

This is different from `context.keywords`:

- `keywords` help the model focus on conversation topics.
- `keyPass` describes semantic events your application wants to detect.

## Define rules

```ts
const keyPass = [
  {
    key: 'END_CONVERSATION',
    prompt: `
      Match only when the user or assistant clearly intends
      to end the current conversation.
      Do not match hypothetical examples or unrelated uses of "finish".
    `,
    source: 'both',
    finalOnly: true,
    minConfidence: 0.9,
    cooldownMs: 3000,
    once: true,
    data: { action: 'request-end' }
  },
  {
    key: 'REPEAT_QUESTION',
    prompt: 'Match when the user asks to hear the current question again.',
    source: 'user'
  }
];
```

Set as client defaults:

```ts
vivo.keyPass.set(keyPass);
```

Or for one session:

```ts
await vivo.session.start({ keyPass });
```

## Event flow

```text
provider semantic detection
        ↓
keypass.detected
        ↓
Vivo policy validation
        ↓
keypass.matched
   or keypass.ignored
```

## Matched event

```ts
vivo.on('keypass.matched', (event) => {
  console.log(event.key);
  console.log(event.source);
  console.log(event.text);
  console.log(event.confidence);
  console.log(event.data);
});
```

The `key` is returned exactly as configured by the developer.

## Your application owns the action

Vivo does not automatically end a session simply because a key is called `END_CONVERSATION`.

```ts
vivo.on('keypass.matched', async ({ key }) => {
  switch (key) {
    case 'END_CONVERSATION':
      await vivo.session.end('keypass:END_CONVERSATION');
      break;

    case 'REPEAT_QUESTION':
      repeatQuestion();
      break;
  }
});
```

## Rule controls

| Option | Purpose |
|---|---|
| `key` | Stable application identifier |
| `prompt` | Semantic condition description |
| `source` | `user`, `assistant`, or `both` |
| `finalOnly` | Require a completed semantic decision |
| `minConfidence` | Minimum confidence from `0..1` |
| `cooldownMs` | Suppress rapid repeated matches |
| `once` | Match at most once in the live session |
| `data` | Application-owned payload returned unchanged |

## Ignored reasons

`keypass.ignored` can return:

```text
UNKNOWN_KEY
SOURCE_NOT_ALLOWED
BELOW_CONFIDENCE
FINAL_REQUIRED
COOLDOWN
ONCE_ALREADY_MATCHED
```

## Runtime API

```ts
const rules = vivo.keyPass.get();

vivo.keyPass.set(rules);

vivo.keyPass.clear();
```

Replacing rules while an active session is running is restricted; pass session-specific rules into the next `session.start()` call.

## Google adapter

The built-in Google adapter exposes KeyPass as a dedicated provider tool named `vivo_keypass` when rules are configured. This keeps semantic application events separate from spoken assistant output.
