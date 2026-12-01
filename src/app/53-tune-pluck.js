/* EvoTune: hear a string. In Guitar and Bass mode, tapping a string button plays that string's note (it follows the tuning:
   Drop D, Drop A, a semitone down, 5-string bass, custom edits). Guitar: acoustic (steel) or electric (clean); bass: electric bass.
   General MIDI samples (FluidR3), loaded from /sounds the first time they are needed. The microphone is muted while a note rings. */
(()=>{
  const $=s=>document.querySelector(s);
  const KIND_KEY='evotune.gtrSnd',BANK={acoustic:'gtr_acoustic',electric:'gtr_electric',bass:'bass'};
  let kind='acoustic';try{const k=localStorage.getItem(KIND_KEY);if(k==='electric'||k==='acoustic')kind=k}catch(e){}
  let ctx=null,out=null,voice=null,tail=0;const banks={},bufs=new Map();
  const audio=()=>{if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;ctx=new AC({latencyHint:'interactive'});out=ctx.createGain();out.gain.value=.9;
    const comp=ctx.createDynamicsCompressor();out.connect(comp);comp.connect(ctx.destination)}
    if(ctx.state!=='running')ctx.resume().catch(()=>{});return ctx};
  const bank=f=>banks[f]||(banks[f]=fetch('sounds/'+f+'.json').then(r=>{if(!r.ok)throw new Error('sound');return r.json()}).catch(e=>{delete banks[f];throw e}));
  const zoneOf=(bk,m)=>bk.zones.find(z=>m>=z.lo&&m<=z.hi)||bk.zones.reduce((a,z)=>Math.abs(m-(z.lo+z.hi)/2)<Math.abs(m-(a.lo+a.hi)/2)?z:a);
  const decode=(c,z)=>{if(bufs.has(z))return bufs.get(z);
    const bin=atob(z.file),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
    const p=new Promise((ok,no)=>{const r=c.decodeAudioData(u.buffer,ok,no);if(r&&r.then)r.then(ok,no)});bufs.set(z,p);return p};
  const muteMic=on=>{clearTimeout(tail);if(on){window.__chartOn=true}else tail=setTimeout(()=>{if(!voice)window.__chartOn=false},700)};
  function stop(fast){
    const v=voice;voice=null;if(!v)return;const t=ctx.currentTime,rel=fast?.08:.4;
    v.g.gain.cancelScheduledValues(t);v.g.gain.setValueAtTime(v.g.gain.value,t);v.g.gain.linearRampToValueAtTime(0,t+rel);
    try{v.s.stop(t+rel+.03)}catch(e){}
    if(v.btn)v.btn.classList.remove('pl');
    muteMic(false)}
  let token=0;
  async function pluck(midi,btn){
    const my=++token,c=audio();
    stop(true);                                   /* a new tap always starts the note again */
    muteMic(true);
    try{
      const f=mode()==='bass'?BANK.bass:BANK[kind],bk=await bank(f),z=zoneOf(bk,midi),buf=await decode(c,z);
      if(my!==token){return}
      const t=c.currentTime+.01,s=c.createBufferSource(),g=c.createGain();
      s.buffer=buf;s.playbackRate.value=Math.pow(2,(100*midi-(z.op-100*(z.ct||0)-(z.ft||0)))/1200);
      if(z.ls>1&&z.ls<z.le){s.loop=true;s.loopStart=z.ls/z.sr;s.loopEnd=z.le/z.sr}
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(bk.gain*(mode()==='bass'?1.1:1),t+.004);
      g.gain.setTargetAtTime(0,t+1.4,2.4);                                     /* rings, then fades by itself */
      s.connect(g);g.connect(out);s.start(t);s.stop(t+9);
      voice={s,g,midi,btn};if(btn)btn.classList.add('pl');
      setTimeout(()=>{if(voice&&voice.s===s)stop(false)},8500);
    }catch(e){muteMic(false);if(typeof note==='function')note('Could not load the string sound. Check your connection.',1)}}
  const mode=()=>$('#tune').dataset.mode;
  $('#tnStr').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
    const i=[...$('#tnStr').children].indexOf(b),m=TuneStr.strings()[i];if(m==null)return;pluck(m,b)});
  /* instrument for the guitar */
  const kb=$('#tnGtrSnd'),paint=()=>{kb.textContent=kind==='acoustic'?'Acoustic':'Electric'};paint();
  kb.onclick=()=>{kind=kind==='acoustic'?'electric':'acoustic';try{localStorage.setItem(KIND_KEY,kind)}catch(e){}paint();bank(BANK[kind]).catch(()=>{})};
  /* leaving the mode silences it; entering it preloads the sound so the first tap is instant */
  let lastMode=mode();
  new MutationObserver(()=>{const m=mode();if(m===lastMode)return;lastMode=m;stop(true);
    if(m==='guitar')bank(BANK[kind]).catch(()=>{});else if(m==='bass')bank(BANK.bass).catch(()=>{})}).observe($('#tune'),{attributes:true,attributeFilter:['data-mode']});
  if(lastMode==='guitar')bank(BANK[kind]).catch(()=>{});else if(lastMode==='bass')bank(BANK.bass).catch(()=>{});
  window.__pluck=pluck;
})();
