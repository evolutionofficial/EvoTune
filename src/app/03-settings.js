/* Settings, Account, About, Privacy and Terms. */
function settingsOpen(){settingsRender();show('settings')}
function settingsRender(){const b=$('#setbody');b.textContent='';
  b.append(E('div','sgrp',L('Appearance','Tampilan')),sCard(
    sRow(L('Theme','Tema'),{right:sSeg([['dark',L('Dark','Gelap')],['light',L('Light','Terang')],['auto','Auto']],PREF.theme,v=>{PREF.theme=v;prefSave();applyTheme()})}),
    sRow(L('Tuner display','Tampilan tuner'),{sub:L('Needle = analog dial · Bars = neon signal bars (tap the meter to switch)','Needle = jarum analog · Bars = bar neon (ketuk meter untuk ganti)'),right:sSeg([['needle','Needle'],['bars','Bars']],PREF.meter,v=>{PREF.meter=v;prefSave();applyMeter()})}),
    sRow(L('Performance','Performa'),{sub:L('Auto adapts to your phone. Low-end keeps every picture as it is and only makes the analysis lighter.','Auto menyesuaikan HP kamu. Low-end menjaga semua tampilan tetap sama, hanya analisisnya yang diringankan.'),right:sSeg([['auto','Auto'],['std','Standard'],['low','Low-end']],window.TunePerf?window.TunePerf.mode:'auto',v=>{if(window.TunePerf)window.TunePerf.set(v)})})));
  if(window.ApkUpdate)b.append(E('div','sgrp',L('App','Aplikasi')),sCard(window.ApkUpdate.row()));
  const u=user||getHint();
  b.append(E('div','sgrp',L('Account','Akun')),sCard(u?sRow(u.name,{sub:u.email,go:acctOpen}):
    sRow(isGuest()?L('Guest','Tamu'):L('Not signed in','Belum masuk'),{sub:L('Sign in with Google','Masuk dengan Google'),go:()=>showWelcome(1)})));
  b.append(E('div','sgrp',L('About','Tentang')),sCard(
    sRow(L('About EvoTune','Tentang EvoTune'),{go:()=>docOpen('settings',L('About','Tentang'),docAbout)}),
    sRow(L('Privacy Policy','Kebijakan Privasi'),{go:()=>legalOpen('privacy')}),
    sRow(L('Terms of Service','Ketentuan Penggunaan'),{go:()=>legalOpen('terms')}),
    sRow(L('Contact support','Hubungi dukungan'),{sub:SUPPORT_EMAIL,go:()=>docOpen('settings',L('Support','Dukungan'),docSupport)})))}
function acctOpen(){const u=user||getHint();if(!u)return;acctRender();show('acct')}
function acctRender(){const b=$('#acctbody'),u=user||getHint()||{};b.textContent='';
  b.append(E('div','sgrp',L('Account','Akun')),sCard(
    sRow('Email',{sub:L('Used to sign in with Google','Dipakai untuk masuk dengan Google'),val:u.email||''}),
    sRow(L('Sign out','Keluar'),{go:signOut})),
  E('div','sgrp',L('Danger zone','Zona berbahaya')),sCard((()=>{const r=sRow(L('Delete account','Hapus akun'),{sub:L('Permanently delete your Evo account','Hapus akun Evo kamu secara permanen'),go:()=>docOpen('acct',L('Delete account','Hapus akun'),docDelete)});r.classList.add('danger');return r})()))}
/* delete account: strong warning, type a word to unlock the button */
function docDelete(b){const word=PREF.lang==='id'?'HAPUS':'DELETE';
  const w=E('div','dzw');w.append(E('b','',L('This cannot be undone','Tindakan ini tidak bisa dibatalkan')),E('span','',L('Your Evo account will be deleted permanently. The same account is used by the other Evo apps, so their data in the cloud is deleted too. Nobody, not even Evolution Digital Studio, can bring it back.','Akun Evo kamu akan dihapus permanen. Akun yang sama dipakai aplikasi Evo lain, jadi datanya di cloud ikut terhapus. Tidak ada yang bisa mengembalikannya, termasuk Evolution Digital Studio.')));b.append(w);
  b.append(dH(L('Confirm','Konfirmasi')));const p=E('p');p.append(L('Type','Ketik')+' ');p.append(E('b','dzword',word),' '+L('to confirm.','untuk konfirmasi.'));b.append(p);
  const inp=E('input','fld dzin');inp.type='text';inp.autocomplete='off';inp.setAttribute('autocapitalize','characters');inp.setAttribute('autocorrect','off');inp.spellcheck=false;inp.setAttribute('aria-label',L('Type the word to confirm','Ketik kata konfirmasi'));inp.placeholder=word;b.append(inp);
  const go=E('button','dbtn danger',L('Delete my account permanently','Hapus akun saya permanen'));go.type='button';go.disabled=true;b.append(go);
  inp.oninput=()=>{go.disabled=inp.value.trim().toUpperCase()!==word};inp.onkeydown=e=>{if(e.key==='Enter'&&!go.disabled)go.click()};go.onclick=()=>acctDelete(go)}
async function acctDelete(go){if(!user||!sb)return note(L('Please sign in again first.','Silakan masuk lagi dulu.'),1);go.disabled=true;go.classList.add('ld');
  try{const{error}=await sb.rpc('delete_my_account');if(error)throw error}
  catch(e){go.disabled=false;go.classList.remove('ld');const m=String((e&&e.message)||''),miss=e&&(e.code==='PGRST202'||e.code==='42883'||/could not find|does not exist/i.test(m));
    return note(miss?L('Account deletion is not switched on on the server yet. Nothing was deleted.','Hapus akun belum diaktifkan di server. Tidak ada yang dihapus.'):L('Your account could not be deleted. Check your connection and try again. Nothing was deleted.','Akun tidak bisa dihapus. Periksa koneksi lalu coba lagi. Tidak ada yang dihapus.'),1)}
  try{Object.keys(localStorage).forEach(k=>{if(/^sb-.+-auth-token$/.test(k)||k===HK)localStorage.removeItem(k)})}catch(e){}
  user=null;try{await sb.auth.signOut({scope:'local'})}catch(e){}
  show('tune');note(L('Your account has been deleted.','Akunmu sudah dihapus.'));showWelcome(1)}
function docAbout(b){
  const w=E('div','lgw');w.innerHTML=$('#welcome .lg').outerHTML;
  const t=E('div');t.append(E('div','big','EvoTune'),E('div','rel',L('Version','Versi')+' '+APP_REL));w.append(t);b.append(w);
  b.append(dP(L('EvoTune is a tuner for musicians, built by Evolution Digital Studio. It listens through your microphone and shows the note, the chord or the key you are playing or singing. Everything is analysed on your device; no audio is recorded or uploaded.','EvoTune adalah tuner untuk musisi, dibuat oleh Evolution Digital Studio. Ia mendengarkan lewat mikrofon dan menampilkan nada, chord, atau kunci yang kamu mainkan atau nyanyikan. Semua dianalisis di perangkatmu; tidak ada audio yang direkam atau diunggah.')));
  const CR=(role,names)=>{b.append(E('div','cr',role));names.forEach(n=>b.append(E('div','cn',n)))};
  CR(L('Concept & Idea','Ide & Konsep'),['Jeffry Ferdian']);
  CR(L('Design, Programming & Development','Desain, Pemrograman & Pengembangan'),['Jeffry Ferdian']);
  b.append(E('div','cr',''),dP('Developed by Evolution Digital Studio.'));
  const s=dP('Innovation for Musicians. Technology for Creativity.');s.style.fontWeight='700';b.append(s);
  const sf=E('p','mut',L('Chord chart sounds: FluidR3 (MIT) and GeneralUser GS, via WebAudioFont.','Suara chord chart: FluidR3 (MIT) dan GeneralUser GS, lewat WebAudioFont.'));sf.style.cssText='font-size:12.5px;margin-top:18px';b.append(sf)}
function legalOpen(kind,from){const t=kind==='privacy'?L('Privacy Policy','Kebijakan Privasi'):L('Terms of Service','Ketentuan Penggunaan');
  docOpen(from||'settings',t,b=>{b.classList.add('legal');const d=E('div');const D=window.EVO_LEGAL&&window.EVO_LEGAL[kind];
    if(D)d.innerHTML=D[PREF.lang==='id'?'id':'en'];else d.append(E('p','',L('Open ','Buka ')+location.origin+'/'+kind+'.html'));b.append(d)})}
document.addEventListener('click',e=>{const b=e.target.closest('.lg-t,.lg-p');if(!b)return;legalOpen(b.classList.contains('lg-p')?'privacy':'terms','welcome')});
const SUPPORT_EMAIL='evolution.studio.id@gmail.com';
function docSupport(b){
  b.append(dP(L('Questions, a problem or an idea? Send us an email. We read every message.','Ada pertanyaan, masalah, atau ide? Kirim email ke kami. Setiap pesan kami baca.')));
  const body=['','','—','EvoTune '+APP_REL+' (build '+APP_VER+')',navigator.userAgent].join('\n');
  const a=E('a','dbtn pri',L('Email support','Kirim email ke dukungan'));a.href='mailto:'+SUPPORT_EMAIL+'?subject='+encodeURIComponent('EvoTune support')+'&body='+encodeURIComponent(body);a.target='_blank';a.rel='noopener';b.append(a);
  b.append(dH(L('Helpful to include','Sebaiknya sertakan')),dUl([L('What you were doing and what went wrong','Apa yang sedang kamu lakukan dan apa yang salah'),L('Your phone and what you were tuning','Jenis HP dan apa yang kamu tuning'),L('A screenshot, if you can','Screenshot, kalau bisa')]))}
$('#stX').onclick=()=>show('tune');
$('#acX').onclick=()=>show('settings');

/* Reload app: drops the service worker and its caches so the newest version is fetched, then reloads. */
(()=>{const b=document.getElementById('tnRel');if(!b)return;
  b.onclick=async()=>{b.disabled=true;b.style.opacity=.5;
    try{if('serviceWorker' in navigator){const r=await navigator.serviceWorker.getRegistrations();await Promise.all(r.map(x=>x.unregister()))}}catch(e){}
    try{if(window.caches){const k=await caches.keys();await Promise.all(k.map(x=>caches.delete(x)))}}catch(e){}
    location.reload()}})();
