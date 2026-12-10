import assert from 'node:assert/strict';
import { createVivoConversation, GoogleGenAIAdapter } from '../dist/index.js';

class Track extends EventTarget {
  readyState = 'live';
  enabled = true;
  muted = false;
  stop() { this.readyState = 'ended'; }
  endFromBrowser() {
    this.stop();
    this.dispatchEvent(new Event('ended'));
  }
}

function stream(kind) {
  const video = kind === 'microphone' ? [] : [new Track()];
  const audio = kind === 'screen' ? [] : [new Track()];
  return {
    kind,
    getTracks: () => [...video, ...audio],
    getVideoTracks: () => video,
    getAudioTracks: () => audio
  };
}

const cameraStream = stream('camera');
const jpegFrames = [];
let displayRequests = 0;
let getDisplay = async () => stream('screen');
const mediaDevices = {
  getUserMedia: async ({ video }) => video ? cameraStream : stream('microphone'),
  getDisplayMedia: async (constraints) => {
    displayRequests++;
    assert.deepEqual(constraints, { video: true, audio: false });
    return getDisplay();
  }
};
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices } });

const cameraTimers = new Set();
globalThis.window = Object.assign(new EventTarget(), {
  setInterval: (callback) => { cameraTimers.add(callback); return callback; },
  clearInterval: (callback) => cameraTimers.delete(callback)
});
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
const audioNode = { connect() {}, disconnect() {} };
globalThis.AudioContext = class {
  createMediaStreamSource() { return audioNode; }
  createScriptProcessor() { return audioNode; }
  createAnalyser() { return { ...audioNode }; }
  async close() {}
};
globalThis.document = {
  createElement(tag) {
    if (tag === 'video') {
      return { readyState: 2, videoWidth: 1600, videoHeight: 900, async play() {}, pause() {} };
    }
    let frame;
    return {
      getContext: () => ({ drawImage: (video, ...geometry) => { frame = { source: video.srcObject.kind, geometry }; } }),
      toDataURL: () => 'data:image/jpeg;base64,' + Buffer.from(JSON.stringify(frame)).toString('base64')
    };
  }
};

let googleCallbacks;
let rejectScreenFrames = false;
const adapter = new GoogleGenAIAdapter({ client: { live: {
  async connect({ callbacks }) {
    googleCallbacks = callbacks;
    callbacks.onopen();
    return {
      async sendRealtimeInput({ video }) {
        if (!video) return;
        assert.equal(video.mimeType, 'image/jpeg');
        const frame = JSON.parse(Buffer.from(video.data, 'base64').toString());
        if (rejectScreenFrames && frame.source === 'screen') throw new Error('Provider rejected frame');
        jpegFrames.push(frame);
      },
      async close() {}
    };
  }
} } });

const vivo = createVivoConversation({ adapter, sessionPersistence: { enabled: false } });
const nextCameraFrame = () => { for (const callback of cameraTimers) callback(); };
const screenFrames = () => jpegFrames.filter(({ source }) => source === 'screen');
const errors = [];
vivo.on('error', (error) => errors.push(error.code));
assert.equal(vivo.screen.isSupported(), true);
await assert.rejects(vivo.screen.start(), { code: 'SCREEN_SESSION_NOT_READY' });
try {
  await vivo.session.start();
  assert.equal(displayRequests, 0);
  nextCameraFrame();
  assert.equal(jpegFrames.at(-1).source, 'camera');

  getDisplay = async () => { throw new DOMException('', 'NotAllowedError'); };
  await assert.rejects(vivo.screen.start(), { code: 'SCREEN_PERMISSION_DENIED' });
  assert.equal(vivo.getState().connected, true);

  const displayStream = stream('screen');
  getDisplay = async () => displayStream;
  await vivo.screen.start({ previewOnly: true });
  assert.equal(vivo.screen.getStatus(), 'preview');
  assert.equal(vivo.screen.getStream(), displayStream);
  assert.equal(screenFrames().length, 0);
  assert.throws(() => vivo.screen.share({ x: 0.9, y: 0, width: 0.2, height: 0.5 }), { code: 'SCREEN_INVALID_REGION' });
  assert.equal(screenFrames().length, 0);

  vivo.screen.share({ x: 0.25, y: 0.25, width: 0.5, height: 0.5 });
  assert.deepEqual(screenFrames()[0].geometry, [400, 225, 800, 450, 0, 0, 800, 450]);
  nextCameraFrame();
  assert.equal(jpegFrames.at(-1).source, 'screen');
  assert.equal(vivo.getState().video.enabled, true);
  assert.equal(cameraStream.getAudioTracks()[0].enabled, true);

  const answer = new Promise((resolve) => vivo.once('assistant.text.final', resolve));
  googleCallbacks.onmessage({ serverContent: {
    inputTranscription: { text: 'ماذا يظهر في الشاشة؟', finished: true },
    outputTranscription: { text: 'تظهر نافذة الإعدادات.', finished: true },
    turnComplete: true
  } });
  assert.equal((await answer).text, 'تظهر نافذة الإعدادات.');

  displayStream.getVideoTracks()[0].endFromBrowser();
  assert.equal(vivo.screen.getStatus(), 'off');
  nextCameraFrame();
  assert.equal(jpegFrames.at(-1).source, 'camera');

  getDisplay = async () => stream('screen');
  await vivo.screen.start();
  assert.deepEqual(screenFrames().at(-1).geometry, [0, 0, 1600, 900, 0, 0, 1280, 720]);
  const pausedTrack = vivo.screen.getStream().getVideoTracks()[0];
  vivo.session.pause();
  assert.equal(pausedTrack.readyState, 'ended');
  assert.equal(vivo.screen.getStatus(), 'off');
  vivo.session.resume();

  rejectScreenFrames = true;
  const frameError = new Promise((resolve) => vivo.once('error', resolve));
  await vivo.screen.start();
  assert.equal((await frameError).code, 'SCREEN_FRAME_FAILED');
  assert.equal(vivo.screen.getStatus(), 'off');
  assert.equal(vivo.getState().connected, true);

  let grant;
  getDisplay = () => new Promise((resolve) => { grant = resolve; });
  const pending = vivo.screen.start();
  assert.equal(vivo.screen.getStatus(), 'requesting');
  await assert.rejects(vivo.screen.start(), { code: 'SCREEN_ALREADY_ACTIVE' });
  await vivo.session.end();
  const lateStream = stream('screen');
  grant(lateStream);
  await pending;
  assert.equal(lateStream.getVideoTracks()[0].readyState, 'ended');
  assert.equal(vivo.screen.getStatus(), 'off');
  assert.ok(errors.includes('SCREEN_PERMISSION_DENIED'));
} finally {
  await vivo.destroy();
}
console.log('Screen sharing regression tests: OK');
