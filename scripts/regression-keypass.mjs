import { createVivoConversation, normalizeKeyPass } from '../dist/index.js';

const adapter = {
  async connect() {}, sendAudio() {}, sendVideo() {}, disconnect() {}
};
const vivo = createVivoConversation({ adapter, mode: 'audio' });
vivo.setKeyPass([
  { key: 'END_CONVERSATION', prompt: 'end', source: 'both', minConfidence: 0.9, once: true, data: { action: 'end' } },
  { key: 'repeatQuestion', prompt: 'repeat', source: 'user', minConfidence: 0.5 }
]);
const matches = [];
const ignored = [];
vivo.on('keypass.matched', (e) => matches.push(e));
vivo.on('keypass.ignored', (e) => ignored.push(e));

// TypeScript private methods are ordinary methods in emitted JS; call it here
// only as a regression harness for the policy engine.
vivo.handleKeyPassDetection({ key: 'END_CONVERSATION', source: 'user', text: 'خلينا ننهي', confidence: 0.95, final: true });
vivo.handleKeyPassDetection({ key: 'END_CONVERSATION', source: 'user', text: 'again', confidence: 0.99, final: true });
vivo.handleKeyPassDetection({ key: 'repeatQuestion', source: 'assistant', text: 'repeat', confidence: 0.99, final: true });
vivo.handleKeyPassDetection({ key: 'repeatQuestion', source: 'user', text: 'repeat', confidence: 0.4, final: true });

if (matches.length !== 1 || matches[0].key !== 'END_CONVERSATION') throw new Error('KeyPass exact-key regression failed');
if (matches[0].data?.action !== 'end') throw new Error('KeyPass data passthrough failed');
if (!ignored.some((e) => e.reason === 'ONCE_ALREADY_MATCHED')) throw new Error('KeyPass once policy failed');
if (!ignored.some((e) => e.reason === 'SOURCE_NOT_ALLOWED')) throw new Error('KeyPass source policy failed');
if (!ignored.some((e) => e.reason === 'BELOW_CONFIDENCE')) throw new Error('KeyPass confidence policy failed');
const normalized = normalizeKeyPass([{ key: 'myCustomKey', prompt: ' custom rule ' }]);
if (normalized[0]?.key !== 'myCustomKey') throw new Error('KeyPass must preserve developer key exactly');
console.log('KeyPass regression passed.');
