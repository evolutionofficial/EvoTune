/* EvoTune: RTA mode. A real-time analyser: 28 third-octave bars (31 Hz to 16 kHz) with peak-hold marks, and the strongest frequency
   as Hz and note. Freeze keeps the picture to compare before and after an EQ change; Reset peaks clears the marks.
   The phone microphone is not calibrated, so levels are for comparing. Maths is src/core/rta.js; this file is the screen. */
window.TuneRta=(()=>{
  const $=s=>document.querySelector(s),N=16384,NBAND=ET.NB,TOP=-10,BOT=-90;
  const bars=$('#tnRtaBox .rtaB'),pks=$('#tnRtaBox .rtaP');
  bars.innerHTML='<b><i></i></b>'.repeat(NBAND);pks.innerHTML='<u></u>'.repeat(NBAND);
  const bi=[...bars.querySelectorAll('b')],ii=bi.map(b=>b.firstChild),pu=[...pks.querySelectorAll('u')];
  const R=ET.createRta(),hann=new Float64Array(N),re=new Float64Array(N),im=new Float64Array(N),mag=new Float64Array(N/2+1);
  for(let i=0;i<N;i++)hann[i]=0.5-0.5*Math.cos(2*Math.PI*i/(N-1));
  let on=false,tFrame=0,tRead=0,topBand=-1;
  const pct=db=>Math.max(0,Math.min(100,(db-BOT)/(TOP-BOT)*100));
  const SPf=()=>window.__tuneSP?window.__tuneSP():{mode:'sharp'};
  const sg=c=>(c>0?'+':c<0?'−':'')+Math.abs(c);
  const hz=f=>f>=1000?(f/1000).toFixed(2)+' kHz':Math.round(f)+' Hz';
  const draw=o=>{
    for(let i=0;i<NBAND;i++){ii[i].style.height=pct(o.bars[i]).toFixed(1)+'%';pu[i].style.setProperty('--p',pct(o.peaks[i]).toFixed(1)+'%')}
  };
  const readout=p=>{
    const f=$('#tnRtaF'),n=$('#tnRtaN');
    if(!p||p.db<-75){f.textContent='–';n.textContent='';mark(-1);return}
    const a4=+$('#tnRef').value||440,nn=ET.nearestNote(p.freq,a4,SPf());
    f.textContent=hz(p.freq);n.textContent=nn.name+nn.octave+' '+sg(Math.round(nn.cents))+'¢ · '+Math.round(p.db)+' dB';
    mark(bandIndex(p.freq));
  };
  const bandIndex=f=>{let b=-1;for(let i=0;i<NBAND;i++){const e=ET.edges(i);if(f>=e[0]&&f<e[1]){b=i;break}}return b};
  const mark=i=>{if(i===topBand)return;if(topBand>=0)bi[topBand].classList.remove('top');if(i>=0)bi[i].classList.add('top');topBand=i};
  const frame=(now,b,sr)=>{
    if(!on||R.frozen||now-tFrame<40)return;tFrame=now;
    const off=b.length-N;
    for(let i=0;i<N;i++)re[i]=b[off+i]*hann[i];im.fill(0);
    ET.fft(re,im,false);
    for(let k=0;k<=N/2;k++)mag[k]=Math.hypot(re[k],im[k]);
    draw(R.push(ET.bandLevels(mag,sr,N),now));
    if(now-tRead>150){tRead=now;readout(ET.peak(mag,sr,N))}                  /* the number is read a few times a second, so it can be read */
  };
  const mode=m=>{
    on=!!m;
    if(on){R.freeze(false);R.reset();$('#tnRtaFz').classList.remove('on');$('#tnRtaFz').setAttribute('aria-pressed','false');mark(-1);$('#tnRtaF').textContent='–';$('#tnRtaN').textContent=''}
  };
  $('#tnRtaFz').onclick=()=>{const f=!R.frozen;R.freeze(f);$('#tnRtaFz').classList.toggle('on',f);$('#tnRtaFz').setAttribute('aria-pressed',f);$('#tnRtaFz').textContent=f?'Frozen':'Freeze'};
  $('#tnRtaRs').onclick=()=>{R.reset()};
  if($('#tune').dataset.mode==='rta')mode(true);
  return {frame,mode,state:R};
})();
