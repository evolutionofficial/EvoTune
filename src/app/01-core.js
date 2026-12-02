/* EvoTune shell: tiny helpers, preferences, theme, views, toast. (The tuner itself lives in 5x-tune-*.js.) */
const APP_VER='18',APP_REL='0.6'; /* APP_VER = build (cache) number; APP_REL = the version people see */
const $=s=>document.querySelector(s);
const E=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.textContent=h;return e};
const PREF=(()=>{const o={theme:'dark',lang:'en',meter:'needle'};try{Object.assign(o,JSON.parse(localStorage.getItem('evotune.prefs')||'{}'))}catch(e){}return o})();
const prefSave=()=>{try{localStorage.setItem('evotune.prefs',JSON.stringify(PREF))}catch(e){}};
/* L(en, id): English now, Indonesian later (the id text is already supplied where it exists) */
const L=(en,id)=>PREF.lang==='id'&&id?id:en;
const lightMQ=window.matchMedia?matchMedia('(prefers-color-scheme: light)'):null;
const themeNow=()=>PREF.theme==='auto'?(lightMQ&&lightMQ.matches?'light':'dark'):PREF.theme==='light'?'light':'dark';
function applyTheme(){const t=themeNow();document.documentElement.dataset.theme=t;const m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='light'?'#faf6f0':'#15110e'}
if(lightMQ&&lightMQ.addEventListener)lightMQ.addEventListener('change',()=>{if(PREF.theme==='auto')applyTheme()});
applyTheme();
function applyMeter(){document.documentElement.dataset.meter=PREF.meter==='bars'?'bars':'needle'}
applyMeter();
let noteT;
function note(m,bad){const n=$('#note');n.textContent=m;n.classList.toggle('bad',!!bad);n.classList.add('on');clearTimeout(noteT);noteT=setTimeout(()=>n.classList.remove('on'),2400)}
const show=v=>{document.querySelectorAll('.v').forEach(e=>e.classList.toggle('on',e.id===v))};
/* settings-style builders */
const sRow=(label,o={})=>{const r=E(o.go?'button':'div','srow');if(o.go){r.type='button';r.onclick=o.go}
  const l=E('div','lbl',label);if(o.sub)l.append(E('small','',o.sub));r.append(l);
  if(o.val!=null)r.append(E('span','val',o.val));if(o.right)r.append(o.right);if(o.go&&!o.right)r.append(E('span','chev','›'));return r};
const sCard=(...rows)=>{const c=E('div','scard');c.append(...rows);return c};
function sSeg(opts,cur,fn){const g=E('div','sseg');g.setAttribute('role','radiogroup');opts.forEach(([v,t])=>{const b=E('button',v===cur?'on':'',t);b.type='button';b.setAttribute('role','radio');b.setAttribute('aria-checked',v===cur?'true':'false');b.onclick=()=>{[...g.children].forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-checked',x===b?'true':'false')});fn(v)};g.append(b)});return g}
const dH=t=>E('h2','',t),dP=t=>E('p','',t);
function dUl(a){const u=E('ul');a.forEach(t=>u.append(E('li','',t)));return u}
/* generic document page (About, Privacy, Terms, delete account) */
let docFrom='settings';
function docOpen(from,title,build){docFrom=from;$('#doctitle').textContent=title;const b=$('#docbody');b.className='sbody doc';b.textContent='';b.scrollTop=0;build(b);show('doc')}
$('#dcX').onclick=()=>show(docFrom);
