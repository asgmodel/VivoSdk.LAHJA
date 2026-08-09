# Media & Devices

## Microphone

```ts
await vivo.microphone.enable();
await vivo.microphone.disable();
await vivo.microphone.toggle();
await vivo.microphone.setDevice(deviceId);
```

## Camera

```ts
await vivo.camera.enable();
await vivo.camera.disable();
await vivo.camera.toggle();
await vivo.camera.switch();
await vivo.camera.setDevice(deviceId);
```

Camera enable is rejected when the client is running in `mode: 'audio'`.

## Enumerate devices

```ts
const devices = await vivo.devices.list();

console.log(devices.microphones);
console.log(devices.cameras);
console.log(devices.speakers);
```

## Recommended audio capture

```ts
audio: {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true
}
```

## VAD

```ts
voiceActivity: {
  enabled: true,
  threshold: 0.08,
  startHoldMs: 120,
  endSilenceMs: 650
}
```

Tune VAD and turn-taking together. A highly sensitive VAD plus permissive interruption rules can create false barge-ins in noisy rooms.

## Level events

```ts
vivo.on('audio.input.level', ({ level }) => {
  drawInputMeter(level);
});

vivo.on('audio.output.level', ({ level }) => {
  drawOutputMeter(level);
});
```
