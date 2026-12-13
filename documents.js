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

export function setupDocuments(feedback){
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
  function fail(){
    $('pdfError').textContent='Impossible d’accéder aux PDF. Vérifiez le stockage du navigateur et l’espace disponible.';
  }
  async function list(){
    const id=++generation;
    $('pdfError').textContent='';
    const root=$('pdfList');
    root.replaceChildren();
    try{
      const docs=await run('readonly',store=>store.getAll());
      if(generation!==id)return;
      if(!docs.length)root.textContent='Aucun document ajouté.';
      for(const doc of docs.sort((a,b)=>a.name.localeCompare(b.name,'fr'))){
        const row=document.createElement('div');
        row.className='tools fileRow';
        const link=document.createElement('button');
        link.className='textButton';
        link.textContent=doc.name;
        link.onclick=()=>view(doc);
        const del=document.createElement('button');
        del.textContent='Supprimer';
        del.className='danger';
        del.onclick=async()=>{
          if(!confirm('Supprimer la copie locale de « '+doc.name+' » ?'))return;
          try{
            await run('readwrite',store=>store.delete(doc.id));
            if(generation===id)list();
          }catch{fail();}
        };
        row.append(link,del);
        root.append(row);
      }
    }catch{if(generation===id)fail();}
  }
  $('addPdf').onclick=()=>$('pdfFiles').click();
  $('pdfFiles').onchange=async e=>{
    const docs=[],id=generation;
    const files=[...e.target.files];
    e.target.value='';
    if(!files.length)return;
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
      await run('readwrite',store=>docs.forEach(d=>store.add(d)));
      if(generation===id){feedback('Documents enregistrés sur cet appareil.');list();}
    }catch{if(generation===id)fail();}
  };
  return {list,close(){
    generation++;
    $('reader').close();
    clear();
    $('pdfList').replaceChildren();
    $('pdfError').textContent='';
  }};
}
