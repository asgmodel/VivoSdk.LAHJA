# Architecture

Vivo is designed as a provider-agnostic realtime conversation core.

```text
Application
   │
   ├─ context / chatHistory / keyPass
   ├─ UI actions
   └─ event consumers
   │
   ▼
VivoConversationClient
   │
   ├─ EventBus
   ├─ Turn/response state
   ├─ Turn-taking / floor arbitration
   ├─ Recovery checkpoint
   ├─ MediaManager
   ├─ AudioEngine
   └─ VideoFrameProducer
   │
   ▼
ConversationAdapter
   │
   ▼
Realtime AI provider
```

## Core design principles

### Provider independence

Provider-specific protocols belong in adapters, not application components.

### Final text consistency

Streaming chunks are accumulated so `*.text.final` represents the complete text for the turn even when providers mix cumulative snapshots and true deltas.

### Logical session continuity

Network transport failure is not treated as an immediate business-level conversation completion.

### Bounded memory

Audio collection and reconnect input queues have configurable safety limits.

### Application-owned business actions

KeyPass detects semantic intent but does not automatically perform business actions. The host application decides what to do with a matched key.

### Explicit floor ownership

Turn-taking uses an explicit `ConversationFloor` instead of relying only on loose booleans.

## Persistence model

Browser recovery is a continuity layer:

```text
small cookie pointer + Web Storage checkpoint
```

Durable product records should still be persisted by the application/backend.
