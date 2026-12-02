/* EvoTune: dB SPL mode. A sound level meter: the level now (A, C or Z weighting; Fast or Slow), Leq, Max, Min, Peak, a 60 second history,
   and a warning when the microphone is overloaded. The phone microphone is not calibrated, so the default reading is only a guess:
   Calibrate sets it against a reference meter. Maths is src/core/spl.js; this file is the screen. */
window.TuneSpl=(()=>{
  const $=s=>document.querySelector(s),KEY='evotune.spl',LO=30,HI=130,HIST=600;
  const S={w:'A',t:'F',offset:ET.DEFAULT_OFFSET,cal:false,mt:'db',vr:-18};
  try{const j=JSON.parse(localStorage.getItem(KEY)||'null');if(j&&typeof j==='object'){if(['A','C','Z'].includes(j.w))S.w=j.w;if(['F','S'].includes(j.t))S.t=j.t;if(j.mt==='vu')S.mt='vu';if([-20,-18,-14].includes(j.vr))S.vr=j.vr;if(isFinite(j.offset)&&j.offset>60&&j.offset<180){S.offset=j.offset;S.cal=!!j.cal}}}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
  let M=null,V=null,sr=0,on=false,tLast=0,tHist=0,last=null,ref=94,hist=[];
  const cv=$('#tnSplCv'),cx=cv.getContext('2d');
  const f1=v=>isFinite(v)?v.toFixed(1):'–';
  const pct=d=>Math.max(0,Math.min(100,(d-LO)/(HI-LO)*100));
  const zone=d=>d<70?'#7ddc8a':d<85?'var(--fg)':d<100?'#ff9a2e':'#ff5a4d';
  const mk=()=>{M=ET.createSpl({sr,weighting:S.w,time:S.t,offset:S.offset});V=ET.createVu({refDb:S.vr})};
  /* VU: a needle on an analog-style face. The scale is the classic one (0 VU about two thirds of the way round, red above it). */
  const vcv=$('#tnVuCv'),vx=vcv.getContext('2d'),VU_LO=-20,VU_HI=3,vpos=v=>{const l=Math.pow(10,Math.max(VU_LO-3,Math.min(VU_HI+1.5,v))/20),a=Math.pow(10,VU_LO/20),b=Math.pow(10,VU_HI/20);return Math.max(-0.06,Math.min(1.06,(l-a)/(b-a)))};
  let vuNow=VU_LO,vuClip=-1e9;
  const drawVu=now=>{
    const w=vcv.clientWidth,h=vcv.clientHeight;if(!w||!h)return;
    const d=Math.min(3,window.devicePixelRatio||1);if(vcv.width!==Math.round(w*d)||vcv.height!==Math.round(h*d)){vcv.width=Math.round(w*d);vcv.height=Math.round(h*d)}
    const W=vcv.width,H=vcv.height,cs=getComputedStyle($('#tune')),acc=cs.getPropertyValue('--acc').trim()||'#f0a04b',fg=cs.getPropertyValue('--fg').trim()||'#fff',mut=cs.getPropertyValue('--mut').trim()||'#999';
    vx.clearRect(0,0,W,H);
    const g=vx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#2a2118');g.addColorStop(1,'#15110d');vx.fillStyle=g;vx.beginPath();vx.roundRect(0,0,W,H,14*d);vx.fill();
    const px=W/2,py=H*1.12,R=H*0.98,A0=-52*Math.PI/180,A1=52*Math.PI/180,ang=p=>A0+(A1-A0)*p,pt=(p,r)=>[px+Math.sin(ang(p))*r,py-Math.cos(ang(p))*r];
    vx.lineCap='butt';
    vx.lineWidth=7*d;vx.strokeStyle='rgba(255,255,255,.22)';vx.beginPath();vx.arc(px,py,R*0.8,ang(0)-Math.PI/2,ang(vpos(0))-Math.PI/2);vx.stroke();
    vx.strokeStyle='#ff5a4d';vx.beginPath();vx.arc(px,py,R*0.8,ang(vpos(0))-Math.PI/2,ang(1)-Math.PI/2);vx.stroke();
    vx.font=(11*d)+'px system-ui,sans-serif';vx.textAlign='center';vx.textBaseline='middle';vx.fillStyle=mut;vx.lineWidth=1.5*d;
    for(const v of [-20,-10,-7,-5,-3,-2,-1,0,1,2,3]){const p=vpos(v),a=pt(p,R*0.8-6*d),b=pt(p,R*0.8-(v%5===0||v===-7||v===-3?16:11)*d),t=pt(p,R*0.8-28*d);vx.strokeStyle=v>=0?'#ff5a4d':mut;vx.beginPath();vx.moveTo(a[0],a[1]);vx.lineTo(b[0],b[1]);vx.stroke();if([-20,-10,-7,-5,-3,0,3].includes(v)){vx.fillStyle=v>=0?'#ff8a7d':mut;vx.fillText((v>0?'+':v<0?'−':'')+Math.abs(v),t[0],t[1])}}
    vx.fillStyle=mut;vx.font=(13*d)+'px system-ui,sans-serif';vx.fillText('VU',px,H*0.74);
    const p=vpos(vuNow),tip=pt(p,R*0.86),base=pt(p,R*0.2);
    vx.strokeStyle='rgba(0,0,0,.45)';vx.lineWidth=3.2*d;vx.beginPath();vx.moveTo(base[0]+2*d,base[1]+2*d);vx.lineTo(tip[0]+2*d,tip[1]+2*d);vx.stroke();
    vx.strokeStyle=fg;vx.lineWidth=2*d;vx.beginPath();vx.moveTo(base[0],base[1]);vx.lineTo(tip[0],tip[1]);vx.stroke();
    vx.fillStyle=now-vuClip<1500?'#ff3b30':'rgba(255,255,255,.14)';vx.beginPath();vx.arc(W-18*d,18*d,6*d,0,7);vx.fill();
  };
  const vuShow=o=>{vuNow=o.vu;vuClip=o.clip;const t=Math.abs(o.vu)<99?(o.vu>=0?'+':'−')+Math.abs(o.vu).toFixed(1):'–';$('#tnVuN').textContent=o.vu<-60?'–':t;$('#tnVuPk').textContent='Peak '+(o.peak>-100?(o.peak.toFixed(1).replace('-','−')+' dBFS'):'–')};
  const meterUi=()=>{$('#tnSpl').dataset.meter=S.mt;document.querySelectorAll('#tnSplMt button').forEach(b=>b.classList.toggle('on',b.dataset.mt===S.mt));document.querySelectorAll('#tnVuRef button').forEach(b=>b.classList.toggle('on',+b.dataset.r===S.vr))};
  const labels=()=>{
    meterUi();
    document.querySelectorAll('#tnSplW button').forEach(b=>b.classList.toggle('on',b.dataset.w===S.w));
    document.querySelectorAll('#tnSplTm button').forEach(b=>b.classList.toggle('on',b.dataset.t===S.t));
    $('#tnSplU').textContent=S.w==='Z'?'dB':'dB('+S.w+')';
    $('#tnSplT').textContent=S.t==='F'?'Fast':'Slow';
    const c=$('#tnSplCal');c.textContent=S.cal?'Calibrated':'Not calibrated · reading is approximate';c.classList.toggle('on',S.cal);
  };
  const drawHist=()=>{
    const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;
    const d=Math.min(3,window.devicePixelRatio||1);if(cv.width!==Math.round(w*d)||cv.height!==Math.round(h*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d)}
    const W=cv.width,H=cv.height,acc=getComputedStyle($('#tune')).getPropertyValue('--acc').trim()||'#f0a04b';
    cx.clearRect(0,0,W,H);cx.lineWidth=1;
    for(const db of [50,70,90,110]){const y=Math.round(H*(1-pct(db)/100))+.5;cx.strokeStyle='rgba(255,255,255,.07)';cx.beginPath();cx.moveTo(0,y);cx.lineTo(W,y);cx.stroke()}
    if(hist.length<2)return;
    const x=i=>W-(hist.length-1-i)/(HIST-1)*W,y=v=>H*(1-pct(v)/100);
    cx.beginPath();cx.moveTo(x(0),H);for(let i=0;i<hist.length;i++)cx.lineTo(x(i),y(hist[i]));cx.lineTo(x(hist.length-1),H);cx.closePath();
    const g=cx.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(240,160,75,.45)');g.addColorStop(1,'rgba(240,160,75,.05)');cx.fillStyle=g;cx.fill();
    cx.beginPath();for(let i=0;i<hist.length;i++)i?cx.lineTo(x(i),y(hist[i])):cx.moveTo(x(i),y(hist[i]));
    cx.strokeStyle=acc;cx.lineWidth=1.6*d;cx.lineJoin='round';cx.stroke();
  };
  const show=(o,now)=>{
    const big=$('#tnSplDb');big.textContent=f1(o.db);big.style.color=zone(o.db);
    $('#tnSplLeq').textContent=f1(o.leq);$('#tnSplMax').textContent=f1(o.max);$('#tnSplMin').textContent=f1(o.min);$('#tnSplPk').textContent=f1(o.peak);
    $('#tnSplBar').firstElementChild.style.transform='scaleX('+(1-pct(o.db)/100).toFixed(3)+')';
    $('#tnSplBar').lastElementChild.style.left='calc('+pct(o.max).toFixed(2)+'% - 1px)';
    $('#tnSplWarn').textContent=now-o.clip<1500?'The microphone is overloaded. The real level is higher than shown.':'';
  };
  /* dBFS: the digital level of the signal as it arrives, with no weighting and no calibration. Peak is the highest sample (held until Reset), RMS is the average power over about 0.3 s. 0 dBFS is full scale. */
  const FS_LO=-60,fsPk=$('#tnFsPk'),fsRms=$('#tnFsRms'),fsB=document.querySelectorAll('#tnFs .fsB');
  let fsP=-200,fsHold=-200,fsHoldAt=0,fsMax=-200,fsPw=0,fsClip=-1e9;
  const fsPct=d=>Math.max(0,Math.min(100,(d-FS_LO)/-FS_LO*100)),fsTxt=d=>d>-90?d.toFixed(1).replace('-','\u2212'):'\u2013';
  const fsReset=()=>{fsP=fsHold=fsMax=-200;fsPw=0;fsClip=-1e9;if(fsPk){fsPk.textContent='\u2013';fsRms.textContent='\u2013'}};
  const fsShow=(blk,now,dt)=>{
    if(!fsPk)return;let pk=0,ss=0;for(let i=0;i<blk.length;i++){const v=blk[i],a=v<0?-v:v;if(a>pk)pk=a;ss+=v*v}
    const pd=pk>1e-5?20*Math.log10(pk):-200,pw=ss/blk.length;
    fsP=Math.max(pd,fsP-0.03*dt);                                   /* the bar falls at 30 dB a second */
    if(pd>=fsHold||now-fsHoldAt>1500){if(pd>=fsHold)fsHoldAt=now;fsHold=Math.max(pd,fsHold-0.03*dt)}   /* the marker waits 1.5 s */
    if(pd>fsMax)fsMax=pd;if(pk>=0.999)fsClip=now;
    fsPw+=(pw-fsPw)*(1-Math.exp(-dt/300));const rd=fsPw>1e-12?10*Math.log10(fsPw):-200;
    fsPk.textContent=fsTxt(fsMax);fsPk.style.color=now-fsClip<1500?'#ff5a4d':'';fsRms.textContent=fsTxt(rd);
    fsB[0].firstElementChild.style.transform='scaleX('+(1-fsPct(fsP)/100).toFixed(3)+')';
    fsB[0].lastElementChild.style.left='calc('+fsPct(fsHold).toFixed(2)+'% - 1px)';
    fsB[1].firstElementChild.style.transform='scaleX('+(1-fsPct(rd)/100).toFixed(3)+')'};
  const frame=(now,b,rate)=>{
    if(!on)return;
    if(!M||rate!==sr){sr=rate;mk()}
    const dt=tLast?now-tLast:0;tLast=now;
    const m=Math.max(256,Math.min(b.length,dt?Math.round(dt/1000*sr):2048));
    const blk=b.subarray(b.length-m);last=M.push(blk,now);
    vuShow(V.push(blk,now));if(S.mt==='vu')drawVu(now);
    fsShow(blk,now,dt||16);
    show(last,now);
    if(now-tHist>100){tHist=now;if(isFinite(last.db)){hist.push(Math.max(LO-5,Math.min(HI+5,last.db)));if(hist.length>HIST)hist.shift()}drawHist()}
  };
  const mode=m=>{on=!!m;if(on){fsReset();tLast=0;tHist=0;hist=[];if(M)M.reset();labels();ref=Math.round((last&&isFinite(last.db)?last.db:94)*2)/2}};
  const setOpt=(k,v)=>{S[k]=v;save();if(M)M.set(k==='w'?'weighting':'time',v);if(k==='w'){hist=[];}labels()};
  $('#tnSplW').onclick=e=>{const b=e.target.closest('button');if(b&&b.dataset.w!==S.w)setOpt('w',b.dataset.w)};
  $('#tnSplTm').onclick=e=>{const b=e.target.closest('button');if(b&&b.dataset.t!==S.t)setOpt('t',b.dataset.t)};
  $('#tnSplRs').onclick=()=>{fsReset();if(M)M.reset();if(V)V.reset();hist=[]};
  $('#tnSplMt').onclick=e=>{const b=e.target.closest('button');if(b&&b.dataset.mt!==S.mt){S.mt=b.dataset.mt;save();meterUi()}};
  $('#tnVuRef').onclick=e=>{const b=e.target.closest('button');if(b){S.vr=+b.dataset.r;save();if(V){V.set('refDb',S.vr);V.reset()}meterUi()}};
  /* calibrate: enter what a reference meter reads; the offset moves so the meter shows exactly that now */
  const refDraw=()=>{$('#tnSplRef').textContent=ref.toFixed(1)};
  const open=o=>{$('#tnSplSh').hidden=!o;$('#tnSplBg').hidden=!o;if(o){ref=Math.round((last&&isFinite(last.db)?last.db:94)*2)/2;refDraw()}};
  $('#tnSplCb').onclick=()=>open(true);$('#tnSplX').onclick=$('#tnSplBg').onclick=()=>open(false);
  $('#tnSplDn').onclick=()=>{ref=Math.max(30,ref-0.5);refDraw()};$('#tnSplUp').onclick=()=>{ref=Math.min(130,ref+0.5);refDraw()};
  $('#tnSplSet').onclick=()=>{
    if(!last||!isFinite(last.db)){if(typeof note==='function')note('Let the meter read a steady sound first.');return}
    S.offset=Math.max(61,Math.min(179,S.offset+(ref-last.db)));S.cal=true;save();if(M)M.set('offset',S.offset);if(M)M.reset();hist=[];labels();open(false);
    if(typeof note==='function')note('Calibrated: the meter now reads '+ref.toFixed(1)+' dB');
  };
  $('#tnSplDef').onclick=()=>{S.offset=ET.DEFAULT_OFFSET;S.cal=false;save();if(M){M.set('offset',S.offset);M.reset()}hist=[];labels();open(false)};
  /* Spectrum and Level are two views of one Meter tab: the switch at the top of each screen changes the mode behind the tab */
  $('#tune').addEventListener('click',e=>{const b=e.target.closest('.mtSw button');if(!b||b.classList.contains('on'))return;const t=document.querySelector('#tnModes button[data-m="'+b.dataset.go+'"]');if(t)t.click()});
  labels();
  if($('#tune').dataset.mode==='spl')mode(true);
  return {frame,mode,state:S,last:()=>last};
})();
