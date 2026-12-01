/* EvoTune: Drum mode. Tap a drum on the kit picture (Snare, Tom 1, Tom 2, Floor, Kick), its own drawing opens, hit it, and the tuner reads the note the head rings at and shows how far
   that is from the drummer's own target note for that drum. Every drummer likes different notes, so the target is theirs to choose:
   step it up or down with + and −, or press "Use last hit" after the drum sounds right. Targets are kept per drum
   inside a named kit, and kits are saved on this device. The Lugs view measures lug by lug and shows how even the head is.
   Detection (hit tracker + peak finder) is src/core/drum.js; this file is the screen. */
window.TuneDrum=(()=>{
  const $=s=>document.querySelector(s),KEY='evotune.drum',D=ET.DRUMS,TOL=10;      /* in tune = within 10 cents of the target */
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const S={drum:'snare',head:'top',view:'tune',free:false,kit:'My kit',kits:{}};
  try{const j=JSON.parse(localStorage.getItem(KEY)||'null');if(j&&typeof j==='object')Object.assign(S,j)}catch(e){}
  const fix=()=>{
    if(!D.some(d=>d.id===S.drum))S.drum='snare';
    S.head='top';
    if(S.view!=='lugs')S.view='tune';
    S.free=!!S.free;
    if(!S.kits||typeof S.kits!=='object'||Array.isArray(S.kits))S.kits={};
    for(const n of Object.keys(S.kits)){const k=S.kits[n];if(!k||typeof k!=='object')delete S.kits[n];else{if(!k.t||typeof k.t!=='object')k.t={};if(!k.l||typeof k.l!=='object')k.l={};if(!k.p||typeof k.p!=='object')k.p={};if(!k.c||typeof k.c!=='object')k.c={};if(typeof k.tone!=='string'||!ET.TONES.some(t=>t.id===k.tone))k.tone=null}}
    if(!Object.keys(S.kits).length)S.kits['My kit']={t:{},l:{},p:{},c:{},tone:null};
    if(!S.kits[S.kit])S.kit=Object.keys(S.kits)[0];
  };fix();
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
  const dr=()=>D.find(d=>d.id===S.drum),kit=()=>S.kits[S.kit],tk=()=>S.drum+'.top';
  const tgtOf=id=>{const v=kit().t[id+'.top'];return typeof v==='number'&&isFinite(v)?v:D.find(d=>d.id===id).def};
  const target=()=>tgtOf(S.drum);
  const lugN=()=>{const v=kit().l[tk()];return v>=4&&v<=12?v:dr().lugs};
  const a4=()=>+$('#tnRef').value||440;
  const SPf=()=>window.__tuneSP?window.__tuneSP():{mode:'sharp'};
  const nm=m=>{const r=Math.round(m);return ET.noteName(((r%12)+12)%12,SPf())+(Math.floor(r/12)-1)};
  const sg=c=>(c>0?'+':c<0?'−':'')+Math.abs(c);                           /* signed, with a real minus sign */
  const tLabel=m=>{const c=Math.round((m-Math.round(m))*100);return nm(m)+(c?' '+sg(c)+'¢':'')};
  const msg=t=>{const e=$('#tnMsg');if(e.textContent!==t)e.textContent=t};
  /* the drawings (www/img) and where each drum's top head is inside its picture: ellipse centre and radii in the picture's own pixels */
  const ART={snare:{img:'drum-snare',w:1774,h:887,e:[893,157,636,62]},tom1:{img:'drum-tom1',w:1536,h:1024,e:[778,160,418,50]},tom2:{img:'drum-tom2',w:1536,h:1024,e:[790,160,520,62]},
    floor:{img:'drum-floor',w:1312,h:1199,e:[655,96,346,52]},kick:{img:'drum-kick',w:1536,h:1024,e:[895,500,292,388]}};
  let on=false,tracker=null,last=null,hist=[],screen='pick';
  const LG={};                                                              /* lug measurements this session, per drum + head */
  const lg=()=>LG[tk()]||(LG[tk()]={f:[],cur:0});

  /* ---------- drum chips, head and view switches ---------- */
  const drawTop=()=>{
    const t=$('#tune'),A=ART[S.drum],img=$('#tnDImg');
    t.dataset.dscreen=screen;t.dataset.view=S.view;
    document.querySelectorAll('#tnView button').forEach(b=>b.classList.toggle('on',b.dataset.v===S.view));
    $('#tnDName').textContent=dr().name;
    const src='img/'+A.img+'.webp';if(img.getAttribute('src')!==src)img.src=src;
    $('#tnDStage').style.setProperty('--ar',(A.w/A.h).toFixed(4));
    const sv=$('#tnDSvg'),el=$('#tnDFill');sv.setAttribute('viewBox','0 0 '+A.w+' '+A.h);
    el.setAttribute('cx',A.e[0]);el.setAttribute('cy',A.e[1]);el.setAttribute('rx',A.e[2]);el.setAttribute('ry',A.e[3]);
  };
  const fillOff=()=>{$('#tnDFill').classList.remove('on');$('#tnDSvg').classList.remove('on')};
  const fillHit=()=>{const el=$('#tnDFill');el.classList.remove('on');void el.getBoundingClientRect();el.classList.add('on');$('#tnDSvg').classList.add('on')};   /* the head lights up with the note */
  const drawTarget=()=>{
    const t=target();
    $('#tnTgN').textContent=S.free?'Free':tLabel(t);
    $('#tnTgH').textContent=S.free?'any note':ET.midiToFreq(t,a4()).toFixed(1)+' Hz';
    $('#tnFree').classList.toggle('on',S.free);$('#tnFree').setAttribute('aria-pressed',S.free);
    $('#tnKit').textContent=S.kit;
    eqMarks();
  };
  const setTarget=m=>{kit().t[tk()]=Math.max(12,Math.min(96,Math.round(m*100)/100));S.free=false;save();redraw()};

  /* ---------- tune view: the last hit against the target ---------- */
  const showTune=()=>{
    const t=$('#tune');
    if(!last){$('#tnName').textContent='–';$('#tnOct').textContent='';$('#tnHz').textContent='';$('#tnCents').textContent='';t.classList.remove('ok');$('#tnDHist').textContent='';$('#tnDPk').textContent='';return}
    const n=ET.nearestNote(last.f,a4(),SPf()),dev=S.free?n.cents:(last.midi-target())*100,r=Math.round(dev);
    $('#tnName').textContent=n.name;$('#tnOct').textContent=n.octave;$('#tnHz').textContent=last.f.toFixed(1)+' Hz';
    $('#tnCents').textContent=Math.abs(dev)>=100?sg(Math.round(dev/10)/10)+' semitones':sg(r)+' cents';
    const ok=!S.free&&Math.abs(dev)<=TOL;t.classList.toggle('ok',ok);
    msg(S.free?'Free mode: showing the nearest note':ok?'In tune':Math.abs(dev)<=30?(dev<0?'Close. Tighten a little.':'Close. Loosen a little.'):(dev<0?'Too low. Tighten the head.':'Too high. Loosen the head.'));
    $('#tnDHist').textContent=hist.length?'Last hits: '+hist.map(x=>sg(x)).join('  '):'';
    $('#tnDPk').textContent=last.peaks.length>1?'Peaks heard: '+last.peaks.map(p=>Math.round(p.freq)+' Hz').join(' · ')+' (the lowest strong one is the note)':'';
  };

  /* ---------- lugs view: lug by lug, how even is the head ---------- */
  const lugDraw=()=>{
    const L=lg(),N=lugN();L.f.length=Math.min(L.f.length,N);if(L.cur>=N)L.cur=0;
    const ms=L.f.map(f=>f?ET.freqToMidi(f,a4()):null),meas=ms.filter(x=>x!=null),avg=meas.length?meas.reduce((a,b)=>a+b,0)/meas.length:0;
    let h='<u class="mid"></u>';
    for(let i=0;i<N;i++){
      const v=ms[i]!=null?(ms[i]-avg)*100:null,hh=v==null?3:Math.min(58,Math.max(3,Math.abs(v)*1.5)),col=v==null?'var(--ln)':Math.abs(v)<=8?'#7ddc8a':Math.abs(v)<=20?'#ffc83d':'#ff5a4d';
      h+='<button type="button" class="lgc'+(i===L.cur?' cur':'')+'" data-i="'+i+'" aria-label="Lug '+(i+1)+(v==null?', not measured':', '+sg(Math.round(v))+' cents from the average')+'"><i style="top:'+(v==null||v<0?60:60-hh)+'px;height:'+hh+'px;background:'+col+'"></i><b>'+(i+1)+'</b></button>';
    }
    $('#tnLgBars').innerHTML=h;$('#tnLgN').textContent=N;
    $('#tnLgHint').textContent='Hit near lug '+(L.cur+1);
    let s='';
    if(meas.length>=2){const sp=(Math.max(...meas)-Math.min(...meas))*100;s='Spread '+Math.round(sp)+' cents'+(meas.length===N?(sp<=15?' · even':' · adjust the red and yellow lugs'):'')}
    else s='Hit each lug in turn. Bars show how far each is from the average.';
    if(meas.length&&!S.free)s+='\nAverage '+nm(avg)+', '+sg(Math.round((avg-target())*100))+' cents from the target';
    if(toneId()){const r=rec(S.drum);s+=(s?'\n':'')+'Top lugs should read about '+Math.round(r.top)+' Hz for '+ET.toneOf(toneId()).name}
    $('#tnLgSum').textContent=s;
    msg('');
  };
  const lugHit=()=>{const L=lg(),N=lugN();L.f[L.cur]=last.f;L.cur=(L.cur+1)%N;lugDraw()};

  const redraw=()=>{drawTop();drawTarget();drawRec();if(screen==='drum'){if(S.view==='lugs')lugDraw();else showTune()}};

  /* ---------- 12-band live meter (log-spaced over the drum's range), with the target and the last hit marked ---------- */
  const NB=12,eqBox=$('#tnDEq'),hann=(()=>{const n=8192,w=new Float64Array(n);for(let i=0;i<n;i++)w[i]=0.5-0.5*Math.cos(2*Math.PI*i/(n-1));return w})();
  eqBox.querySelector('.eqb').innerHTML='<b><i></i></b>'.repeat(NB);
  const eqB=[...eqBox.querySelectorAll('.eqb b')],eqI=eqB.map(b=>b.firstChild),eqV=new Float64Array(NB),FR=new Float64Array(16384),FI=new Float64Array(16384);
  let eqT=0;
  const bandOf=f=>{const d=dr();if(f<d.lo||f>d.hi)return -1;return Math.min(NB-1,Math.floor(Math.log(f/d.lo)/Math.log(d.hi/d.lo)*NB))};
  const xOf=f=>Math.max(0,Math.min(100,Math.log(f/dr().lo)/Math.log(dr().hi/dr().lo)*100));
  const eqMarks=()=>{
    const d=dr(),tl=eqBox.querySelector('.tl'),hl=eqBox.querySelector('.hl'),tf=ET.midiToFreq(target(),a4());
    $('#tnEqLo').textContent=Math.round(d.lo)+' Hz';$('#tnEqHi').textContent=Math.round(d.hi)+' Hz';
    const tin=!S.free&&tf>=d.lo&&tf<=d.hi;
    tl.style.display=tin?'block':'none';tl.style.left=tin?xOf(tf)+'%':0;$('#tnEqTg').textContent=tin?nm(target()):'';$('#tnEqTg').style.left=tin?xOf(tf)+'%':0;
    const lin=last&&last.f>=d.lo&&last.f<=d.hi;hl.style.display=lin?'block':'none';if(lin)hl.style.left=xOf(last.f)+'%';
    const tb=tin?bandOf(tf):-1,hb=lin?bandOf(last.f):-1;
    eqB.forEach((b,i)=>{b.classList.toggle('tg',i===tb);b.classList.toggle('hit',i===hb)});
  };
  const eqFrame=(now,b,sr)=>{
    if(now-eqT<32)return;eqT=now;
    const n=8192,off=b.length-n,d=dr();
    for(let i=0;i<n;i++)FR[i]=b[off+i]*hann[i];FR.fill(0,n);FI.fill(0);
    ET.fft(FR,FI,false);
    const hz=sr/16384,k0=Math.max(1,Math.floor(d.lo/hz)),k1=Math.min(8190,Math.ceil(d.hi/hz)),ratio=Math.log(d.hi/d.lo);
    const lv=new Float64Array(NB);
    for(let k=k0;k<=k1;k++){const j=Math.min(NB-1,Math.floor(Math.log(k*hz/d.lo)/ratio*NB));if(j<0)continue;const m=Math.hypot(FR[k],FI[k]);if(m>lv[j])lv[j]=m}
    for(let j=0;j<NB;j++){
      const db=20*Math.log10(lv[j]/(n/4)+1e-9),v=Math.max(0,Math.min(1,(db+85)/65));       /* -85 dBFS (room) .. -20 dBFS (loud hit) */
      eqV[j]=v>eqV[j]?v:Math.max(v,eqV[j]-0.045);                                          /* instant rise, smooth fall */
      eqI[j].style.height=Math.max(2,eqV[j]*100).toFixed(1)+'%';
    }
  };

  /* ---------- hits ---------- */
  const frame=(now,b,sr)=>{
    if(!on||screen!=='drum')return;
    if(S.view==='tune')eqFrame(now,b,sr);
    if(!tracker){tracker=ET.createHitTracker({waitMs:dr().wait})}
    const ev=tracker.push(b,sr,now);
    if(!ev)return;
    const r=ET.analyzeHit(ev.x,sr,dr());
    if(!r){msg('No clear note. Hit it once and let it ring.');return}
    const midi=ET.freqToMidi(r.freq,a4());
    last={f:r.freq,midi,peaks:r.peaks};
    hist.unshift(Math.round((midi-(S.free?Math.round(midi):target()))*100));hist=hist.slice(0,5);
    fillHit();eqMarks();
    if(S.view==='lugs'){lugHit()}else showTune();
  };
  const resetRun=()=>{tracker=null;last=null;hist=[];fillOff();eqV.fill(0);eqMarks()};
  const mode=m=>{
    on=!!m;if(!on){$('#tune').classList.remove('ok');return}
    screen='pick';resetRun();redraw();msg('');
  };

  /* ---------- controls ---------- */
  const openDrum=id=>{S.drum=id;save();screen='drum';resetRun();redraw();msg('Hit the '+dr().name.toLowerCase())};
  $('#tnKitImg').onclick=e=>{const b=e.target.closest('.hs');if(b)openDrum(b.dataset.d)};
  $('#tnDBack').onclick=()=>{screen='pick';resetRun();redraw();msg('');$('#tnBody').scrollTo&&$('#tnBody').scrollTo(0,0)};
  $('#tnView').onclick=e=>{const b=e.target.closest('button');if(!b||b.dataset.v===S.view)return;S.view=b.dataset.v;save();redraw();if(S.view==='tune'&&!last)msg('Hit the drum')};
  $('#tnTgDn').onclick=()=>setTarget(Math.round(target())-1);
  $('#tnTgUp').onclick=()=>setTarget(Math.round(target())+1);
  $('#tnTgSet').onclick=()=>{if(!last){if(typeof note==='function')note('Hit the drum first, then press Use last hit.');return}setTarget(last.midi)};
  $('#tnFree').onclick=()=>{S.free=!S.free;save();redraw()};
  $('#tnLgBars').onclick=e=>{const b=e.target.closest('.lgc');if(!b)return;lg().cur=+b.dataset.i;lugDraw()};
  $('#tnLgRst').onclick=()=>{delete LG[tk()];lugDraw()};
  const lugStep=d=>{kit().l[tk()]=Math.max(4,Math.min(12,lugN()+d));save();lugDraw()};
  $('#tnLgDn').onclick=()=>lugStep(-1);$('#tnLgUp').onclick=()=>lugStep(1);

  /* ---------- profile and tone: sizes of the drums -> a suggested note for each, for the style the drummer picks ---------- */
  const SZ=ET.SIZES,HD=ET.HEADS;
  const prof=id=>{const p=kit().p[id]||{},z=SZ[id];return{d:p.d>=z.min&&p.d<=z.max?p.d:z.def,h:HD.some(x=>x[0]===p.h)?p.h:'std'}};
  const anch=id=>{const v=kit().c[id];return v>0?v:0};
  const toneId=()=>kit().tone||null;
  const rec=id=>ET.recommend(id,prof(id).d,toneId()||'pop',anch(id));
  const fitHz=(id,f)=>{const d=D.find(x=>x.id===id);return Math.max(d.lo*1.03,Math.min(d.hi*0.97,f))};     /* keep the suggestion inside what the microphone can read for this drum */
  const drawRec=()=>{
    const b=$('#tnDRec'),t=toneId();
    if(!t){b.hidden=true;return}
    const r=rec(S.drum),f=fitHz(S.drum,r.fund);
    b.hidden=false;b.dataset.f=f;
    b.textContent=ET.toneOf(t).name+', '+prof(S.drum).d+'″: aim for '+Math.round(f)+' Hz ('+tLabel(ET.freqToMidi(f,a4()))+')\nLug reading about '+Math.round(r.top)+' Hz top · '+Math.round(r.bottom)+' Hz bottom. Tap to use.';
  };
  const prDraw=()=>{
    const t=toneId();
    $('#tnPrT').innerHTML=ET.TONES.map(x=>'<button type="button" data-t="'+x.id+'" aria-pressed="'+(x.id===t)+'" class="'+(x.id===t?'on':'')+'">'+x.name+'</button>').join('');
    $('#tnPrTx').textContent=t?ET.toneOf(t).text:'Choose a style to get a suggested note for each drum.';
    $('#tnPrGo').disabled=!t;
    $('#tnPrL').innerHTML=D.slice().sort((a,b)=>['snare','tom1','tom2','floor','kick'].indexOf(a.id)-['snare','tom1','tom2','floor','kick'].indexOf(b.id)).map(d=>{
      const p=prof(d.id),r=rec(d.id),f=fitHz(d.id,r.fund),hn=HD.find(x=>x[0]===p.h)[1];
      return '<div class="prRow"><div class="prH"><b>'+d.name+'</b><span class="prO">'+(t?Math.round(f)+' Hz · '+nm(ET.freqToMidi(f,a4())):'–')+'</span></div>'
        +'<div class="prC"><div class="prSz"><button type="button" data-id="'+d.id+'" data-a="-1" aria-label="'+d.name+' smaller">−</button><b>'+p.d+'″</b><button type="button" data-id="'+d.id+'" data-a="1" aria-label="'+d.name+' bigger">+</button></div>'
        +'<button type="button" class="prHd" data-hd="'+d.id+'" aria-label="'+d.name+' head">'+hn+'</button></div>'
        +(t?'<small class="prL">Lug reading: top '+Math.round(r.top)+' Hz · bottom '+Math.round(r.bottom)+' Hz'+(anch(d.id)?' · fitted to your drum<button type="button" class="prRs" data-rs="'+d.id+'">reset</button>':'')+'</small>':'')+'</div>';
    }).join('');
  };
  const prOpen=o=>{$('#tnPrSh').hidden=!o;$('#tnPrBg').hidden=!o;if(o)prDraw()};
  $('#tnPro').onclick=()=>prOpen(true);$('#tnPrX').onclick=$('#tnPrBg').onclick=()=>prOpen(false);
  $('#tnPrT').onclick=e=>{const b=e.target.closest('button');if(!b)return;kit().tone=b.dataset.t;save();prDraw();drawRec()};
  $('#tnPrL').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.a){const id=b.dataset.id,z=SZ[id],p=prof(id),d=Math.max(z.min,Math.min(z.max,p.d+(+b.dataset.a)));kit().p[id]={d,h:p.h};delete kit().c[id];save();prDraw();drawRec();return}   /* a new size makes an old fit meaningless */
    if(b.dataset.hd){const id=b.dataset.hd,p=prof(id),i=HD.findIndex(x=>x[0]===p.h);kit().p[id]={d:p.d,h:HD[(i+1)%HD.length][0]};save();prDraw();return}
    if(b.dataset.rs){delete kit().c[b.dataset.rs];save();prDraw();drawRec()}
  };
  $('#tnPrGo').onclick=()=>{
    if(!toneId())return;
    for(const d of D)kit().t[d.id+'.top']=Math.round(ET.freqToMidi(fitHz(d.id,rec(d.id).fund),a4())*100)/100;
    S.free=false;save();redraw();prOpen(false);
    if(typeof note==='function')note('Targets set for '+ET.toneOf(toneId()).name);
  };
  $('#tnDRec').onclick=()=>setTarget(ET.freqToMidi(+$('#tnDRec').dataset.f,a4()));
  $('#tnMed').onclick=()=>{
    if(!last){if(typeof note==='function')note('Hit the drum first, then press Mark as Medium.');return}
    const a=ET.anchorFrom(ET.classOf(S.drum),prof(S.drum).d,last.f);
    if(!a){if(typeof note==='function')note('That note is far from a '+prof(S.drum).d+'″ drum. Check the size in Profile & tone.');return}
    kit().c[S.drum]=a;save();redraw();
    if(typeof note==='function')note('Saved: this drum\'s Medium is '+Math.round(a)+' Hz');
  };

  /* ---------- kits ---------- */
  let askDel=-1,askT=0;
  const kitDraw=()=>{
    const ns=Object.keys(S.kits);
    $('#tnKitL').innerHTML=ns.map((n,i)=>'<div class="kRow"><button type="button" class="kN'+(n===S.kit?' on':'')+'" data-i="'+i+'">'+esc(n)+'<small>'+(n===S.kit?'in use':'tap to use')+'</small></button>'+(ns.length>1?'<button type="button" class="kD" data-d="'+i+'" aria-label="Delete '+esc(n)+'">'+(askDel===i?'Delete?':'✕')+'</button>':'')+'</div>').join('');
  };
  const kitOpen=o=>{$('#tnKitSh').hidden=!o;$('#tnKitBg').hidden=!o;if(o){askDel=-1;kitDraw()}};
  $('#tnKit').onclick=()=>kitOpen(true);$('#tnKitX').onclick=$('#tnKitBg').onclick=()=>kitOpen(false);
  $('#tnKitL').onclick=e=>{
    const ns=Object.keys(S.kits),u=e.target.closest('.kN'),x=e.target.closest('.kD');
    if(u){S.kit=ns[+u.dataset.i];save();for(const k in LG)delete LG[k];redraw();kitDraw();return}
    if(x){const i=+x.dataset.d;
      if(askDel!==i){askDel=i;clearTimeout(askT);askT=setTimeout(()=>{askDel=-1;kitDraw()},3000);kitDraw();return}     /* second tap confirms */
      const gone=ns[i];delete S.kits[gone];if(S.kit===gone)S.kit=Object.keys(S.kits)[0];askDel=-1;save();redraw();kitDraw()}
  };
  const addKit=()=>{
    let n=$('#tnKitIn').value.trim().replace(/\s+/g,' ').slice(0,24);if(!n)n='Kit '+(Object.keys(S.kits).length+1);
    const base=n;let k=2;while(S.kits[n])n=base+' '+k++;
    S.kits[n]={t:Object.assign({},kit().t),l:Object.assign({},kit().l),p:JSON.parse(JSON.stringify(kit().p)),c:Object.assign({},kit().c),tone:kit().tone};S.kit=n;save();$('#tnKitIn').value='';
    redraw();kitDraw();if(typeof note==='function')note('Saved the kit "'+n+'"');
  };
  $('#tnKitAdd').onclick=addKit;$('#tnKitIn').addEventListener('keydown',e=>{if(e.key==='Enter')addKit()});

  drawTop();drawTarget();
  const api={frame,mode,state:S,target,analyze:()=>last};
  if($('#tune').dataset.mode==='drum')mode(true);                          /* the saved mode may already be Drum */
  return api;
})();
