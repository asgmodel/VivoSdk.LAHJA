import type { ConversationFloor, InterruptionConfig, TurnTakingConfig, TurnTakingPriority } from './types.js';
export interface NormalizedTurnTakingConfig extends TurnTakingConfig {
    priority: TurnTakingPriority;
    interruption: Required<InterruptionConfig>;
}
export declare function normalizeTurnTaking(input: TurnTakingConfig | undefined): NormalizedTurnTakingConfig;
export declare function createFloor(owner: ConversationFloor['owner'], config: TurnTakingConfig, at?: number | null): ConversationFloor;
//# sourceMappingURL=turnTaking.d.ts.map