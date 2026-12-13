// Client OAuth 2 public avec PKCE S256. Jeton temporaire limité à la session de cet onglet.
const config = Object.freeze({
  clientId: '5cbf09bae6fdf143cbab4031408eb8da',
  authorize: 'https://enseignement.techno-melh.xyz/oauth2/authorize',
  token: 'https://enseignement.techno-melh.xyz/oauth2/token',
  check: 'https://enseignement.techno-melh.xyz/api/rest/v2/local_appaccess/check/gestion-classe',
  redirectUri: 'https://techno-melh-xyz.github.io/gestion-classe/',
  scope: 'local_appaccess:check local_appaccess:calendar',
  app: 'gestion-classe'
});
const key = 'appaccess-pkce:' + config.clientId + ':' + config.redirectUri;
const sessionKey='gestion-classe:oauth:'+config.clientId;
const cloudScope=config.scope+' local_gestionclasse:sync';
const preference='gestion-classe:use-moodle';
let scope=config.scope;
function clearSession(){
  try {sessionStorage.removeItem(sessionKey);} catch {}
}
async function resume(){
  const raw=sessionStorage.getItem(sessionKey);
  if(!raw)return;
  const saved=JSON.parse(raw);
  if(!saved || typeof saved.token!=='string' || !saved.token ||
      !Number.isFinite(saved.expires) || saved.expires<=Date.now() || ![config.scope,cloudScope].includes(saved.scope)){
    clearSession();
    return;
  }
  scope=saved.scope;
  token=saved.token;
  expires=saved.expires;
  display(false,'Vérification de la session Moodle…');
  await check();
}
const $ = id => document.getElementById(id);
let token = null, expires = 0, generation = 0, busy = false;
function display(allowed, message, kind = 'info') {
  $('status').textContent = message;
  $('status').dataset.kind = kind;
  $('app').hidden = !allowed;
  $('intro').hidden = allowed;
  $('login').hidden = allowed;
  $('logout').hidden = !allowed;
}
function setBusy(value) {
  busy = value;
  $('login').disabled = value;
  $('check').disabled = value;
}
function b64(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
}
function random() { return b64(crypto.getRandomValues(new Uint8Array(32))); }
function fail(error) {
  clearSession();
  generation++; token = null; expires = 0;
  display(false, error instanceof Error ? error.message : 'Connexion impossible.', 'error');
}
async function request(url, options, stage) {
  try {
    return await fetch(url, {...options, credentials:'omit', cache:'no-store', redirect:'error', signal:AbortSignal.timeout(20000)});
  } catch {
    throw new Error(stage + ' : communication impossible avec Moodle. Vérifiez le réseau, les URL du routeur et les autorisations CORS.');
  }
}
async function login() {
  scope=$('useCloud').checked?cloudScope:config.scope;
  const verifier = random(), state = random();
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem(key, JSON.stringify({verifier,state,scope,created:Date.now()}));
  const url = new URL(config.authorize);
  url.search = new URLSearchParams({response_type:'code',client_id:config.clientId,redirect_uri:config.redirectUri,scope,state,code_challenge:challenge,code_challenge_method:'S256'});
  location.assign(url);
}
async function check() {
  const current = ++generation;
  if (!token || Date.now() >= expires) throw new Error('Session expirée : reconnectez-vous.');
  const res = await request(config.check, {headers:{Accept:'application/json',Authorization:'Bearer '+token}}, 'Vérification des droits');
  if (current !== generation) return;
  if (res.status === 401) throw new Error('Session Moodle non reconnue ou expirée. Reconnectez-vous.');
  if (res.status === 403) throw new Error('Accès refusé : votre compte ou cette application n’est pas autorisé dans Moodle.');
  if (!res.ok) throw new Error('Vérification Moodle impossible (HTTP '+res.status+').');
  const data = await res.json();
  if (current !== generation) return;
  if (Date.now() >= expires || data.allowed !== true || data.app !== config.app) throw new Error('Moodle n’a pas confirmé votre droit d’accès.');
  try { sessionStorage.setItem(sessionKey,JSON.stringify({token,expires,scope})); } catch {}
  if(scope===config.scope)try{localStorage.removeItem(preference);}catch{}
  display(true, 'Accès autorisé par Moodle.', 'success');
}
async function callback() {
  const url = new URL(location.href);
  if (!url.searchParams.has('code') && !url.searchParams.has('error')) return resume();
  clearSession();
  const state = url.searchParams.get('state'), code = url.searchParams.get('code');
  const raw = sessionStorage.getItem(key); sessionStorage.removeItem(key);
  for (const p of ['code','state','error','error_description','error_uri']) url.searchParams.delete(p);
  history.replaceState(null,'',url.pathname+url.search+url.hash);
  const pending = raw ? JSON.parse(raw) : null;
  if (!pending || state !== pending.state || Date.now()-pending.created > 10*60*1000 || !code) throw new Error('Connexion annulée ou retour OAuth invalide. Réessayez.');
  display(false, 'Vérification de votre connexion Moodle…');
  scope=pending.scope===cloudScope?cloudScope:config.scope;
  $('useCloud').checked=scope===cloudScope;
  const result = await request(config.token,{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',client_id:config.clientId,redirect_uri:config.redirectUri,code,code_verifier:pending.verifier})},'Échange du code OAuth');
  if (!result.ok) throw new Error('Échange du code OAuth impossible (HTTP '+result.status+').');
  const data = await result.json();
  if (typeof data.access_token !== 'string' || !data.access_token || String(data.token_type).toLowerCase() !== 'bearer' || !(Number(data.expires_in)>0) || !Number.isFinite(Number(data.expires_in))) throw new Error('Réponse OAuth invalide.');
  token=data.access_token; expires=Date.now()+Number(data.expires_in)*1000;
  await check();
}
async function run(action) {
  if (busy) return;
  setBusy(true);
  try { await action(); } catch(error) { fail(error); } finally { setBusy(false); }
}
$('login').addEventListener('click',()=>run(login));
$('check').addEventListener('click',()=>run(check));
$('logout').addEventListener('click',()=>{
  clearSession(); generation++; token=null; expires=0; sessionStorage.removeItem(key);
  display(false,'Session locale fermée. Votre session Moodle peut rester ouverte.');
});
try{$('useCloud').checked=localStorage.getItem(preference)==='yes';}catch{}
$('enableCloud').onclick=()=>{
  $('useCloud').checked=true;
  $('syncDialog').close();
  run(login);
};
run(callback);
setInterval(()=>{if(token && Date.now()>=expires)fail(new Error('Session expirée : reconnectez-vous.'));},1000);


export async function fetchCalendar(){
  if(!token || Date.now()>=expires)throw Error('Session expirée.');
  const url=config.check.replace('/check/gestion-classe','/calendar');
  const res=await request(url,{headers:{Accept:'application/json',Authorization:'Bearer '+token}},'Calendrier Moodle');
  if(!res.ok)throw Error('Calendrier Moodle indisponible (HTTP '+res.status+').');
  return new Blob([(await res.json()).calendar]);
}


export const cloudEnabled=()=>scope===cloudScope;
export async function exchange(payload){
  if(!cloudEnabled() || !token || Date.now()>=expires)throw Error('Session expirée. Reconnectez-vous.');
  const url=config.check.replace('/local_appaccess/check/gestion-classe','/local_gestionclasse/planner');
  const headers={Accept:'application/json',Authorization:'Bearer '+token};
  const options={headers};
  if(payload){
    headers['Content-Type']='application/json';
    options.method='POST';
    options.body=JSON.stringify(payload);
  }
  const session=token;
  const res=await request(url,options,'Synchronisation');
  const errors={401:'Session expirée. Reconnectez-vous.',403:'Autorisez local_gestionclasse:sync dans le client OAuth 2, puis reconnectez-vous.',
    404:'Plugin local_gestionclasse introuvable. Vérifiez son installation et purgez les caches Moodle.',
    409:'Le planning a été modifié sur un autre appareil.',413:'Fichier trop volumineux pour le serveur.',
    422:'Données refusées. Vérifiez les dates, le format du PDF et les limites de stockage.'};
  if(!res.ok)throw Object.assign(Error(errors[res.status]||'Synchronisation impossible (HTTP '+res.status+').'),{status:res.status});
  const data=await res.json();
  if(token!==session || !/^[a-f0-9]{64}$/.test(data.account) || data.year!==2026 ||
     (payload && data.account!==payload.account))throw Error('Réponse Moodle non reconnue. Reconnectez-vous.');
  if(!payload)try{localStorage.setItem(preference,'yes');}catch{}
  return data;
}
