/* EvoTune: RTA mode. A real-time analyser: 28, 48 or 60 bars (31 Hz to 16 kHz; 28 is the standard third-octave set) with peak-hold marks,
   and the strongest frequency as Hz and note. Freeze keeps the picture to compare before and after an EQ change; Reset peaks clears the marks.
   The phone microphone is not calibrated, so levels are for comparing. Maths is src/core/rta.js; this file is the screen. */
window.TuneRta=(()=>{
  const $=s=>document.querySelector(s),WIN=16384,N=32768,TOP=-10,BOT=-90,KEY='evotune.rta.n';   /* 16384 samples of sound, zero-padded to 32768 points: smoother between bins, a finer picture at the low end */
  const bars=$('#tnRtaBox .rtaB'),pks=$('#tnRtaBox .rtaP'),box=$('#tnRtaBox'),axis=$('#tnRtaX');
  let n=48;try{const v=+localStorage.getItem(KEY);if(ET.LAYOUTS.includes(v))n=v}catch(e){}
  let lay,R,bi,ii,pu,topBand=-1;
  const hann=new Float64Array(WIN),re=new Float64Array(N),im=new Float64Array(N),mag=new Float64Array(N/2+1);
  for(let i=0;i<WIN;i++)hann[i]=0.5-0.5*Math.cos(2*Math.PI*i/(WIN-1));
  let on=false,tFrame=0,tRead=0;
  const pct=db=>Math.max(0,Math.min(100,(db-BOT)/(TOP-BOT)*100));
  const SPf=()=>window.__tuneSP?window.__tuneSP():{mode:'sharp'};
  const sg=c=>(c>0?'+':c<0?'−':'')+Math.abs(c);
  const hz=f=>f>=1000?(f/1000).toFixed(2)+' kHz':Math.round(f)+' Hz';
  /* (re)build the bars for n bands: the same span, finer or coarser */
  const build=(k,keep)=>{
    n=k;lay=ET.layout(n);
    const wasFrozen=R&&R.frozen;R=ET.createRta({n});if(wasFrozen&&!keep)R.freeze(false);
    bars.innerHTML='<b><i></i></b>'.repeat(n);pks.innerHTML='<u></u>'.repeat(n);
    box.style.setProperty('--g',n>40?'1px':'2px');
    bi=[...bars.querySelectorAll('b')];ii=bi.map(b=>b.firstChild);pu=[...pks.querySelectorAll('u')];topBand=-1;
    const lab=[[31.5,'31'],[125,'125'],[500,'500'],[2000,'2k'],[8000,'8k'],[16000,'16k']];
    axis.innerHTML=lab.map(([f,t])=>{let b=0;for(let i=1;i<n;i++)if(Math.abs(Math.log(lay.centers[i]/f))<Math.abs(Math.log(lay.centers[b]/f)))b=i;return '<span style="left:'+((b+0.5)/n*100).toFixed(2)+'%">'+t+'</span>'}).join('');
    document.querySelectorAll('#tnRtaSeg button').forEach(x=>x.classList.toggle('on',+x.dataset.n===n));
    $('#tnRtaFz').classList.toggle('on',R.frozen);
  };
  const draw=o=>{
    for(let i=0;i<n;i++){ii[i].style.height=pct(o.bars[i]).toFixed(1)+'%';pu[i].style.setProperty('--p',pct(o.peaks[i]).toFixed(1)+'%')}
  };
  const bandIndex=f=>{for(let i=0;i<n;i++)if(f>=lay.lo[i]&&f<lay.hi[i])return i;return -1};
  const mark=i=>{if(i===topBand)return;if(topBand>=0&&bi[topBand])bi[topBand].classList.remove('top');if(i>=0)bi[i].classList.add('top');topBand=i};
  const readout=p=>{
    const f=$('#tnRtaF'),m=$('#tnRtaN');
    if(!p||p.db<-75){f.textContent='–';m.textContent='';mark(-1);return}
    const a4=+$('#tnRef').value||440,nn=ET.nearestNote(p.freq,a4,SPf());
    f.textContent=hz(p.freq);m.textContent=nn.name+nn.octave+' '+sg(Math.round(nn.cents))+'¢ · '+Math.round(p.db)+' dB';
    mark(bandIndex(p.freq));
  };
  const frame=(now,b,sr)=>{
    if(!on||R.frozen||now-tFrame<40)return;tFrame=now;
    const off=b.length-WIN;
    for(let i=0;i<WIN;i++)re[i]=b[off+i]*hann[i];re.fill(0,WIN);im.fill(0);
    ET.fft(re,im,false);
    for(let k=0;k<=N/2;k++)mag[k]=Math.hypot(re[k],im[k]);
    draw(R.push(ET.bandLevels(mag,sr,N,lay,WIN),now));
    if(now-tRead>150){tRead=now;readout(ET.peak(mag,sr,N,40,16000,WIN))}                  /* the number is read a few times a second, so it can be read */
  };
  const mode=m=>{
    on=!!m;
    if(on){R.freeze(false);R.reset();$('#tnRtaFz').classList.remove('on');$('#tnRtaFz').setAttribute('aria-pressed','false');$('#tnRtaFz').textContent='Freeze';mark(-1);$('#tnRtaF').textContent='–';$('#tnRtaN').textContent=''}
  };
  $('#tnRtaFz').onclick=()=>{const f=!R.frozen;R.freeze(f);$('#tnRtaFz').classList.toggle('on',f);$('#tnRtaFz').setAttribute('aria-pressed',f);$('#tnRtaFz').textContent=f?'Frozen':'Freeze'};
  $('#tnRtaRs').onclick=()=>{R.reset()};
  $('#tnRtaSeg').onclick=e=>{const b=e.target.closest('button');if(!b||+b.dataset.n===n)return;build(+b.dataset.n);try{localStorage.setItem(KEY,String(n))}catch(x){}$('#tnRtaFz').textContent='Freeze';$('#tnRtaFz').setAttribute('aria-pressed','false')};
  build(n);
  if($('#tune').dataset.mode==='rta')mode(true);
  return {frame,mode,state:()=>R,bands:()=>n};
})();
