const clean = (value) => value?.trim() || undefined;
const bullets = (values) => (values ?? []).map((v) => v.trim()).filter(Boolean);
export function normalizeSpeaker(speaker) {
    if (!speaker)
        return undefined;
    return {
        ...speaker,
        name: clean(speaker.name),
        role: speaker.role ?? 'assistant',
        style: clean(speaker.style),
        voice: clean(speaker.voice)
    };
}
export function normalizeConversationContext(context) {
    if (!context)
        return {};
    return {
        ...context,
        prompt: clean(context.prompt),
        language: clean(context.language),
        dialect: clean(context.dialect),
        keywords: bullets(context.keywords),
        speaker: normalizeSpeaker(context.speaker),
        interview: context.interview ? normalizeInterviewContext(context.interview) : undefined,
        metadata: context.metadata ? { ...context.metadata } : undefined
    };
}
export function normalizeInterviewContext(interview) {
    return {
        ...interview,
        title: clean(interview.title),
        position: clean(interview.position),
        candidateName: clean(interview.candidateName),
        interviewType: interview.interviewType ?? 'job',
        objectives: bullets(interview.objectives),
        questions: bullets(interview.questions),
        evaluationCriteria: bullets(interview.evaluationCriteria),
        durationMinutes: interview.durationMinutes && interview.durationMinutes > 0 ? interview.durationMinutes : undefined
    };
}
export function mergeConversationContext(base, override) {
    const a = normalizeConversationContext(base);
    const b = normalizeConversationContext(override);
    return normalizeConversationContext({
        ...a,
        ...b,
        speaker: { ...(a.speaker ?? {}), ...(b.speaker ?? {}) },
        interview: b.interview ? { ...(a.interview ?? {}), ...b.interview } : a.interview,
        keywords: b.keywords?.length ? b.keywords : a.keywords,
        metadata: { ...(a.metadata ?? {}), ...(b.metadata ?? {}) }
    });
}
export function buildConversationPrompt(context) {
    const c = normalizeConversationContext(context);
    const lines = [];
    if (c.prompt)
        lines.push(c.prompt);
    if (c.language)
        lines.push(`Conversation language: ${c.language}.`);
    if (c.dialect)
        lines.push(`Preferred dialect: ${c.dialect}. Use it naturally when appropriate and remain easy to understand.`);
    if (c.speaker) {
        const parts = [
            c.speaker.role ? `role=${c.speaker.role}` : '',
            c.speaker.name ? `name=${c.speaker.name}` : '',
            c.speaker.style ? `style=${c.speaker.style}` : ''
        ].filter(Boolean);
        if (parts.length)
            lines.push(`Vivo speaker profile: ${parts.join(', ')}.`);
    }
    if (c.keywords?.length) {
        lines.push(`Important keywords/topics to cover when relevant: ${c.keywords.join(', ')}.`);
    }
    const i = c.interview;
    if (i) {
        lines.push('You are conducting a structured professional interview. Ask one clear question at a time, listen to the complete answer, and use concise follow-up questions when clarification or evidence is needed. Do not fabricate candidate information.');
        if (i.title)
            lines.push(`Interview title: ${i.title}.`);
        if (i.position)
            lines.push(`Target position/topic: ${i.position}.`);
        if (i.candidateName)
            lines.push(`Candidate/display name: ${i.candidateName}.`);
        if (i.interviewType)
            lines.push(`Interview type: ${i.interviewType}.`);
        if (i.durationMinutes)
            lines.push(`Target interview duration: approximately ${i.durationMinutes} minutes. Manage time proportionally.`);
        if (i.objectives?.length)
            lines.push(`Interview objectives: ${i.objectives.join('; ')}.`);
        if (i.questions?.length)
            lines.push(`Suggested question plan: ${i.questions.join('; ')}. You may adapt the sequence based on answers.`);
        if (i.evaluationCriteria?.length)
            lines.push(`Evaluation criteria to observe: ${i.evaluationCriteria.join('; ')}.`);
    }
    return lines.join('\n');
}
//# sourceMappingURL=context.js.map