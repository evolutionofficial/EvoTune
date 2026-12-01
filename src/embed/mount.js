/* EvoTune inside another Evo app (EvoLyric: Vocal; EvoChord: Chord, Guitar, Bass; EvoBeat: Drum).
   The host page has an empty <section id="tune" class="v"></section> and the host calls:
     EvoTuneEmbed.mount({ modes:['vocal'], title:'Vocal tuner', onBack:()=>show('list') })   // once, builds the screen
     EvoTuneEmbed.start()   // the page was opened: the microphone starts (call it from a tap)
     EvoTuneEmbed.stop()    // the page was left: the microphone is let go of completely
   `modes` is the list of tuner modes to offer ('chromatic','vocal','guitar','bass','chord','drum'); the first one is shown first. */
const EvoTuneEmbed=(()=>{window.__EMBED_HOST=true;
  let ready=false;
  const mount=(o={})=>{
    if(ready)return;ready=true;
    const sec=document.getElementById('tune');if(!sec)throw new Error('EvoTuneEmbed: the page needs <section id="tune" class="v">');
    const modes=(o.modes&&o.modes.length?o.modes:['chromatic']).filter(m=>['chromatic','vocal','guitar','bass','chord','drum','rta','spl'].includes(m));
    sec.innerHTML=__TUNE_HTML__;
    const title=sec.querySelector('.hd h1');title.textContent='';const t=document.createElement('span');t.textContent=o.title||'Tuner';title.append(t);
    __tuneInit();
    const back=document.getElementById('tnLib');back.textContent='‹';back.setAttribute('aria-label','Back');back.onclick=()=>{if(o.onBack)o.onBack()};back.parentNode.prepend(back);
    const bar=document.getElementById('tnModes');
    const first=document.querySelector('#tnModes button[data-m="'+modes[0]+'"]');if(first)first.click();   /* choosing a mode by hand turns Auto off */
    document.getElementById('tnAuto').hidden=true;
    bar.querySelectorAll('button[data-m]').forEach(b=>{if(!modes.includes(b.dataset.m))b.remove()});
    if(modes.length<2)bar.remove();
    /* the screens of modes this app does not offer are taken out again (their code has already wired them up and never touches them in another mode) */
    const rm=ids=>ids.forEach(i=>{const e=document.getElementById(i);if(e)e.remove()});
    if(!modes.includes('drum'))rm(['tnKitPick','tnDrumTop','tnDEq','tnDrumTg','tnLugs','tnKitBg','tnKitSh','tnKit','tnPrBg','tnPrSh']);
    if(!modes.some(m=>m==='guitar'||m==='bass'))rm(['tnStr','tnStrHint','tnTu','tnTuBg','tnPre','tnGtrSnd']);
    if(!modes.includes('rta'))rm(['tnRta']);
    if(!modes.includes('spl'))rm(['tnSpl','tnSplBg','tnSplSh']);
    if(!modes.includes('chord'))rm(['tnChord','tnChHold','tnKeyRst']);
    if(!modes.includes('vocal'))rm(['tnDo','tnPiano','tnK','tnKBg','tnW','tnWBg','tnS','tnSBg','tnQ','tnQBg']);
    sec.dataset.only=modes.join(',');
  };
  return {mount,start:()=>{if(ready&&window.__tuneRun)return window.__tuneRun.start()},stop:()=>{if(ready&&window.__tuneRun)window.__tuneRun.stop()},get ready(){return ready}};
})();
