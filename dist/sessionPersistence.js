export function normalizeSessionPersistence(input) {
    return {
        enabled: input?.enabled ?? true,
        cookieName: input?.cookieName ?? 'vivo_session_recovery',
        storageKey: input?.storageKey ?? 'modellahja:vivo:session-recovery',
        storage: input?.storage ?? 'localStorage',
        maxAgeSeconds: input?.maxAgeSeconds ?? 24 * 60 * 60,
        retainOnDisconnect: input?.retainOnDisconnect ?? true,
        persistPartialTurns: input?.persistPartialTurns ?? true
    };
}
function browserAvailable() {
    return typeof window !== 'undefined' && typeof document !== 'undefined';
}
function storageFor(config) {
    if (!browserAvailable())
        return null;
    try {
        return config.storage === 'sessionStorage' ? window.sessionStorage : window.localStorage;
    }
    catch {
        return null;
    }
}
function getCookie(name) {
    if (!browserAvailable())
        return null;
    const prefix = `${encodeURIComponent(name)}=`;
    for (const part of document.cookie.split(';')) {
        const value = part.trim();
        if (value.startsWith(prefix))
            return decodeURIComponent(value.slice(prefix.length));
    }
    return null;
}
function setCookie(name, value, maxAgeSeconds) {
    if (!browserAvailable())
        return;
    const secure = window.location?.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Path=/; Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}; SameSite=Lax${secure}`;
}
function deleteCookie(name) {
    if (!browserAvailable())
        return;
    const secure = window.location?.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${encodeURIComponent(name)}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}
export class SessionRecoveryStore {
    config;
    constructor(input) {
        this.config = normalizeSessionPersistence(input);
    }
    isAvailable() {
        return this.config.enabled && browserAvailable() && storageFor(this.config) !== null;
    }
    save(checkpoint) {
        if (!this.isAvailable())
            return false;
        const storage = storageFor(this.config);
        if (!storage)
            return false;
        try {
            storage.setItem(this.config.storageKey, JSON.stringify(checkpoint));
            const pointer = {
                v: 1,
                sessionId: checkpoint.sessionId,
                conversationId: checkpoint.conversationId,
                sequence: checkpoint.sequence,
                savedAt: checkpoint.savedAt
            };
            // Cookie deliberately stays compact. Full history/partial state belongs in Web Storage.
            setCookie(this.config.cookieName, JSON.stringify(pointer), this.config.maxAgeSeconds);
            return true;
        }
        catch {
            return false;
        }
    }
    load() {
        if (!this.isAvailable())
            return null;
        const storage = storageFor(this.config);
        if (!storage)
            return null;
        try {
            const pointerRaw = getCookie(this.config.cookieName);
            const raw = storage.getItem(this.config.storageKey);
            if (!pointerRaw || !raw)
                return null;
            const pointer = JSON.parse(pointerRaw);
            const checkpoint = JSON.parse(raw);
            if (pointer?.v !== 1 || checkpoint?.version !== 1)
                return null;
            if (pointer.sessionId !== checkpoint.sessionId || pointer.conversationId !== checkpoint.conversationId)
                return null;
            if (pointer.sequence !== checkpoint.sequence || pointer.savedAt !== checkpoint.savedAt)
                return null;
            if (Date.now() - checkpoint.savedAt > this.config.maxAgeSeconds * 1000) {
                this.clear();
                return null;
            }
            return checkpoint;
        }
        catch {
            return null;
        }
    }
    clear() {
        const storage = storageFor(this.config);
        try {
            storage?.removeItem(this.config.storageKey);
        }
        catch { /* noop */ }
        deleteCookie(this.config.cookieName);
    }
}
//# sourceMappingURL=sessionPersistence.js.map