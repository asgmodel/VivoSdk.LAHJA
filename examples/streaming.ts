import { createVivoConversation } from '@modellahja/vivo';
import type { ConversationAdapter } from '@modellahja/vivo';

declare const adapter: ConversationAdapter;

const vivo = createVivoConversation({
  mode: 'video',
  adapter,
  streaming: {
    emitUserAudioChunks: true,
    collectFinalAudio: true,
    maxBufferedAudioBytes: 16 * 1024 * 1024
  }
});

vivo.on('user.transcript.delta', ({ text }) => console.log('user/live:', text));
vivo.on('user.transcript.final', ({ text }) => console.log('user/final:', text));

vivo.on('assistant.text.delta', ({ text }) => console.log('vivo/live:', text));
vivo.on('assistant.text.final', ({ text }) => console.log('vivo/final:', text));

vivo.on('assistant.audio.chunk', ({ audio }) => console.log('audio chunk:', audio.byteLength));
vivo.on('assistant.audio.final', ({ audio }) => console.log('audio final:', audio.byteLength));

vivo.on('response.completed', (response) => {
  console.log('complete response', response.text, response.audio, response.interrupted);
});

await vivo.session.start({
  context: {
    language: 'ar-SA',
    dialect: 'najdi',
    keywords: ['architecture', 'communication'],
    speaker: { role: 'interviewer', style: 'professional' }
  }
});
