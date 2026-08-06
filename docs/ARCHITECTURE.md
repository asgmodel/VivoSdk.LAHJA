# Architecture

```text
Application / VivoComponent
          |
          v
VivoConversationClient
  |       |       |
  |       |       +-- EventBus / Async stream
  |       +---------- Turn + response aggregation
  +------------------ State machine
          |
          +-- MediaManager (camera/microphone)
          +-- AudioEngine (PCM input/playback/levels)
          +-- VideoFrameProducer
          +-- VAD / barge-in
          |
          v
ConversationAdapter
          |
          v
Realtime AI Provider
```

The core is headless. `VivoComponent` is an optional UI layer and uses the same public client APIs/events available to application code.

Streaming data is emitted immediately while bounded turn buffers optionally accumulate final audio artifacts. Conversation context is structured per session and converted to a provider-ready system prompt at connection time.
