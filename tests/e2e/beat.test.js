/* EvoBeat: song mode (beat stage + metronome), editor (drum sections saved to song.beat), old-song migration. */
module.exports=({test,assert,eq,open})=>{
const LYR='[Intro]\n\n[Verse 1]\nbaris satu\n\n[Harmony]\nuuu\n\n[Chorus]\nreff\n\n[Verse 2]\nbaris dua';
const add=p=>p.evaluate(LYR=>{const s={id:'b1',title:'Lagu Drum',artist:'Band Uji',lyrics:LYR,key:'',speed:5,font:32,fav:false,cr:1,md:1,bpm:96};songs.push(s);save();refresh();return s.id},LYR);

test('Beat: a song opens on the beat stage with one chip per lyric section (voice tags left out), stopped',async()=>{
  const t=await open(),p=t.page;await add(p);await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(500);
  eq(await p.evaluate(()=>[...document.querySelectorAll('#secs .chip')].map(c=>c.textContent)),['Intro','Verse 1','Chorus','Verse 2'],'chips');
  eq(await p.evaluate(()=>[getComputedStyle(document.getElementById('lyr')).display,!!document.querySelector('#bt-stage #bt-boxes .bx'),playing,document.getElementById('bt-spbv').textContent]),['none',true,false,'96'],'stage, stopped, song tempo');
  await t.close()});

test('Beat: play runs the count-in then the bars; stop halts; a chip jumps to its section',async()=>{
  const t=await open(),p=t.page;await add(p);await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(400);
  await p.evaluate(()=>{document.getElementById('bt-pre').value='1';EB.data.S[0].bpm=240});
  await p.click('#bt-play');await p.waitForTimeout(400);
  const a=await p.evaluate(()=>({run:playing&&EB.st.playing,pre:EB.st.cur.pre,cls:document.getElementById('play').classList.contains('run')}));
  assert(a.run&&a.cls,'playing');assert(a.pre>0,'count-in first');
  await p.waitForTimeout(1500);const b=await p.evaluate(()=>EB.st.cur);assert(!b.pre&&b.i>=0&&b.e>=0,'bars running after the count-in');
  await p.click('#bt-play');await p.waitForTimeout(200);eq(await p.evaluate(()=>[playing,EB.st.playing]),[false,false],'stopped');
  await p.click('#secs .chip:nth-child(3)');await p.waitForTimeout(200);
  eq(await p.evaluate(()=>[document.getElementById('bt-title').textContent,document.querySelector('#secs .chip.on').textContent]),['CHORUS','Chorus'],'jumped');
  await t.close()});

test('Beat: tempo changed on the stage is kept with the song',async()=>{
  const t=await open(),p=t.page;await add(p);await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(400);
  await p.click('#bt-spb');await p.waitForTimeout(250);await p.click('#bt-up');await p.click('#bt-up');await p.waitForTimeout(900);
  eq(await p.evaluate(()=>{const s=songs.find(s=>s.id==='b1');return[s.beat.sections[0].bpm,s.lyrics.startsWith('[Intro]')]}),[98,true],'saved; lyrics untouched');await t.close()});

test('Beat: the editor edits drum sections only; Save stores them, Close without saving keeps the old ones',async()=>{
  const t=await open(),p=t.page;await p.evaluate(()=>localStorage.setItem('evobeat.edmode','pattern'));await add(p);await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(300);
  await p.evaluate(()=>{menuOpen(true)});await p.click('#mE');await p.waitForTimeout(400);
  eq(await p.evaluate(()=>[getComputedStyle(document.querySelector('#edit .ed')).display,[...document.querySelectorAll('#bt-side [data-s]')].map(b=>b.textContent)]),['none',['Intro','Verse 1','Chorus','Verse 2']],'lyrics hidden, sections listed');
  await p.click('#bt-side [data-s="2"]');await p.click('#bt-secEdit');await p.fill('#bt-eBars','4');await p.press('#bt-eBars','Enter');
  await p.click('#bt-pats [data-p="disco"]');
  await p.click('#bt-boxes [data-b="1"]');await p.click('#bt-boxes [data-b="1"]');
  assert(await p.isVisible('#bt-boxForm'),'second tap on the picked box opens its options');
  await p.check('#bt-bFill');await p.fill('#bt-cueIn','TUTTI');
  await p.click('#bt-grid [data-k="sn"][data-j="0"]');await p.click('#eS');await p.waitForTimeout(400);
  const c=await p.evaluate(()=>{const s=songs.find(s=>s.id==='b1'),x=s.beat.sections[2];return[document.querySelector('.v.on').id,x.name,x.bars,x.fills,x.box[1].cue,!!x.over[1],s.lyrics.includes('[Harmony]')]});
  eq(c,['play','Chorus',4,[2],'TUTTI',true,true],'saved (the old fill at bar 8 went with the bars)');
  eq(await p.evaluate(()=>songs.find(s=>s.id==='b1').beat.sections[2].pat),'disco','section pattern from the chips');
  await p.evaluate(()=>{menuOpen(true)});await p.click('#mE');await p.waitForTimeout(300);await p.click('#bt-secEdit');await p.fill('#bt-eBars','12');await p.press('#bt-eBars','Enter');
  await p.click('#eX');assert(await p.evaluate(()=>document.getElementById('eX').classList.contains('arm')),'asks before dropping changes');await p.click('#eX');await p.waitForTimeout(300);
  eq(await p.evaluate(()=>songs.find(s=>s.id==='b1').beat.sections[0].bars),8,'unsaved change dropped');await t.close()});

test('Beat: songs from the first EvoBeat version move into the library once',async()=>{
  const t=await open(),p=t.page;
  await p.evaluate(()=>{localStorage.removeItem('evobeat.moved');localStorage.setItem('evobeat.songs',JSON.stringify([{id:'x',name:'Contoh lagu',updated:1,sections:[{name:'Intro',bars:8}]},{id:'y',name:'Lagu Lama',updated:5,sections:[{name:'Intro',col:'#f5a524',bars:4,fills:[4],pat:'pop',bpm:88,sig:4,over:{},box:{}},{name:'Reff',bars:8,fills:[8],pat:'rock',bpm:88,sig:4,over:{},box:{0:{name:'CRASH',col:'green'}}}]}]))});
  await p.reload();await p.waitForTimeout(600);await p.evaluate(()=>{show('list');refresh()});await p.waitForTimeout(300);
  const m=await p.evaluate(()=>{const s=songs.filter(s=>s.title==='Lagu Lama');return[s.length,s[0]&&s[0].lyrics,s[0]&&s[0].beat.sections.map(x=>[x.name,x.bars,x.bpm]),songs.some(s=>s.title==='Contoh lagu'),localStorage.getItem('evobeat.moved')]});
  eq(m,[1,'[Intro]\n\n[Reff]',[['Intro',4,88],['Reff',8,88]],false,'1'],'moved');
  await p.reload();await p.waitForTimeout(600);await p.evaluate(()=>{show('list');refresh()});await p.waitForTimeout(300);
  eq(await p.evaluate(()=>songs.filter(s=>s.title==='Lagu Lama').length),1,'only once');await t.close()});

test('Beat: the drummer glossary opens from the ⋮ menu above the stage and closes',async()=>{
  const t=await open(),p=t.page;await add(p);await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(300);
  await p.evaluate(()=>{menuOpen(true)});await p.click('#bt-mK');await p.waitForTimeout(200);
  assert(await p.evaluate(()=>{const k=document.getElementById('bt-kamus');const r=k.getBoundingClientRect();return!k.hidden&&document.elementFromPoint(r.width/2,r.height/2).closest('#bt-kamus')}),'visible on top');
  await p.fill('#bt-kQ','paradiddle');assert(await p.evaluate(()=>document.getElementById('bt-kBody').textContent.toLowerCase().includes('paradiddle')),'search');
  await p.click('#bt-kClose');eq(await p.evaluate(()=>document.getElementById('bt-kamus').hidden),true,'closed');await t.close()});

test('Beat: a beat can be split into a triplet (or 1/16); the notation draws the 3 and it is saved',async()=>{
  const t=await open(),p=t.page;await p.evaluate(()=>localStorage.setItem('evobeat.edmode','pattern'));await add(p);await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(300);
  await p.evaluate(()=>{menuOpen(true)});await p.click('#mE');await p.waitForTimeout(400);
  const slots=()=>p.evaluate(()=>document.querySelectorAll('#bt-grid [data-k="hh"]').length);
  await p.selectOption('#bt-grid [data-bd="3"]','3');eq(await slots(),9,'4/4 with one triplet beat = 9 slots');
  eq(await p.evaluate(()=>[...document.querySelectorAll('#bt-grid [data-k="rd"]')].slice(6).map(b=>b.textContent)),['4','trip','let'],'triplet counting');
  await p.click('#bt-grid [data-k="sn"][data-j="7"]');await p.click('#bt-grid [data-k="sn"][data-j="8"]');
  await p.selectOption('#bt-grid [data-bd="2"]','4');eq(await slots(),11,'plus a 1/16 beat = 11 slots');
  await p.click('#eS');await p.waitForTimeout(400);
  const o=await p.evaluate(()=>{const x=songs.find(s=>s.id==='b1').beat.sections[0].over[0];return[x._d,x.sn.slice(8)]});
  eq(o,[[2,2,4,3],'.nn'],'saved: divisions and the two triplet snare notes');
  assert(await p.evaluate(()=>[...document.querySelectorAll('#bt-staff text')].some(t=>t.textContent==='3')),'notation shows the triplet 3');
  await t.close()});

test('Beat: Notes mode is a table: section, bars (no typing mistakes), notes; boxes follow; no notation',async()=>{
  const t=await open(),p=t.page;await p.evaluate(()=>localStorage.removeItem('evobeat.edmode'));
  await p.evaluate(()=>{fabOpen(true)});await p.click('#nw');await p.waitForTimeout(400);
  assert(await p.isVisible('#bt-nrows'),'Notes is the default mode');assert(!(await p.isVisible('#bt-grid')),'grid hidden in Notes');
  await p.fill('#et','Lagu Notes');
  await p.click('#bt-nAdd');await p.click('#csheet button:text-is("Verse")');await p.waitForTimeout(200);
  await p.click('#bt-nAdd');await p.click('#csheet button:text-is("Chorus")');await p.waitForTimeout(200);
  eq(await p.evaluate(()=>[...document.querySelectorAll('#bt-nrows .nn')].map(i=>i.value)),['Intro','Verse','Chorus'],'rows');
  const row=k=>`#bt-nrows .bt-nr[data-s="${k}"]`;
  for(let i=0;i<4;i++)await p.click(row(0)+' [data-f="minus"]');
  await p.fill(row(1)+' [data-f="bars"]','16');await p.press(row(1)+' [data-f="bars"]','Enter');
  await p.evaluate(()=>{const i=document.querySelector('#bt-nrows .bt-nr[data-s="2"] [data-f="bars"]');i.value='';i.dispatchEvent(new Event('change',{bubbles:true}))});
  await p.fill(row(2)+' [data-f="note"]','crash di bar 1, tutti');
  eq(await p.evaluate(()=>document.querySelectorAll('#bt-boxes .bx:not(.ghost)').length>0),true,'boxes shown');
  await p.click('#eS');await p.waitForTimeout(500);
  const s=await p.evaluate(()=>songs.find(s=>s.title==='Lagu Notes').beat.sections.map(c=>[c.name,c.bars,c.pat,c.note||'']));
  eq(s,[['Intro',4,'',''],['Verse',16,'',''],['Chorus',8,'','crash di bar 1, tutti']],'saved (an emptied bars box keeps the old number)');
  eq(await p.evaluate(()=>[document.getElementById('bt-stage').classList.contains('nostaff'),getComputedStyle(document.getElementById('bt-fig')).display]),[true,'none'],'song mode shows boxes only');
  await t.close()});

test('Beat: switching to Pattern keeps the sections; the choice is remembered',async()=>{
  const t=await open(),p=t.page;await add(p);await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(300);
  await p.evaluate(()=>{menuOpen(true)});await p.click('#mE');await p.waitForTimeout(400);
  eq(await p.evaluate(()=>[...document.querySelectorAll('#bt-nrows .bt-nr')].map(r=>r.querySelector('.nn').value+' '+r.querySelector('[data-f="bars"]').value)),['Intro 8','Verse 1 8','Chorus 8','Verse 2 8'],'rows from the lyric sections');
  await p.click('#bt-emode [data-em="pattern"]');assert(await p.isVisible('#bt-grid'),'grid in Pattern');assert(!(await p.isVisible('#bt-nrows')),'table hidden in Pattern');
  eq(await p.evaluate(()=>localStorage.getItem('evobeat.edmode')),'pattern','remembered');
  await p.click('#eX');await p.waitForTimeout(300);await p.evaluate(()=>{menuOpen(true)});await p.click('#mE');await p.waitForTimeout(300);
  assert(await p.isVisible('#bt-grid'),'opens in Pattern next time');await t.close()});

test('Beat: copy a bar to the next bar, to all bars (fills kept), or from the previous bar',async()=>{
  const t=await open(),p=t.page;await p.evaluate(()=>localStorage.setItem('evobeat.edmode','pattern'));await add(p);
  await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(300);
  await p.evaluate(()=>{menuOpen(true)});await p.click('#mE');await p.waitForTimeout(400);
  await p.click('#bt-grid [data-k="sn"][data-j="1"]');
  const bar=()=>p.evaluate(()=>{const S=EB.data.S;return S[EB.st.sel.si].over[EB.st.sel.b]});
  const b1=await bar();
  await p.click('#bt-dupNext');eq(await p.evaluate(()=>EB.st.sel.b),1,'moved to bar 2');eq(await bar(),b1,'bar 2 = bar 1');
  await p.click('#bt-dupAll');
  eq(await p.evaluate(b1=>{const s=EB.data.S[0];return[...Array(s.bars).keys()].map(k=>s.fills.includes(k+1)?'fill':JSON.stringify(s.over[k])===JSON.stringify(b1)?'same':'diff')},b1),['same','same','same','same','same','same','same','fill'],'all bars but the fill');
  await p.click('#bt-side [data-s="1"]');await p.click('#bt-dupPrev');
  eq(await p.evaluate(()=>{const S=EB.data.S;return !!S[1].over[0]&&JSON.stringify(EB.data.pat(1,0))===JSON.stringify(EB.data.pat(0,7))}),true,'first bar of Verse 1 = last bar of Intro');
  await t.close()});

test('Beat: Notation mode shows 8 bars; tapping any bar writes there; ‹ › pages; Zoom shows 1 bar',async()=>{
  const t=await open(),p=t.page;await p.evaluate(()=>{localStorage.setItem('evobeat.edmode','score');localStorage.removeItem('evobeat.szoom')});await add(p);
  await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(300);
  await p.evaluate(()=>{menuOpen(true)});await p.click('#mE');await p.waitForTimeout(500);
  assert(await p.isVisible('#bt-sv'),'staff editor visible');assert(!(await p.isVisible('#bt-grid')),'grid hidden');assert(!(await p.isVisible('#bt-ntx')),'notes hidden');
  eq(await p.evaluate(()=>document.querySelectorAll('#bt-sv line.bl').length),8,'8 bars at once');
  const at=(bar,lane,j)=>p.evaluate(([bar,lane,j])=>{const sv=document.getElementById('bt-sv'),r=sv.getBoundingClientRect(),vb=sv.viewBox.baseVal,G=EB.scoreGeom(),B=G.bars[bar],l=EB.kit.byId(lane);
    return{x:r.left+B.SX[j]*r.width/vb.width,y:r.top+(B.top+l.pos*G.g)*r.height/vb.height}},[bar,lane,j]);
  let xy=await at(2,'sn',2);await p.mouse.click(xy.x,xy.y);await p.waitForTimeout(100);
  eq(await p.evaluate(()=>[EB.st.sel.b,EB.data.pat(0,2).sn[2]]),[2,'n'],'tapping bar 3 picks it and writes the snare');
  xy=await at(2,'sn',2);await p.mouse.click(xy.x,xy.y);eq(await p.evaluate(()=>EB.data.pat(0,2).sn[2]),'.','tap again removes');
  await p.click('#bt-sNext');eq(await p.evaluate(()=>[EB.st.sel.si,EB.st.sel.b]),[1,0],'next page starts at bar 9 (Verse 1)');
  await p.click('#bt-sPrev');eq(await p.evaluate(()=>[EB.st.sel.si,EB.st.sel.b]),[0,0],'previous page');
  await p.click('#bt-sZoom');eq(await p.evaluate(()=>document.querySelectorAll('#bt-sv line.bl').length),1,'zoom: one bar');
  await p.selectOption('#bt-sdiv [data-bd="3"]','3');eq(await p.evaluate(()=>document.querySelectorAll('#bt-sv line.sg').length),9,'triplet adds a slot');
  eq(await p.evaluate(()=>localStorage.getItem('evobeat.szoom')),'1','zoom remembered');
  await t.close()});

test('Beat: in the editor every bar of a 16-bar section shows, and ‹ › goes back and forth across sections',async()=>{
  const t=await open(),p=t.page;await p.evaluate(()=>localStorage.setItem('evobeat.edmode','pattern'));await add(p);
  await p.evaluate(()=>openSong(songs.find(s=>s.id==='b1')));await p.waitForTimeout(300);
  await p.evaluate(()=>{menuOpen(true)});await p.click('#mE');await p.waitForTimeout(400);
  await p.click('#bt-side [data-s="1"]');await p.click('#bt-secEdit');await p.fill('#bt-eBars','16');await p.press('#bt-eBars','Enter');
  await p.click('#bt-boxes [data-b="12"]');
  eq(await p.evaluate(()=>document.querySelectorAll('#bt-boxes .bx:not(.ghost)').length),16,'all 16 bars at once');
  await p.click('#bt-bPrev');eq(await p.evaluate(()=>[EB.st.sel.si,EB.st.sel.b]),[1,11],'previous bar');
  await p.click('#bt-boxes [data-b="0"]');await p.click('#bt-bPrev');eq(await p.evaluate(()=>[EB.st.sel.si,EB.st.sel.b]),[0,7],'back into the previous section');
  await p.click('#bt-bNext');eq(await p.evaluate(()=>[EB.st.sel.si,EB.st.sel.b]),[1,0],'next bar');
  await t.close()});

test('Beat: Notes table shows a mini notation of bar 1 when the section has a groove; tapping it opens Notation',async()=>{
  const t=await open(),p=t.page;await p.evaluate(()=>localStorage.setItem('evobeat.edmode','notes'));await add(p);
  await p.evaluate(()=>{const s=songs.find(s=>s.id==='b1');s.beat={v:1,sections:[{name:'Intro',bars:8,pat:'rock',fills:[8]},{name:'Verse',bars:16,pat:'',fills:[]}]};save();openSong(s)});await p.waitForTimeout(300);
  await p.evaluate(()=>{menuOpen(true)});await p.click('#mE');await p.waitForTimeout(400);
  eq(await p.evaluate(()=>[...document.querySelectorAll('#bt-nrows .bt-nr')].map(r=>!!r.querySelector('.nmini'))),[true,false],'mini notation only where a groove exists');
  await p.click('#bt-nrows .nmini');await p.waitForTimeout(200);
  eq(await p.evaluate(()=>[localStorage.getItem('evobeat.edmode'),EB.st.sel.si,EB.st.sel.b]),['score',0,0],'opens Notation at bar 1');
  await t.close()});

test('Beat: Import Guitar Pro turns the drum track into sections and bars (repeats opened, 2/4, 1/16, triplets)',async()=>{
  const path=require('path'),fx=path.join(__dirname,'fixtures','tes-drum.gp');
  const t=await open(),p=t.page;await p.evaluate(()=>localStorage.setItem('evobeat.edmode','notes'));
  await p.evaluate(()=>{fabOpen(true)});assert(await p.isVisible('#gpNew'),'Guitar Pro in the + menu');
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.click('#gpNew')]);await chooser.setFiles(fx);
  await p.waitForFunction(()=>/8/.test(document.getElementById('bt-gpMsg').textContent),null,{timeout:20000});
  eq(await p.evaluate(()=>[document.querySelector('.v.on').id,document.getElementById('et').value,document.getElementById('ea').value,document.getElementById('eb').value]),['edit','Tes Drum EvoBeat','Evolution','100'],'new song filled from the file');
  eq(await p.evaluate(()=>EB.data.S.map(s=>[s.name,s.bars,s.sig])),[['Intro',4,4],['Part 1',1,2],['Verse',3,4]],'sections');
  eq(await p.evaluate(()=>[EB.data.pat(0,1)._d,EB.data.pat(2,1)._d]),[[2,2,2,4],[2,2,2,3]],'16ths and triplet kept');
  await p.click('#eS');await p.waitForTimeout(400);
  eq(await p.evaluate(()=>songs.find(s=>s.title==='Tes Drum EvoBeat').beat.sections.length),3,'saved');
  await t.close()});

test('Beat: Paste drum tab turns HH/SD/BD lines into sections (headings, x2, 1/16, triplets)',async()=>{
  const t=await open(),p=t.page;await p.evaluate(()=>localStorage.setItem('evobeat.edmode','notes'));await p.evaluate(()=>{fabOpen(true)});await p.click('#nw');await p.waitForTimeout(400);
  await p.fill('#et','Tab Test');await p.click('#bt-tabImp');assert(await p.isVisible('#bt-tabTx'),'panel open');
  const TAB=['Intro','C |x---------------|----------------|','HH|----x-x-x-x-x-x-|x-x-x-x-x-x-x-x-|','SD|----o-------o---|----o-------o-oo|','BD|o-------o-------|o-------o-o-----|  x2','','[Verse]','R |x-x-x-x-|x-x-x-x-|','S |--o---o-|--o---O-|','B |o---o---|o--oo---|','','Chorus:','CC|x-----------|x-----------|','HH|--x--x--x--x|--x--x--x--x|','SD|---o-----o--|---o-----ooo|','BD|o-----o-----|o-----o-----|','HF|--x---x---x-|--x---x---x-|'].join('\n');
  await p.fill('#bt-tabTx',TAB);await p.click('#bt-tabGo');await p.waitForTimeout(200);
  eq(await p.evaluate(()=>EB.data.S.map(s=>[s.name,s.bars])),[['Intro',4],['Verse',2],['Chorus',2]],'sections from headings, x2 repeats');
  eq(await p.evaluate(()=>[EB.data.pat(0,1)._d,EB.data.pat(2,0)._d,EB.data.pat(1,1).sn]),[[2,2,2,4],[3,3,3,3],'..n...a.'],'1/16, triplets, accent');
  assert(await p.evaluate(()=>/HF/.test(document.getElementById('bt-gpMsg').textContent)),'unknown line reported');
  assert(!(await p.isVisible('#bt-tabTx')),'panel closes');
  await p.click('#eS');await p.waitForTimeout(400);eq(await p.evaluate(()=>songs.find(s=>s.title==='Tab Test').beat.sections.length),3,'saved');
  await t.close()});
};
