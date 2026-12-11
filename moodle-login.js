// OAuth 2 public client with PKCE S256. Fill these values from Moodle administration.
const config = Object.freeze({
  clientId: '5cbf09bae6fdf143cbab4031408eb8da',
  authorize: 'https://enseignement.techno-melh.xyz/oauth2/authorize',
  token: 'https://enseignement.techno-melh.xyz/oauth2/token',
  check: 'https://enseignement.techno-melh.xyz/api/rest/v2/local_appaccess/check/gestion-classe',
  // URI de rappel enregistrée exactement dans Moodle.
  redirectUri: 'https://techno-melh-xyz.github.io/gestion-classe/',
  scope: 'local_appaccess:check'
});
const key = 'appaccess-pkce:' + config.clientId + ':' + config.redirectUri;
let token = null;
let expires = 0;
let generation = 0;
const $ = id => document.getElementById(id);
function display(allowed, message) {
  $('status').textContent = message;
  $('app').hidden = !allowed;
  $('login').hidden = allowed;
  $('logout').hidden = !allowed;
}
function b64(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
}
function random() { return b64(crypto.getRandomValues(new Uint8Array(32))); }
async function login() {
  if (config.clientId.startsWith('REMPLACER') || config.redirectUri.includes('REMPLACER')) throw new Error('Configurer le Client ID et l’URL de retour.');
  const verifier = random(), state = random();
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem(key, JSON.stringify({verifier,state,created:Date.now()}));
  const url = new URL(config.authorize);
  url.search = new URLSearchParams({response_type:'code',client_id:config.clientId,redirect_uri:config.redirectUri,scope:config.scope,state,code_challenge:challenge,code_challenge_method:'S256'});
  location.assign(url);
}
async function check() {
  const current = ++generation;
  if (!token || Date.now() >= expires) throw new Error('Session expirée : reconnectez-vous.');
  const res = await fetch(config.check, {headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',redirect:'error'});
  if (current !== generation) return;
  if (res.status === 401 || res.status === 403) throw new Error('Accès refusé ou session expirée.');
  if (!res.ok) throw new Error('Vérification Moodle impossible (HTTP '+res.status+').');
  const data = await res.json();
  if (data.allowed !== true || data.app !== 'gestion-classe') throw new Error('Votre compte Moodle n’est pas autorisé.');
  display(true, 'Moodle a confirmé votre autorisation.');
}
function fail(error) { generation++; token=null; expires=0; display(false,error instanceof Error?error.message:'Connexion impossible.'); }
async function callback() {
  const url = new URL(location.href);
  if (!url.searchParams.has('code') && !url.searchParams.has('error')) return;
  const state = url.searchParams.get('state'), code = url.searchParams.get('code');
  const raw = sessionStorage.getItem(key); sessionStorage.removeItem(key);
  for (const p of ['code','state','error','error_description','error_uri']) url.searchParams.delete(p);
  history.replaceState(null,'',url.pathname+url.search+url.hash);
  const pending = raw ? JSON.parse(raw) : null;
  if (!pending || state !== pending.state || Date.now()-pending.created > 10*60*1000 || !code) throw new Error('Connexion annulée ou retour OAuth invalide.');
  const result = await fetch(config.token,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',body:new URLSearchParams({grant_type:'authorization_code',client_id:config.clientId,redirect_uri:config.redirectUri,code,code_verifier:pending.verifier})});
  if (!result.ok) throw new Error('Échange du code OAuth impossible (HTTP '+result.status+').');
  const data = await result.json();
  if (typeof data.access_token !== 'string' || String(data.token_type).toLowerCase() !== 'bearer' || !(Number(data.expires_in)>0)) throw new Error('Réponse OAuth invalide.');
  token=data.access_token; expires=Date.now()+Number(data.expires_in)*1000;
  // No refresh token is retained. The access token stays in JS memory only.
  await check();
}
$('login').addEventListener('click',()=>login().catch(fail));
$('check').addEventListener('click',()=>check().catch(fail));
$('logout').addEventListener('click',()=>{sessionStorage.removeItem(key);fail(new Error('Session locale fermée. La session Moodle peut rester ouverte.'));});
callback().catch(fail);
setInterval(()=>{if(token && Date.now()>=expires)fail(new Error('Session expirée : reconnectez-vous.'));},1000);
