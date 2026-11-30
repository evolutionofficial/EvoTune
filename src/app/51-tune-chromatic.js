/* EvoTune: tuner screen (Chromatic and Vocal modes). Detection maths lives in src/core (pitch.js, notes.js, vocal.js). */
(()=>{
  const $=s=>document.querySelector(s);
  /* vocal looks at the newest 2048 samples only (about 43 ms): quicker for fast singing; clarity is more forgiving */
  const MODE={chromatic:{minHz:40,maxHz:1500,clarity:0.6},vocal:{minHz:65,maxHz:1100,clarity:0.5,win:2048}};
  const VT=ET.createVocalTracker({autoLock:false});   /* follows the voice all the time; Lock is manual */
  let lastShown=null,lastShownAt=0;
  let mode='chromatic',raf=0,lastGood=0,hist=[],shown=false;
  const GAIN_MIN=0.0012,HOLD_MS=350;     /* very sensitive: speech and quiet singing count */
  let floor=0.003;                                    /* running estimate of the room noise level */
  const holdMs=()=>+$('#tnHold').value||0;
  try{const h=localStorage.getItem('evotune.hold');if(h!=null)$('#tnHold').value=h}catch(e){}
  $('#tnHold').onchange=()=>{try{localStorage.setItem('evotune.hold',$('#tnHold').value)}catch(e){}};
  /* Accidental spelling preference: sharps, flats, or custom per note. Saved on this device. */
  let SP={mode:'sharp',custom:{1:'#',3:'#',6:'#',8:'#',10:'#'}};
  try{const j=JSON.parse(localStorage.getItem('evotune.spell')||'null');if(j&&j.mode)SP={mode:j.mode,custom:Object.assign(SP.custom,j.custom||{})}}catch(e){}
  const spSave=()=>{try{localStorage.setItem('evotune.spell',JSON.stringify(SP))}catch(e){}};
  const spDraw=()=>{
    $('#tnSp').dataset.s=SP.mode;
    document.querySelectorAll('#tnSpM button').forEach(b=>b.classList.toggle('on',b.dataset.s===SP.mode));
    $('#tnSpC').innerHTML=[1,3,6,8,10].map(pc=>{const cur=ET.noteName(pc,SP);return '<button type="button" data-pc="'+pc+'">'+cur+'<small>'+ET.SHARP[pc]+' / '+ET.FLAT[pc]+'</small></button>'}).join('');
    $('#tnSpP').textContent=[0,1,2,3,4,5,6,7,8,9,10,11].map(p=>ET.noteName(p,SP)).join('  ');
    $('#tnSpB').textContent=SP.mode==='sharp'?'C♯':SP.mode==='flat'?'D♭':'C♯/D♭';
  };
  const spOpen=o=>{$('#tnSp').hidden=!o;$('#tnSpBg').hidden=!o;if(o)spDraw()};
  $('#tnSpB').onclick=()=>spOpen(true);$('#tnSpX').onclick=$('#tnSpBg').onclick=()=>spOpen(false);
  $('#tnSpM').onclick=e=>{const b=e.target.closest('button');if(!b)return;SP.mode=b.dataset.s;spSave();spDraw()};
  $('#tnSpC').onclick=e=>{const b=e.target.closest('button');if(!b)return;const pc=+b.dataset.pc;SP.custom[pc]=SP.custom[pc]==='b'?'#':'b';SP.mode='custom';spSave();spDraw()};
  spDraw();
  const msg=t=>{$('#tnMsg').textContent=t};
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
  /* The gate follows the room: a bit above the noise floor, never below GAIN_MIN. */
  const gate=l=>{floor=l<floor?l:floor+(l-floor)*0.002;return Math.max(GAIN_MIN,floor*2.5)};
  let paused=false,wantMic=false;
  const tick=()=>{
    raf=requestAnimationFrame(tick);
    const on=$('#tune').classList.contains('on')&&!document.hidden;
    if(!on){if(!paused&&TuneMic.on){paused=true;TuneMic.pause()}return}
    if(paused){paused=false;TuneMic.resume()}
    const b=TuneMic.read();if(!b)return;
    const now=performance.now(),lv=ET.rms(b),g=gate(lv);
    let r=null;
    if(lv>g){const M=MODE[mode];r=ET.detectPitch(M.win?b.subarray(b.length-M.win):b,TuneMic.sampleRate,M);if(r&&r.clarity<M.clarity)r=null}
    if(mode==='vocal')return vocalFrame(now,r,lv>g);
    if(r){
      hist.push(r.freq);if(hist.length>3)hist.shift();
      const f=[...hist].sort((a,c)=>a-c)[hist.length>>1];       /* median of the last 3 readings */
      const a4=+$('#tnRef').value||440,n=ET.nearestNote(f,a4,SP);
      lastGood=now;view(n,n.cents,f);msg('');
    }else if(now-lastGood>HOLD_MS){
      hist=[];
      if(shown&&now-lastGood<holdMs()){$('#tune').classList.add('held');msg('Held')}   /* keep the last note on screen, dimmed */
      else{view(null);msg(lv>g?'Not sure yet…':'Listening…')}
    }
  };
  /* Vocal mode: one calm note, big confidence %, thin cents bar, Lock / Release. */
  const vocalFrame=(now,r,loud)=>{
    const a4=+$('#tnRef').value||440;
    const st=VT.update(now,r?ET.freqToMidi(r.freq,a4):null,r?r.clarity:0);
    const t=$('#tune'),lockBtn=$('#tnLock');
    t.classList.toggle('locked',st.status==='locked');
    lockBtn.textContent=st.status==='locked'?'Release':'Lock';lockBtn.disabled=st.midi==null;
    if(st.midi!=null){
      /* sound present: always follow the voice, whatever it does */
      const n=ET.nearestNote(ET.midiToFreq(st.midi,a4),a4,SP);
      lastShown={n,st};lastShownAt=now;
      vocalView(n,st);
      t.classList.toggle('ok',st.status==='tracking'&&Math.abs(st.cents)<=5||st.status==='locked');
      msg(st.status==='locked'?'Locked. Tap Release for a new note.':st.status==='unsure'?'Not sure yet…':'');
      return}
    /* no sound: keep the last note on screen (dimmed) for the Hold time, then clear */
    if(lastShown&&now-lastShownAt<holdMs()){vocalView(lastShown.n,lastShown.st);t.classList.add('held');t.classList.remove('ok');msg('Held');return}
    lastShown=null;vocalView(null);msg(loud?'Not sure yet…':'Listening…');
  };
  const vocalView=(n,st)=>{
    const t=$('#tune');t.classList.remove('held');shown=!!n;
    if(!n){$('#tnName').textContent='–';$('#tnOct').textContent='';$('#tnConf').textContent='';$('#tnNeedle').style.opacity='.35';t.classList.remove('ok');return}
    $('#tnName').textContent=n.name;$('#tnOct').textContent=n.octave;
    $('#tnConf').textContent=st.confidence+'%';
    const c=Math.max(-50,Math.min(50,st.cents));
    $('#tnNeedle').style.left=(50+c)+'%';$('#tnNeedle').style.opacity='1';
  };
  const setMode=m=>{
    if(m===mode)return;mode=m;VT.release();lastShown=null;hist=[];view(null);vocalView(null);
    $('#tune').dataset.mode=m;
    document.querySelectorAll('#tnModes button').forEach(x=>{const on=x.dataset.m===m;x.classList.toggle('on',on);x.setAttribute('aria-selected',on)});
    try{localStorage.setItem('evotune.mode',m)}catch(e){}
  };
  document.querySelectorAll('#tnModes button:not(:disabled)').forEach(x=>x.addEventListener('click',()=>setMode(x.dataset.m)));
  $('#tnLock').onclick=()=>{if(VT.locked)VT.release();else VT.lock()};
  $('#tune').dataset.mode='chromatic';
  try{const m=localStorage.getItem('evotune.mode');if(m&&MODE[m])setMode(m)}catch(e){}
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
