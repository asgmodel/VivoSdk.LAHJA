import {
  createVivoConversation,
  GoogleGenAIAdapter
} from '@modellahja/vivo';
import { GoogleGenAI } from '@google/genai';

const provider = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY });
const adapter = new GoogleGenAIAdapter({ client: provider });

const vivo = createVivoConversation({
  mode: 'video',
  adapter,
  context: {
    language: 'ar-SA',
    dialect: 'najdi',
    speaker: {
      role: 'interviewer',
      style: 'professional, concise, attentive',
      voice: 'Aoede'
    }
  }
});

vivo.on('listening.started', () => console.log('Vivo is listening'));
vivo.on('user.speech.started', () => console.log('Candidate started speaking'));
vivo.on('speaking.started', () => console.log('Vivo started speaking'));

await vivo.showVivo({
  container: '#vivo',
  variant: 'interview',
  title: 'Vivo Interview',
  interview: {
    title: 'Senior Software Engineer Interview',
    position: 'Senior Software Engineer',
    durationMinutes: 30,
    prompt: 'Conduct a structured interview. Ask one question at a time and use evidence-based follow-ups.',
    language: 'ar-SA',
    dialect: 'najdi',
    keywords: ['.NET', 'architecture', 'leadership', 'problem solving'],
    speaker: { role: 'interviewer', style: 'professional and concise', voice: 'Aoede' },
    objectives: ['Assess technical depth', 'Assess communication', 'Assess system design thinking'],
    evaluationCriteria: ['clarity', 'technical depth', 'reasoning']
  }
});
