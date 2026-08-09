# Quick Start

## Install

```bash
npm install @modellahja/vivo@1.6.0
```

## Create

```ts
import {
  createVivoConversation,
  GoogleGenAIAdapter
} from '@modellahja/vivo';

const vivo = createVivoConversation({
  mode: 'audio',
  adapter: new GoogleGenAIAdapter({ client: googleClient }),
  context: {
    language: 'ar-SA',
    dialect: 'najdi'
  }
});
```

## Listen to final text

```ts
vivo.on('user.transcript.final', ({ text }) => {
  console.log('User:', text);
});

vivo.on('assistant.text.final', ({ text }) => {
  console.log('Vivo:', text);
});
```

## Start

```ts
await vivo.session.start();
```

## End

```ts
await vivo.session.end('completed');
```

## Restore after page/network interruption

```ts
if (vivo.session.hasRecovery()) {
  await vivo.session.restore();
} else {
  await vivo.session.start();
}
```

See [General Usage Guide](./GENERAL_GUIDE.md) for the complete setup.
