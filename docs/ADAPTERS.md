# Provider Adapters

`@modellahja/vivo` keeps provider transport outside the core client. An adapter is responsible for opening a realtime session, sending microphone/video data, forwarding provider output into typed Vivo callbacks, interruption, and disconnect.

Required callbacks:

- `onOpen()`
- `onAudio(bytes, sampleRate, meta?)`
- `onClose(reason?)`
- `onError(error)`

Optional streaming callbacks:

- `onTextDelta(delta)`
- `onTextFinal(text)`
- `onUserTranscriptDelta(delta)`
- `onUserTranscriptFinal(text)`
- `onResponseComplete()`

The SDK converts these callbacks into the public event model (`assistant.text.delta`, `assistant.audio.chunk`, `user.transcript.final`, `response.completed`, etc.).

Adapters should not expose secrets through Vivo events. Provider authentication belongs to the application/provider client.
