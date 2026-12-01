/* Chord family chart (Vocal tab): a piano-shaped chart of the chords of a major key. Tap = play (one chord at a time),
   tap again = stop, long-press = change that chord's quality. Do (the key) is set by hand. Sound: pipe-organ style synth. */
(()=>{
  const LET=['C','D','E','F','G','A','B'],NAT=[0,2,4,5,7,9,11],STEP=[0,2,4,5,7,9,11];
  /* slots: d = semitones above Do, deg = scale degree (0..6, or -1 = flat 7), q = default quality, k = piano position */
  const WHITE=[{d:0,deg:0,q:''},{d:2,deg:1,q:'m'},{d:4,deg:2,q:'m'},{d:5,deg:3,q:''},{d:7,deg:4,q:''},{d:9,deg:5,q:'m'},{d:11,deg:6,q:'dim'}];
  const BLACK=[{b:0,d:9,deg:5,q:'7'},{b:1,d:11,deg:6,q:'7'},{b:3,d:2,deg:1,q:'7'},{b:4,d:4,deg:2,q:'7'},{b:5,d:10,deg:-6,q:''}];   /* b = boundary between white keys b and b+1 */
  const QS=[['','major'],['m','minor'],['dim','diminished'],['aug','augmented'],['7','dominant 7'],['maj7','major 7'],['m7','minor 7']];
  const IV={'':[0,4,7],m:[0,3,7],dim:[0,3,6],aug:[0,4,8],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10]};
  let key=0,over={},playing=null,sheetFor=null;
  try{const k=localStorage.getItem('evotune.chartKey');if(k!=null)key=((+k%12)+12)%12;over=JSON.parse(localStorage.getItem('evotune.chartQ')||'{}')||{}}catch(e){}
  const save=()=>{try{localStorage.setItem('evotune.chartKey',key);localStorage.setItem('evotune.chartQ',JSON.stringify(over))}catch(e){}};
  const SP=()=>(window.__tuneSP?window.__tuneSP():{mode:'sharp',custom:{}});
  const nn=pc=>ET.noteName(pc,SP());
  /* spell a chord root by the key: keep the scale letters (G major gives F#, not Gb) and flatten the 7th for the Bb-style chord.
     The tonic honours the accidentals setting, unless that makes a silly key (A# major would need B# and C##: it becomes Bb). */
  function degName(tn,tonicPc,d,deg){
    const L=LET.indexOf(tn[0]);if(L<0)return null;
    const di=deg<0?6:deg,pc=(tonicPc+d)%12;
    let acc=pc-NAT[(L+di)%7];acc=((acc+18)%12)-6;
    return {n:LET[(L+di)%7]+(acc===1?'#':acc===-1?'b':acc===0?'':'?'),odd:Math.abs(acc)>1||/^(E#|B#|Cb|Fb)/.test(LET[(L+di)%7]+(acc===1?'#':acc===-1?'b':''))};
  }
  function tonicName(pc){
    const user=nn(pc),alts=[user];
    for(const x of [ET.SHARP[pc],ET.FLAT[pc]])if(!alts.includes(x))alts.push(x);
    let best=user,bw=1e9;
    for(const c of alts){let w=0;for(let i=0;i<7;i++){const r=degName(c,pc,STEP[i],i);if(!r||r.n.includes('?'))w+=9;else if(r.odd)w++}if(w<bw){bw=w;best=c}}
    return best;
  }
  function spell(d,deg){
    const tn=tonicName(key),r=degName(tn,key,d,deg);
    return r&&!r.n.includes('?')?r.n:nn((key+d)%12);
  }
  const qOf=(id,def)=>over[id]!==undefined?over[id]:def;
  const label=(r,q)=>r+(q==='dim'?'°':q);
  const slots=()=>[...WHITE.map((s,i)=>({...s,id:'w'+i,black:false,i})),...BLACK.map((s,i)=>({...s,id:'b'+i,black:true,i}))];
  const $$=s=>document.querySelector(s);

  function draw(){
    const kb=$$('#tnKeyBtn');if(kb)kb.textContent='Do = '+tonicName(key);
    const sb=$$('#tnSndBtn');if(sb)sb.textContent=curSnd().name;
    const w=$$('#tnPw'),b=$$('#tnPb');if(!w)return;
    const html=(arr,black)=>arr.map((s,i)=>{const id=(black?'b':'w')+i,q=qOf(id,s.q),r=spell(s.d,s.deg);
      const st=black?'grid-column:'+(s.b+1)+';':'';
      return '<button type="button" class="k'+(black?' bk':'')+(playing===id?' on':'')+(over[id]!==undefined?' ed':'')+'" data-id="'+id+'" data-r="'+(tonicMidi()+s.d)+'" data-q="'+q+'" style="'+st+'">'+label(r,q)+'</button>'}).join('');
    w.innerHTML=html(WHITE,false);b.innerHTML=html(BLACK,true);
  }

  /* ---- sound. Organ = a small synth (fundamental + 2nd + 4th + a soft 3rd partial). The others are General MIDI instruments
     (FluidR3 / GeneralUser GS samples, looped so a chord can be held as long as you like), loaded from /sounds the first time they are picked. ---- */
  const SND=[
    {id:'organ',name:'Organ',note:'pipe organ, long sustain'},
    {id:'strings',name:'Strings',note:'string ensemble',layers:[{f:'strings',a:.4,r:.8,g:1}]},
    {id:'pad',name:'Piano + Pad',note:'piano into a soft pad',layers:[{f:'piano',a:.004,r:.6,g:1,dec:1.4,floor:.06},{f:'pad',a:.8,r:1.1,g:1.1}]},
    {id:'brass',name:'Brass',note:'brass section',layers:[{f:'brass',a:.09,r:.35,g:1}]},
    {id:'synth',name:'Synth',note:'square lead, slightly detuned',layers:[{f:'synth',a:.02,r:.3,g:1.7,oct:12,det:[-8,8],lp:6500}]},
  ];
  let sndId='organ',loadErr=false;
  try{const x=localStorage.getItem('evotune.chartSnd');if(x&&SND.some(v=>v.id===x))sndId=x}catch(e){}
  const curSnd=()=>SND.find(v=>v.id===sndId);
  let ctx=null,out=null,voice=null,tok=0;
  function audio(){
    if(!ctx){const A=window.AudioContext||window.webkitAudioContext;ctx=new A({latencyHint:'interactive'});
      const comp=ctx.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=6;comp.attack.value=.01;comp.release.value=.2;
      out=ctx.createGain();out.gain.value=.9;out.connect(comp);comp.connect(ctx.destination)}
    if(ctx.state!=='running')ctx.resume();
    return ctx;
  }
  const banks={};
  function bank(f){return banks[f]||(banks[f]=fetch('sounds/'+f+'.json').then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).catch(e=>{delete banks[f];throw e}))}
  const zoneOf=(bk,m)=>bk.zones.find(z=>m>=z.lo&&m<=z.hi)||bk.zones.reduce((p,z)=>Math.abs(m-(z.lo+z.hi)/2)<Math.abs(m-(p.lo+p.hi)/2)?z:p);
  function zoneBuf(z){
    if(!z._p){const bin=atob(z.file),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      z._p=new Promise((ok,no)=>ctx.decodeAudioData(u.buffer,ok,no)).catch(e=>{z._p=null;throw e})}
    return z._p;
  }
  function freeBanks(keep){   /* decoded audio is big: keep it only for the sound in use */
    Object.keys(banks).forEach(f=>{if(!keep.includes(f))banks[f].then(bk=>bk.zones.forEach(z=>{z._p=null})).catch(()=>{})});
  }
  /* Close voicing that rises with the scale: the bass note of each chord sits at (Do + its distance from Do), so C Dm Em F G Am B all climb
     and nothing drops back (Do itself is placed between G2 and F#3). Above the bass, the chord is stacked close, in root position. */
  const tonicMidi=()=>(key>=7?36:48)+key;
  function voicing(rootMidi,q){
    const R=rootMidi,iv=IV[q]||IV[''],t=iv.length===4;
    const up=iv.slice(1).map(x=>R+12+x);
    return t?[R,R+12,...up]:[R,R+12,...up,R+24];
  }
  function env(g,t,a,floor,dec){
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+a);
    if(dec)g.gain.setTargetAtTime(floor,t+a,dec);
  }
  function startOrgan(root,q){
    const c=audio(),t=c.currentTime,g=c.createGain(),lp=c.createBiquadFilter();
    lp.type='lowpass';lp.frequency.value=3200;lp.Q.value=.3;
    env(g,t,.06);g.connect(lp);lp.connect(out);
    const notes=voicing(root,q),srcs=[],per=.17/Math.sqrt(notes.length);
    for(const m of notes){const f=440*Math.pow(2,(m-69)/12);
      for(const [mul,a] of [[1,1],[2,.55],[3,.18],[4,.28],[.5,m<60?.25:0]]){
        if(!a)continue;const o=c.createOscillator(),n=c.createGain();o.type='sine';o.frequency.value=f*mul;o.detune.value=(Math.random()-.5)*5;n.gain.value=a*per;o.connect(n);n.connect(g);o.start(t);srcs.push(o)}}
    return {g,srcs,lp,rel:.45};
  }
  async function startSampled(snd,root,q,my){
    const c=audio(),base=voicing(root,q);
    const bks=await Promise.all(snd.layers.map(l=>bank(l.f)));
    freeBanks(snd.layers.map(l=>l.f));
    const plan=[];
    for(let li=0;li<snd.layers.length;li++)for(const n of base){const m=n+(snd.layers[li].oct||0);plan.push({li,m,z:zoneOf(bks[li],m)})}
    await Promise.all(plan.map(p=>zoneBuf(p.z).then(b=>{p.b=b})));
    if(my!==tok)return null;                                   /* tapped something else meanwhile */
    const t=c.currentTime+.02,g=c.createGain(),lp=c.createBiquadFilter();
    lp.type='lowpass';lp.frequency.value=Math.max(...snd.layers.map(l=>l.lp||9000));lp.Q.value=.3;
    g.connect(lp);lp.connect(out);
    const lgs=snd.layers.map(l=>{const lg=c.createGain();env(lg,t,l.a,l.floor,l.dec);lg.connect(g);return lg});
    const srcs=[];
    for(const p of plan){const l=snd.layers[p.li],bk=bks[p.li],z=p.z,dets=l.det||[0];
      for(const d of dets){
        const s=c.createBufferSource();s.buffer=p.b;
        s.playbackRate.value=Math.pow(2,((100*p.m-(z.op-100*z.ct-z.ft))+d)/1200);
        if(z.ls>1&&z.ls<z.le){s.loop=true;s.loopStart=z.ls/z.sr;s.loopEnd=z.le/z.sr}
        const n=c.createGain();n.gain.value=bk.gain*l.g/Math.sqrt(dets.length);
        s.connect(n);n.connect(lgs[p.li]);s.start(t);srcs.push(s)}}
    return {g,srcs,lp,rel:Math.max(...snd.layers.map(l=>l.r))};
  }
  function stopVoice(v,fast){
    if(!v)return;const t=ctx.currentTime,rel=fast?.12:v.rel;
    v.g.gain.cancelScheduledValues(t);v.g.gain.setValueAtTime(v.g.gain.value,t);v.g.gain.linearRampToValueAtTime(0,t+rel);
    v.srcs.forEach(o=>{try{o.stop(t+rel+.05)}catch(e){}});
    setTimeout(()=>{try{v.g.disconnect();v.lp.disconnect()}catch(e){}},(rel+.2)*1000);
  }
  let offT=0;
  const mark=()=>document.querySelectorAll('#tnPiano .k').forEach(k=>k.classList.toggle('on',k.dataset.id===playing));
  function setPlaying(id,root,q){
    clearTimeout(offT);const my=++tok;
    if(voice){stopVoice(voice,!!id);voice=null}
    playing=id;mark();
    if(id){
      window.__chartOn=true;const snd=curSnd();
      if(!snd.layers){voice=startOrgan(root,q)}
      else{audio();hint('Loading…');
        startSampled(snd,root,q,my).then(v=>{if(!v)return;if(my!==tok){stopVoice(v,true);return}voice=v;loadErr=false;hint()})
          .catch(()=>{if(my===tok){loadErr=true;playing=null;mark();window.__chartOn=false;hint()}})}
    }
    else offT=setTimeout(()=>{window.__chartOn=false},700);   /* the mic hears the tail too, so detection stays quiet a moment */
  }
  function stop(){if(playing)setPlaying(null)}
  function hint(t){const h=$$('#tnPiano .pHint');if(h)h.textContent=t||(loadErr?'Could not load this sound (offline?)':'Tap = play · hold = change chord')}

  /* ---- touch: tap plays/stops, long-press edits the quality ---- */
  let pt=0,pk=null,longDone=false;
  const pd=e=>{const k=e.target.closest('.k');if(!k)return;pk=k;longDone=false;clearTimeout(pt);pt=setTimeout(()=>{longDone=true;openSheet(k.dataset.id)},480)};
  const pu=e=>{clearTimeout(pt);const k=e.target.closest('.k');if(!k||k!==pk||longDone){pk=null;return}pk=null;
    const id=k.dataset.id;if(playing===id)setPlaying(null);else setPlaying(id,+k.dataset.r,k.dataset.q)};
  const pc=()=>{clearTimeout(pt);pk=null};

  /* ---- sheets: key (Do) and chord quality ---- */
  function openSheet(id){
    const s=slots().find(x=>x.id===id);sheetFor=id;
    const r=spell(s.d,s.deg),cur=qOf(id,s.q);
    $$('#tnQH').textContent=r+' · choose the chord type';
    $$('#tnQL').innerHTML=QS.map(([q,n])=>'<button type="button" data-q="'+q+'" class="'+(q===cur?'on':'')+'">'+label(r,q)+'<small>'+n+'</small></button>').join('');
    $$('#tnQR').hidden=over[id]===undefined;
    $$('#tnQ').hidden=$$('#tnQBg').hidden=false;
  }
  const closeQ=()=>{$$('#tnQ').hidden=$$('#tnQBg').hidden=true;sheetFor=null};
  function openKey(){
    $$('#tnKL').innerHTML=[0,1,2,3,4,5,6,7,8,9,10,11].map(p=>'<button type="button" data-p="'+p+'" class="'+(p===key?'on':'')+'">'+tonicName(p)+'</button>').join('');
    $$('#tnK').hidden=$$('#tnKBg').hidden=false;
  }
  const closeK=()=>{$$('#tnK').hidden=$$('#tnKBg').hidden=true};

  function openSnd(){
    $$('#tnSL').innerHTML=SND.map(v=>'<button type="button" data-s="'+v.id+'" class="'+(v.id===sndId?'on':'')+'">'+v.name+'<small>'+v.note+'</small></button>').join('');
    $$('#tnS').hidden=$$('#tnSBg').hidden=false;
  }
  const closeS=()=>{$$('#tnS').hidden=$$('#tnSBg').hidden=true};
  function init(){
    const P=$$('#tnPiano');if(!P)return;
    P.addEventListener('pointerdown',pd);P.addEventListener('pointerup',pu);P.addEventListener('pointercancel',pc);P.addEventListener('pointerleave',pc);
    P.addEventListener('contextmenu',e=>e.preventDefault());
    $$('#tnKeyBtn').onclick=openKey;$$('#tnKX').onclick=$$('#tnKBg').onclick=closeK;
    $$('#tnKL').onclick=e=>{const b=e.target.closest('button');if(!b)return;const was=playing;key=+b.dataset.p;save();stop();draw();closeK()};
    $$('#tnSndBtn').onclick=openSnd;$$('#tnSX').onclick=$$('#tnSBg').onclick=closeS;
    $$('#tnSL').onclick=e=>{const b=e.target.closest('button');if(!b)return;sndId=b.dataset.s;try{localStorage.setItem('evotune.chartSnd',sndId)}catch(x){}
      stop();loadErr=false;draw();hint();closeS();
      const sn=curSnd();if(sn.layers)Promise.all(sn.layers.map(l=>bank(l.f))).catch(()=>{loadErr=true;hint()})};   /* start fetching right away (and saves it for offline) */
    $$('#tnQX').onclick=$$('#tnQBg').onclick=closeQ;
    $$('#tnQL').onclick=e=>{const b=e.target.closest('button');if(!b||!sheetFor)return;const s=slots().find(x=>x.id===sheetFor);
      if(b.dataset.q===s.q)delete over[sheetFor];else over[sheetFor]=b.dataset.q;save();draw();closeQ()};
    $$('#tnQR').onclick=()=>{if(sheetFor){delete over[sheetFor];save();draw()}closeQ()};
    draw();
  }
  window.__chartSetKey=pc=>{key=((pc%12)+12)%12;save();stop();draw()};window.__chartName=pc=>tonicName(pc);window.__chartScale=pc=>{const tn=tonicName(pc);return STEP.map((d,i)=>{const r=degName(tn,pc,d,i);return r&&!r.n.includes('?')?r.n:nn((pc+d)%12)})};window.__chartRedraw=draw;window.__chartStop=stop;window.__chartAudio=()=>({ctx,out});window.__chartVoicing=(k,d,q)=>{const o=key;key=k;const r=voicing(tonicMidi()+d,q);key=o;return r};
  init();
})();
