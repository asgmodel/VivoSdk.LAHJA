import type { SessionPersistenceConfig, SessionRecoveryCheckpoint } from './types.js';
export interface NormalizedSessionPersistenceConfig extends SessionPersistenceConfig {
    enabled: boolean;
    cookieName: string;
    storageKey: string;
    storage: 'localStorage' | 'sessionStorage';
    maxAgeSeconds: number;
    retainOnDisconnect: boolean;
    persistPartialTurns: boolean;
}
export declare function normalizeSessionPersistence(input?: SessionPersistenceConfig): NormalizedSessionPersistenceConfig;
export declare class SessionRecoveryStore {
    readonly config: NormalizedSessionPersistenceConfig;
    constructor(input?: SessionPersistenceConfig);
    isAvailable(): boolean;
    save(checkpoint: SessionRecoveryCheckpoint): boolean;
    load(): SessionRecoveryCheckpoint | null;
    clear(): void;
}
//# sourceMappingURL=sessionPersistence.d.ts.map