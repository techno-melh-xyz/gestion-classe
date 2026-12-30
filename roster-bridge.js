// Échange ponctuel avec une fenêtre de premier niveau OVH. Aucun cookie tiers,
// aucun token permanent, aucune requête CORS ni stockage local des portraits.
export const OVH_ORIGIN='https://applications.cnc-machines.xyz';
export const ovhTarget=target=>target.replace(' · Gr ','-g');
export function validBridgeMessage(data,nonce,mode,target){
  return !!data&&data.type==='trombi:roster'&&data.nonce===nonce&&data.mode===mode&&data.target===ovhTarget(target)&&
    typeof data.source==='string'&&/^([34]-[2-6])(?:-g[12])?$/.test(data.source)&&data.source.slice(0,3)===target.slice(0,3)&&
    Array.isArray(data.students)&&data.students.length<=40&&data.students.every(s=>s&&typeof s.name==='string'&&s.name.length<=60&&
      (mode==='names'||typeof s.portrait==='string'&&s.portrait.length<=246000));
}
export function openRoster(target,mode){
  const nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const url=new URL('/trombi/bridge.php',OVH_ORIGIN);
  url.search=new URLSearchParams({nonce,mode,target:ovhTarget(target)});
  const popup=window.open(url.href,'trombi-'+nonce,'popup,width=630,height=660');
  if(!popup)throw Error('Autorisez l’ouverture des fenêtres pour Gestion de classe.');
  let done=false,cleanup=()=>{},rejectPending=()=>{};
  const promise=new Promise((resolve,reject)=>{
    rejectPending=reject;
    const finish=(error,value)=>{
      if(done)return;done=true;cleanup();
      if(error)reject(error);else resolve(value);
    };
    const handler=e=>{
      if(e.origin!==OVH_ORIGIN||e.source!==popup||!validBridgeMessage(e.data,nonce,mode,target))return;
      finish(null,e.data);
      try{popup.close();}catch{}
    };
    window.addEventListener('message',handler);
    const timer=setInterval(()=>{if(popup.closed)finish(Error('Transfert OVH annulé.'));},600);
    const timeout=setTimeout(()=>{finish(Error('Autorisation expirée. Relancez le transfert.'));try{popup.close();}catch{}},180000);
    cleanup=()=>{window.removeEventListener('message',handler);clearInterval(timer);clearTimeout(timeout);};
  });
  return {promise,cancel(){if(done)return;done=true;cleanup();rejectPending(Error('Transfert annulé.'));try{popup.close();}catch{}}};
}
export function jpegUrl(encoded){
  if(typeof encoded!=='string'||encoded.length>246000||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error('Portrait invalide.');
  const raw=atob(encoded),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  if(bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw Error('Portrait JPEG invalide.');
  return URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
}
