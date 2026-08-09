import {
  createVivoConversation,
  GoogleGenAIAdapter
} from '@modellahja/vivo';

const previousConversation = [
  { id: 'm1', role: 'assistant' as const, content: 'حدثني عن خبرتك في .NET', turnId: 'turn_1', timestamp: Date.now() - 30000 },
  { id: 'm2', role: 'user' as const, content: 'لدي خبرة في ASP.NET Core وREST APIs.', turnId: 'turn_2', timestamp: Date.now() - 20000 }
];

const vivo = createVivoConversation({
  mode: 'video',
  adapter: new GoogleGenAIAdapter({ client: googleClient, historyMode: 'prompt' })
});

vivo.on('history.item.added', ({ chatHistory }) => {
  // Persist this array in your backend/database.
  console.log(chatHistory);
});

await vivo.session.start({
  chatHistory: previousConversation,
  resumeFrom: { turnId: 'turn_2' },
  context: {
    prompt: 'Continue the interview from the restored conversation without repeating completed questions.',
    language: 'ar-SA',
    dialect: 'najdi'
  }
});
