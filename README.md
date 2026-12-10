# @modellahja/vivo

Professional browser-first SDK for realtime **AI voice and video conversations**.

**Current package version:** `1.6.0`

Vivo combines realtime media, streaming transcripts/audio, resumable conversation history, semantic interaction routing, turn-taking control, session recovery, a provider adapter layer, and a built-in conversation/interview UI.

## Install

```bash
npm install @modellahja/vivo@1.6.0
```

## Documentation

Start here:

- **[Documentation Home](./docs/README.md)** — complete documentation map.
- **[General Usage Guide](./docs/GENERAL_GUIDE.md)** — full end-to-end usage in one file.
- **[Quick Start](./docs/QUICK_START.md)** — shortest working path.
- **[Configuration Reference](./docs/CONFIGURATION.md)** — every top-level SDK option.
- **[Arabic Guide / الدليل العربي](./docs/ARABIC_GUIDE.md)** — شرح عربي مختصر لأهم الاستخدامات.

Core conversation features:

- [Conversation Lifecycle](./docs/CONVERSATION_LIFECYCLE.md)
- [Streaming Text & Audio](./docs/STREAMING.md)
- [Chat History & Resume](./docs/CHAT_HISTORY.md)
- [KeyPass Semantic Events](./docs/KEYPASS.md)
- [Turn-Taking & Interruption Priority](./docs/TURN_TAKING.md)
- [Session Recovery & Reconnect](./docs/SESSION_RECOVERY.md)
- [Events Reference](./docs/EVENTS.md)

UI and application integration:

- [VivoComponent & showVivo](./docs/UI_COMPONENT.md)
- [Interview Mode](./docs/INTERVIEW_MODE.md)
- [Media & Devices](./docs/MEDIA_AND_DEVICES.md)
- [Screen Sharing & Visual Questions](./docs/SCREEN_SHARING.md)
- [Browser Custom Events](./docs/BROWSER_EVENTS.md)
- [Provider Adapters](./docs/ADAPTERS.md)

Engineering references:

- [Public API Reference](./docs/API_REFERENCE.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Errors & Troubleshooting](./docs/TROUBLESHOOTING.md)
- [Security & Persistence](./docs/SECURITY.md)
- [Production Best Practices](./docs/BEST_PRACTICES.md)
- [Examples Index](./examples/README.md)
- [Full End-to-End Example](./examples/full-usage.ts)

## Minimal example

```ts
import {
  createVivoConversation,
  GoogleGenAIAdapter
} from '@modellahja/vivo';

const vivo = createVivoConversation({
  mode: 'video',
  adapter: new GoogleGenAIAdapter({ client: googleClient }),

  context: {
    language: 'ar-SA',
    dialect: 'najdi',
    speaker: {
      role: 'assistant',
      voice: 'Aoede'
    }
  },

  turnTaking: {
    priority: 'balanced'
  },

  sessionPersistence: {
    enabled: true,
    storage: 'localStorage'
  }
});

vivo.on('assistant.text.final', ({ text }) => {
  console.log('Assistant:', text);
});

vivo.on('history.changed', ({ chatHistory }) => {
  console.log('History:', chatHistory);
});

if (vivo.session.hasRecovery()) {
  await vivo.session.restore();
} else {
  await vivo.session.start();
}
```

## Built-in UI

```html
<div id="vivo"></div>
```

```ts
await vivo.showVivo({
  container: '#vivo',
  variant: 'conversation',
  title: 'Vivo',
  showTranscript: true,
  showLevels: true,
  showTimer: true
});
```

For interviews:

```ts
await vivo.showVivo({
  container: '#vivo',
  variant: 'interview',
  interview: {
    position: 'Senior Backend Engineer',
    language: 'ar-SA',
    dialect: 'najdi',
    durationMinutes: 30,
    keywords: ['.NET', 'APIs', 'architecture']
  }
});
```

## Core concepts

| Concept | Purpose |
|---|---|
| `context` | Prompt, language, dialect, keywords, speaker, interview metadata |
| `chatHistory` | Ordered conversation interactions used for resume/continuation |
| `keyPass` | Semantic `{ key, prompt }` rules that emit application events |
| `turnTaking` | Controls who owns the speaking floor and interruption behavior |
| `sessionPersistence` | Saves a recovery pointer in a cookie and the full checkpoint in Web Storage |
| `reconnect` | Reconnects transient provider/network failures without ending the logical conversation |
| `streaming` | Emits partial/final text and audio events |
| `adapter` | Connects Vivo to a realtime AI provider |

## Important recovery design

Vivo does **not** store the full conversation in a cookie. Cookies are intentionally small. The SDK stores only a compact recovery pointer in the cookie and stores the full recovery checkpoint in `localStorage` or `sessionStorage`.

The checkpoint includes session/conversation identifiers, `chatHistory`, current partial text, KeyPass configuration, turn-taking state, floor ownership, and stream sequence. Raw long-form audio is not persisted in cookies or Web Storage.

See [Session Recovery](./docs/SESSION_RECOVERY.md).

## Package layout

```text
@modellahja/vivo
├─ src/                 SDK source
├─ dist/                compiled package
├─ docs/                feature documentation
├─ examples/            usage examples
├─ scripts/             verification/regression scripts
├─ README.md            main entry point
└─ package.json
```

## Development verification

```bash
npm install
npm run typecheck
npm run build
npm run test:regression
npm run verify:publish
npm pack
```

## License

MIT
