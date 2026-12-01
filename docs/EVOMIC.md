# EvoMic: a microphone that stays on

`src/lib/evomic.js` is one plain script with no dependencies. Copy it into any Evo app (it defines the global `EvoMic`), and the app gets a microphone that survives screen lock, background, calls, headphones and dead streams.

```js
const mic = EvoMic.create({ wakeLock: true, onState: (state, why) => showStatus(state) });
mic.start();               // early; the library also restarts on any tap if the browser needs one
const x = mic.read();      // Float32Array, or null while the microphone is not live (check every frame)
mic.pause(); mic.resume(); // another screen is open: keep the permission, stop the work
mic.stop();                // really release it
```

Options: `constraints` (default: raw signal, no echo cancellation / noise suppression / auto gain), `fftSize`, `wakeLock`, `watchdogMs`, `deadAfterMs`, `maxDeadRestarts`.
States: `idle`, `starting`, `live`, `recovering` (with a reason), `blocked`, `nodevice`, `unsupported`, `silent`.

## What it handles
| Problem | What EvoMic does |
|---|---|
| Track ends (device change, OS reclaims it) | restarts with growing delays (0.3 s … 8 s) |
| iOS mutes the track (call, alarm, Siri) | shows `recovering`, resumes on `unmute` |
| AudioContext suspended/interrupted | resumes it; if the browser wants a tap, the next tap does it |
| App returns from background / bfcache | checks everything and recovers on the spot |
| Stream stays "live" but delivers only zeros, or the audio clock stalls | watchdog restarts it (zeros: at most 3 times, then `silent`) |
| Permission refused | `blocked`, no retry loop; starts again on a tap or when the permission is granted |
| No microphone / constraints refused | `nodevice` with retries / falls back to plain `audio: true` |
| Locked screen | optional Screen Wake Lock while listening |
| Sound played by the app while listening (iOS) | asks for the `play-and-record` audio session |

It asks the browser for the microphone only when it really has to, because every new request can mean a new permission prompt.
Tests: `tests/lib/evomic.test.js` (fake browser, fake timers).

## Limits to know
A phone can still take the microphone away while the app is in the background, and no web page can prevent that; EvoMic brings it back the moment the app is visible again. Wake Lock needs a recent browser (iOS 16.4+).
