/* EvoTune: tuner screen (Chromatic, Vocal, Guitar and Bass modes). Detection maths lives in src/core (pitch.js, notes.js, vocal.js). */
(()=>{
  const $=s=>document.querySelector(s);
  const needleCol=c=>{const S=[[-50,[47,107,255]],[-33,[98,160,255]],[-16,[232,180,138]],[0,[255,154,46]],[14,[255,200,61]],[30,[255,106,46]],[50,[255,45,61]]];c=Math.max(-50,Math.min(50,c));for(let i=0;i<S.length-1;i++){const[a,ca]=S[i],[b,cb]=S[i+1];if(c>=a&&c<=b){const t=(c-a)/(b-a);return 'rgb('+ca.map((x,k)=>Math.round(x+(cb[k]-x)*t)).join(',')+')'}}return '#ff9a2e'};
  const BARS=21,bars=[];
  /* neon bars: tall in the middle, dipping, then rising again toward both ends (but never above the middle) */
  (()=>{const box=$('#tnMeter .bars');for(let i=0;i<BARS;i++){const t=(i-(BARS-1)/2)/((BARS-1)/2),a=Math.abs(t),mid=Math.exp(-Math.pow(a/0.26,2)),edge=a>0.5?0.72*Math.pow((a-0.5)/0.5,1.6):0,h=0.28+0.72*Math.max(mid,edge),e=document.createElement('i');e.style.setProperty('--h',h.toFixed(3));e.style.setProperty('--col',needleCol(t*50));box.append(e);bars.push(e)}})();
  /* The bars fill from the middle (in tune) out to where the note is: a little flat lights a few bars on the left, very flat lights all of the left side, the same
     for sharp on the right. The filled bars take the colour of the reading (blue when flat, green near tune, red when sharp). */
  const litBars=(c,op)=>{
    const mid=(BARS-1)/2,k=Math.round((Math.max(-45,Math.min(45,c))+45)/90*(BARS-1)),lo=Math.min(k,mid),hi=Math.max(k,mid),box=$('#tnMeter .bars');
    bars.forEach((e,i)=>{e.className=op==null?'':(i>=lo&&i<=hi)?(i===k?'on tip':'on'):''});
    box.style.setProperty('--fill',op==null?'transparent':needleCol(c));box.style.opacity=op==null?1:op;
  };
  const setNeedle=(c,op)=>{const n=$('#tnNeedle');n.style.setProperty('--c',c);n.style.setProperty('--col',needleCol(c));n.style.opacity=op;$('#tnMeter').style.setProperty('--col',needleCol(c));litBars(c,op)};
  const idleMeter=()=>{$('#tnNeedle').style.opacity='.35';litBars(0,null)};
  window.__tuneMeter={set:setNeedle,idle:idleMeter};                      /* Drum mode (54-tune-drum.js) draws on the same meter */
  $('#tnMeter').addEventListener('click',()=>{PREF.meter=PREF.meter==='bars'?'needle':'bars';prefSave();applyMeter();if(typeof settingsRender==='function'&&$('#settings').classList.contains('on'))settingsRender()});
  /* vocal looks at the newest 2048 samples only (about 43 ms): quicker for fast singing; clarity is more forgiving */
  const MODE={chromatic:{minHz:40,maxHz:1500,clarity:0.6,refine:true},vocal:{minHz:65,maxHz:1100,clarity:0.5,win:2048},
    chord:{},drum:{},rta:{},spl:{},
    guitar:{minHz:45,maxHz:700,clarity:0.7,refine:true},bass:{minHz:28,maxHz:400,clarity:0.65,refine:true}};   /* guitar/bass: window comes from the lowest string */
  const VT=ET.createVocalTracker({autoLock:false});   /* follows the voice all the time */
  let lastShown=null,lastShownAt=0;
  let mode='chromatic',raf=0,lastGood=0,hist=[],shown=false;
  /* instruments get a smoother: jittery readings settle into a calm value so the needle can rest */
  const SMC=ET.createPitchSmoother(),SMS=ET.createPitchSmoother();let okState=false;
  const HOLD_MS=350;     /* very sensitive: speech and quiet singing count */
  let floor=0.0015;                                   /* running estimate of the room noise level */
  const HOLD=10000,SOFT=2500;                          /* after the sound stops the last note stays on screen for HOLD. For the first SOFT it looks exactly as when playing (no dimming, no change: a short gap or a decaying note never makes it blink); then it fades gently, and after HOLD it clears */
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
    if(window.__chartRedraw)window.__chartRedraw();
    $('#tnSpB').textContent=SP.mode==='sharp'?'C♯':SP.mode==='flat'?'D♭':'C♯/D♭';
  };
  window.__tuneSP=()=>SP;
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
    if(!n){$('#tnName').textContent='–';$('#tnOct').textContent='';$('#tnHz').textContent='';$('#tnCents').textContent='';idleMeter();t.classList.remove('ok');return}
    $('#tnName').textContent=n.name;$('#tnOct').textContent=n.octave;
    $('#tnHz').textContent=f.toFixed(1)+' Hz';
    const c=Math.max(-50,Math.min(50,cents));
    setNeedle(c,1);
    $('#tnCents').textContent=(c>0?'+':'')+Math.round(c)+' cents';
    okState=okState?Math.abs(cents)<=5:Math.abs(cents)<=3;t.classList.toggle('ok',okState);      /* green from 3 cents, until 5: the colour does not flicker at the edge */
  };
  /* Quiet gate. Real noise is rejected by the clarity test (noise scores far below it), so the gate stays very low
     and only learns the room from frames where no pitch was found. It never follows a held note, and it is capped. */
  const gate=()=>Math.max(0.0008,Math.min(floor*1.3,0.002));
  const learn=(l,voiced)=>{if(!voiced)floor+=(l-floor)*(l<floor?0.2:0.01)};
  let paused=false,wantMic=false,pdAt=0;
  const tick=()=>{
    raf=requestAnimationFrame(tick);
    const on=$('#tune').classList.contains('on')&&!document.hidden;
    if(!on){if(!paused&&TuneMic.on){paused=true;TuneMic.pause()}return}
    if(paused){paused=false;TuneMic.resume()}
    const b=TuneMic.read();if(!b)return;
    if(window.__chartOn)return;                       /* the chart is playing a chord: the mic would only hear that */
    const now=performance.now(),lv=ET.rms(b.subarray(b.length-2048)),g=gate();
    if(window.TunePerf)window.TunePerf.sample(now);
    if(mode==='chord'){chordFrame(now,b,lv>g);return}
    if(mode==='spl'){if(autoOn)setAuto(false);if(window.TuneSpl)window.TuneSpl.frame(now,b,TuneMic.sampleRate);return}
    if(mode==='rta'){if(autoOn)setAuto(false);if(window.TuneRta)window.TuneRta.frame(now,b,TuneMic.sampleRate);return}
    if(mode==='drum'){if(autoOn)setAuto(false);if(window.TuneDrum)window.TuneDrum.frame(now,b,TuneMic.sampleRate);return}   /* hits, not steady notes: Drum has its own listener */
    if(window.TunePerf&&window.TunePerf.tier){if(now-pdAt<32)return;pdAt=now}   /* light setting: the pitch is read ~30 times a second instead of every display frame */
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
      if(shown&&now-lastGood<holdMs()){if(now-lastGood>SOFT)$('#tune').classList.add('held')}   /* keep the last note on screen: unchanged at first, then fading */
      else{view(null);msg(lv>g?'Not sure yet…':'Listening…')}
    }
  };
  /* Vocal mode: one calm note, big confidence %, thin cents bar, Lock / Release. */
  /* Guess Do from what is sung: every tracked note adds its length to a pitch-class histogram (it slowly forgets, ~30 s), and the
     histogram is matched against major/minor key profiles. Only an estimate: it needs a few seconds of singing and says how sure it is. */
  const dHist=new Float64Array(12),dRound=new Float64Array(12);let dLast=0,dShow=0,dRes=null;
  const feedDo=(now,midi,conf)=>{
    const dt=Math.min(120,now-dLast);dLast=now;if(dt<=0)return;
    const k=Math.exp(-dt/45000),w=dt/1000*Math.max(.3,Math.min(1,(conf||60)/100));
    for(let i=0;i<12;i++){dHist[i]*=k;dRound[i]*=k}
    ET.addNote(dHist,midi,w);dRound[(((Math.round(midi))%12)+12)%12]+=w;
  };
  const doName=p=>window.__chartName?window.__chartName(p):ET.noteName(p,SP);
  const scaleNames=p=>window.__chartScale?window.__chartScale(p):ET.scalePcs(p).map(x=>ET.noteName(x,SP));
  const nm=p=>ET.noteName(p,SP);
  const pcIn=(d,pc)=>{const i=ET.scalePcs(d).indexOf(pc);return i<0?nm(pc):scaleNames(d)[i]};
  const drawDo=()=>{
    const box=$('#tnDo');let w=0;for(const x of dRound)w+=x;
    const r=w>=1.5?ET.analyzeDo(dRound,dHist):null;dRes=r;
    if(!r||r.sung.length<2){$('#tnDoSung').textContent='';$('#tnDoChips').innerHTML='';$('#tnDoS').textContent=w<0.3?'Sing a few notes and I will work out which keys are possible.':'Listening to your notes…';$('#tnDoWhy').hidden=true;box.classList.add('weak');return}
    $('#tnDoSung').textContent='You sang: '+r.sung.map(nm).join(' ');
    const html=r.fits.slice(0,5).map((f,i)=>'<button type="button" data-pc="'+f.doPc+'" class="'+(i===0?'best':'')+'">'+doName(f.doPc)+'<small>'+Math.round(f.confidence*100)+'%</small></button>').join('')+(r.fits.length>5?'<span class="more">+'+(r.fits.length-5)+'</span>':'');
    if($('#tnDoChips').dataset.h!==html){$('#tnDoChips').dataset.h=html;$('#tnDoChips').innerHTML=html}
    box.classList.toggle('weak',r.fits.length>3&&r.fits[0].confidence<.5);
    const hs=r.hints.slice(0,4).map(h=>pcIn(h.doPc,h.pc)+' → '+doName(h.doPc)).join(' · ');
    $('#tnDoS').textContent=r.approx?'No single key holds every note – closest fits shown':r.fits.length===1?'Only '+doName(r.fits[0].doPc)+' major holds all of them':(hs?'Not sure yet. Sing '+hs:'Several keys hold all of them');
    $('#tnDoWhy').hidden=false;
  };
  $('#tnDoChips').onclick=e=>{const b=e.target.closest('button');if(b&&window.__chartSetKey)window.__chartSetKey(+b.dataset.pc)};
  $('#tnDoClr').onclick=()=>{dHist.fill(0);dRound.fill(0);drawDo()};
  const whyOpen=o=>{$('#tnW').hidden=!o;$('#tnWBg').hidden=!o;if(!o||!dRes)return;
    const r=dRes,list=(d)=>doName(d)+' major = '+scaleNames(d).join(' ');
    $('#tnWL').innerHTML='<p class="wSung">You sang <b>'+r.sung.map(nm).join(' ')+'</b></p>'
      +r.fits.map(f=>'<div class="wRow ok"><b>✓ '+doName(f.doPc)+'</b><span>'+(f.out.length?'almost: '+f.out.map(nm).join(', ')+' is not in it. ':'every note you sang is in it. ')+list(f.doPc)+'</span></div>').join('')
      +r.excluded.map(x=>'<div class="wRow no"><b>✗ '+doName(x.doPc)+'</b><span>'+x.out.slice(0,3).map(nm).join(', ')+(x.out.length>3?' +'+(x.out.length-3):'')+' is not in '+doName(x.doPc)+' major. '+scaleNames(x.doPc).join(' ')+'</span></div>').join('');
  };
  $('#tnDoWhy').onclick=()=>whyOpen(true);$('#tnWX').onclick=$('#tnWBg').onclick=()=>whyOpen(false);
  let okV=false;
  const vocalFrame=(now,r,loud)=>{
    const a4=+$('#tnRef').value||440;
    const st=VT.update(now,r?ET.freqToMidi(r.freq,a4):null,r?r.clarity:0);
    const t=$('#tune');
    if(st.midi!=null){
      /* sound present: always follow the voice, whatever it does */
      const n=ET.nearestNote(ET.midiToFreq(st.midi,a4),a4,SP);
      lastShown={n,st};lastShownAt=now;
      if(st.status!=='unsure')feedDo(now,st.midi,st.confidence);
      if(now>=dShow){dShow=now+400;drawDo()}
      vocalView(n,st);
      okV=st.status==='tracking'&&(okV?Math.abs(st.cents)<=8:Math.abs(st.cents)<=5);t.classList.toggle('ok',okV);
      msg(st.status==='unsure'?'Not sure yet…':'');
      return}
    /* no sound: keep the last note on screen (dimmed) for the Hold time, then clear */
    if(lastShown&&now-lastShownAt<holdMs()){if(now-lastShownAt>SOFT)t.classList.add('held');return}      /* nothing is redrawn: the note stays exactly as it was, then fades */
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
    if(sShown&&now-sGood<holdMs()){if(now-sGood>SOFT)stringView(sShown,true);return}
    sShown=null;sHist=[];SMS.reset();okState=false;stringView(null);msg(loud?'Not sure yet…':'Pluck a string…');
  };
  const stringView=(x,held)=>{
    const t=$('#tune');t.classList.toggle('held',!!held);
    if(!x){$('#tnName').textContent='–';$('#tnOct').textContent='';$('#tnHz').textContent='';$('#tnCents').textContent='';idleMeter();t.classList.remove('ok');TuneStr.draw(-1);return}
    const m=x.m,q=Math.round(x.cents/2)*2,c=Math.max(-50,Math.min(50,q)),rc=q;      /* rounded to steps of 2 cents: the needle rests instead of twitching */
    okState=okState?Math.abs(x.cents)<=4:Math.abs(x.cents)<=2;const inTune=okState;      /* in tune from 2 cents, stays until 4: no flicker at the edge */
    $('#tnName').textContent=ET.noteName(((m%12)+12)%12,SP);$('#tnOct').textContent=Math.floor(m/12)-1;
    $('#tnHz').textContent=x.f.toFixed(1)+' Hz';
    setNeedle(c,held?.3:1);
    $('#tnCents').textContent=(rc>0?'+':'')+rc+' cents';
    t.classList.toggle('ok',inTune&&!held);
    TuneStr.draw(x.idx,inTune&&!held);
    msg(held?'Held':inTune?'In tune':x.cents<0?'Too low. Tighten the string.':'Too high. Loosen the string.');
  };
  const vocalView=(n,st)=>{
    const t=$('#tune');t.classList.remove('held');shown=!!n;
    if(!n){$('#tnName').textContent='–';$('#tnOct').textContent='';$('#tnConf').textContent='';idleMeter();t.classList.remove('ok');return}
    $('#tnName').textContent=n.name;$('#tnOct').textContent=n.octave;
    $('#tnConf').textContent=st.confidence+'%';
    const c=Math.max(-50,Math.min(50,st.cents));
    setNeedle(c,1);
  };
  /* Auto: listen to what is being played and switch the mode by itself (voice -> Vocal, string -> Guitar or Bass).
     Only plucked-looking sounds count as strings; a held tone with no decay (organ, synth, whistling) is treated like a voice. */
  const SC=ET.createSourceClassifier();
  const CA=ET.createChordAnalyzer();
  let autoOn=true;
  try{const a=localStorage.getItem('evotune.auto');if(a!=null)autoOn=a==='1'}catch(e){}
  const MID_BASS=32.5,MID_GUITAR=50.5;                     /* below ~50 Hz can only be bass; above ~150 Hz is treated as guitar; between: keep what we have */
  let pend=null,pendAt=0;                                          /* a decision that needs a second matching note before it switches the mode */
  const autoFeed=(now,b,loud,r)=>{
    let m=r?ET.freqToMidi(r.freq):null;
    if(m==null&&loud){const x=ET.detectPitch(b.subarray(b.length-4096),TuneMic.sampleRate,MODE.chromatic);if(x&&x.clarity>=0.6)m=ET.freqToMidi(x.freq)}   /* the mode's own range may be too narrow */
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
  /* Chord mode: chord + confidence, a separate 7th suggestion, the 3 closest candidates, and the key (2-3 candidates; tap one to fix it). */
  let chNext=0,chLast=null,chAt=0,keyPick=null,chHeld=false;
  const QN={'':'','m':'m','dim':'dim','aug':'aug','sus4':'sus4','sus2':'sus2','7':'7','maj7':'maj7','m7':'m7'};
  const cname=c=>ET.noteName(c.root,SP)+QN[c.q];
  const kname=k=>ET.noteName(k.tonic,SP)+(k.mode==='minor'?' minor':' major');
  /* Lock: the chord on screen only changes once a chord is really established. Until the analyzer is at least LOCK sure
     it shows its best guess dimmed ("Listening"); then it locks and stays put, and a different chord has to be about as sure for ~0.4 s to replace it. */
  const LOCK=0.50,LOCK_CHANGE=0.50;                                      /* locking needs 70%; replacing a locked chord needs 55% held ~0.4 s, so real chord changes still come through */
  let lock=null,lkId='',lkN=0,wasSilent=true;
  const chordFrame=(now,b,loud)=>{
    if(autoOn){setAuto(false)}                                          /* Auto only chooses among Vocal/Guitar/Bass */
    CA.setA4(+$('#tnRef').value||440);
    if(now<chNext||chHeld)return;chNext=now+(window.TunePerf&&window.TunePerf.tier?140:90);msg('');
    if(wasSilent&&loud){CA.resetChord();lock=null;lkId='';lkN=0}      /* new sound after a pause: start listening fresh */
    const st=CA.push(b.subarray(b.length-16384),TuneMic.sampleRate);
    wasSilent=st.silent;
    const t=$('#tune');
    if(st.chord&&!st.silent){
      const id=st.chord.root+':'+st.chord.q;
      const isLock=lock&&lock.root===st.chord.root&&lock.q===st.chord.q;
      if(isLock){lock.conf=Math.max(st.confidence,lock.conf*.9);lkId='';lkN=0}   /* same chord keeps the lock */
      else if(st.confidence>=(lock?LOCK_CHANGE:LOCK)){lkN=lkId===id?lkN+1:1;lkId=id;if(lkN>=(lock?3:2)){lock={root:st.chord.root,q:st.chord.q,conf:st.confidence};lkId='';lkN=0}}
      else{lkId='';lkN=0}
      chLast=st;chAt=now;t.classList.remove('held');
      drawChord(lock?{chord:lock,confidence:lock.conf,candidates:[],locked:true}:{chord:st.chord,confidence:st.confidence,candidates:st.candidates,locked:false});
    }
    else if(chLast&&now-chAt<holdMs()){if(now-chAt>SOFT)t.classList.add('held')}
    else{chLast=null;lock=null;t.classList.remove('held');drawChord(null);msg('Listening…')}
    drawKeys(st.keys);
  };
  const drawChord=v=>{
    const box=$('#tnChord');
    if(!v){box.classList.remove('tent');$('#tnCh').textContent='–';$('#tnChSub').textContent='';$('#tnChSug').textContent='';$('#tnChCand').innerHTML='';return}
    box.classList.toggle('tent',!v.locked);
    $('#tnCh').textContent=cname(v.chord);
    const pct=Math.round(v.confidence*100);
    $('#tnChSub').textContent=v.locked?pct+'% · locked':'Listening… '+pct+'%';
    $('#tnChSug').textContent='';
    const cs=v.candidates.find(c=>c.root===v.chord.root&&c.q===v.chord.q);
    $('#tnChCand').innerHTML=v.locked||!cs?'':v.candidates.filter(c=>!(c.root===v.chord.root&&c.q===v.chord.q)&&c.score>cs.score-0.1).slice(0,2).map(c=>'<span>'+cname(c)+'</span>').join('');
  };
  let keyHtml='';
  const drawKeys=ks=>{
    let list=ks.slice(0,3);
    if(keyPick&&!list.some(k=>k.tonic===keyPick.tonic&&k.mode===keyPick.mode))list=[keyPick,...list.slice(0,2)];
    const h=list.map((k,i)=>'<button type="button" data-t="'+k.tonic+'" data-m="'+k.mode+'" class="'+((keyPick?(keyPick.tonic===k.tonic&&keyPick.mode===k.mode):i===0)?'on':'')+'">'+kname(k)+'<small>'+(keyPick&&keyPick.tonic===k.tonic&&keyPick.mode===k.mode?'yours':i===0?'best guess':'also possible')+'</small></button>').join('')||'<span style="color:var(--mut);font-size:13px">Listening for the key…</span>';
    if(h!==keyHtml){keyHtml=h;$('#tnKey').innerHTML=h}
  };
  $('#tnKey').onclick=e=>{const b=e.target.closest('button');if(!b)return;const k={tonic:+b.dataset.t,mode:b.dataset.m};keyPick=keyPick&&keyPick.tonic===k.tonic&&keyPick.mode===k.mode?null:k;keyHtml='';drawKeys(CA.state.keys)};
  $('#tnChHold').onclick=()=>{chHeld=!chHeld;$('#tnChHold').classList.toggle('on',chHeld);$('#tnChHold').setAttribute('aria-pressed',chHeld);$('#tnChHold').textContent=chHeld?'Held':'Hold'};
  $('#tnKeyRst').onclick=()=>{CA.resetKey();CA.resetChord();lock=null;lkId='';lkN=0;keyPick=null;keyHtml='';chLast=null;drawChord(null);drawKeys([])};
  const setMode=(m,fromAuto)=>{
    if(m!=='vocal'&&window.__chartStop)window.__chartStop();
    if(m===mode)return;mode=m;VT.release();lastShown=null;sShown=null;sHist=[];SMS.reset();SMC.reset();if(m==='chord'){CA.resetChord();chHeld=false;$('#tnChHold').classList.remove('on');$('#tnChHold').textContent='Hold'}if(m==='guitar'||m==='bass')TuneStr.setMode(m);hist=[];view(null);vocalView(null);
    $('#tune').dataset.mode=m;if(window.TuneDrum)window.TuneDrum.mode(m==='drum');if(window.TuneRta)window.TuneRta.mode(m==='rta');if(window.TuneSpl)window.TuneSpl.mode(m==='spl');
    document.querySelectorAll('#tnModes button[data-m]').forEach(x=>{const on=x.dataset.m===m||(m==='spl'&&x.dataset.m==='rta');x.classList.toggle('on',on);x.setAttribute('aria-selected',on)});
    if(!fromAuto)try{localStorage.setItem('evotune.mode',m)}catch(e){}
  };
  document.querySelectorAll('#tnModes button[data-m]:not(:disabled)').forEach(x=>x.addEventListener('click',()=>{if(autoOn)setAuto(false);setMode(x.dataset.m)}));   /* choosing a mode by hand turns Auto off */
  $('#tune').dataset.mode='chromatic';
  setAuto(autoOn);
  if(!autoOn)try{const m=localStorage.getItem('evotune.mode');if(m&&MODE[m])setMode(m)}catch(e){}   /* with Auto on, start neutral (Chromatic) and let the sound decide */
  /* The microphone starts by itself. If the browser blocks it, tapping the screen tries again. iOS also needs a
     touch before audio may run, so the first touch resumes it. */
  const MIC_MSG={recovering:'Reconnecting the microphone…',blocked:'Microphone is blocked. Allow it in the browser or iOS Settings, then tap the screen.',nodevice:'No microphone found. Plug one in, or tap the screen to retry.',unsupported:'This browser has no microphone access.',silent:'The microphone sends no sound. Make sure nothing covers it.'};
  TuneMic.subscribe(s=>{if(s==='live')msg('Listening…'+(TuneMic.deviceLabel?' · '+TuneMic.deviceLabel:''));else if(MIC_MSG[s])msg(MIC_MSG[s])});
  /* EvoMic brings the microphone back by itself (ended track, suspended audio, background, calls, dead stream) and listens for taps. */
  const begin=async()=>{await TuneMic.start();if(!raf){hist=[];tick()}};
  $('#tnLib').onclick=()=>settingsOpen();
  window.__tuneRun={start:begin,stop:()=>{cancelAnimationFrame(raf);raf=0;paused=false;TuneMic.stop()}};   /* EvoTune inside another app (tools/build-embed.mjs) starts and stops the microphone with its page */
  if(!window.__EMBED_HOST)begin();
})();
