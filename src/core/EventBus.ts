import type { ConversationEventMap, EventName } from '../types.js';

type Handler<K extends EventName> = (payload: ConversationEventMap[K]) => void;
export type AnyEventHandler = <K extends EventName>(event: K, payload: ConversationEventMap[K]) => void;

export class EventBus {
  private readonly listeners = new Map<EventName, Set<(payload: any) => void>>();
  private readonly anyListeners = new Set<AnyEventHandler>();

  on<K extends EventName>(event: K, handler: Handler<K>): () => void {
    const bucket = this.listeners.get(event) ?? new Set();
    bucket.add(handler as (payload: any) => void);
    this.listeners.set(event, bucket);
    return () => this.off(event, handler);
  }

  once<K extends EventName>(event: K, handler: Handler<K>): () => void {
    const off = this.on(event, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  onAny(handler: AnyEventHandler): () => void {
    this.anyListeners.add(handler);
    return () => this.anyListeners.delete(handler);
  }

  off<K extends EventName>(event: K, handler: Handler<K>): void {
    this.listeners.get(event)?.delete(handler as (payload: any) => void);
  }

  emit<K extends EventName>(event: K, payload: ConversationEventMap[K]): void {
    this.listeners.get(event)?.forEach((handler) => handler(payload));
    this.anyListeners.forEach((handler) => handler(event, payload));
  }

  clear(): void {
    this.listeners.clear();
    this.anyListeners.clear();
  }
}
