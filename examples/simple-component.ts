import { createVivoConversation, VivoComponent } from '@modellahja/vivo';

const vivo = createVivoConversation({ mode: 'video', adapter });

const component = new VivoComponent({
  client: vivo,
  container: '#vivo',
  title: 'Vivo',
  variant: 'conversation',
  context: {
    prompt: 'Be concise and helpful.',
    language: 'ar-SA',
    dialect: 'najdi',
    keywords: ['customer support'],
    speaker: { role: 'assistant', style: 'warm and professional' }
  }
});

// Later:
// component.destroy();
