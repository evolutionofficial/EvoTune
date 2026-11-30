/* EvoTune: tuner screen (Chromatic mode). Detection maths lives in src/core (pitch.js, notes.js). */
(()=>{
  const $=s=>document.querySelector(s);
  const MODE={chromatic:{minHz:40,maxHz:1500}};
  let mode='chromatic',raf=0,lastGood=0,hist=[],shown=false;
  const GATE=0.008,CLARITY=0.85,HOLD_MS=350;
  const holdMs=()=>+$('#tnHold').value||0;
  try{const h=localStorage.getItem('evotune.hold');if(h!=null)$('#tnHold').value=h}catch(e){}
  $('#tnHold').onchange=()=>{try{localStorage.setItem('evotune.hold',$('#tnHold').value)}catch(e){}};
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
  const tick=()=>{
    raf=requestAnimationFrame(tick);
    const b=TuneMic.read();if(!b)return;
    const now=performance.now();
    let r=null;
    if(ET.rms(b)>GATE){r=ET.detectPitch(b,TuneMic.sampleRate,MODE[mode]);if(r&&r.clarity<CLARITY)r=null}
    if(r){
      hist.push(r.freq);if(hist.length>3)hist.shift();
      const f=[...hist].sort((a,c)=>a-c)[hist.length>>1];       /* median of the last 3 readings */
      const a4=+$('#tnRef').value||440,n=ET.nearestNote(f,a4);
      lastGood=now;view(n,n.cents,f);msg('');
    }else if(now-lastGood>HOLD_MS){
      hist=[];
      if(shown&&now-lastGood<holdMs()){$('#tune').classList.add('held');msg('Held')}   /* keep the last note on screen, dimmed */
      else{view(null);msg(ET.rms(b)>GATE?'Not sure yet…':'Listening…')}
    }
  };
  const stop=()=>{cancelAnimationFrame(raf);shown=false;TuneMic.stop();view(null);$('#tnGo').textContent='Start';msg('Tap Start and allow the microphone.')};
  $('#tnGo').onclick=async()=>{
    if(TuneMic.on)return stop();
    try{await TuneMic.start()}catch(e){msg(e&&e.name==='NotAllowedError'?'Microphone is blocked. Allow it in the browser or iOS Settings, then tap Start again.':'No microphone available.');return}
    $('#tnGo').textContent='Stop';msg('Listening…');hist=[];tick();
  };
  $('#tnLib').onclick=()=>{window.__tuneFirst=0;show('list')};
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&TuneMic.on)stop()});
})();
