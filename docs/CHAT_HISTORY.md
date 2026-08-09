# Chat History & Resume

`chatHistory` is Vivo's ordered array of completed conversation interactions. It is designed for persistence, resume, server synchronization, and provider context restoration.

## Entry shape

```ts
interface ChatHistoryEntry {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  turnId?: string;
  timestamp: number;
  interrupted?: boolean;
  metadata?: Record<string, string | number | boolean | null>;
}
```

For input, `id` and `timestamp` are optional; Vivo generates them when omitted.

```ts
const chatHistory = [
  {
    role: 'assistant',
    content: 'Tell me about your API experience.'
  },
  {
    role: 'user',
    content: 'I work with ASP.NET Core and REST APIs.'
  }
];
```

## Start from previous history

```ts
await vivo.session.start({
  chatHistory,
  context: {
    prompt: 'Continue naturally. Do not repeat completed questions.'
  }
});
```

## Resume through a selected point

The selected entry is included, and the live conversation continues after it.

By turn:

```ts
await vivo.session.start({
  chatHistory,
  resumeFrom: { turnId: 'turn_12' }
});
```

By message id:

```ts
resumeFrom: { id: 'msg_123' }
```

By index:

```ts
resumeFrom: { index: 8 }
```

## Read history

```ts
const history = vivo.history.get();
```

Equivalent method:

```ts
const history = vivo.getChatHistory();
```

## Replace history

Only replace default history while a live-session constraint allows it according to the client API.

```ts
vivo.history.set(previousHistory);
```

## Append application-owned entries

```ts
vivo.history.append({
  role: 'system',
  content: 'Candidate completed the technical section.',
  metadata: { stage: 'technical' }
});
```

## Clear

```ts
vivo.history.clear();
```

## Observe changes

```ts
vivo.on('history.item.added', ({ item, chatHistory }) => {
  saveOneMessage(item);
});

vivo.on('history.changed', ({ chatHistory }) => {
  saveConversation(chatHistory);
});

vivo.on('history.cleared', () => {
  clearConversationCache();
});
```

## Interrupted assistant turns

When an accepted interruption stops Vivo after some assistant text was already emitted, the completed history item may contain:

```ts
{
  role: 'assistant',
  content: 'The text that was already emitted...',
  interrupted: true
}
```

This prevents the resume layer from pretending the previous assistant turn completed normally.

## Provider restoration

The adapter receives normalized history in `session.chatHistory`. A provider adapter may restore it as native provider turns or as structured context.

The built-in `GoogleGenAIAdapter` supports:

```ts
new GoogleGenAIAdapter({
  client,
  historyMode: 'prompt' // default
});
```

or:

```ts
historyMode: 'clientContent'
```

Use `clientContent` only when the active Google Live session supports `sendClientContent`.

## Backend persistence pattern

```ts
vivo.on('history.changed', async ({ chatHistory }) => {
  await fetch(`/api/conversations/${conversationId}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chatHistory })
  });
});
```

For production systems, application/backend persistence remains the durable source of truth. Browser recovery is for continuity, not long-term records.

See [Session Recovery](./SESSION_RECOVERY.md).
