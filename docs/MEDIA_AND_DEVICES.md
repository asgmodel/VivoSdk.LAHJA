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

## Screen sharing

Call `vivo.screen.start()` directly from a click or another user action during a connected conversation. In a supported browser on HTTPS or localhost, the browser asks the user to choose a tab, window, or entire screen and keeps its sharing indicator visible. `surface` can suggest `'browser'`, `'window'`, or `'monitor'`. Omit it to leave the picker at its default.

```ts
vivo.on('onScreen', ({ base64, mimeType }) => {
  preview.src = `data:${mimeType};base64,${base64}`;
});

shareButton.addEventListener('click', async () => {
  try {
    await vivo.screen.start({ surface: 'window' });
  } catch (error) {
    console.error(error);
  }
});
stopButton.addEventListener('click', () => vivo.screen.stop());
```

`onScreen` provides one JPEG per second with its dimensions and timestamp. The configured adapter receives those frames in place of camera frames while sharing is active. Pass `{ sendToAdapter: false }` for local capture. The camera and microphone keep their existing controls. Screen sharing is also available in audio mode and captures display video only.

Enable the share button and persistent status in the built-in component with `showScreenShare: true`. Custom interfaces can use `screen.started`, `screen.stopped`, and `vivo.screen.getStream()` to keep their own indicator in sync. Pausing or ending the conversation stops sharing. If the browser ends sharing, Vivo also clears the capture and resumes camera uploads if enabled.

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
