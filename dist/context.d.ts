import type { ConversationContext, InterviewContext, SpeakerProfile } from './types.js';
export declare function normalizeSpeaker(speaker?: SpeakerProfile): SpeakerProfile | undefined;
export declare function normalizeConversationContext(context?: ConversationContext): ConversationContext;
export declare function normalizeInterviewContext(interview: InterviewContext): InterviewContext;
export declare function mergeConversationContext(base?: ConversationContext, override?: ConversationContext): ConversationContext;
export declare function buildConversationPrompt(context?: ConversationContext): string;
//# sourceMappingURL=context.d.ts.map