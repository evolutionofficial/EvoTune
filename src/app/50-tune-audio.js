/* EvoTune: microphone input, through EvoMic (src/lib/evomic.js), which keeps the microphone alive on its own.
   Raw signal on purpose (the library's default): echo cancellation, noise suppression and auto gain distort pitch and level.
   A 16384-sample block (about 0.35 s) is kept so that Drum mode can see a whole hit; the other modes only look at its newest samples.
   The screen stays on while the tuner listens, because a locked screen kills the microphone on phones. */
const TuneMic=EvoMic.create({wakeLock:true,fftSize:16384});
