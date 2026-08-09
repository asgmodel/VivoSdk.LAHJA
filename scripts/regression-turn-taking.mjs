import { createVivoConversation, normalizeTurnTaking, createFloor } from '../dist/index.js';

function activeState(vivo, turnTaking, assistantSpeaking = true, userSpeaking = false) {
  vivo.state = {
    ...vivo.state,
    sessionId: 'ses_test',
    status: assistantSpeaking ? 'speaking' : 'listening',
    connected: true,
    turnTaking: normalizeTurnTaking(turnTaking),
    floor: createFloor(assistantSpeaking ? 'assistant' : 'user', turnTaking),
    audio: { ...vivo.state.audio, enabled: true, inputLevel: 0.4, outputLevel: assistantSpeaking ? 0.3 : 0 },
    activity: { ...vivo.state.activity, assistantSpeaking, userSpeaking }
  };
  vivo.conversationId = 'conv_test';
}

// Speaker priority: a listener may be detected but must never cut the speaker.
{
  let interrupted = 0;
  const adapter = { async connect() {}, sendAudio() {}, sendVideo() {}, interrupt() { interrupted += 1; }, disconnect() {} };
  const vivo = createVivoConversation({ mode: 'audio', adapter, turnTaking: { priority: 'speaker' } });
  activeState(vivo, { priority: 'speaker' });
  vivo.handleAssistantTextDelta('I am still speaking.');
  const blocked = [];
  vivo.on('interruption.blocked', (e) => blocked.push(e));
  vivo.vadAboveSince = Date.now() - 700;
  vivo.evaluateInterruptionCandidate(Date.now(), 0.5);
  if (blocked.length !== 1 || blocked[0].reason !== 'SPEAKER_PRIORITY') throw new Error('speaker-priority blocking failed');
  if (interrupted !== 0) throw new Error('speaker-priority unexpectedly interrupted provider');
  if (!vivo.assistantTurnId) throw new Error('speaker-priority finalized assistant turn unexpectedly');
}

// Listener priority: sufficiently long/strong human speech should interrupt.
{
  let interrupted = 0;
  const adapter = { async connect() {}, sendAudio() {}, sendVideo() {}, interrupt() { interrupted += 1; }, disconnect() {} };
  const policy = { priority: 'listener', interruption: { minSpeechMs: 200, minConfidence: 0.5, minInputLevel: 0.05, echoGuard: false, noiseGuard: true } };
  const vivo = createVivoConversation({ mode: 'audio', adapter, turnTaking: policy });
  activeState(vivo, policy);
  vivo.handleAssistantTextDelta('Partial assistant response');
  vivo.bufferInterruptionAudio(new Uint8Array(6400), 16000);
  const accepted = [];
  vivo.on('interruption.accepted', (e) => accepted.push(e));
  vivo.vadAboveSince = Date.now() - 500;
  vivo.evaluateInterruptionCandidate(Date.now(), 0.5);
  await new Promise((r) => setTimeout(r, 0));
  if (accepted.length !== 1) throw new Error('listener-priority interruption was not accepted');
  if (interrupted !== 1) throw new Error('adapter.interrupt was not called exactly once');
  if (!vivo.state.chatHistory.some((h) => h.role === 'assistant' && h.interrupted === true)) throw new Error('interrupted assistant turn was not preserved in chatHistory');
  if (!vivo.state.activity.userSpeaking) throw new Error('floor did not move to user after accepted interruption');
}

// Speaker priority is symmetric: assistant audio must wait while the human speaks.
{
  const adapter = { async connect() {}, sendAudio() {}, sendVideo() {}, disconnect() {} };
  const vivo = createVivoConversation({ mode: 'audio', adapter, turnTaking: { priority: 'speaker' } });
  activeState(vivo, { priority: 'speaker' }, false, true);
  vivo.handleAssistantAudio(new Uint8Array(3200), 24000, { format: 'pcm16' });
  if (vivo.deferredAssistantAudio.length !== 1) throw new Error('assistant audio was not deferred while user owned speaker-priority floor');
  if (vivo.state.activity.assistantSpeaking) throw new Error('assistant incorrectly took floor from human speaker');
}

console.log('turn-taking regression tests: OK');
