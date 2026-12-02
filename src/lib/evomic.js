/* EvoMic: one dependable microphone for every Evo app.
   Plain script, no dependencies: copy this single file into any app (it defines the global `EvoMic`).

   Why it exists: on phones (iOS above all) the microphone drops out all the time: the screen locks, the app goes to the
   background, a call or an alarm interrupts, headphones are plugged in, the browser suspends the AudioContext, or the stream
   stays "live" but delivers only zeros. EvoMic watches for every one of these and brings the microphone back by itself.
   It asks the browser for the microphone as rarely as possible (a new request can mean a new permission prompt).

   const mic = EvoMic.create({ wakeLock: true, onState: (state, why) => {...} });
   await mic.start();            // call it early; call it again from any tap if needed (the library also listens for taps)
   const samples = mic.read();   // Float32Array of the latest samples, or null while the microphone is not live
   mic.sampleRate;               // sample rate of the audio context
   mic.pause(); mic.resume();    // you stop using it for a while (another screen): keeps the permission, stops the work
   mic.stop();                   // really let go of the microphone

   States: 'idle' · 'starting' · 'live' · 'recovering' (coming back by itself; `why` says what happened) ·
           'blocked' (permission refused: waits for a tap or for the permission to be granted) · 'nodevice' · 'unsupported' ·
           'silent' (live but only digital silence for a long time, after several restarts) */
const EvoMic=(function(){
  const create=(opts={})=>{
    const o=Object.assign({
      constraints:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}, /* raw signal: these distort pitch and level */
      fftSize:8192,smoothing:0,latencyHint:'interactive',
      preferExternal:false,  /* use a USB / wired audio interface when one is connected, instead of the phone's own microphone */
      wakeLock:false,        /* keep the screen on while listening (a locked screen kills the microphone on phones) */
      watchdogMs:1000,       /* how often health is checked */
      deadAfterMs:4000,      /* this long of exact zeros = a dead stream, restart it */
      maxDeadRestarts:3,     /* then report 'silent' and stop restarting (a real silent room never gives exact zeros for long) */
      onState:null
    },opts);
    let ctx=null,stream=null,an=null,buf=null,src=null,wl=null;
    let wanted=false,state='idle',appPaused=false,hidden=false,starting=null,retryT=0,retries=0,watchT=0,zeroMs=0,deadRestarts=0,lastCT=-1,stallMs=0;
    const subs=new Set(),G=()=>globalThis;
    const set=(s,why)=>{if(s===state)return;state=s;subs.forEach(f=>{try{f(s,why)}catch(e){}});if(o.onState){try{o.onState(s,why)}catch(e){}}};
    const track=()=>stream&&stream.getAudioTracks&&stream.getAudioTracks()[0]||null;
    const trackOk=()=>{const t=track();return !!t&&t.readyState==='live'};
    const effPaused=()=>appPaused||hidden;
    const enable=on=>{if(stream)stream.getAudioTracks().forEach(t=>{t.enabled=on})};
    function teardown(){
      const t=stream&&stream.getTracks?stream.getTracks():[];
      t.forEach(x=>{x.onended=x.onmute=x.onunmute=null;try{x.stop()}catch(e){}});
      try{src&&src.disconnect()}catch(e){}
      if(ctx){ctx.onstatechange=null;try{ctx.close()}catch(e){}}
      ctx=stream=an=buf=src=null;zeroMs=0;stallMs=0;lastCT=-1}
    async function gum(c){return G().navigator.mediaDevices.getUserMedia(c)}
    /* Which input is the best one: a connected USB / wired interface wins over the phone's own microphone. Bluetooth headsets are left alone (their microphone is poor). */
    const BUILTIN=/iphone|ipad|built[- ]?in|internal|speakerphone|earpiece|microphone array|front|back|rear|bottom|top/i,BT=/bluetooth|airpods|hands[- ]?free|headset hf/i;
    const curId=st=>{try{return st.getAudioTracks()[0].getSettings().deviceId||''}catch(e){return ''}};
    async function externalInput(){
      try{const md=G().navigator.mediaDevices;if(!md||!md.enumerateDevices)return null;
        const l=(await md.enumerateDevices()).filter(d=>d.kind==='audioinput'&&d.label&&d.deviceId!=='default'&&d.deviceId!=='communications'&&!BUILTIN.test(d.label)&&!BT.test(d.label));
        return l.length?l[0]:null}catch(e){return null}}
    async function preferExt(st){
      try{const ext=await externalInput();if(!ext||ext.deviceId===curId(st))return st;
        let n2;try{n2=await gum({audio:Object.assign({},o.constraints,{deviceId:{exact:ext.deviceId}})})}catch(e){return st}
        st.getTracks().forEach(t=>{try{t.stop()}catch(e){}});return n2}catch(e){return st}}
    async function open(){
      const nav=G().navigator;
      if(!nav||!nav.mediaDevices||!nav.mediaDevices.getUserMedia){const e=new Error('unsupported');e.evo='unsupported';throw e}
      try{if(nav.audioSession)nav.audioSession.type='play-and-record'}catch(e){} /* iOS: keep the microphone while the app also plays sound */
      let st;
      try{st=await gum({audio:o.constraints})}
      catch(e){if(e&&(e.name==='OverconstrainedError'||e.name==='ConstraintNotSatisfiedError'||e.name==='TypeError'))st=await gum({audio:true});else throw e}
      if(o.preferExternal)st=await preferExt(st);
      stream=st;
      let rate=0;try{rate=track().getSettings().sampleRate||0}catch(e){}
      const AC=G().AudioContext||G().webkitAudioContext;
      try{ctx=rate?new AC({latencyHint:o.latencyHint,sampleRate:rate}):new AC({latencyHint:o.latencyHint})}catch(e){ctx=new AC({latencyHint:o.latencyHint})}
      src=ctx.createMediaStreamSource(stream);
      an=ctx.createAnalyser();an.fftSize=o.fftSize;an.smoothingTimeConstant=o.smoothing;src.connect(an);buf=new Float32Array(an.fftSize);
      const t=track();
      t.onended=()=>{if(wanted)restart('track-ended')};
      t.onmute=()=>{if(wanted)set('recovering','muted')};          /* iOS mutes the track during a call or an alarm */
      t.onunmute=()=>{if(wanted)ensureLive()};
      ctx.onstatechange=()=>{if(wanted&&!effPaused()&&ctx&&ctx.state!=='running')ensureLive()};
    }
    async function resumeCtx(){if(ctx&&ctx.state!=='running'){try{await ctx.resume()}catch(e){}}return !!ctx&&ctx.state==='running'}
    function live(){retries=0;set('live');watch();holdScreen()}
    function fail(e){
      const n=e&&e.name;
      if(e&&e.evo==='unsupported'){wanted=false;set('unsupported');return}
      if(n==='NotAllowedError'||n==='SecurityError'||n==='PermissionDeniedError'){teardown();set('blocked');return} /* no retry loop: a tap or the permission changing starts it again */
      if(n==='NotFoundError'||n==='DevicesNotFoundError'){teardown();set('nodevice');schedule();return}
      teardown();set('recovering',(e&&e.message)||'error');schedule()}
    function schedule(){clearTimeout(retryT);if(!wanted)return;const d=Math.min(8000,300*Math.pow(2,retries++));retryT=setTimeout(()=>{if(wanted&&!effPaused())start()},d)}
    function restart(why){teardown();if(!wanted)return;set('recovering',why);clearTimeout(retryT);retryT=setTimeout(()=>{if(wanted)start()},retries?Math.min(8000,300*Math.pow(2,retries)):0);retries++}
    async function start(){
      wanted=true;
      if(starting)return starting;
      starting=(async()=>{
        try{
          clearTimeout(retryT);
          if(state!=='recovering'&&state!=='live')set('starting');
          if(!stream||!trackOk()){teardown();await open()}
          await resumeCtx();
          if(ctx&&ctx.state==='running'){enable(!effPaused());live();return true}
          set('recovering','needs-tap');return false  /* the browser wants a tap before audio may run: the tap listener finishes the job */
        }catch(e){fail(e);return false}
        finally{starting=null}})();
      return starting}
    async function ensureLive(){
      if(!wanted||effPaused())return;
      if(starting)return;
      if(!stream||!trackOk())return void start();
      if(!(await resumeCtx())){set('recovering','needs-tap');return}
      enable(true);if(state!=='live')live()}
    /* health check: ended track, suspended context, stalled clock, stream that only delivers zeros */
    function check(){
      if(!wanted||effPaused()||starting||!stream)return;
      if(!trackOk())return restart('track-ended');
      if(ctx.state!=='running')return void ensureLive();
      const ct=ctx.currentTime;if(ct===lastCT){stallMs+=o.watchdogMs;if(stallMs>=2*o.watchdogMs)return restart('stalled')}else{stallMs=0;lastCT=ct}
      an.getFloatTimeDomainData(buf);let pk=0;for(let i=buf.length-1024;i<buf.length;i++){const a=Math.abs(buf[i]);if(a>pk)pk=a}
      if(pk>0){zeroMs=0;deadRestarts=0;if(state==='silent')set('live');return}
      zeroMs+=o.watchdogMs;
      if(zeroMs>=o.deadAfterMs){zeroMs=0;if(deadRestarts<o.maxDeadRestarts){deadRestarts++;restart('dead-signal')}else set('silent')}}
    function watch(){if(!watchT)watchT=setInterval(check,o.watchdogMs)}
    function unwatch(){clearInterval(watchT);watchT=0}
    async function holdScreen(){
      if(!o.wakeLock||wl||hidden)return;const nav=G().navigator;if(!nav||!nav.wakeLock)return;
      try{wl=await nav.wakeLock.request('screen');wl.addEventListener&&wl.addEventListener('release',()=>{wl=null})}catch(e){wl=null}}
    function dropScreen(){if(wl){try{wl.release()}catch(e){}wl=null}}
    /* page and device events */
    const onVis=()=>{const d=G().document;hidden=!!(d&&d.hidden);if(hidden){if(stream)enable(false);return}
      if(wanted){ensureLive();holdScreen()}};
    const onGesture=()=>{if(!wanted)return;if(state==='live'&&ctx&&ctx.state==='running')return;if(state==='blocked'||!stream)start();else ensureLive()};
    const onPageShow=()=>{if(wanted)ensureLive()};
    let devT=0;
    const onDevice=()=>{if(!wanted)return;if(stream&&!trackOk())return restart('device-change');
      if(!o.preferExternal||!stream)return;
      clearTimeout(devT);devT=setTimeout(async()=>{ /* give the system a moment to finish plugging in, then switch if a better input has appeared */
        if(!wanted||!stream)return;const ext=await externalInput();
        if(ext&&ext.deviceId!==curId(stream))restart('device-change')},700)};
    let bound=false;
    function bind(){
      if(bound)return;bound=true;const d=G().document,w=G().window||G();
      d&&d.addEventListener('visibilitychange',onVis);
      ['pointerdown','touchend','click','keydown'].forEach(ev=>d&&d.addEventListener(ev,onGesture,{capture:true,passive:true}));
      w.addEventListener&&w.addEventListener('pageshow',onPageShow);
      try{G().navigator.mediaDevices.addEventListener('devicechange',onDevice)}catch(e){}
      try{G().navigator.permissions.query({name:'microphone'}).then(p=>{p.onchange=()=>{
        if(p.state==='granted'&&wanted&&state!=='live')start();
        else if(p.state==='denied'&&wanted){teardown();set('blocked')}}}).catch(()=>{})}catch(e){}
      hidden=!!(d&&d.hidden)}
    function unbind(){
      if(!bound)return;bound=false;const d=G().document,w=G().window||G();
      d&&d.removeEventListener('visibilitychange',onVis);
      ['pointerdown','touchend','click','keydown'].forEach(ev=>d&&d.removeEventListener(ev,onGesture,{capture:true}));
      w.removeEventListener&&w.removeEventListener('pageshow',onPageShow);
      try{G().navigator.mediaDevices.removeEventListener('devicechange',onDevice)}catch(e){}}
    const api={
      start(){bind();return start()},
      stop(){wanted=false;clearTimeout(retryT);unwatch();dropScreen();teardown();unbind();retries=0;deadRestarts=0;set('idle')},
      /* the app does not need the microphone for a while: keep the permission, stop the work */
      pause(){appPaused=true;enable(false);if(ctx&&ctx.state==='running'){try{ctx.suspend()}catch(e){}}},
      async resume(){appPaused=false;if(!wanted)return;if(!stream)return void start();enable(true);await ensureLive()},
      read(){if(!an||!wanted||effPaused()||!ctx||ctx.state!=='running')return null;an.getFloatTimeDomainData(buf);return buf},
      subscribe(fn){subs.add(fn);return()=>subs.delete(fn)},
      get state(){return state},
      get on(){return !!an},                                   /* a stream exists (even if paused) */
      get running(){return !!ctx&&ctx.state==='running'&&trackOk()},
      get sampleRate(){return ctx?ctx.sampleRate:48000},
      get deviceLabel(){try{return track().label||''}catch(e){return ''}},
      get trackRate(){try{return track().getSettings().sampleRate||0}catch(e){return 0}},
      get analyser(){return an},
      get audioContext(){return ctx}
    };
    return api};
  return {create};
})();
