import { GoogleGenAIAdapter } from '../dist/index.js';

let providerOptions;
let providerCallbacks;
let toolResponse;
const fakeSession = {
  async sendRealtimeInput() {},
  async sendToolResponse(value) { toolResponse = value; },
  async close() {}
};
const client = {
  live: {
    async connect(options) {
      providerOptions = options;
      providerCallbacks = options.callbacks;
      options.callbacks.onopen();
      return fakeSession;
    }
  }
};
const adapter = new GoogleGenAIAdapter({ client });
const detections = [];
await adapter.connect({
  session: {
    id: 'ses_test', mode: 'audio', context: {}, systemPrompt: 'Be helpful.', chatHistory: [],
    keyPass: [{ key: 'myEndKey', prompt: 'Match a clear request to end.', source: 'both', finalOnly: true, minConfidence: .8, cooldownMs: 1500, once: false }]
  },
  callbacks: {
    onOpen() {}, onAudio() {}, onClose() {}, onError(error) { throw error; },
    onKeyPass(value) { detections.push(value); }
  }
});
if (!providerOptions.config.tools?.length) throw new Error('Google KeyPass tool declaration missing');
providerCallbacks.onmessage({ toolCall: { functionCalls: [{ id: 'call_1', name: 'vivo_keypass', args: { key: 'myEndKey', source: 'user', text: 'finish here', confidence: .96 } }] } });
await new Promise((r) => setTimeout(r, 0));
if (detections[0]?.key !== 'myEndKey') throw new Error('Google KeyPass exact key was not forwarded');
if (toolResponse?.functionResponses?.[0]?.name !== 'vivo_keypass') throw new Error('Google KeyPass tool response was not acknowledged');
console.log('Google KeyPass regression passed.');
