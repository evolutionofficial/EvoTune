/* EvoTune: tuner screen (Chromatic, Vocal, Guitar and Bass modes). Detection maths lives in src/core (pitch.js, notes.js, vocal.js). */
(()=>{
  const $=s=>document.querySelector(s);
  /* vocal looks at the newest 2048 samples only (about 43 ms): quicker for fast singing; clarity is more forgiving */
  const MODE={chromatic:{minHz:40,maxHz:1500,clarity:0.6,refine:true},vocal:{minHz:65,maxHz:1100,clarity:0.5,win:2048},
    guitar:{minHz:45,maxHz:700,clarity:0.7,refine:true},bass:{minHz:28,maxHz:400,clarity:0.65,refine:true}};   /* guitar/bass: window comes from the lowest string */
  const VT=ET.createVocalTracker({autoLock:false});   /* follows the voice all the time */
  let lastShown=null,lastShownAt=0;
  let mode='chromatic',raf=0,lastGood=0,hist=[],shown=false;
  /* instruments get a smoother: jittery readings settle into a calm value so the needle can rest */
  const SMC=ET.createPitchSmoother(),SMS=ET.createPitchSmoother();let okState=false;
  const HOLD_MS=350;     /* very sensitive: speech and quiet singing count */
  let floor=0.0015;                                   /* running estimate of the room noise level */
  const HOLD=5000;                                     /* after the sound stops, the last note stays on screen (dimmed) this long */
  const holdMs=()=>HOLD;
  /* Accidental spelling preference: sharps, flats, or custom per note. Saved on this device. */
  let SP={mode:'sharp',custom:{1:'#',3:'#',6:'#',8:'#',10:'#'}};
  try{const j=JSON.parse(localStorage.getItem('evotune.spell')||'null');if(j&&j.mode)SP={mode:j.mode,custom:Object.assign(SP.custom,j.custom||{})}}catch(e){}
  const spSave=()=>{try{localStorage.setItem('evotune.spell',JSON.stringify(SP))}catch(e){}};
  const spDraw=()=>{
    $('#tnSp').dataset.s=SP.mode;
    document.querySelectorAll('#tnSpM button').forEach(b=>b.classList.toggle('on',b.dataset.s===SP.mode));
    $('#tnSpC').innerHTML=[1,3,6,8,10].map(pc=>{const cur=ET.noteName(pc,SP);return '<button type="button" data-pc="'+pc+'">'+cur+'<small>'+ET.SHARP[pc]+' / '+ET.FLAT[pc]+'</small></button>'}).join('');
    $('#tnSpP').textContent=[0,1,2,3,4,5,6,7,8,9,10,11].map(p=>ET.noteName(p,SP)).join('  ');
    if(mode==='guitar'||mode==='bass')TuneStr.draw(-1);
    $('#tnSpB').textContent=SP.mode==='sharp'?'C♯':SP.mode==='flat'?'D♭':'C♯/D♭';
  };
  const spOpen=o=>{$('#tnSp').hidden=!o;$('#tnSpBg').hidden=!o;if(o)spDraw()};
  $('#tnSpB').onclick=()=>spOpen(true);$('#tnSpX').onclick=$('#tnSpBg').onclick=()=>spOpen(false);
  $('#tnSpM').onclick=e=>{const b=e.target.closest('button');if(!b)return;SP.mode=b.dataset.s;spSave();spDraw()};
  $('#tnSpC').onclick=e=>{const b=e.target.closest('button');if(!b)return;const pc=+b.dataset.pc;SP.custom[pc]=SP.custom[pc]==='b'?'#':'b';SP.mode='custom';spSave();spDraw()};
  TuneStr.spelling(()=>SP);TuneStr.onChange(()=>{sShown=null;sHist=[];SMS.reset()});
  spDraw();
  const msg=t=>{const e=$('#tnMsg');if(e.textContent!==t)e.textContent=t};
  const view=(n,cents,f)=>{
    const t=$('#tune');
    t.classList.remove('held');shown=!!n;
    if(!n){$('#tnName').textContent='–';$('#tnOct').textContent='';$('#tnHz').textContent='';$('#tnCents').textContent='';$('#tnNeedle').style.opacity='.35';t.classList.remove('ok');return}
    $('#tnName').textContent=n.name;$('#tnOct').textContent=n.octave;
    $('#tnHz').textContent=f.toFixed(1)+' Hz';
    const c=Math.max(-50,Math.min(50,cents));
    $('#tnNeedle').style.left=(50+c)+'%';$('#tnNeedle').style.opacity='1';
    $('#tnCents').textContent=(c>0?'+':'')+Math.round(c)+' cents';
    t.classList.toggle('ok',Math.abs(cents)<=3);
  };
  /* Quiet gate. Real noise is rejected by the clarity test (noise scores far below it), so the gate stays very low
     and only learns the room from frames where no pitch was found. It never follows a held note, and it is capped. */
  const gate=()=>Math.max(0.0008,Math.min(floor*1.3,0.002));
  const learn=(l,voiced)=>{if(!voiced)floor+=(l-floor)*(l<floor?0.2:0.01)};
  let paused=false,wantMic=false;
  const tick=()=>{
    raf=requestAnimationFrame(tick);
    const on=$('#tune').classList.contains('on')&&!document.hidden;
    if(!on){if(!paused&&TuneMic.on){paused=true;TuneMic.pause()}return}
    if(paused){paused=false;TuneMic.resume()}
    const b=TuneMic.read();if(!b)return;
    const now=performance.now(),lv=ET.rms(b),g=gate();
    let r=null;
    if(lv>g){const M=MODE[mode],w=M.win||(mode==='chromatic'?4096:TuneStr.window());r=ET.detectPitch(w<b.length?b.subarray(b.length-w):b,TuneMic.sampleRate,M);if(r&&r.clarity<M.clarity)r=null}
    learn(lv,!!r);
    if(autoOn)autoFeed(now,b,lv>g,r);
    if(mode==='vocal')return vocalFrame(now,r,lv>g);
    if(mode==='guitar'||mode==='bass')return stringFrame(now,r,lv>g);
    if(r){
      const a4=+$('#tnRef').value||440,f=ET.midiToFreq(SMC.update(ET.freqToMidi(r.freq,a4)),a4),n=ET.nearestNote(f,a4,SP);
      lastGood=now;view(n,n.cents,f);msg('');
    }else if(now-lastGood>HOLD_MS){
      hist=[];SMC.reset();
      if(shown&&now-lastGood<holdMs()){$('#tune').classList.add('held');msg('Held')}   /* keep the last note on screen, dimmed */
      else{view(null);msg(lv>g?'Not sure yet…':'Listening…')}
    }
  };
  /* Vocal mode: one calm note, big confidence %, thin cents bar, Lock / Release. */
  const vocalFrame=(now,r,loud)=>{
    const a4=+$('#tnRef').value||440;
    const st=VT.update(now,r?ET.freqToMidi(r.freq,a4):null,r?r.clarity:0);
    const t=$('#tune');
    if(st.midi!=null){
      /* sound present: always follow the voice, whatever it does */
      const n=ET.nearestNote(ET.midiToFreq(st.midi,a4),a4,SP);
      lastShown={n,st};lastShownAt=now;
      vocalView(n,st);
      t.classList.toggle('ok',st.status==='tracking'&&Math.abs(st.cents)<=5);
      msg(st.status==='unsure'?'Not sure yet…':'');
      return}
    /* no sound: keep the last note on screen (dimmed) for the Hold time, then clear */
    if(lastShown&&now-lastShownAt<holdMs()){vocalView(lastShown.n,lastShown.st);t.classList.add('held');t.classList.remove('ok');msg('Held');return}
    lastShown=null;vocalView(null);msg(loud?'Not sure yet…':'Listening…');
  };
  /* Guitar / Bass: find the nearest string of the chosen tuning and show how far off it is. */
  let sHist=[],sGood=0,sShown=null;
  const stringFrame=(now,r,loud)=>{
    const t=$('#tune');
    if(r){
      const a4=+$('#tnRef').value||440,mm=SMS.update(ET.freqToMidi(r.freq,a4)),f=ET.midiToFreq(mm,a4);
      const ss=TuneStr.strings(),ns=ET.nearestString(mm,ss);
      sGood=now;sShown={f,idx:ns.idx,cents:ns.cents,m:ss[ns.idx]};stringView(sShown,false);return}
    if(sShown&&now-sGood<holdMs()){stringView(sShown,true);return}
    sShown=null;sHist=[];SMS.reset();stringView(null);msg(loud?'Not sure yet…':'Pluck a string…');
  };
  const stringView=(x,held)=>{
    const t=$('#tune');t.classList.toggle('held',!!held);
    if(!x){$('#tnName').textContent='–';$('#tnOct').textContent='';$('#tnHz').textContent='';$('#tnCents').textContent='';$('#tnNeedle').style.opacity='.35';t.classList.remove('ok');TuneStr.draw(-1);return}
    const m=x.m,q=Math.round(x.cents/2)*2,c=Math.max(-50,Math.min(50,q)),rc=q;      /* rounded to steps of 2 cents: the needle rests instead of twitching */
    okState=okState?Math.abs(x.cents)<=4:Math.abs(x.cents)<=2;const inTune=okState;      /* in tune from 2 cents, stays until 4: no flicker at the edge */
    $('#tnName').textContent=ET.noteName(((m%12)+12)%12,SP);$('#tnOct').textContent=Math.floor(m/12)-1;
    $('#tnHz').textContent=x.f.toFixed(1)+' Hz';
    $('#tnNeedle').style.left=(50+c)+'%';$('#tnNeedle').style.opacity=held?'.3':'1';
    $('#tnCents').textContent=(rc>0?'+':'')+rc+' cents';
    t.classList.toggle('ok',inTune&&!held);
    TuneStr.draw(x.idx,inTune&&!held);
    msg(held?'Held':inTune?'In tune':x.cents<0?'Too low. Tighten the string.':'Too high. Loosen the string.');
  };
  const vocalView=(n,st)=>{
    const t=$('#tune');t.classList.remove('held');shown=!!n;
    if(!n){$('#tnName').textContent='–';$('#tnOct').textContent='';$('#tnConf').textContent='';$('#tnNeedle').style.opacity='.35';t.classList.remove('ok');return}
    $('#tnName').textContent=n.name;$('#tnOct').textContent=n.octave;
    $('#tnConf').textContent=st.confidence+'%';
    const c=Math.max(-50,Math.min(50,st.cents));
    $('#tnNeedle').style.left=(50+c)+'%';$('#tnNeedle').style.opacity='1';
  };
  /* Auto: listen to what is being played and switch the mode by itself (voice -> Vocal, string -> Guitar or Bass).
     Only plucked-looking sounds count as strings; a held tone with no decay (organ, synth, whistling) is treated like a voice. */
  const SC=ET.createSourceClassifier();
  let autoOn=true;
  try{const a=localStorage.getItem('evotune.auto');if(a!=null)autoOn=a==='1'}catch(e){}
  const MID_BASS=32.5,MID_GUITAR=50.5;                     /* below ~50 Hz can only be bass; above ~150 Hz is treated as guitar; between: keep what we have */
  let pend=null,pendAt=0;                                          /* a decision that needs a second matching note before it switches the mode */
  const autoFeed=(now,b,loud,r)=>{
    let m=r?ET.freqToMidi(r.freq):null;
    if(m==null&&loud){const x=ET.detectPitch(b,TuneMic.sampleRate,MODE.chromatic);if(x&&x.clarity>=0.6)m=ET.freqToMidi(x.freq)}   /* the mode's own range may be too narrow */
    const d=SC.update(now,ET.rms(b.subarray(b.length-512)),m);
    if(!d)return;
    let to=d.kind==='voice'?'vocal':d.midi<MID_BASS?'bass':d.midi>=MID_GUITAR?'guitar':(mode==='bass'?'bass':'guitar');
    const sure=d.kind==='string'?(d.slopeDbPerS<=-12&&d.wobbleCents<5):(d.slopeDbPerS>=-4&&d.wobbleCents>=6);
    $('#tnDbg').textContent='Auto: '+d.kind+(sure?'':' (unsure)')+' · attack '+Math.round(d.attackMs)+' ms · '+Math.round(d.slopeDbPerS)+' dB/s · wobble '+d.wobbleCents.toFixed(1)+' c · '+Math.round(TuneMic.sampleRate)+' Hz';
    if(to===mode){pend=null;return}
    const free=d.kind==='voice'&&mode!=='guitar'&&mode!=='bass';   /* leaving Chromatic/Vocal for Vocal costs nothing: no need to wait */
    if(pend&&now-pendAt>6000)pend=null;
    if(!sure&&!free&&pend!==to){pend=to;pendAt=now;return}      /* not sure: wait for a second note that agrees (a string tuner must not flip to Vocal on one odd note) */
    pend=null;
    if(to!==mode)setMode(to,true);
  };
  const setAuto=on=>{autoOn=on;SC.reset();$('#tnAuto').classList.toggle('on',on);$('#tnAuto').setAttribute('aria-pressed',on);if(!on)$('#tnDbg').textContent='';try{localStorage.setItem('evotune.auto',on?'1':'0')}catch(e){}};
  $('#tnAuto').onclick=()=>setAuto(!autoOn);
  const setMode=(m,fromAuto)=>{
    if(m===mode)return;mode=m;VT.release();lastShown=null;sShown=null;sHist=[];SMS.reset();SMC.reset();if(m==='guitar'||m==='bass')TuneStr.setMode(m);hist=[];view(null);vocalView(null);
    $('#tune').dataset.mode=m;
    document.querySelectorAll('#tnModes button[data-m]').forEach(x=>{const on=x.dataset.m===m;x.classList.toggle('on',on);x.setAttribute('aria-selected',on)});
    if(!fromAuto)try{localStorage.setItem('evotune.mode',m)}catch(e){}
  };
  document.querySelectorAll('#tnModes button[data-m]:not(:disabled)').forEach(x=>x.addEventListener('click',()=>{if(autoOn)setAuto(false);setMode(x.dataset.m)}));   /* choosing a mode by hand turns Auto off */
  $('#tune').dataset.mode='chromatic';
  setAuto(autoOn);
  if(!autoOn)try{const m=localStorage.getItem('evotune.mode');if(m&&MODE[m])setMode(m)}catch(e){}   /* with Auto on, start neutral (Chromatic) and let the sound decide */
  /* The microphone starts by itself. If the browser blocks it, tapping the screen tries again. iOS also needs a
     touch before audio may run, so the first touch resumes it. */
  const begin=async()=>{
    try{await TuneMic.start();await TuneMic.resume()}
    catch(e){msg(e&&e.name==='NotAllowedError'?'Microphone is blocked. Allow it in the browser or iOS Settings, then tap the screen.':e&&e.message==='nomic'?'This browser has no microphone access.':'No microphone found. Tap the screen to retry.');return false}
    if(!raf){hist=[];tick()}
    msg(TuneMic.running?'Listening…':'Tap the screen to start listening.');
    return true};
  $('#tune').addEventListener('pointerdown',async()=>{if(!TuneMic.on)await begin();else if(!TuneMic.running){await TuneMic.resume();msg('Listening…')}},{passive:true});
  $('#tnLib').onclick=()=>{window.__tuneFirst=0;show('list')};
  begin();
})();
