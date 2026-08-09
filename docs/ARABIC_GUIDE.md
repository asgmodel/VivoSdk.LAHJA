# الدليل العربي المختصر

هذا الملف يشرح الاستخدام العام لمكتبة `@modellahja/vivo@1.6.0` بالعربية.

## الفكرة العامة

المكتبة تدير المحادثة الصوتية/المرئية في طبقة واحدة تشمل:

- تشغيل الميكروفون والكاميرا.
- Streaming للنص والصوت.
- `chatHistory` لحفظ التفاعل واستكماله.
- `keyPass` لاكتشاف حالات دلالية وإرجاع مفتاح للتطبيق.
- `turnTaking` للتحكم بأولوية المتحدث والمستمع.
- إعادة الاتصال عند انقطاع الشبكة.
- استعادة الجلسة بعد تحديث الصفحة باستخدام Cookie صغيرة + Web Storage.
- واجهة `VivoComponent` جاهزة أو استخدام Headless.

## مثال أساسي

```ts
const vivo = createVivoConversation({
  mode: 'video',
  adapter,

  context: {
    language: 'ar-SA',
    dialect: 'najdi'
  },

  turnTaking: {
    priority: 'balanced'
  },

  sessionPersistence: {
    enabled: true,
    storage: 'localStorage'
  }
});
```

## بدء أو استعادة

```ts
if (vivo.session.hasRecovery()) {
  await vivo.session.restore();
} else {
  await vivo.session.start();
}
```

## النص النهائي

```ts
vivo.on('assistant.text.final', ({ text }) => {
  console.log(text);
});
```

## حفظ History

```ts
vivo.on('history.changed', ({ chatHistory }) => {
  saveToBackend(chatHistory);
});
```

## KeyPass

```ts
vivo.keyPass.set([
  {
    key: 'END_CONVERSATION',
    prompt: 'استخدم هذا المفتاح عندما يطلب أحد الطرفين إنهاء المحادثة بوضوح.',
    source: 'both',
    once: true
  }
]);
```

ثم:

```ts
vivo.on('keypass.matched', async ({ key }) => {
  if (key === 'END_CONVERSATION') {
    await vivo.session.end('completed');
  }
});
```

## أولوية التحدث

```ts
vivo.turnTaking.setPriority('speaker');
```

المتحدث الحالي يكمل كلامه ولا تتم مقاطعته.

```ts
vivo.turnTaking.setPriority('listener');
```

المستمع يستطيع المقاطعة بعد التحقق من أن الصوت كلام حقيقي ومناسب.

```ts
vivo.turnTaking.setPriority('balanced');
```

الوضع المتوازن للمحادثة الطبيعية.

للتفاصيل الكاملة استخدم [General Usage Guide](./GENERAL_GUIDE.md) وبقية الملفات في [Documentation Home](./README.md).
