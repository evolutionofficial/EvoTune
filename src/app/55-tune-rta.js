/* EvoTune: RTA mode. A real-time analyser with three views of the same sound:
   Bars (31, 48 or 60 third-octave style bars, 20 Hz to 20 kHz, with peak-hold marks), Curve (a fine, smooth spectrum line) and Spectrogram
   (frequency up, time to the left: how the sound changed over the last 12 seconds). Speed Slow / Medium / Fast sets how lively it moves.
   Freeze keeps the picture, Set reference keeps a line to compare before and after an EQ change, Snapshot saves the picture as an image.
   The phone microphone is not calibrated, so levels are for comparing. Maths is src/core/rta.js; this file is the screen. */
window.TuneRta=(()=>{
  const $=s=>document.querySelector(s),WIN=16384,TOP=0,ROWS=256,LO=20,HI=20000;
  let N=32768,COLS=300,TICK=40;   /* the light setting: no zero-padding, a column every 50 ms (still 12 s of history) */   /* 16384 samples of sound, zero-padded to 32768 points: smoother between bins, a finer picture at the low end */
  let BOT=-90;   /* the bottom of the picture; Range 60/80/90 dB */
  const K={n:'evotune.rta.n',v:'evotune.rta.view',s:'evotune.rta.speed',t:'evotune.rta.tone',r:'evotune.rta.range',m:'evotune.rta.smooth'};
  const box=$('#tnRtaBox'),cv=$('#tnRtaCv'),cx=cv.getContext('2d'),axis=$('#tnRtaX'),root=$('#tnRta');
  const ls=(k,d)=>{try{return localStorage.getItem(k)||d}catch(e){return d}},sv=(k,v)=>{try{localStorage.setItem(k,String(v))}catch(e){}};
  let n=48;{const v=+ls(K.n,0);if(ET.LAYOUTS.includes(v))n=v}
  let view=ls(K.v,'bars');if(!['bars','curve','sg'].includes(view))view='bars';
  let tone=ls(K.t,'mu');if(tone!=='mu'&&tone!=='raw')tone='mu';   /* mu: musical (+4.5 dB per octave, smoothed), raw: as measured */
  let tB=new Float64Array(0);const tR=new Float64Array(ROWS),TILT=4.5;let kerR=null,kerB=null;
  let range=ls(K.r,'80');if(!['60','80','90'].includes(range))range='80';BOT=TOP-+range;
  let smooth=ls(K.m,'6');if(!['off','6','3','1'].includes(smooth))smooth='6';   /* smoothing of bars, curve and spectrogram, in octaves: 1/6, 1/3, 1 */
  let speed=ls(K.s,'med');if(!ET.SPEEDS[speed])speed='med';
  let lay,R,RF=ET.createRta({n:ROWS}),topBand=-1,disp=new Float64Array(0),dispP=new Float64Array(0),dRows=new Float64Array(ROWS).fill(BOT),dRowsP=new Float64Array(ROWS).fill(BOT),target=null,tDraw=0,cw=0,ch=0,dpr=1,ref=null;
  const hann=new Float64Array(WIN);let re,im,mag;
  for(let i=0;i<WIN;i++)hann[i]=0.5-0.5*Math.cos(2*Math.PI*i/(WIN-1));
  let on=false,tFrame=0,tRead=0,tCol=0;
  const pct=db=>Math.max(0,Math.min(100,(db-BOT)/(TOP-BOT)*100));
  const SPf=()=>window.__tuneSP?window.__tuneSP():{mode:'sharp'};
  const sg=c=>(c>0?'+':c<0?'−':'')+Math.abs(c);
  const hz=f=>f>=1000?(f/1000).toFixed(2)+' kHz':Math.round(f)+' Hz';
  const BGRID=[20,50,100,200,500,1000,2000,5000,10000,20000];   /* the labels under the bars: the usual 1-2-5 frequencies */
  const fmtF=f=>f>=1000?(f/1000)+'k':String(f);
  /* spectrogram: one column of colour per analysis, kept as pixels and scrolled left */
  const sgC=document.createElement('canvas');sgC.height=ROWS;const sgX=sgC.getContext('2d');let sgI,sgD;
  const LUT=(()=>{const st=[[0,[4,4,10]],[.2,[27,27,107]],[.4,[122,31,162]],[.6,[224,72,47]],[.8,[245,166,35]],[1,[255,246,200]]],o=new Uint8Array(256*3);
    for(let i=0;i<256;i++){const t=i/255;let j=1;while(j<st.length-1&&t>st[j][0])j++;const a=st[j-1],b=st[j],u=(t-a[0])/(b[0]-a[0]);for(let c=0;c<3;c++)o[i*3+c]=Math.round(a[1][c]+(b[1][c]-a[1][c])*u)}return o})();
  const clearSg=()=>{for(let i=0;i<sgD.length;i+=4){sgD[i]=4;sgD[i+1]=4;sgD[i+2]=10;sgD[i+3]=255}sgX.putImageData(sgI,0,0)};

  const setup=()=>{const lite=!!(window.TunePerf&&window.TunePerf.tier);N=lite?16384:32768;TICK=lite?50:40;COLS=lite?240:300;
    re=new Float64Array(N);im=new Float64Array(N);mag=new Float64Array(N/2+1);sgC.width=COLS;sgI=sgX.createImageData(COLS,ROWS);sgD=sgI.data;clearSg();target=null};
  if(window.TunePerf)window.TunePerf.on(()=>setup());
  const pushCol=rows=>{
    for(let y=0;y<ROWS;y++){const o=y*COLS*4;sgD.copyWithin(o,o+4,o+COLS*4)}
    for(let r=0;r<ROWS;r++){const t=Math.round(pct(tl(rows[r],tR[r]))*2.55)*3,o=((ROWS-1-r)*COLS+COLS-1)*4;sgD[o]=LUT[t];sgD[o+1]=LUT[t+1];sgD[o+2]=LUT[t+2];sgD[o+3]=255}
    sgX.putImageData(sgI,0,0);
  };
  const applySpeed=()=>{R.set(ET.SPEEDS[speed]);RF.set(ET.SPEEDS[speed]);document.querySelectorAll('#tnRtaSp button').forEach(x=>x.classList.toggle('on',x.dataset.s===speed))};
  /* the tilt is faded out for levels at the noise floor, so silence stays a flat line at the bottom instead of a ramp */
  const tl=(db,t)=>t===0?db:db+t*Math.max(0,Math.min(1,(db+92)/12));
  /* Musical view. A flat spectrum of a real mix falls ~4.5 dB per octave, so bars, curves and the spectrogram are tilted by +4.5 dB/octave around 1 kHz
     (a mix then looks level, like pink noise does) and the curve is smoothed over a sixth of an octave in power, so the picture follows what the ear groups together. */
  const setTone=()=>{const mu=tone==='mu';
    for(let r=0;r<ROWS;r++)tR[r]=mu?TILT*Math.log2(LO*Math.pow(HI/LO,(r+.5)/ROWS)/1000):0;
    tB=new Float64Array(n);if(lay)for(let i=0;i<n;i++)tB[i]=mu?TILT*Math.log2(lay.centers[i]/1000):0;
    document.querySelectorAll('#tnRtaTn button').forEach(x=>x.classList.toggle('on',x.dataset.t===tone))};
  /* smoothing: neighbours are averaged in power with a Gaussian of the chosen width (FWHM in octaves), so a lone harmonic spreads into its surroundings */
  const gker=sg=>{if(!(sg>=0.3))return null;const hw=Math.ceil(sg*3),k=[];for(let j=-hw;j<=hw;j++)k.push(Math.exp(-0.5*j*j/(sg*sg)));return k};
  const gsm=(a,ker)=>{if(!ker)return a;const N2=a.length,hw=(ker.length-1)>>1,o=new Float64Array(N2),p=new Float64Array(N2);for(let i=0;i<N2;i++)p[i]=Math.pow(10,a[i]/10);
    for(let i=0;i<N2;i++){let s=0,w=0;for(let j=-hw;j<=hw;j++){const k=i+j;if(k<0||k>=N2)continue;s+=p[k]*ker[j+hw];w+=ker[j+hw]}o[i]=10*Math.log10(s/w+1e-12)}return o};
  const setSm=()=>{const oct=smooth==='off'?0:smooth==='6'?1/6:smooth==='3'?1/3:1,per=Math.log2(HI/LO);
    kerR=oct?gker(oct*ROWS/per/2.355):null;kerB=oct?gker(oct*n/per/2.355):null;
    document.querySelectorAll('#tnRtaSm button').forEach(x=>x.classList.toggle('on',x.dataset.m===smooth))};
  const smoothRows=a=>gsm(a,kerR),smoothBands=a=>gsm(a,kerB);
  /* (re)build for n bands: the same span, finer or coarser */
  const build=k=>{
    n=k;lay=ET.layout(n);R=ET.createRta({n});setSm();applySpeed();if(ref)ref.bars=ref.preset?smoothBands(Float64Array.from(ref.preset['b'+n])):null;refBtn();
    disp=new Float64Array(n).fill(BOT);dispP=new Float64Array(n).fill(BOT);target=null;topBand=-1;setTone();
    const lab=BGRID.map(f=>[f,fmtF(f)]);
    axis.innerHTML=lab.map(([f,t])=>{let b=0;for(let i=1;i<n;i++)if(Math.abs(Math.log(lay.centers[i]/f))<Math.abs(Math.log(lay.centers[b]/f)))b=i;return '<span style="left:'+((b+0.5)/n*100).toFixed(2)+'%">'+t+'</span>'}).join('');
    document.querySelectorAll('#tnRtaSeg button').forEach(x=>x.classList.toggle('on',+x.dataset.n===n));
    $('#tnRtaFz').classList.remove('on');
  };
  const refBtn=()=>{const b=$('#tnRtaRef'),has=!!ref;b.classList.toggle('on',has);b.setAttribute('aria-pressed',has);b.textContent=has?'Reference ●':'Reference';b.title=has&&ref.name?ref.name:''};
  const setView=v=>{view=v;sv(K.v,v);root.dataset.v=v;document.querySelectorAll('#tnRtaView button').forEach(x=>x.classList.toggle('on',x.dataset.v===v))};
  const css=(name,fb)=>getComputedStyle($('#tune')).getPropertyValue(name).trim()||fb;
  const colors=()=>({acc:css('--acc','#f0a04b'),fg:css('--fg','#fff'),mut:css('--mut','#999'),bg:css('--bg','#0b0b0d')});
  const xLog=f=>Math.log(f/LO)/Math.log(HI/LO);
  const FGRID=[50,100,200,500,1000,2000,5000,10000,20000];
  const grid=(c,W,H,d,C,left)=>{
    c.lineWidth=1;c.font=(10*d)+'px system-ui,sans-serif';c.textBaseline='bottom';c.fillStyle=C.mut;
    for(const db of [0,-10,-20,-30,-40,-50,-60,-70,-80,-90,-100].filter(v=>v>BOT+3)){const y=Math.round(H*(1-pct(db)/100))+0.5;c.strokeStyle='rgba(255,255,255,.07)';c.beginPath();c.moveTo(left,y);c.lineTo(W,y);c.stroke();c.globalAlpha=.55;c.textAlign='left';c.fillText(String(db).replace('-','−'),left+3*d,db===0?y+9*d:y-1*d);c.globalAlpha=1}
  };
  /* ---- Bars ---- */
  const drawBars=(c,W,H,d,C,mb)=>{
    const h0=H-mb;c.save();c.translate(0,0);
    grid(c,W,h0,d,C,0);
    const g=(n>40?1:2)*d,bw=(W-g*(n-1))/n,gr=c.createLinearGradient(0,h0,0,0);gr.addColorStop(0,C.acc);gr.addColorStop(0.7,C.acc);gr.addColorStop(1,'#ff5a4d');
    const rr=Math.min(bw/2,2.5*d);
    for(let i=0;i<n;i++){
      const x=i*(bw+g),hh=Math.max(0,h0*pct(tl(disp[i],tB[i]))/100);
      c.fillStyle='rgba(240,160,75,.07)';c.beginPath();c.roundRect(x,0,bw,h0,rr);c.fill();
      if(hh>0.5){
        const top=i===topBand;
        c.fillStyle=gr;c.globalAlpha=top?1:.78;
        if(top){c.shadowColor='#ff9a2e';c.shadowBlur=12*d}
        c.beginPath();c.roundRect(x,h0-hh,bw,hh,[rr,rr,0,0]);c.fill();
        c.shadowBlur=0;c.globalAlpha=1;
      }
      if(dispP[i]>BOT+3){const py=h0*(1-pct(tl(dispP[i],tB[i]))/100);c.fillStyle=C.fg;c.globalAlpha=.9;c.fillRect(x,Math.min(h0-1.5*d,Math.max(0,py-1*d)),bw,1.5*d);c.globalAlpha=1}
      if(ref&&ref.bars){const py=h0*(1-pct(tl(ref.bars[i],tB[i]))/100);c.fillStyle='#5ad1ff';c.fillRect(x,Math.min(h0-2*d,Math.max(0,py-1*d)),bw,2*d)}
    }
    c.restore();
    if(mb){c.fillStyle=C.mut;c.font=(11*d)+'px system-ui,sans-serif';c.textBaseline='top';c.textAlign='center';
      for(const f of BGRID){let b=0;for(let i=1;i<n;i++)if(Math.abs(Math.log(lay.centers[i]/f))<Math.abs(Math.log(lay.centers[b]/f)))b=i;c.fillText(fmtF(f),(b+0.5)/n*W,h0+3*d)}}
  };
  /* ---- Curve ---- */
  const path=(c,arr,W,h0,left)=>{
    const X=i=>left+(W-left)*i/(ROWS-1),Y=i=>h0*(1-pct(tl(arr[i],tR[i]))/100);
    c.beginPath();c.moveTo(X(0),Y(0));
    for(let i=1;i<ROWS-1;i++){const mx=(X(i)+X(i+1))/2,my=(Y(i)+Y(i+1))/2;c.quadraticCurveTo(X(i),Y(i),mx,my)}
    c.lineTo(X(ROWS-1),Y(ROWS-1));
  };
  const fgrid=(c,W,H,d,C,left,labels)=>{
    c.lineWidth=1;c.font=(10*d)+'px system-ui,sans-serif';c.fillStyle=C.mut;c.textBaseline='top';
    for(const f of FGRID){const x=Math.round(left+(W-left)*xLog(f))+0.5;c.strokeStyle='rgba(255,255,255,.07)';c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke();if(labels){c.textAlign=f===20000?'right':'center';c.fillText(fmtF(f),f===20000?x-1:x,H+3*d)}}
  };
  const drawCurve=(c,W,H,d,C,mb)=>{
    const h0=H-mb;
    grid(c,W,h0,d,C,0);fgrid(c,W,h0,d,C,0,true);
    const gr=c.createLinearGradient(0,h0,0,0);gr.addColorStop(0,'rgba(240,160,75,.05)');gr.addColorStop(.7,'rgba(240,160,75,.4)');gr.addColorStop(1,'rgba(255,90,77,.6)');
    path(c,dRows,W,h0,0);c.lineTo(W,h0);c.lineTo(0,h0);c.closePath();c.fillStyle=gr;c.fill();
    path(c,dRows,W,h0,0);c.strokeStyle=C.acc;c.lineWidth=2*d;c.lineJoin='round';c.stroke();
    path(c,dRowsP,W,h0,0);c.strokeStyle=C.fg;c.globalAlpha=.55;c.lineWidth=1*d;c.stroke();c.globalAlpha=1;
    if(ref&&ref.rows){path(c,ref.rows,W,h0,0);c.strokeStyle='#5ad1ff';c.lineWidth=1.6*d;c.setLineDash([5*d,4*d]);c.stroke();c.setLineDash([])}
  };
  /* ---- Spectrogram ---- */
  const drawSg=(c,W,H,d,C,mb,frac)=>{
    const h0=H-mb,left=30*d,cw2=(W-left)/(COLS-1);
    c.save();c.beginPath();c.rect(left,0,W-left,h0);c.clip();
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
    c.drawImage(sgC,left-frac*cw2,0,COLS*cw2,h0);
    c.restore();
    c.font=(10*d)+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign='right';c.fillStyle=C.mut;c.lineWidth=1;
    for(const f of FGRID){const y=Math.round(h0*(1-xLog(f)))+0.5;c.strokeStyle='rgba(255,255,255,.12)';c.beginPath();c.moveTo(left,y);c.lineTo(W,y);c.stroke();c.fillText(fmtF(f),left-4*d,Math.max(6*d,Math.min(h0-6*d,y)))}
    if(mb){c.textBaseline='top';c.textAlign='left';c.fillText('−12 s',left,h0+3*d);c.textAlign='right';c.fillText('now',W,h0+3*d)}
  };
  /* Drawn on a canvas at the screen's real pixel density, on every display frame: the analysis runs ~25 times a second, the picture
     eases between those results, so everything moves smoothly instead of in steps. */
  const render=now=>{
    const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;
    const d=Math.min(3,window.devicePixelRatio||1);
    if(w!==cw||h!==ch||d!==dpr){cw=w;ch=h;dpr=d;cv.width=Math.round(w*d);cv.height=Math.round(h*d)}
    const dt=tDraw?Math.min(100,now-tDraw):16;tDraw=now;
    const sp=ET.SPEEDS[speed],up=1-Math.exp(-dt/sp.up),dn=1-Math.exp(-dt/sp.dn);
    if(target){
      for(let i=0;i<n;i++){const t=target.bars[i],p=target.peaks[i];disp[i]+=(t-disp[i])*(t>disp[i]?up:dn);dispP[i]+=(p-dispP[i])*(p>dispP[i]?up:dn)}
      for(let i=0;i<ROWS;i++){const t=target.rows[i],p=target.rpeaks[i];dRows[i]+=(t-dRows[i])*(t>dRows[i]?up:dn);dRowsP[i]+=(p-dRowsP[i])*(p>dRowsP[i]?up:dn)}
    }
    const W=cv.width,H=cv.height,C=colors();
    cx.clearRect(0,0,W,H);
    if(view==='bars')drawBars(cx,W,H,d,C,0);
    else if(view==='curve')drawCurve(cx,W,H,d,C,16*d);
    else drawSg(cx,W,H,d,C,16*d,R.frozen?0:Math.max(0,Math.min(1,(now-tCol)/TICK)));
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
    if(!R.frozen&&now-tFrame>=TICK){
      tFrame=now;
      const off=b.length-WIN;
      for(let i=0;i<WIN;i++)re[i]=b[off+i]*hann[i];re.fill(0,WIN);im.fill(0);
      ET.fft(re,im,false);
      for(let k=0;k<=N/2;k++)mag[k]=Math.sqrt(re[k]*re[k]+im[k]*im[k]);
      const o=R.push(smoothBands(ET.bandLevels(mag,sr,N,lay,WIN)),now),o2src=ET.logRows(mag,sr,N,ROWS,WIN,LO,HI),o2=RF.push(smoothRows(o2src),now);
      target={bars:Float64Array.from(o.bars),peaks:Float64Array.from(o.peaks),rows:Float64Array.from(o2.bars),rpeaks:Float64Array.from(o2.peaks)};
      accum(now,{31:ET.bandLevels(mag,sr,N,L3[31],WIN),48:ET.bandLevels(mag,sr,N,L3[48],WIN),60:ET.bandLevels(mag,sr,N,L3[60],WIN)},o2src);
      pushCol(o2.bars);tCol=now;
      if(now-tRead>150){tRead=now;readout(ET.peak(mag,sr,N,20,20000,WIN))}                  /* the number is read a few times a second, so it can be read */
    }
    render(now);
  };
  const mode=m=>{
    on=!!m;
    if(on){avg=null;R.freeze(false);RF.freeze(false);R.reset();RF.reset();$('#tnRtaFz').classList.remove('on');$('#tnRtaFz').setAttribute('aria-pressed','false');$('#tnRtaFz').textContent='Freeze';mark(-1);target=null;disp.fill(BOT);dispP.fill(BOT);dRows.fill(BOT);dRowsP.fill(BOT);clearSg();tDraw=0;$('#tnRtaF').textContent='–';$('#tnRtaN').textContent=''}
  };
  /* Snapshot: the current picture with a title, the date and the peak, as an image to save or share */
  const snapshot=async()=>{
    const C=colors(),W=1080,P=40,PW=W-2*P,PH=view==='sg'?760:640,mb=44,HD=190,FT=70,H=HD+PH+FT;
    const cs=document.createElement('canvas');cs.width=W;cs.height=H;const c=cs.getContext('2d');
    c.fillStyle=C.bg;c.fillRect(0,0,W,H);
    const dd=new Date(),pad=x=>String(x).padStart(2,'0'),stamp=dd.getFullYear()+'-'+pad(dd.getMonth()+1)+'-'+pad(dd.getDate())+' '+pad(dd.getHours())+':'+pad(dd.getMinutes());
    c.textBaseline='top';c.textAlign='left';c.fillStyle=C.fg;c.font='600 44px system-ui,sans-serif';c.fillText('EvoTune · '+({bars:'Spectrum bars',curve:'Spectrum curve',sg:'Spectrogram'})[view],P,34);
    c.fillStyle=C.mut;c.font='28px system-ui,sans-serif';c.fillText(stamp+' · '+({slow:'Slow',med:'Medium',fast:'Fast'})[speed]+(R.frozen?' · Frozen':'')+(ref&&view!=='sg'?' · reference in blue':''),P,92);
    c.fillStyle=C.fg;c.font='600 38px system-ui,sans-serif';c.fillText(($('#tnRtaF').textContent||'–')+'   '+($('#tnRtaN').textContent||''),P,138);
    c.save();c.translate(P,HD);c.beginPath();c.rect(0,0,PW,PH);c.clip();
    c.fillStyle='rgba(255,255,255,.035)';c.fillRect(0,0,PW,PH);
    const d=2.6;
    if(view==='bars')drawBars(c,PW,PH,d,C,mb);else if(view==='curve')drawCurve(c,PW,PH,d,C,mb);else drawSg(c,PW,PH,d,C,mb,0);
    c.restore();
    c.fillStyle=C.mut;c.font='24px system-ui,sans-serif';c.textBaseline='top';c.fillText('Levels in dB, 0 = full-scale sine. The phone microphone is not calibrated: use it to compare.',P,HD+PH+18);
    const blob=await new Promise(r=>cs.toBlob(r,'image/png'));if(!blob)return false;
    const name='evotune-'+(view==='sg'?'spectrogram':'spectrum')+'-'+stamp.replace(/[ :]/g,m=>m===' '?'_':'')+'.png',file=new File([blob],name,{type:'image/png'});
    try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'EvoTune'});return true}}catch(e){if(e&&e.name==='AbortError')return true}
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);return true;
  };
  $('#tnRtaFz').onclick=()=>{const f=!R.frozen;R.freeze(f);RF.freeze(f);$('#tnRtaFz').classList.toggle('on',f);$('#tnRtaFz').setAttribute('aria-pressed',f);$('#tnRtaFz').textContent=f?'Frozen':'Freeze'};
  $('#tnRtaRs').onclick=()=>{R.reset();RF.reset();if(target){target.peaks=Float64Array.from(target.bars);target.rpeaks=Float64Array.from(target.rows)}};
  $('#tnRtaSeg').onclick=e=>{const b=e.target.closest('button');if(!b||+b.dataset.n===n)return;build(+b.dataset.n);sv(K.n,n);$('#tnRtaFz').textContent='Freeze';$('#tnRtaFz').setAttribute('aria-pressed','false')};
  $('#tnRtaView').onclick=e=>{const b=e.target.closest('button');if(b)setView(b.dataset.v)};
  $('#tnRtaTn').onclick=e=>{const b=e.target.closest('button');if(!b||b.dataset.t===tone)return;tone=b.dataset.t;sv(K.t,tone);setTone();target=null;disp.fill(BOT);dispP.fill(BOT);dRows.fill(BOT);dRowsP.fill(BOT);if(ref){ref=ref.preset?refFrom(ref.preset):null;refBtn()}clearSg()};
  $('#tnRtaRg').onclick=e=>{const b=e.target.closest('button');if(!b||b.dataset.r===range)return;range=b.dataset.r;sv(K.r,range);BOT=TOP-+range;applyRg();target=null;disp.fill(BOT);dispP.fill(BOT);dRows.fill(BOT);dRowsP.fill(BOT);clearSg()};
  $('#tnRtaSm').onclick=e=>{const b=e.target.closest('button');if(!b||b.dataset.m===smooth)return;smooth=b.dataset.m;sv(K.m,smooth);setSm();if(ref&&ref.preset)ref=refFrom(ref.preset);target=null;disp.fill(BOT);dispP.fill(BOT);dRows.fill(BOT);dRowsP.fill(BOT)};
  const applyRg=()=>document.querySelectorAll('#tnRtaRg button').forEach(x=>x.classList.toggle('on',x.dataset.r===range));
  $('#tnRtaSp').onclick=e=>{const b=e.target.closest('button');if(!b||!ET.SPEEDS[b.dataset.s])return;speed=b.dataset.s;sv(K.s,speed);applySpeed()};

  /* ---- Reference presets ----
     The sound of the last few seconds is averaged all the time (in power, ~3 s), so a preset is a steady picture of the room or the mix, not one lucky instant.
     Save it at soundcheck; next time load it: it is drawn as the blue line, and the mixer is adjusted until the picture reaches it. */
  const PK='evotune.rta.presets',L3={31:ET.layout(31),48:ET.layout(48),60:ET.layout(60)};
  const getP=()=>{try{const a=JSON.parse(localStorage.getItem(PK)||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}};
  const putP=a=>{try{localStorage.setItem(PK,JSON.stringify(a));return true}catch(e){return false}};
  let avg=null,tAvg=0;
  const accum=(now,bands,rows)=>{const a=avg?1-Math.exp(-Math.min(500,now-tAvg)/3000):1;tAvg=now;
    const mix=(old,db)=>{const o=old||new Float64Array(db.length);for(let i=0;i<db.length;i++){const p=Math.pow(10,db[i]/10);o[i]=avg?o[i]+(p-o[i])*a:p}return o};
    avg={b31:mix(avg&&avg.b31,bands[31]),b48:mix(avg&&avg.b48,bands[48]),b60:mix(avg&&avg.b60,bands[60]),rows:mix(avg&&avg.rows,rows)}};
  const toDb=a=>Array.from(a,v=>Math.round(10*10*Math.log10(v+1e-12))/10);
  const refFrom=p=>({preset:p,name:p.name,bars:smoothBands(Float64Array.from(p['b'+n])),rows:smoothRows(Float64Array.from(p.rows))});
  const stamp=()=>new Date().toLocaleString([],{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const savePreset=()=>{if(!avg)return 'No sound yet';const rows=toDb(avg.rows);if(Math.max(...rows)<-75)return 'Too quiet';
    const a=getP();a.unshift({id:Date.now(),name:stamp(),b31:toDb(avg.b31),b48:toDb(avg.b48),b60:toDb(avg.b60),rows});if(a.length>40)a.length=40;return putP(a)?'Saved ✓':'Could not save'};
  let sheet=null;
  const closeSheet=()=>{if(sheet){sheet.remove();sheet=null}};
  const openSheet=()=>{closeSheet();sheet=document.createElement('div');sheet.id='tnRtaSheet';
    const draw=()=>{const L=getP();sheet.innerHTML='<div class="rsBox" role="dialog" aria-label="Reference"><div class="rsHd"><b>Reference</b><button type="button" data-a="x">Close</button></div>'+
      '<p class="rsNote">Load a preset and it appears as the blue line. Adjust your mixer until the picture reaches it.</p><div class="rsList">'+
      (L.length?L.map(p=>'<div class="rsIt'+(ref&&ref.preset&&ref.preset.id===p.id?' on':'')+'"><button type="button" class="rsLoad" data-a="l" data-i="'+p.id+'"><b></b><small>'+new Date(p.t||p.id).toLocaleString([],{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+'</small></button><button type="button" data-a="r" data-i="'+p.id+'">Rename</button><button type="button" data-a="d" data-i="'+p.id+'">Delete</button></div>').join(''):'<p class="rsNone">No presets yet. Press <b>Save preset</b> while the sound you want as the target is playing.</p>')+
      '</div><div class="rsAct">'+(ref?'<button type="button" data-a="c">Clear reference</button>':'')+'<button type="button" data-a="u">Use the current picture</button><button type="button" data-a="i">Save screen as image</button></div></div>';
      sheet.querySelectorAll('.rsLoad b').forEach((e,i)=>e.textContent=L[i].name)};
    draw();document.body.appendChild(sheet);
    sheet.addEventListener('click',async e=>{const b=e.target.closest('button'),bg=e.target===sheet;if(bg)return closeSheet();if(!b)return;const a=b.dataset.a,id=+b.dataset.i,L=getP(),p=L.find(x=>x.id===id);
      if(a==='x')closeSheet();
      else if(a==='l'&&p){ref=refFrom(p);refBtn();closeSheet()}
      else if(a==='r'&&p){const v=prompt('Name',p.name);if(v&&v.trim()){p.name=v.trim().slice(0,40);putP(L);if(ref&&ref.preset&&ref.preset.id===id){ref.name=p.name;ref.preset=p}draw()}}
      else if(a==='d'&&p){putP(L.filter(x=>x.id!==id));if(ref&&ref.preset&&ref.preset.id===id){ref=null;refBtn()}draw()}
      else if(a==='c'){ref=null;refBtn();draw()}
      else if(a==='u'){ref={bars:Float64Array.from(disp),rows:Float64Array.from(dRows),name:'Current picture'};refBtn();closeSheet()}
      else if(a==='i'){b.disabled=true;let ok=false;try{ok=await snapshot()}catch(_){}b.textContent=ok?'Saved ✓':'Could not save';setTimeout(()=>{b.disabled=false;b.textContent='Save screen as image'},1600)}})};
  $('#tnRtaRef').onclick=openSheet;
  $('#tnRtaSnap').onclick=()=>{const b=$('#tnRtaSnap'),m=savePreset();b.textContent=m;setTimeout(()=>{b.textContent='Save preset'},1600)};
  /* Full screen: tapping the picture lifts the box and its frequency axis into an overlay that fills the screen; the brand stays at the top left, a close button at the top right. */
  const fsHold=document.createComment('rta-box'),fsHold2=document.createComment('rta-axis');let fsEl=null;
  const fsClose=()=>{if(!fsEl)return;fsHold.replaceWith(box);fsHold2.replaceWith(axis);fsEl.remove();fsEl=null;document.removeEventListener('keydown',fsKey)};
  const fsKey=e=>{if(e.key==='Escape')fsClose()};
  const fsOpen=()=>{if(fsEl)return;const wm=document.querySelector('.hd .wm span'),el=document.createElement('div');el.id='tnRtaFs';el.dataset.v=root.dataset.v||view;
    el.innerHTML='<div class="fsHd"><span class="wm"><span>'+(wm?wm.innerHTML:'')+'</span></span><button class="ic" type="button" aria-label="Close full screen">✕</button></div><div class="fsBody"></div>';
    box.before(fsHold);axis.before(fsHold2);const body=el.querySelector('.fsBody');body.append(box,axis);
    el.querySelector('button').onclick=fsClose;document.body.appendChild(el);fsEl=el;document.addEventListener('keydown',fsKey)};
  new MutationObserver(()=>{if(fsEl)fsEl.dataset.v=root.dataset.v||view}).observe(root,{attributes:true,attributeFilter:['data-v']});
  box.addEventListener('click',()=>{if(!fsEl)fsOpen()});
  setup();build(n);applyRg();setView(view);refBtn();
  if($('#tune').dataset.mode==='rta')mode(true);
  return {frame,mode,state:()=>R,bands:()=>n,view:()=>view};
})();
