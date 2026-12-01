import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
/* the file is a plain browser script (it defines the global EvoMic), so load it as one */
const EvoMic = new Function(readFileSync('src/lib/evomic.js', 'utf8') + '\nreturn EvoMic;')();

/* a small fake browser: media devices, audio context, document */
function fakeEnv({ denyFirst = false, gumErrors = [] } = {}) {
  const env = { streams: [], contexts: [], gumCalls: 0, visibility: false, docL: {}, peak: 0.01 };
  const mkTrack = () => { const t = { readyState: 'live', enabled: true, stop() { t.readyState = 'ended'; }, getSettings: () => ({ sampleRate: 48000 }) }; return t; };
  const errs = [...gumErrors];
  const nav = {
    mediaDevices: {
      getUserMedia: async () => {
        env.gumCalls++;
        const e = errs.shift();
        if (e) { const x = new Error(e); x.name = e; throw x; }
        const t = mkTrack(); const st = { getAudioTracks: () => [t], getTracks: () => [t], t }; env.streams.push(st); return st;
      },
      addEventListener() {}, removeEventListener() {}
    }
  };
  class AC {
    constructor() { this.state = 'running'; this.sampleRate = 48000; this.resumable = true; env.contexts.push(this); }
    get currentTime() { return env.frozen ? 0 : Date.now() / 1000; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createAnalyser() { return { fftSize: 8192, getFloatTimeDomainData: (b) => b.fill(env.peak) }; }
    async resume() { if (this.resumable) this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
    async close() { this.state = 'closed'; }
  }
  const doc = {
    get hidden() { return env.visibility; },
    addEventListener(ev, f) { (env.docL[ev] ||= []).push(f); },
    removeEventListener() {},
  };
  env.fire = (ev) => (env.docL[ev] || []).forEach((f) => f({}));
  vi.stubGlobal('navigator', nav);
  vi.stubGlobal('AudioContext', AC);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  return env;
}
const tick = async (ms) => { await vi.advanceTimersByTimeAsync(ms); };

describe('EvoMic', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('starts, goes live and gives samples', async () => {
    const env = fakeEnv(); const mic = EvoMic.create(); const seen = [];
    mic.subscribe((s) => seen.push(s));
    expect(await mic.start()).toBe(true);
    expect(mic.state).toBe('live'); expect(mic.running).toBe(true);
    expect(mic.read()).toBeInstanceOf(Float32Array);
    expect(seen).toEqual(['starting', 'live']); expect(env.gumCalls).toBe(1);
    mic.stop();
  });

  it('asks the browser only once while everything is fine, even if start() is called again and again', async () => {
    const env = fakeEnv(); const mic = EvoMic.create();
    await Promise.all([mic.start(), mic.start()]); await mic.start(); await tick(10000);
    expect(env.gumCalls).toBe(1); mic.stop();
  });

  it('comes back by itself when the track ends', async () => {
    const env = fakeEnv(); const mic = EvoMic.create(); await mic.start();
    env.streams[0].t.readyState = 'ended'; env.streams[0].t.onended();
    expect(mic.state).toBe('recovering');
    await tick(1500);
    expect(mic.state).toBe('live'); expect(env.gumCalls).toBe(2); mic.stop();
  });

  it('notices an ended track even when no event arrives (watchdog)', async () => {
    const env = fakeEnv(); const mic = EvoMic.create(); await mic.start();
    env.streams[0].t.readyState = 'ended';
    await tick(2500);
    expect(mic.state).toBe('live'); expect(env.gumCalls).toBe(2); mic.stop();
  });

  it('resumes a suspended audio context without asking for the microphone again', async () => {
    const env = fakeEnv(); const mic = EvoMic.create(); await mic.start();
    const c = env.contexts[0]; c.state = 'interrupted'; c.onstatechange();
    await tick(50);
    expect(c.state).toBe('running'); expect(env.gumCalls).toBe(1); expect(mic.state).toBe('live'); mic.stop();
  });

  it('waits for a tap when the browser refuses to resume audio, and finishes on the tap', async () => {
    const env = fakeEnv(); const mic = EvoMic.create(); await mic.start();
    const c = env.contexts[0]; c.resumable = false; c.state = 'suspended'; c.onstatechange(); await tick(50);
    expect(mic.state).toBe('recovering'); expect(mic.read()).toBe(null);
    c.resumable = true; env.fire('pointerdown'); await tick(50);
    expect(mic.state).toBe('live'); expect(mic.read()).not.toBe(null); mic.stop();
  });

  it('restarts a stream that only delivers zeros, a limited number of times, then reports silent', async () => {
    const env = fakeEnv(); const mic = EvoMic.create({ deadAfterMs: 3000, maxDeadRestarts: 2 }); await mic.start();
    env.peak = 0;
    await tick(60000);
    expect(env.gumCalls).toBe(3);               // the first start plus two restarts, then it stops trying
    expect(mic.state).toBe('silent');
    env.peak = 0.02; await tick(2000);          // sound returns: live again
    expect(mic.state).toBe('live'); mic.stop();
  });

  it('does not loop when the permission is refused, and starts again on a tap after it is allowed', async () => {
    const env = fakeEnv({ gumErrors: ['NotAllowedError'] }); const mic = EvoMic.create();
    expect(await mic.start()).toBe(false);
    expect(mic.state).toBe('blocked'); await tick(30000); expect(env.gumCalls).toBe(1);
    env.fire('touchend'); await tick(50);
    expect(mic.state).toBe('live'); expect(env.gumCalls).toBe(2); mic.stop();
  });

  it('keeps retrying with growing delays when there is no device, and recovers when one appears', async () => {
    const env = fakeEnv({ gumErrors: ['NotFoundError', 'NotFoundError'] }); const mic = EvoMic.create();
    await mic.start(); expect(mic.state).toBe('nodevice');
    await tick(300); await tick(600); await tick(50);
    expect(mic.state).toBe('live'); expect(env.gumCalls).toBe(3); mic.stop();
  });

  it('falls back to plain audio constraints when the raw ones are refused', async () => {
    const env = fakeEnv({ gumErrors: ['OverconstrainedError'] }); const mic = EvoMic.create();
    expect(await mic.start()).toBe(true); expect(env.gumCalls).toBe(2); mic.stop();
  });

  it('pause keeps the stream and the permission; resume continues without a new request', async () => {
    const env = fakeEnv(); const mic = EvoMic.create(); await mic.start();
    mic.pause(); await tick(5000); expect(mic.read()).toBe(null); expect(env.gumCalls).toBe(1);
    await mic.resume(); expect(mic.read()).not.toBe(null); expect(mic.state).toBe('live'); expect(env.gumCalls).toBe(1); mic.stop();
  });

  it('comes back when the page returns from the background with a dead track', async () => {
    const env = fakeEnv(); const mic = EvoMic.create(); await mic.start();
    env.visibility = true; env.fire('visibilitychange'); await tick(5000);
    expect(mic.read()).toBe(null);               // hidden: nothing is read
    env.streams[0].t.readyState = 'ended'; env.contexts[0].state = 'suspended';
    env.visibility = false; env.fire('visibilitychange'); await tick(100);
    expect(mic.state).toBe('live'); expect(env.gumCalls).toBe(2); mic.stop();
  });

  it('restarts a stalled audio clock', async () => {
    const env = fakeEnv(); const mic = EvoMic.create(); await mic.start();
    env.frozen = true; await tick(3500); env.frozen = false; await tick(1500);
    expect(env.gumCalls).toBe(2); expect(mic.state).toBe('live'); mic.stop();
  });

  it('reports unsupported browsers', async () => {
    fakeEnv(); vi.stubGlobal('navigator', {}); const mic = EvoMic.create();
    expect(await mic.start()).toBe(false); expect(mic.state).toBe('unsupported');
  });

  it('stop releases the microphone', async () => {
    const env = fakeEnv(); const mic = EvoMic.create(); await mic.start(); mic.stop();
    expect(env.streams[0].t.readyState).toBe('ended'); expect(mic.state).toBe('idle'); expect(mic.read()).toBe(null);
  });
});
