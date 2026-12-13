const $=id=>document.getElementById(id);
let connection;
function database(){
  if(!connection)connection=new Promise((resolve,reject)=>{
    const req=indexedDB.open('gestion-classe:conseils:2026-27',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('pdf',{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>{connection=null;reject(req.error);};
  });
  return connection;
}
async function run(mode,action){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('pdf',mode);
    const req=action(tx.objectStore('pdf'));
    tx.oncomplete=()=>resolve(req?.result);
    tx.onabort=()=>reject(tx.error);
  });
}

export const localFiles=()=>run('readonly',store=>store.getAll());
export async function upload(remote,doc){
  if(doc.file.size>5242880)throw Error(doc.name+' dépasse 5 Mo.');
  const content=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(Error('Impossible de lire '+doc.name));
    reader.readAsDataURL(doc.file);
  });
  return remote.call({op:'add',id:doc.id,name:doc.name,content});
}
export function setupDocuments(feedback,connectionFor){
  let objectUrl,generation=0;
  function clear(){
    $('pdfFrame').removeAttribute('src');
    $('downloadPdf').removeAttribute('href');
    $('downloadPdf').removeAttribute('download');
    $('pdfName').textContent='';
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=null;
  }
  $('reader').onclose=clear;
  function view(doc){
    clear();
    objectUrl=URL.createObjectURL(doc.file);
    $('pdfName').textContent=doc.name;
    $('downloadPdf').href=objectUrl;
    $('downloadPdf').download=doc.name;
    $('pdfFrame').src=objectUrl;
    $('reader').showModal();
  }
  function fail(error){
    if(connectionFor()){
      $('pdfError').textContent=error.message+' Vérifiez la liste des PDF en rouvrant le calendrier avant de réessayer.';
      return;
    }
    $('pdfError').textContent='Impossible d’accéder aux PDF. Vérifiez le stockage du navigateur et l’espace disponible.';
  }
  async function list(){
    const id=++generation;
    $('pdfError').textContent='';
    const root=$('pdfList');
    root.replaceChildren();
    try{
      const cloud=connectionFor();
      const docs=cloud?(await cloud.call({op:'list'})).docs:await localFiles();
      if(generation!==id)return;
      if(!docs.length)root.textContent='Aucun document ajouté.';
      for(const doc of docs.sort((a,b)=>a.name.localeCompare(b.name,'fr'))){
        const row=document.createElement('div');
        row.className='tools fileRow';
        const link=document.createElement('button');
        link.className='textButton';
        link.textContent=doc.name;
        link.onclick=async()=>{
          if(!cloud)return view(doc);
          link.disabled=true;
          try{
            const data=await cloud.call({op:'download',id:doc.id});
            if(generation!==id || $('calendar').hidden)return;
            const bytes=Uint8Array.from(atob(data.content),c=>c.charCodeAt(0));
            view({...doc,file:new Blob([bytes],{type:'application/pdf'})});
          }catch(e){if(id===generation)fail(e);}
          finally{link.disabled=false;}
        };
        const del=document.createElement('button');
        del.textContent='Supprimer';
        del.className='danger';
        del.onclick=async()=>{
          if(!confirm('Supprimer « '+doc.name+' » '+(cloud?'de Moodle sur tous vos appareils':'de cet appareil')+' ?'))return;
          try{
            if(cloud)await cloud.call({op:'remove',id:doc.id});
            else await run('readwrite',store=>store.delete(doc.id));
            if(generation===id)list();
          }catch(e){if(id===generation)fail(e);}
        };
        row.append(link,del);
        root.append(row);
      }
    }catch(e){if(generation===id)fail(e);}
  }
  $('addPdf').onclick=()=>$('pdfFiles').click();
  $('pdfFiles').onchange=async e=>{
    const docs=[],id=generation,cloud=connectionFor();
    const files=[...e.target.files];
    e.target.value='';
    if(!files.length)return;
    $('addPdf').disabled=true;
    try{
      for(const file of files){
        const sig=await file.slice(0,5).text();
        if(generation!==id)return;
        if(sig!=='%PDF-'){
          $('pdfError').textContent=file.name+' ne semble pas être un PDF. Aucun document ajouté.';
          return;
        }
        docs.push({id:crypto.randomUUID(),name:file.name,file:file.slice(0,file.size,'application/pdf')});
      }
      if(cloud){
        for(const doc of docs)await upload(cloud,doc);
      }else await run('readwrite',store=>docs.forEach(d=>store.add(d)));
      if(generation===id){feedback(cloud?'PDF enregistrés sur Moodle.':'Documents enregistrés sur cet appareil.');list();}
    }catch(e){if(generation===id)fail(e);}
    finally{$('addPdf').disabled=false;}
  };
  return {list,close(){
    generation++;
    $('reader').close();
    clear();
    $('pdfList').replaceChildren();
    $('pdfError').textContent='';
  }};
}
