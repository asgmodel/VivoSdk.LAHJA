# Interview Mode

Vivo includes an interview-oriented built-in UI and structured interview context.

## Render interview UI

```ts
await vivo.showVivo({
  container: '#vivo',
  variant: 'interview',
  showInterviewSetup: true,
  interview: {
    title: 'Technical Interview',
    position: 'Senior Backend Engineer',
    interviewType: 'technical',
    durationMinutes: 30,
    language: 'ar-SA',
    dialect: 'najdi',
    prompt: `
      Conduct a structured professional interview.
      Ask one question at a time.
      Listen fully before asking follow-up questions.
    `,
    keywords: ['.NET', 'APIs', 'architecture'],
    speaker: {
      role: 'interviewer',
      style: 'professional, concise, attentive',
      voice: 'Aoede'
    },
    objectives: [
      'Assess technical depth',
      'Assess reasoning'
    ],
    evaluationCriteria: [
      'clarity',
      'technical depth',
      'communication'
    ]
  }
});
```

## Headless interview session

```ts
await vivo.session.start({
  context: {
    prompt: 'Conduct a senior backend engineering interview.',
    language: 'ar-SA',
    dialect: 'najdi',
    speaker: {
      role: 'interviewer',
      voice: 'Aoede'
    },
    interview: {
      position: 'Senior Backend Engineer',
      interviewType: 'technical',
      durationMinutes: 30,
      questions: ['Describe a resilient API architecture.'],
      evaluationCriteria: ['reasoning', 'clarity']
    }
  }
});
```

## Recommended interview controls

Use `speaker` priority while Vivo must finish a formal question:

```ts
vivo.turnTaking.setPriority('speaker');
```

Switch to `listener` or `balanced` during open discussion:

```ts
vivo.turnTaking.setPriority('balanced');
```

Use KeyPass for application workflow actions:

```ts
keyPass: [
  {
    key: 'END_INTERVIEW',
    prompt: 'Match a clear decision to end the current interview.',
    source: 'both',
    once: true
  },
  {
    key: 'REPEAT_QUESTION',
    prompt: 'Match when the candidate asks for the current question again.',
    source: 'user'
  }
]
```

Persist `chatHistory` to your backend for reports and later resume.
