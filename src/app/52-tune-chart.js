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
    const w=$$('#tnPw'),b=$$('#tnPb');if(!w)return;
    const html=(arr,black)=>arr.map((s,i)=>{const id=(black?'b':'w')+i,q=qOf(id,s.q),r=spell(s.d,s.deg);
      const st=black?'grid-column:'+(s.b+1)+';':'';
      return '<button type="button" class="k'+(black?' bk':'')+(playing===id?' on':'')+(over[id]!==undefined?' ed':'')+'" data-id="'+id+'" data-r="'+((key+s.d)%12)+'" data-q="'+q+'" style="'+st+'">'+label(r,q)+'</button>'}).join('');
    w.innerHTML=html(WHITE,false);b.innerHTML=html(BLACK,true);
  }

  /* ---- sound: pipe-organ style. Each note = fundamental + 2nd + 4th + a soft 3rd partial, slow attack, long sustain ---- */
  let ctx=null,out=null,voice=null;
  function audio(){
    if(!ctx){const A=window.AudioContext||window.webkitAudioContext;ctx=new A({latencyHint:'interactive'});
      const comp=ctx.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=6;comp.attack.value=.01;comp.release.value=.2;
      out=ctx.createGain();out.gain.value=.9;out.connect(comp);comp.connect(ctx.destination)}
    if(ctx.state!=='running')ctx.resume();
    return ctx;
  }
  /* widest voicing: root at C3 (G2-B2 for the high keys so it stays low), root again an octave up, then the chord up at octave 5 */
  function voicing(root,q){
    const r=(root>=6?36:48)+root,iv=IV[q]||IV[''],t=iv.length===4;
    const up=iv.slice(1).map(x=>r+24+x);
    return t?[r,r+12,r+24,...up]:[r,r+12,r+24,...up,r+36];
  }
  function startChord(root,q){
    const c=audio(),t=c.currentTime,g=c.createGain(),lp=c.createBiquadFilter();
    lp.type='lowpass';lp.frequency.value=3200;lp.Q.value=.3;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+.06);
    g.connect(lp);lp.connect(out);
    const notes=voicing(root,q),oscs=[],per=.17/Math.sqrt(notes.length);
    for(const m of notes){const f=440*Math.pow(2,(m-69)/12);
      for(const [mul,a,ty] of [[1,1,'sine'],[2,.55,'sine'],[3,.18,'sine'],[4,.28,'sine'],[.5,m<60?.25:0,'sine']]){
        if(!a)continue;const o=c.createOscillator(),n=c.createGain();o.type=ty;o.frequency.value=f*mul;o.detune.value=(Math.random()-.5)*5;n.gain.value=a*per;o.connect(n);n.connect(g);o.start(t);oscs.push(o)}}
    return {g,oscs,lp};
  }
  function stopVoice(v,fast){
    if(!v)return;const t=ctx.currentTime,rel=fast?.12:.45;
    v.g.gain.cancelScheduledValues(t);v.g.gain.setValueAtTime(v.g.gain.value,t);v.g.gain.linearRampToValueAtTime(0,t+rel);
    v.oscs.forEach(o=>{try{o.stop(t+rel+.05)}catch(e){}});
    setTimeout(()=>{try{v.g.disconnect();v.lp.disconnect()}catch(e){}},(rel+.2)*1000);
  }
  let offT=0;
  function setPlaying(id,root,q){
    clearTimeout(offT);
    if(voice){stopVoice(voice,!!id);voice=null}
    playing=id;
    if(id){voice=startChord(root,q);window.__chartOn=true}
    else offT=setTimeout(()=>{window.__chartOn=false},700);   /* the mic hears the tail too, so detection stays quiet a moment */
    document.querySelectorAll('#tnPiano .k').forEach(k=>k.classList.toggle('on',k.dataset.id===playing));
  }
  function stop(){if(playing)setPlaying(null)}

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

  function init(){
    const P=$$('#tnPiano');if(!P)return;
    P.addEventListener('pointerdown',pd);P.addEventListener('pointerup',pu);P.addEventListener('pointercancel',pc);P.addEventListener('pointerleave',pc);
    P.addEventListener('contextmenu',e=>e.preventDefault());
    $$('#tnKeyBtn').onclick=openKey;$$('#tnKX').onclick=$$('#tnKBg').onclick=closeK;
    $$('#tnKL').onclick=e=>{const b=e.target.closest('button');if(!b)return;const was=playing;key=+b.dataset.p;save();stop();draw();closeK()};
    $$('#tnQX').onclick=$$('#tnQBg').onclick=closeQ;
    $$('#tnQL').onclick=e=>{const b=e.target.closest('button');if(!b||!sheetFor)return;const s=slots().find(x=>x.id===sheetFor);
      if(b.dataset.q===s.q)delete over[sheetFor];else over[sheetFor]=b.dataset.q;save();draw();closeQ()};
    $$('#tnQR').onclick=()=>{if(sheetFor){delete over[sheetFor];save();draw()}closeQ()};
    draw();
  }
  window.__chartRedraw=draw;window.__chartStop=stop;
  init();
})();
