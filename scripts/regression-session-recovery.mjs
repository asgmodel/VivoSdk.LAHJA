import { SessionRecoveryStore } from '../dist/index.js';

class MemoryStorage {
  map = new Map();
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
  key(i) { return [...this.map.keys()][i] ?? null; }
  get length() { return this.map.size; }
}

const localStorage = new MemoryStorage();
const sessionStorage = new MemoryStorage();
const cookies = new Map();
globalThis.window = { localStorage, sessionStorage, location: { protocol: 'https:' } };
globalThis.document = {};
Object.defineProperty(globalThis.document, 'cookie', {
  get() { return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; '); },
  set(value) {
    const [pair, ...attrs] = String(value).split(';').map((x) => x.trim());
    const eq = pair.indexOf('=');
    const key = pair.slice(0, eq);
    const val = pair.slice(eq + 1);
    const maxAge = attrs.find((x) => /^Max-Age=/i.test(x));
    if (maxAge && Number(maxAge.split('=')[1]) === 0) cookies.delete(key);
    else cookies.set(key, val);
  }
});

const store = new SessionRecoveryStore({ cookieName: 'vivo_test', storageKey: 'vivo:test', storage: 'localStorage' });
const now = Date.now();
const checkpoint = {
  version: 1,
  savedAt: now,
  sessionId: 'ses_1',
  conversationId: 'conv_1',
  sequence: 77,
  startedAt: now - 3456,
  status: 'speaking',
  context: { language: 'ar-SA' },
  chatHistory: [{ id: 'm1', role: 'user', content: 'SECRET_HISTORY_TEXT', timestamp: now - 3000 }],
  keyPass: [],
  turnTaking: { priority: 'listener' },
  floor: { owner: 'assistant', priority: 'listener', interruptible: true, since: now - 456 },
  partial: { userTurnId: null, userTranscript: '', assistantTurnId: 't2', responseId: 'r2', assistantText: 'partial', assistantInterrupted: false }
};
if (!store.save(checkpoint)) throw new Error('recovery checkpoint failed to save');
if (document.cookie.includes('SECRET_HISTORY_TEXT')) throw new Error('full chat history leaked into cookie');
const restored = store.load();
if (restored?.sessionId !== 'ses_1' || restored?.sequence !== 77 || restored?.chatHistory?.[0]?.content !== 'SECRET_HISTORY_TEXT') throw new Error('recovery checkpoint failed to restore');
store.clear();
if (store.load() !== null) throw new Error('recovery checkpoint failed to clear');
console.log('session recovery regression tests: OK');
