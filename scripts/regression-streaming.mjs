import { VivoConversationClient } from '../dist/VivoConversationClient.js';
import { GoogleGenAIAdapter } from '../dist/adapters/GoogleGenAIAdapter.js';

const noopAdapter = {
  async connect() {},
  sendAudio() {},
  sendVideo() {},
  disconnect() {}
};

// Client regression: final callback contains only the last streamed chunk.
{
  const client = new VivoConversationClient({ mode: 'audio', adapter: noopAdapter });
  let finalText = null;
  client.on('assistant.text.final', ({ text }) => { finalText = text; });

  client.handleAssistantTextDelta('مرحباً');
  client.handleAssistantTextDelta(' بك');
  client.handleAssistantTextDelta(' كيف حالك؟');
  client.handleAssistantTextFinal(' كيف حالك؟');

  if (finalText !== 'مرحباً بك كيف حالك؟') {
    throw new Error(`assistant.text.final regression failed: ${JSON.stringify(finalText)}`);
  }
}

// Adapter regression: provider emits true chunks rather than cumulative snapshots.
{
  let providerCallbacks;
  const fakeClient = {
    live: {
      async connect({ callbacks }) {
        providerCallbacks = callbacks;
        callbacks.onopen();
        return { sendRealtimeInput() {}, close() {} };
      }
    }
  };

  const adapter = new GoogleGenAIAdapter({ client: fakeClient });
  const deltas = [];
  const finals = [];
  await adapter.connect({
    session: { id: 's1', mode: 'audio', context: {}, systemPrompt: '' },
    callbacks: {
      onOpen() {}, onAudio() {}, onClose() {}, onError(error) { throw error; },
      onTextDelta(delta) { deltas.push(delta); },
      onTextFinal(text) { finals.push(text); }
    }
  });

  providerCallbacks.onmessage({ serverContent: { outputTranscription: { text: 'مرحباً' } } });
  providerCallbacks.onmessage({ serverContent: { outputTranscription: { text: ' بك' } } });
  providerCallbacks.onmessage({ serverContent: { outputTranscription: { text: ' كيف حالك؟', finished: true }, turnComplete: true } });

  const expected = 'مرحباً بك كيف حالك؟';
  if (finals.at(-1) !== expected) {
    throw new Error(`Google adapter final regression failed: ${JSON.stringify(finals)}`);
  }
  if (deltas.join('') !== expected) {
    throw new Error(`Google adapter delta regression failed: ${JSON.stringify(deltas)}`);
  }
}

console.log('streaming text regression tests: OK');
