/* EvoTune: guitar and bass tuning data + the tuning sheet (presets and per-string semitone edits).
   The chosen preset and any custom edits are saved on this device, separately for guitar and bass. */
const TuneStr=(()=>{
  const $=s=>document.querySelector(s);
  const KEY='evotune.tun';
  let st={guitar:{id:'std',off:null},bass:{id:'b4',off:null}};          /* off = per-string semitone edits (array) or null */
  try{const j=JSON.parse(localStorage.getItem(KEY)||'null');if(j)for(const m of['guitar','bass'])if(j[m]&&ET.PRESETS[m].some(p=>p.id===j[m].id||j[m].id==='custom'))st[m]=j[m]}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};
  let lastKey='';
  let mode='guitar',SPf=()=>({mode:'sharp'}),onChange=()=>{};
  const preset=m=>ET.PRESETS[m].find(p=>p.id===st[m].id)||ET.PRESETS[m][0];
  const base=m=>st[m].id==='custom'?(st[m].base?ET.PRESETS[m].find(p=>p.id===st[m].base):ET.PRESETS[m][0]):preset(m);
  const strings=m=>ET.applyOffsets(base(m).strings,st[m].off);
  const label=m=>st[m].id==='custom'?'Custom':preset(m).name;
  const nm=(midi)=>ET.noteName(((midi%12)+12)%12,SPf())+Math.floor(midi/12-1);
  const api={
    setMode(m){mode=m;api.draw(-1)},
    strings:()=>strings(mode),
    window:()=>ET.windowFor(strings(mode)),
    label:()=>label(mode),
    /* chips row; active = index of the string being tuned (-1 none), ok = in tune */
    draw(active,ok){
      const s=strings(mode),el=$('#tnStr');
      const key=mode+'|'+active+'|'+(ok?1:0)+'|'+s.join(',')+'|'+SPf().mode+JSON.stringify(SPf().custom||0)+'|'+label(mode);
      if(key===lastKey)return;lastKey=key;                       /* called every frame: only touch the DOM when something changed */
      el.innerHTML=s.map((m,i)=>'<button type="button" tabindex="-1" class="'+(i===active?(ok?'ok':'on'):'')+'">'+ET.noteName(((m%12)+12)%12,SPf())+'<small>'+(s.length-i)+'</small></button>').join('');
      $('#tnPre').textContent=label(mode);
    },
    spelling(f){SPf=f},
    onChange(f){onChange=f},
    noteLabel:nm,
  };
  const open=o=>{$('#tnTu').hidden=!o;$('#tnTuBg').hidden=!o;if(o)sheet()};
  const sheet=()=>{
    $('#tnTuH').textContent=(mode==='guitar'?'Guitar':'Bass')+' tuning';
    $('#tnTuL').innerHTML=ET.PRESETS[mode].map(p=>'<button type="button" data-id="'+p.id+'" class="'+(st[mode].id===p.id?'on':'')+'">'+p.name+'<small>'+p.strings.slice().map(nm).join(' ')+'</small></button>').join('')
      +(st[mode].id==='custom'?'<button type="button" class="on" data-id="custom">Custom<small>'+strings(mode).map(nm).join(' ')+'</small></button>':'');
    const s=strings(mode),off=st[mode].off||[];
    $('#tnTuS').innerHTML='<h4>Change a string by semitones (makes it Custom)</h4>'+s.map((m,i)=>'<div class="row"><span>String '+(s.length-i)+'</span><button type="button" data-i="'+i+'" data-d="-1" aria-label="Lower">−</button><b>'+nm(m)+'</b><button type="button" data-i="'+i+'" data-d="1" aria-label="Higher">+</button></div>').join('');
  };
  $('#tnPre').onclick=()=>open(true);$('#tnTuX').onclick=$('#tnTuBg').onclick=()=>open(false);
  $('#tnTuL').onclick=e=>{const b=e.target.closest('button');if(!b)return;const id=b.dataset.id;if(id!=='custom')st[mode]={id,off:null};save();sheet();api.draw(-1);onChange()};
  $('#tnTuS').onclick=e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i,d=+b.dataset.d;
    const cur=st[mode];const baseId=cur.id==='custom'?cur.base:cur.id;
    const off=(cur.off||new Array(ET.PRESETS[mode][0].strings.length).fill(0)).slice();
    const n=base(mode).strings.length;while(off.length<n)off.push(0);
    off[i]=(off[i]||0)+d;
    st[mode]={id:off.some(x=>x)?'custom':baseId,base:baseId,off:off.some(x=>x)?off:null};
    save();sheet();api.draw(-1);onChange()};
  return api;
})();
