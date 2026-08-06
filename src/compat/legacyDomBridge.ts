import type { VivoConversationClient } from '../VivoConversationClient.js';

export interface LegacyDomBridgeOptions {
  target?: Window;
  prefix?: string;
}

/**
 * Mirrors Vivo typed events as browser CustomEvents for non-module/legacy integrations.
 * Defaults to `vivo:*`, e.g. vivo:listening-started and vivo:speaking-ended.
 */
export function enableLegacyDomBridge(client: VivoConversationClient, options: LegacyDomBridgeOptions = {}): () => void {
  const target = options.target ?? window;
  const prefix = options.prefix ?? 'vivo';
  const offs: Array<() => void> = [];
  const bridge = <T>(name: string, subscribe: (handler: (payload: T) => void) => () => void) => {
    offs.push(subscribe((detail) => target.dispatchEvent(new CustomEvent(`${prefix}:${name}`, { detail }))));
  };

  bridge('state-changed', (h) => client.on('state.changed', h));
  bridge('listening-started', (h) => client.on('listening.started', h));
  bridge('listening-ended', (h) => client.on('listening.ended', h));
  bridge('speaking-started', (h) => client.on('speaking.started', h));
  bridge('speaking-ended', (h) => client.on('speaking.ended', h));
  bridge('user-speech-started', (h) => client.on('user.speech.started', h));
  bridge('user-speech-ended', (h) => client.on('user.speech.ended', h));
  bridge('session-started', (h) => client.on('session.started', h));
  bridge('session-ended', (h) => client.on('session.ended', h));
  bridge('error', (h) => client.on('error', h));

  return () => offs.forEach((off) => off());
}
