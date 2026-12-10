import assert from 'node:assert/strict';
import { createVivoConversation } from '../dist/index.js';

class VideoTrack extends EventTarget {
  readyState = 'live';
  enabled = true;
  muted = false;

  constructor(surface) {
    super();
    this.surface = surface;
  }

  getSettings() { return { displaySurface: this.surface }; }
  stop() { this.readyState = 'ended'; }
  endFromBrowser() {
    this.stop();
    this.dispatchEvent(new Event('ended'));
  }
}

class FakeStream {
  constructor(source, track) {
    this.source = source;
    this.track = track;
  }

  getTracks() { return this.getVideoTracks(); }
  getVideoTracks() { return this.track ? [this.track] : []; }
  getAudioTracks() { return []; }
}

const timers = new Map();
let timerId = 0;
const cameraTrack = new VideoTrack();
const cameraStream = new FakeStream('camera', cameraTrack);
let openPicker;
let pickerOptions;
let userMediaRequests = 0;
Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: {
  async getUserMedia() { userMediaRequests += 1; return cameraStream; },
  getDisplayMedia(options) { pickerOptions = options; return openPicker(); }
} } });
globalThis.MediaStream = FakeStream;
globalThis.window = Object.assign(new EventTarget(), {
  setInterval(callback) { timers.set(++timerId, callback); return timerId; },
  clearInterval(id) { timers.delete(id); }
});
globalThis.cancelAnimationFrame = () => {};
globalThis.document = {
  createElement(tag) {
    if (tag === 'video') {
      return { readyState: 2, videoWidth: 1600, videoHeight: 1200, async play() {}, pause() {} };
    }
    let frame;
    return {
      getContext() { return { drawImage(video) { frame = video.srcObject.source; } }; },
      toDataURL() { return `data:image/jpeg;base64,${frame}`; }
    };
  }
};

const sent = [];
const adapter = {
  async connect({ callbacks }) { callbacks.onOpen(); },
  sendAudio() {},
  sendVideo(base64) { sent.push(base64); },
  disconnect() {}
};
const client = createVivoConversation({ adapter, audio: { enabled: false }, sessionPersistence: { enabled: false } });
const frames = [];
const stopped = [];
client.on('onScreen', (frame) => frames.push(frame));
client.on('screen.stopped', ({ reason }) => stopped.push(reason));
const tick = () => { for (const callback of timers.values()) callback(); };

await client.session.start();
tick();
const screenTrack = new VideoTrack('browser');
openPicker = async () => new FakeStream('screen', screenTrack);
let selectedSurface;
client.once('screen.started', ({ surface }) => { selectedSurface = surface; });
await client.screen.start({ surface: 'window' });
assert.deepEqual(pickerOptions, { audio: false, video: { displaySurface: 'window' } });
assert.equal(selectedSurface, 'browser');
assert.equal(client.getStream(), cameraStream);
tick();
assert.deepEqual(sent, ['camera', 'screen']);
assert.deepEqual([frames[0].width, frames[0].height, frames[0].mimeType], [960, 720, 'image/jpeg']);
screenTrack.endFromBrowser();
assert.equal(client.screen.getStream(), null);
assert.deepEqual(stopped, ['track-ended']);
tick();
assert.equal(frames.length, 1);
assert.equal(sent.at(-1), 'camera');

const localTrack = new VideoTrack('monitor');
openPicker = async () => new FakeStream('local', localTrack);
await client.screen.start({ sendToAdapter: false });
assert.deepEqual(pickerOptions, { audio: false, video: true });
tick();
assert.equal(frames.at(-1).base64, 'local');
assert.equal(sent.at(-1), 'camera');
client.session.pause();
assert.equal(localTrack.readyState, 'ended');
assert.equal(stopped.at(-1), 'session-paused');
client.session.resume();

openPicker = async () => { throw new DOMException('Picker dismissed', 'NotAllowedError'); };
await assert.rejects(client.screen.start(), { code: 'SCREEN_SHARE_FAILED' });
assert.equal(client.getState().connected, true);

let approve;
openPicker = () => new Promise((resolve) => { approve = resolve; });
const pending = client.screen.start();
await assert.rejects(client.screen.start(), { code: 'SCREEN_SHARE_PENDING' });
await client.session.end();
const lateTrack = new VideoTrack('window');
approve(new FakeStream('late screen', lateTrack));
assert.equal(await pending, null);
assert.equal(lateTrack.readyState, 'ended');
assert.equal(timers.size, 0);

const screenOnly = createVivoConversation({ adapter, mode: 'audio', audio: { enabled: false } });
await screenOnly.session.start();
assert.equal(userMediaRequests, 1);
const onlyTrack = new VideoTrack('monitor');
openPicker = async () => new FakeStream('screen only', onlyTrack);
await screenOnly.screen.start();
tick();
assert.equal(sent.at(-1), 'screen only');
await screenOnly.destroy();
assert.equal(onlyTrack.readyState, 'ended');
assert.equal(timers.size, 0);

console.log('screen sharing regression tests: OK');
