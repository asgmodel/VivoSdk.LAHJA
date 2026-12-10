# Public API Reference

## Factory

```ts
createVivoConversation(config)
```

Returns `VivoConversationClient`.

## Session

```ts
vivo.session.start(options?)
vivo.session.end(reason?)
vivo.session.pause()
vivo.session.resume()
vivo.session.restore()
vivo.session.hasRecovery()
vivo.session.clearRecovery()
```

## History

```ts
vivo.history.get()
vivo.history.set(chatHistory)
vivo.history.append(item)
vivo.history.clear()
```

Direct equivalents are also available on the client such as `getChatHistory()`.

## KeyPass

```ts
vivo.keyPass.get()
vivo.keyPass.set(definitions)
vivo.keyPass.clear()
```

## Turn-taking

```ts
vivo.turnTaking.get()
vivo.turnTaking.set(config)
vivo.turnTaking.setPriority('speaker' | 'listener' | 'balanced')
```

## Media

```ts
vivo.microphone.enable()
vivo.microphone.disable()
vivo.microphone.toggle()
vivo.microphone.setDevice(deviceId)

vivo.camera.enable()
vivo.camera.disable()
vivo.camera.toggle()
vivo.camera.switch()
vivo.camera.setDevice(deviceId)

vivo.screen.start(options?)
vivo.screen.stop()
vivo.screen.getStream()

vivo.devices.list()
```

## Context & state

```ts
vivo.getContext()
vivo.getSystemPrompt()
vivo.getState()
```

## Events

```ts
vivo.on(eventName, handler)
vivo.onAny(handler)
vivo.stream(eventName?, { signal? })
```

`on()` and `onAny()` return unsubscribe functions.

## UI

```ts
vivo.showVivo(options)
```

Also exported:

```ts
VivoComponent
VivoConversationUI // compatibility alias
createVivoComponent
showVivo
createVivoConversationUI // compatibility alias
```

## Helpers

```ts
buildConversationPrompt
mergeConversationContext
normalizeConversationContext
normalizeInterviewContext

normalizeChatHistory
resumeChatHistory
createChatHistoryEntry
serializeChatHistory

normalizeKeyPass
buildKeyPassInstruction

normalizeTurnTaking
createFloor

SessionRecoveryStore
normalizeSessionPersistence

enableLegacyDomBridge
```

## Adapters

```ts
GoogleGenAIAdapter
```

The package also exports its public TypeScript types from `./types` through the root entry.
