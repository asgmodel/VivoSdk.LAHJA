# VivoComponent & `showVivo()`

Vivo can run headlessly or render a built-in framework-free browser UI.

## `showVivo()`

```html
<div id="vivo"></div>
```

```ts
const component = await vivo.showVivo({
  container: '#vivo',
  title: 'Vivo',
  subtitle: 'Realtime Voice & Video',
  variant: 'conversation',
  showTimer: true,
  showLevels: true,
  showTranscript: true,
  autoAttachStream: true
});
```

## Direct component API

```ts
import { VivoComponent } from '@modellahja/vivo';

const component = new VivoComponent({
  client: vivo,
  container: '#vivo'
});
```

## Options

```ts
interface VivoComponentOptions {
  client: VivoConversationClient;
  container: HTMLElement | string;
  title?: string;
  subtitle?: string;
  showTimer?: boolean;
  showLevels?: boolean;
  showTranscript?: boolean;
  showScreenShare?: boolean;
  autoAttachStream?: boolean;
  startLabel?: string;
  endLabel?: string;
  variant?: 'conversation' | 'interview';
  showInterviewSetup?: boolean;
  interview?: VivoComponentInterviewDefaults;
  context?: ConversationContext;
  onBeforeStart?: (context: ConversationContext) => void | Promise<void>;
}
```

Set `showScreenShare: true` to add the share and stop controls and show an indicator for the duration of screen sharing. See [Media & Devices](./MEDIA_AND_DEVICES.md#screen-sharing) for capture options and events.

## UI vs client lifecycle

Destroy only the component:

```ts
component.destroy();
```

Destroy the entire conversation client:

```ts
await vivo.destroy();
```

The component is a presentation layer. Your application may ignore it and consume events/headless APIs directly.
