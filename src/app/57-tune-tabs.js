/* EvoTune: reorderable mode tabs. Press and hold a tab, then drag it sideways to move it (Auto too); a normal tap or swipe behaves as before.
   The order is remembered on this device. A mode added later is placed at the end of the saved order. */
(()=>{
  const bar=document.querySelector('#tnModes'),KEY='evotune.tabs';if(!bar)return;
  const id=b=>b.id==='tnAuto'?'auto':b.dataset.m;
  const apply=()=>{let o=null;try{o=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
    if(!Array.isArray(o))return;const all=[...bar.children],by={};all.forEach(b=>by[id(b)]=b);
    o.forEach(k=>{if(by[k]){bar.appendChild(by[k]);delete by[k]}});Object.values(by).forEach(b=>bar.appendChild(b))};
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify([...bar.children].map(id)))}catch(e){}};
  apply();
  const HOLD=280,SLOP=8;let st=null,swallow=false;
  const clear=()=>{if(!st)return;clearTimeout(st.t);clearInterval(st.raf);if(st.drag){st.b.classList.remove('drag');st.b.style.transform='';bar.classList.remove('dragging');save();swallow=true;setTimeout(()=>swallow=false,0)}st=null};
  bar.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(!b||!bar.contains(b)||e.button>0)return;
    st={b,x:e.clientX,y:e.clientY,id:e.pointerId,drag:false,tx:0,grab:0,t:setTimeout(()=>{if(!st)return;st.drag=true;st.tx=0;st.grab=st.x-b.getBoundingClientRect().left;b.classList.add('drag');bar.classList.add('dragging');try{bar.setPointerCapture(st.id)}catch(_){}st.e={clientX:st.x};st.raf=setInterval(()=>{if(!st||!st.drag)return;const br=bar.getBoundingClientRect(),x=st.e.clientX,z=56;let d=0;if(x>br.right-z)d=Math.min(18,(x-(br.right-z))/3+3);else if(x<br.left+z)d=-Math.min(18,((br.left+z)-x)/3+3);if(d){bar.scrollLeft+=d;track()}},16);if(navigator.vibrate)navigator.vibrate(8)},HOLD)}});
  /* put the dragged tab wherever the finger is: as many swaps as needed per move, so it can jump straight to the front or the end */
  const track=()=>{if(!st||!st.drag)return;const b=st.b,e=st.e;if(!e)return;
    const place=()=>{const nat=b.getBoundingClientRect().left-st.tx;st.tx=e.clientX-st.grab-nat;b.style.transform='translateX('+st.tx+'px) scale(1.06)'};
    place();
    for(let n=0;n<24;n++){const cx=b.getBoundingClientRect().left+b.offsetWidth/2,vis=[...bar.children].filter(k=>!k.hidden),i=vis.indexOf(b);let moved=false;
      for(const k of vis){if(k===b)continue;const q=k.getBoundingClientRect(),j=vis.indexOf(k),kc=q.left+q.width/2;
        if((j>i&&cx>kc)||(j<i&&cx<kc)){if(j>i)k.after(b);else k.before(b);place();moved=true;break}}
      if(!moved)break}};
  bar.addEventListener('pointermove',e=>{if(!st||e.pointerId!==st.id)return;
    if(!st.drag){if(Math.abs(e.clientX-st.x)>SLOP||Math.abs(e.clientY-st.y)>SLOP){clearTimeout(st.t);st=null}return}
    st.e=e;track()});
  ['pointerup','pointercancel'].forEach(t=>bar.addEventListener(t,clear));
  bar.addEventListener('touchmove',e=>{if(st&&st.drag)e.preventDefault()},{passive:false});
  bar.addEventListener('contextmenu',e=>{if(st)e.preventDefault()});
  bar.addEventListener('click',e=>{if(swallow){e.stopImmediatePropagation();e.preventDefault()}},true);
})();
