/* EvoTune for Android (the APK): looks for a newer APK on GitHub, downloads it by itself and offers to install it.
   The APK is a copy of the app, so this is how new versions reach the phone. In a browser there is no Updater plugin and nothing here runs.
   Installed build = the APK's version code (the GitHub run number); newest build = "build N" in the title of the release android-latest. */
window.ApkUpdate=(()=>{
  const REPO='evolutionofficial/EvoTune',TAG='android-latest',KEY='evotune.apkcheck',EVERY=6*3600e3;
  const cap=window.Capacitor,P=cap&&cap.isNativePlatform&&cap.isNativePlatform()&&cap.Plugins&&cap.Plugins.Updater;
  if(!P)return null;
  const S={st:'idle',cur:0,name:'',latest:0,url:'',pct:0,err:''};
  let rowEl=null,bar=null,dismissed=false,busy=null;
  const txt=()=>{const n=S.latest;
    switch(S.st){
      case 'checking':return L('Checking for updates…','Memeriksa pembaruan…');
      case 'uptodate':return L('You have the newest version','Kamu memakai versi terbaru')+' · build '+S.cur;
      case 'available':return L('Update found (build '+n+')','Pembaruan ditemukan (build '+n+')');
      case 'downloading':return L('Downloading the update… ','Mengunduh pembaruan… ')+S.pct+'%';
      case 'ready':return L('Update ready (build '+n+'). Tap to install.','Pembaruan siap (build '+n+'). Ketuk untuk memasang.');
      case 'error':return S.err||L('Could not check for updates','Gagal memeriksa pembaruan');
      default:return 'Build '+(S.cur||'–')}};
  const paint=()=>{
    if(rowEl){const s=rowEl.querySelector('small');if(s)s.textContent=txt();const b=rowEl.querySelector('.val');if(b)b.textContent=S.st==='ready'?L('Install','Pasang'):S.st==='checking'||S.st==='downloading'?'…':L('Check','Cek')}
    if(!bar){bar=document.createElement('div');bar.id='apkUpd';bar.innerHTML='<span></span><button type="button" data-a="i"></button><button type="button" data-a="x" aria-label="Later">✕</button>';document.body.appendChild(bar);
      bar.onclick=e=>{const a=e.target.closest('button');if(!a)return;if(a.dataset.a==='x'){dismissed=true;paint()}else install()}}
    const shw=!dismissed&&(S.st==='ready'||S.st==='downloading');bar.classList.toggle("on",shw);
    bar.firstChild.textContent=S.st==='downloading'?L('Downloading the update… ','Mengunduh pembaruan… ')+S.pct+'%':L('Update ready · build '+S.latest,'Pembaruan siap · build '+S.latest);
    bar.querySelector('[data-a=i]').style.display=S.st==='ready'?'':'none'; bar.querySelector('[data-a=i]').textContent=L('Install','Pasang')};
  const set=(st,o)=>{S.st=st;Object.assign(S,o||{});paint()};
  async function download(){
    set('downloading',{pct:0});
    let h;try{h=await P.addListener('progress',e=>{if(e.total>0){S.pct=Math.min(99,Math.round(e.done/e.total*100));paint()}})}catch(e){}
    try{await P.download({url:S.url});set('ready')}
    catch(e){set('error',{err:L('The download did not finish. Tap to try again.','Unduhan belum selesai. Ketuk untuk mencoba lagi.')})}
    finally{try{h&&h.remove()}catch(e){}}}
  async function check(auto){
    if(busy)return busy;
    busy=(async()=>{
      if(S.st==='ready')return;
      set('checking');
      try{
        const info=await P.getInfo();S.cur=+info.versionCode||0;
        const r=await fetch('https://api.github.com/repos/'+REPO+'/releases/tags/'+TAG,{headers:{Accept:'application/vnd.github+json'},cache:'no-store'});
        if(!r.ok)throw new Error('HTTP '+r.status);
        const j=await r.json(),m=/build\s+(\d+)/i.exec(j.name||''),a=(j.assets||[]).find(x=>/\.apk$/i.test(x.name));
        if(!m||!a)throw new Error('no release');
        try{localStorage.setItem(KEY,String(Date.now()))}catch(e){}
        S.latest=+m[1];S.url=a.browser_download_url;
        if(S.latest>S.cur){set('available');await download()}else set('uptodate')
      }catch(e){set(auto?'idle':'error',{err:L('Could not check for updates. Is the phone online?','Gagal memeriksa pembaruan. HP sedang online?')})}
    })().finally(()=>{busy=null});
    return busy}
  async function install(){
    try{await P.install()}
    catch(e){const m=String((e&&e.message)||e);
      if(m==='permission')note(L('Allow installs from this app, then tap Install again','Izinkan pemasangan dari app ini, lalu ketuk Pasang lagi'),1);
      else if(m==='nofile')download();
      else note(L('Could not start the installer','Pemasang tidak bisa dibuka'),1)}}
  const onRow=()=>{if(S.st==='ready')install();else if(S.st==='error'&&S.url)download();else check(false)};
  const row=()=>{rowEl=sRow(L('App update','Pembaruan aplikasi'),{sub:txt(),go:onRow,right:E('span','val',S.st==='ready'?L('Install','Pasang'):L('Check','Cek'))});return rowEl};
  /* on start (and when the app comes back to the front): look at most every 6 hours */
  const auto=()=>{let t=0;try{t=+localStorage.getItem(KEY)||0}catch(e){}if(Date.now()-t>EVERY&&S.st!=='ready')check(true)};
  setTimeout(auto,4000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)auto()});
  P.getInfo().then(i=>{S.cur=+i.versionCode||0;paint()}).catch(()=>{});
  return {row,check,state:S};
})();
