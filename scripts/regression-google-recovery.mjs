import { GoogleGenAIAdapter } from '../dist/index.js';

const clientContent = [];
const fakeSession = {
  async sendRealtimeInput() {},
  async sendClientContent(value) { clientContent.push(value); },
  async close() {}
};
const fakeClient = {
  live: {
    async connect({ callbacks }) {
      callbacks.onopen();
      return fakeSession;
    }
  }
};
const adapter = new GoogleGenAIAdapter({ client: fakeClient });
await adapter.connect({
  session: {
    id: 'ses_1', mode: 'audio', context: {}, systemPrompt: 'Be concise.',
    chatHistory: [{ id: 'm1', role: 'assistant', content: 'Already emitted partial answer', turnId: 'ta1', timestamp: 10, interrupted: true }],
    recovery: {
      version: 1, savedAt: 11, sessionId: 'ses_1', conversationId: 'conv_1', sequence: 9, startedAt: 1, status: 'reconnecting',
      context: {}, chatHistory: [], keyPass: [], turnTaking: { priority: 'balanced' },
      floor: { owner: 'none', priority: 'balanced', interruptible: false, since: null },
      partial: { userTurnId: null, userTranscript: '', assistantTurnId: 'ta1', responseId: 'r1', assistantText: 'Already emitted partial answer', assistantInterrupted: false }
    }
  },
  callbacks: { onOpen() {}, onAudio() {}, onClose() {}, onError(error) { throw error; } }
});
if (!clientContent.some((x) => x.turns?.[0]?.parts?.[0]?.text?.includes('VIVO_INTERNAL_RECOVERY'))) {
  throw new Error('Google adapter did not actively continue an interrupted assistant response');
}
console.log('Google recovery regression test: OK');
