import type { ConversationFloor, InterruptionConfig, TurnTakingConfig, TurnTakingPriority } from './types.js';

export interface NormalizedTurnTakingConfig extends TurnTakingConfig {
  priority: TurnTakingPriority;
  interruption: Required<InterruptionConfig>;
}

export function normalizeTurnTaking(input: TurnTakingConfig | undefined): NormalizedTurnTakingConfig {
  const priority = input?.priority ?? 'balanced';
  const listener = priority === 'listener';
  const speaker = priority === 'speaker';
  return {
    priority,
    interruption: {
      enabled: input?.interruption?.enabled ?? !speaker,
      minSpeechMs: input?.interruption?.minSpeechMs ?? (listener ? 260 : 420),
      minConfidence: input?.interruption?.minConfidence ?? (listener ? 0.62 : 0.78),
      minInputLevel: input?.interruption?.minInputLevel ?? 0.09,
      echoGuard: input?.interruption?.echoGuard ?? true,
      noiseGuard: input?.interruption?.noiseGuard ?? true,
      preRollMs: input?.interruption?.preRollMs ?? 240,
      fadeOutMs: input?.interruption?.fadeOutMs ?? 80
    }
  };
}

export function createFloor(
  owner: ConversationFloor['owner'],
  config: TurnTakingConfig,
  at: number | null = Date.now()
): ConversationFloor {
  const normalized = normalizeTurnTaking(config);
  return {
    owner,
    priority: normalized.priority,
    interruptible: owner === 'assistant' && normalized.priority !== 'speaker' && normalized.interruption.enabled,
    since: owner === 'none' ? null : at
  };
}
