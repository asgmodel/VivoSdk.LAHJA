export class EventBus {
    listeners = new Map();
    anyListeners = new Set();
    on(event, handler) {
        const bucket = this.listeners.get(event) ?? new Set();
        bucket.add(handler);
        this.listeners.set(event, bucket);
        return () => this.off(event, handler);
    }
    once(event, handler) {
        const off = this.on(event, (payload) => {
            off();
            handler(payload);
        });
        return off;
    }
    onAny(handler) {
        this.anyListeners.add(handler);
        return () => this.anyListeners.delete(handler);
    }
    off(event, handler) {
        this.listeners.get(event)?.delete(handler);
    }
    emit(event, payload) {
        this.listeners.get(event)?.forEach((handler) => handler(payload));
        this.anyListeners.forEach((handler) => handler(event, payload));
    }
    clear() {
        this.listeners.clear();
        this.anyListeners.clear();
    }
}
//# sourceMappingURL=EventBus.js.map