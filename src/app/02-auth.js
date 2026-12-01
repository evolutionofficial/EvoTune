/* Sign-in (Google through Supabase, the same Evo account as the other Evo apps) or Guest. The tuner never needs an account. */
const CFG=window.EVO_CONFIG||{},AUTH_ON=!!(CFG.SUPABASE_URL&&CFG.SUPABASE_ANON_KEY),HK='evotune-auth-hint',GK='evotune-guest';
let sb=null,user=null,clientP=null;
const getHint=()=>{try{return JSON.parse(localStorage.getItem(HK))}catch(e){return null}};
const setHint=u=>{try{u?localStorage.setItem(HK,JSON.stringify(u)):localStorage.removeItem(HK)}catch(e){}};
const isGuest=()=>{try{return localStorage.getItem(GK)==='1'}catch(e){return false}};
const setGuest=on=>{try{on?localStorage.setItem(GK,'1'):localStorage.removeItem(GK)}catch(e){}};
const mapUser=u=>{if(!u)return null;const m=u.user_metadata||{};return{id:u.id,name:m.full_name||m.name||(u.email||'').split('@')[0]||'User',email:u.email||m.email||''}};
function wStep(n){$('#wstep1').hidden=n!==1;$('#wstep3').hidden=n!==3}
function showWelcome(n){wStep(n||1);show('welcome')}
function leaveWelcome(){if($('#welcome').classList.contains('on'))show('tune')}
function loadSDK(){return new Promise((ok,no)=>{if(window.supabase)return ok();const s=document.createElement('script');s.src='vendor/supabase.js';s.onload=ok;s.onerror=()=>no(new Error('Could not load the sign-in module.'));document.head.append(s)})}
function ensureClient(){return clientP||(clientP=loadSDK().then(()=>{
  sb=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce'}});
  sb.auth.onAuthStateChange((ev,ses)=>{ /* single listener; never call supabase APIs synchronously in here */
    if(ev==='INITIAL_SESSION'||ev==='SIGNED_IN'||ev==='USER_UPDATED'||ev==='TOKEN_REFRESHED'){if(ses&&ses.user)applyUser(ses.user)}
    else if(ev==='SIGNED_OUT')applyUser(null)});
  return sb}).catch(e=>{clientP=null;throw e}))}
function applyUser(u){const n=mapUser(u);user=n;setHint(n);if(n){setGuest(false);leaveWelcome()}if($('#settings').classList.contains('on'))settingsRender()}
async function googleGo(){
  const btn=$('#wgbtn'),err=$('#werr');err.textContent='';
  if(!AUTH_ON)return void(err.textContent='Google sign-in is not configured yet.');
  if(!navigator.onLine)return void(err.textContent='You appear to be offline. Connect to the internet and try again.');
  const busy=on=>{btn.disabled=on;btn.classList.toggle('ld',on);btn.querySelector('span').textContent=on?'Connecting to Google…':'Continue with Google'};
  busy(true);
  try{await ensureClient();
    const{error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname,queryParams:{prompt:'select_account'}}});
    if(error)throw error;
    setTimeout(()=>busy(false),8000) /* if the redirect never happens */
  }catch(e){busy(false);err.textContent='Sign-in could not start. '+(e&&e.message?e.message:'Please try again.')}}
async function signOut(){const had=sb;setHint(null);user=null;
  try{if(had)await sb.auth.signOut();note(L('Signed out','Sudah keluar'))}catch(e){note(L('Signed out on this device','Keluar di perangkat ini'))}
  if($('#acct').classList.contains('on')||$('#settings').classList.contains('on'))show('tune');if(!isGuest())showWelcome(1)}
function guestGo(){setGuest(true);show('tune')}
$('#wgbtn').onclick=googleGo;
$('#wguest').onclick=guestGo;
async function initAuth(){
  const qs=new URLSearchParams(location.search),hs=new URLSearchParams(location.hash.replace(/^#/,'')),er=qs.get('error_description')||hs.get('error_description');
  if(er){try{history.replaceState(null,'',location.pathname)}catch(e){}}
  const back=!!(qs.get('code')||hs.get('access_token'));
  if(!AUTH_ON){show('tune');return}
  if(!getHint()&&!(isGuest()&&!back)){showWelcome(back&&!er?3:1);if(er)$('#werr').textContent=er}
  else show('tune');
  try{await ensureClient();const{data,error}=await sb.auth.getSession();if(error)throw error;applyUser(data.session?data.session.user:null);
    if(!data.session&&!getHint()&&!isGuest())showWelcome(1)}
  catch(e){const h=getHint();if(h)user=h /* could not reach the server: stay signed in with the saved login */}}
