import { createVivoConversation } from '@modellahja/vivo';
import { adapter } from './your-adapter.js';

const vivo = createVivoConversation({
  mode: 'video',
  adapter,
  keyPass: [
    {
      key: 'END_CONVERSATION',
      prompt: 'Match only when either participant clearly intends to finish the current conversation or interview.',
      source: 'both',
      finalOnly: true,
      minConfidence: 0.9,
      once: true,
      data: { action: 'ask-app-to-end' }
    },
    {
      key: 'REPEAT_QUESTION',
      prompt: 'Match when the user asks Vivo to repeat the current interview question.',
      source: 'user'
    }
  ]
});

vivo.on('keypass.matched', async ({ key, source, text, confidence, data }) => {
  console.log({ key, source, text, confidence, data });

  // KeyPass reports intent; your application decides the side effect.
  if (key === 'END_CONVERSATION') {
    await vivo.session.end('keypass:END_CONVERSATION');
  }
});
