# Streaming Event Model

Vivo uses four layers of realtime output:

1. Activity lifecycle (`listening`, `thinking`, `speaking`).
2. Fine-grained media/text streaming (`*.chunk`, `*.delta`).
3. Final turn artifacts (`*.final`).
4. Turn/response aggregation (`turn.completed`, `response.completed`).

Every streaming payload contains `sessionId`, `conversationId`, `turnId`, `sequence`, and `at`. Assistant response payloads also include `responseId`.

Use `*.delta`/`*.chunk` for UI and realtime playback. Use `*.final` and `*.completed` for persistence, evaluation and reporting.

The SDK keeps final PCM turn audio in memory only when `streaming.collectFinalAudio` is enabled. `maxBufferedAudioBytes` provides a hard per-turn ceiling and the emitted final payload reports `truncated: true` if that ceiling is exceeded.
