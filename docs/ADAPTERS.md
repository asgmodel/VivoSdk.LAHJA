# Provider Adapters

The adapter layer isolates realtime provider-specific code from the Vivo conversation core.

## Built-in Google adapter

```ts
import { GoogleGenAIAdapter } from '@modellahja/vivo';

const adapter = new GoogleGenAIAdapter({
  client: googleClient,
  model: 'gemini-3.1-flash-live-preview',
  voice: 'Aoede',
  transcription: true,
  historyMode: 'prompt'
});
```

Options:

```ts
interface GoogleGenAIAdapterConfig {
  client: GoogleGenAICompatibleClient;
  model?: string;
  voice?: string;
  systemInstruction?: string;
  transcription?: boolean;
  historyMode?: 'prompt' | 'clientContent';
}
```

### History modes

`prompt` appends a structured previous-conversation transcript to the provider system instruction for broad compatibility.

`clientContent` uses Google's live `sendClientContent` previous-turn API when that API is supported by the active provider client/session.

### KeyPass

When KeyPass definitions are configured, the Google adapter exposes a `vivo_keypass` provider tool and forwards provider tool calls into Vivo's KeyPass validation pipeline.

### Recovery

The adapter receives the current recovery checkpoint and structured history. It can tell the provider which assistant/user text had already been emitted before disconnect so continuation does not intentionally repeat completed content.

## Custom adapter

Implement `ConversationAdapter` and use the callbacks supplied by `AdapterConnectContext`.

```ts
import type {
  ConversationAdapter,
  AdapterConnectContext
} from '@modellahja/vivo';

class MyAdapter implements ConversationAdapter {
  async connect(ctx: AdapterConnectContext) {
    // connect provider
    // call ctx.callbacks.onOpen()
    // forward provider text/audio/speech events
  }

  async disconnect() {
    // close provider connection
  }

  sendAudio(bytes: Uint8Array) {
    // send user audio
  }

  sendVideo(frame: Uint8Array, mimeType: string) {
    // send camera frame
  }
}
```

Read the actual exported `ConversationAdapter`, `AdapterCallbacks`, and `AdapterConnectContext` TypeScript definitions when building a provider integration; those definitions are the contract source of truth.

## Adapter responsibilities

A provider adapter should:

- map provider connection lifecycle to Vivo callbacks;
- forward input media to the provider;
- forward output audio/text/transcription to Vivo;
- preserve full text semantics across provider cumulative snapshots vs true deltas;
- support interruption through `interrupt()` when the provider can cancel a response;
- use `session.chatHistory`, `session.context`, `session.systemPrompt`, `session.keyPass`, and `session.recovery` where supported.
