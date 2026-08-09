# Browser Custom Events

For non-TypeScript integrations, Vivo can mirror SDK events to `window` as `CustomEvent`s.

```ts
import { enableLegacyDomBridge } from '@modellahja/vivo';

enableLegacyDomBridge(vivo);
```

SDK event names are converted from dots to hyphenated browser events.

Examples:

```text
assistant.text.final
→ vivo:assistant-text-final

history.changed
→ vivo:history-changed

keypass.matched
→ vivo:keypass-matched
```

## Plain JavaScript

```js
window.addEventListener('vivo:assistant-text-final', (event) => {
  console.log(event.detail.text);
});

window.addEventListener('vivo:history-changed', (event) => {
  console.log(event.detail.chatHistory);
});

window.addEventListener('vivo:keypass-matched', (event) => {
  console.log(event.detail.key);
});
```

For new TypeScript code, prefer `vivo.on(...)` because it provides typed event payloads.
