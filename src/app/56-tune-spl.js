/* EvoTune: dB SPL mode. A sound level meter: the level now (A, C or Z weighting; Fast or Slow), Leq, Max, Min, Peak, a 60 second history,
   and a warning when the microphone is overloaded. The phone microphone is not calibrated, so the default reading is only a guess:
   Calibrate sets it against a reference meter. Maths is src/core/spl.js; this file is the screen. */
window.TuneSpl=(()=>{
  const $=s=>document.querySelector(s),KEY='evotune.spl',LO=30,HI=130,HIST=600;
  const S={w:'A',t:'F',offset:ET.DEFAULT_OFFSET,cal:false};
  try{const j=JSON.parse(localStorage.getItem(KEY)||'null');if(j&&typeof j==='object'){if(['A','C','Z'].includes(j.w))S.w=j.w;if(['F','S'].includes(j.t))S.t=j.t;if(isFinite(j.offset)&&j.offset>60&&j.offset<180){S.offset=j.offset;S.cal=!!j.cal}}}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
  let M=null,sr=0,on=false,tLast=0,tHist=0,last=null,ref=94,hist=[];
  const cv=$('#tnSplCv'),cx=cv.getContext('2d');
  const f1=v=>isFinite(v)?v.toFixed(1):'–';
  const pct=d=>Math.max(0,Math.min(100,(d-LO)/(HI-LO)*100));
  const zone=d=>d<70?'#7ddc8a':d<85?'var(--fg)':d<100?'#ff9a2e':'#ff5a4d';
  const mk=()=>{M=ET.createSpl({sr,weighting:S.w,time:S.t,offset:S.offset})};
  const labels=()=>{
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
  const frame=(now,b,rate)=>{
    if(!on)return;
    if(!M||rate!==sr){sr=rate;mk()}
    const dt=tLast?now-tLast:0;tLast=now;
    const m=Math.max(256,Math.min(b.length,dt?Math.round(dt/1000*sr):2048));
    last=M.push(b.subarray(b.length-m),now);
    show(last,now);
    if(now-tHist>100){tHist=now;if(isFinite(last.db)){hist.push(Math.max(LO-5,Math.min(HI+5,last.db)));if(hist.length>HIST)hist.shift()}drawHist()}
  };
  const mode=m=>{on=!!m;if(on){tLast=0;tHist=0;hist=[];if(M)M.reset();labels();ref=Math.round((last&&isFinite(last.db)?last.db:94)*2)/2}};
  const setOpt=(k,v)=>{S[k]=v;save();if(M)M.set(k==='w'?'weighting':'time',v);if(k==='w'){hist=[];}labels()};
  $('#tnSplW').onclick=e=>{const b=e.target.closest('button');if(b&&b.dataset.w!==S.w)setOpt('w',b.dataset.w)};
  $('#tnSplTm').onclick=e=>{const b=e.target.closest('button');if(b&&b.dataset.t!==S.t)setOpt('t',b.dataset.t)};
  $('#tnSplRs').onclick=()=>{if(M)M.reset();hist=[]};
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
