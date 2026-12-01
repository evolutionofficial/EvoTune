/* EvoTune: RTA mode. A real-time analyser: 28, 48 or 60 bars (31 Hz to 16 kHz; 28 is the standard third-octave set) with peak-hold marks,
   and the strongest frequency as Hz and note. Freeze keeps the picture to compare before and after an EQ change; Reset peaks clears the marks.
   The phone microphone is not calibrated, so levels are for comparing. Maths is src/core/rta.js; this file is the screen. */
window.TuneRta=(()=>{
  const $=s=>document.querySelector(s),WIN=16384,N=32768,TOP=-10,BOT=-90,KEY='evotune.rta.n';   /* 16384 samples of sound, zero-padded to 32768 points: smoother between bins, a finer picture at the low end */
  const box=$('#tnRtaBox'),cv=$('#tnRtaCv'),cx=cv.getContext('2d'),axis=$('#tnRtaX');
  let n=48;try{const v=+localStorage.getItem(KEY);if(ET.LAYOUTS.includes(v))n=v}catch(e){}
  let lay,R,topBand=-1,disp=new Float64Array(0),dispP=new Float64Array(0),target=null,tDraw=0,cw=0,ch=0,dpr=1;
  const hann=new Float64Array(WIN),re=new Float64Array(N),im=new Float64Array(N),mag=new Float64Array(N/2+1);
  for(let i=0;i<WIN;i++)hann[i]=0.5-0.5*Math.cos(2*Math.PI*i/(WIN-1));
  let on=false,tFrame=0,tRead=0;
  const pct=db=>Math.max(0,Math.min(100,(db-BOT)/(TOP-BOT)*100));
  const SPf=()=>window.__tuneSP?window.__tuneSP():{mode:'sharp'};
  const sg=c=>(c>0?'+':c<0?'−':'')+Math.abs(c);
  const hz=f=>f>=1000?(f/1000).toFixed(2)+' kHz':Math.round(f)+' Hz';
  /* (re)build for n bands: the same span, finer or coarser */
  const build=k=>{
    n=k;lay=ET.layout(n);R=ET.createRta({n});
    disp=new Float64Array(n).fill(BOT);dispP=new Float64Array(n).fill(BOT);target=null;topBand=-1;
    const lab=[[31.5,'31'],[125,'125'],[500,'500'],[2000,'2k'],[8000,'8k'],[16000,'16k']];
    axis.innerHTML=lab.map(([f,t])=>{let b=0;for(let i=1;i<n;i++)if(Math.abs(Math.log(lay.centers[i]/f))<Math.abs(Math.log(lay.centers[b]/f)))b=i;return '<span style="left:'+((b+0.5)/n*100).toFixed(2)+'%">'+t+'</span>'}).join('');
    document.querySelectorAll('#tnRtaSeg button').forEach(x=>x.classList.toggle('on',+x.dataset.n===n));
    $('#tnRtaFz').classList.remove('on');
  };
  /* Drawn on a canvas at the screen's real pixel density, on every display frame: the analysis runs ~25 times a second, the picture
     eases between those results, so the bars move smoothly instead of in steps. */
  const css=(name,fb)=>getComputedStyle($('#tune')).getPropertyValue(name).trim()||fb;
  const render=now=>{
    const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;
    const d=Math.min(3,window.devicePixelRatio||1);
    if(w!==cw||h!==ch||d!==dpr){cw=w;ch=h;dpr=d;cv.width=Math.round(w*d);cv.height=Math.round(h*d)}
    const dt=tDraw?Math.min(100,now-tDraw):16;tDraw=now;
    const up=1-Math.exp(-dt/22),dn=1-Math.exp(-dt/70);
    if(target)for(let i=0;i<n;i++){const t=target.bars[i],p=target.peaks[i];disp[i]+=(t-disp[i])*(t>disp[i]?up:dn);dispP[i]+=(p-dispP[i])*(p>dispP[i]?up:dn)}
    const W=cv.width,H=cv.height,g=(n>40?1:2)*dpr,bw=(W-g*(n-1))/n,acc=css('--acc','#f0a04b'),fg=css('--fg','#fff'),mut=css('--mut','#999');
    cx.clearRect(0,0,W,H);
    cx.lineWidth=1;cx.font=(10*dpr)+'px system-ui,sans-serif';cx.textBaseline='bottom';cx.fillStyle=mut;
    for(const db of [-20,-40,-60,-80]){const y=Math.round(H*(1-pct(db)/100))+0.5;cx.strokeStyle='rgba(255,255,255,.07)';cx.beginPath();cx.moveTo(0,y);cx.lineTo(W,y);cx.stroke();cx.globalAlpha=.55;cx.textAlign='left';cx.fillText(String(db).replace('-','−'),3*dpr,y-1*dpr);cx.globalAlpha=1}
    const gr=cx.createLinearGradient(0,H,0,0);gr.addColorStop(0,acc);gr.addColorStop(0.7,acc);gr.addColorStop(1,'#ff5a4d');
    const rr=Math.min(bw/2,2.5*dpr);
    for(let i=0;i<n;i++){
      const x=i*(bw+g),hh=Math.max(0,H*pct(disp[i])/100);
      cx.fillStyle='rgba(240,160,75,.07)';cx.beginPath();cx.roundRect(x,0,bw,H,rr);cx.fill();
      if(hh>0.5){
        const top=i===topBand;
        cx.fillStyle=gr;cx.globalAlpha=top?1:.78;
        if(top){cx.shadowColor='#ff9a2e';cx.shadowBlur=12*dpr}
        cx.beginPath();cx.roundRect(x,H-hh,bw,hh,[rr,rr,0,0]);cx.fill();
        cx.shadowBlur=0;cx.globalAlpha=1;
      }
      if(dispP[i]>BOT+3){const py=H*(1-pct(dispP[i])/100);cx.fillStyle=fg;cx.globalAlpha=.9;cx.fillRect(x,Math.min(H-1.5*dpr,Math.max(0,py-1*dpr)),bw,1.5*dpr);cx.globalAlpha=1}       /* no mark on a band that has heard nothing */
    }
  };
  const bandIndex=f=>{for(let i=0;i<n;i++)if(f>=lay.lo[i]&&f<lay.hi[i])return i;return -1};
  const mark=i=>{topBand=i};
  const readout=p=>{
    const f=$('#tnRtaF'),m=$('#tnRtaN');
    if(!p||p.db<-75){f.textContent='–';m.textContent='';mark(-1);return}
    const a4=+$('#tnRef').value||440,nn=ET.nearestNote(p.freq,a4,SPf());
    f.textContent=hz(p.freq);m.textContent=nn.name+nn.octave+' '+sg(Math.round(nn.cents))+'¢ · '+Math.round(p.db)+' dB';
    mark(bandIndex(p.freq));
  };
  const frame=(now,b,sr)=>{
    if(!on)return;
    if(!R.frozen&&now-tFrame>=40){
      tFrame=now;
      const off=b.length-WIN;
      for(let i=0;i<WIN;i++)re[i]=b[off+i]*hann[i];re.fill(0,WIN);im.fill(0);
      ET.fft(re,im,false);
      for(let k=0;k<=N/2;k++)mag[k]=Math.hypot(re[k],im[k]);
      const o=R.push(ET.bandLevels(mag,sr,N,lay,WIN),now);
      target={bars:Float64Array.from(o.bars),peaks:Float64Array.from(o.peaks)};
      if(now-tRead>150){tRead=now;readout(ET.peak(mag,sr,N,40,16000,WIN))}                  /* the number is read a few times a second, so it can be read */
    }
    render(now);
  };
  const mode=m=>{
    on=!!m;
    if(on){R.freeze(false);R.reset();$('#tnRtaFz').classList.remove('on');$('#tnRtaFz').setAttribute('aria-pressed','false');$('#tnRtaFz').textContent='Freeze';mark(-1);target=null;disp.fill(BOT);dispP.fill(BOT);tDraw=0;$('#tnRtaF').textContent='–';$('#tnRtaN').textContent=''}
  };
  $('#tnRtaFz').onclick=()=>{const f=!R.frozen;R.freeze(f);$('#tnRtaFz').classList.toggle('on',f);$('#tnRtaFz').setAttribute('aria-pressed',f);$('#tnRtaFz').textContent=f?'Frozen':'Freeze'};
  $('#tnRtaRs').onclick=()=>{R.reset();if(target){target.peaks=Float64Array.from(target.bars)}};
  $('#tnRtaSeg').onclick=e=>{const b=e.target.closest('button');if(!b||+b.dataset.n===n)return;build(+b.dataset.n);try{localStorage.setItem(KEY,String(n))}catch(x){}$('#tnRtaFz').textContent='Freeze';$('#tnRtaFz').setAttribute('aria-pressed','false')};
  build(n);
  if($('#tune').dataset.mode==='rta')mode(true);
  return {frame,mode,state:()=>R,bands:()=>n};
})();
