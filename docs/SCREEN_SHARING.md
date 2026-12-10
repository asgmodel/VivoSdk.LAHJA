# Screen Sharing and Visual Questions

Vivo can send the selected display as visual context while the microphone conversation continues. With a vision-capable live provider such as Gemini Live, ask aloud about the content currently shared. For example, «اشرح لي رسالة الخطأ الظاهرة في الشاشة».

See the [illustrated quick start in Arabic](../README.md#screen-sharing-quick-start) for the capture controls and selection preview.

## Built-in UI

```ts
await vivo.showVivo({
  container: '#vivo',
  showScreenShare: true
});
```

1. Start the conversation and click **Share screen**.
2. Choose a tab, window, or monitor offered by your browser and grant permission.
3. In the local preview, drag over the area you want to share and click **Share selected area**, or click **Share full source** to send the entire surface you selected in step 2.
4. Ask your question aloud. Use **Stop screen sharing** or the browser's stop control to end capture.

The preview stays local until you confirm sharing. Cancel leaves the conversation running. Without `showScreenShare: true`, the built-in interface uses its default controls.

## Headless API

Call `screen.start()` from a direct click or other user gesture, after the session is connected. Browsers require permission on every new capture and determine which sources are available. Use a supported desktop browser on HTTPS or localhost. Embedded pages may need the host to allow the `display-capture` Permissions Policy.

```ts
shareButton.disabled = !vivo.screen.isSupported();

shareButton.addEventListener('click', () => {
  // Omit region to send the entire surface selected in the browser picker.
  void vivo.screen.start({
    region: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }
  }).catch((error) => {
    statusLabel.textContent = error.message;
  });
});

stopButton.addEventListener('click', () => vivo.screen.stop());

vivo.on('screen.changed', ({ status }) => {
  statusLabel.textContent = status; // off, requesting, preview, sharing
});
```

Coordinates are fractions of the captured source, with the origin at its top-left corner. A custom UI can call `screen.start({ previewOnly: true })`, attach `screen.getStream()` to a muted video element for local preview, then call `screen.share(region)` or `screen.share()` to send frames. `screen.getStatus()` reads the current capture state.

The SDK sends JPEG frames about once per second using the existing adapter's `sendVideo` method. Screen frames take precedence over camera frames while sharing. Camera preview and microphone operation remain independent. After sharing stops, enabled camera frames resume. This works with audio-only conversations when the configured provider accepts visual input.

Screen capture requests video only. The SDK limits transmitted frames to the selected area and does not store the frames in local history or recovery data. A provider can retain visual context from frames it already received according to its session behavior and data policy. Capture stops when the conversation pauses or ends, the page leaves, or the browser ends screen sharing. During a temporary provider disconnect, frames are skipped until the connection returns. A recovered browser page requires a new permission grant.
