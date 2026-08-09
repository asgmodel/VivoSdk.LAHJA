const clean = (value) => value?.trim() || undefined;
export function normalizeKeyPass(input) {
    if (!input?.length)
        return [];
    const seen = new Set();
    const out = [];
    for (const raw of input) {
        const key = clean(raw.key);
        const prompt = clean(raw.prompt);
        if (!key || !prompt || seen.has(key))
            continue;
        seen.add(key);
        out.push({
            ...raw,
            key,
            prompt,
            source: raw.source ?? 'both',
            finalOnly: raw.finalOnly ?? true,
            minConfidence: Math.min(1, Math.max(0, raw.minConfidence ?? 0.8)),
            cooldownMs: Math.max(0, raw.cooldownMs ?? 1500),
            once: raw.once ?? false,
            data: raw.data === undefined ? undefined : structuredClone(raw.data)
        });
    }
    return out;
}
export function buildKeyPassInstruction(input) {
    const definitions = normalizeKeyPass(input);
    if (!definitions.length)
        return '';
    const rules = definitions.map((item) => `- ${item.key}: ${item.prompt}`).join('\n');
    return [
        'Vivo KeyPass semantic interaction detection is enabled.',
        'A KeyPass is an application event, not a spoken command and not ordinary conversation content.',
        'When one of the configured semantic conditions is clearly satisfied, signal that exact key through the provider KeyPass/tool channel.',
        'Do not invent keys. Do not mention internal KeyPass keys to the participant unless the normal conversation explicitly requires it.',
        'Configured KeyPass rules:',
        rules
    ].join('\n');
}
//# sourceMappingURL=keypass.js.map