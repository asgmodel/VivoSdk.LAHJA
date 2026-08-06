import { GoogleGenAI } from '@google/genai';
import { createVivoConversation, GoogleGenAIAdapter } from '@lahja/vivo';

const ai = new GoogleGenAI({ apiKey: 'YOUR_API_KEY' });
const adapter = new GoogleGenAIAdapter({
  client: ai as any,
  voice: 'Aoede',
  systemInstruction: 'You are a concise real-time voice and vision assistant.'
});

const vivo = createVivoConversation({ mode: 'video', adapter });

vivo.on('session.started', ({ sessionId }) => console.log('Started:', sessionId));
vivo.on('assistant.speech.started', () => console.log('Assistant speaking'));
vivo.on('error', (error) => console.error(error.code, error.message));

await vivo.session.start();
const video = document.querySelector('video#local-preview') as HTMLVideoElement;
video.srcObject = vivo.getStream();
