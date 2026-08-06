import type { ConversationEventMap, EventName } from '../types.js';
type Handler<K extends EventName> = (payload: ConversationEventMap[K]) => void;
export type AnyEventHandler = <K extends EventName>(event: K, payload: ConversationEventMap[K]) => void;
export declare class EventBus {
    private readonly listeners;
    private readonly anyListeners;
    on<K extends EventName>(event: K, handler: Handler<K>): () => void;
    once<K extends EventName>(event: K, handler: Handler<K>): () => void;
    onAny(handler: AnyEventHandler): () => void;
    off<K extends EventName>(event: K, handler: Handler<K>): void;
    emit<K extends EventName>(event: K, payload: ConversationEventMap[K]): void;
    clear(): void;
}
export {};
//# sourceMappingURL=EventBus.d.ts.map