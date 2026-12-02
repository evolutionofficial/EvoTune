/* EvoTune: microphone input, through EvoMic (src/lib/evomic.js), which keeps the microphone alive on its own.
   Raw signal on purpose (the library's default): echo cancellation, noise suppression and auto gain distort pitch and level.
   A 16384-sample block (about 0.35 s) is kept so that Drum mode can see a whole hit; the other modes only look at its newest samples.
   The screen stays on while the tuner listens, because a locked screen kills the microphone on phones. */
const TuneMic=EvoMic.create({wakeLock:true,fftSize:16384,preferExternal:true});

/* Performance. Phones with a slow processor get a lighter analysis, not a lighter picture: the screens still draw every display frame
   at the screen's real pixel density and ease between results, only the maths behind them runs less often or on shorter blocks.
   mode: 'auto' (decide from the device, then watch the frame rate and step down if it struggles), 'std' (always full) or 'low' (always light). */
window.TunePerf=(()=>{
  const KEY='evotune.perf',subs=[];let mode='auto',tier=0,ema=16,n=0,since=0;
  try{const v=localStorage.getItem(KEY);if(v==='std'||v==='low'||v==='auto')mode=v}catch(e){}
  const weak=()=>{const nav=navigator;return (nav.hardwareConcurrency&&nav.hardwareConcurrency<=4)||(nav.deviceMemory&&nav.deviceMemory<=3)};
  const apply=t=>{if(t===tier)return;tier=t;subs.forEach(f=>{try{f(tier)}catch(e){}})};
  const decide=()=>mode==='low'?1:mode==='std'?0:(weak()?1:0);
  tier=decide();
  return {
    get tier(){return tier},get mode(){return mode},
    set(m){mode=m;try{localStorage.setItem(KEY,m)}catch(e){}ema=16;n=0;apply(decide())},
    on(f){subs.push(f)},
    /* called once per display frame while a tuner screen is live: if frames take too long for a few seconds, step down (never back up on its own) */
    sample(now){if(mode!=='auto'||tier||!since){since=now;return}
      const dt=now-since;since=now;if(dt>250)return;ema+=(dt-ema)*0.05;if(++n>150&&ema>26)apply(1)}
  };
})();
