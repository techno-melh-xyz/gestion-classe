const DEFAULT_MENU=[
  {id:'participation',label:'Participation',enabled:true},
  {id:'conduct',label:'Rigueur et comportement',enabled:true},
  {id:'portrait',label:'Trombinoscope',enabled:true}
];
const KEY='gestion-classe:menu-eleve:v2';
const OLD_KEY='gestion-classe:menu-eleve:v1';
export function defaultMenu(){return DEFAULT_MENU.map(x=>({...x}));}
export function normalizeMenu(value){
  if(!Array.isArray(value))return defaultMenu();
  const valid=[],seen=new Set();
  for(const item of value){
    if(!item||!DEFAULT_MENU.some(x=>x.id===item.id)||seen.has(item.id)||typeof item.label!=='string')continue;
    const label=item.label.trim().slice(0,60);
    if(!label)continue;
    seen.add(item.id);valid.push({id:item.id,label,enabled:item.enabled!==false});
  }
  for(const item of DEFAULT_MENU)if(!seen.has(item.id))valid.push({...item});
  return valid;
}
export function readMenu(){
  try{
    const current=localStorage.getItem(KEY);
    if(current!==null)return normalizeMenu(JSON.parse(current));
    // Migration unique : placer Trombinoscope en dernier sans perdre les choix précédents.
    const menu=normalizeMenu(JSON.parse(localStorage.getItem(OLD_KEY)));
    const reordered=[...menu.filter(x=>x.id!=='portrait'),...menu.filter(x=>x.id==='portrait')];
    localStorage.setItem(KEY,JSON.stringify(reordered));
    return reordered;
  }catch{return defaultMenu();}
}
export function setupMenuSettings(){
  const root=document.getElementById('studentMenuSettings'),status=document.getElementById('studentMenuStatus');
  let draft=readMenu();
  function render(){
    root.replaceChildren();
    draft.forEach((item,index)=>{
      const row=document.createElement('div');row.className='student-menu-setting';
      const label=document.createElement('input');label.type='text';label.value=item.label;label.maxLength=60;label.setAttribute('aria-label','Libellé de '+item.id);
      label.oninput=()=>{item.label=label.value;};
      const enabled=document.createElement('input');enabled.type='checkbox';enabled.checked=item.enabled;enabled.setAttribute('aria-label','Afficher '+item.label);enabled.onchange=()=>{item.enabled=enabled.checked;};
      const up=document.createElement('button');up.type='button';up.textContent='↑';up.title='Monter';up.disabled=index===0;
      const down=document.createElement('button');down.type='button';down.textContent='↓';down.title='Descendre';down.disabled=index===draft.length-1;
      up.onclick=()=>{[draft[index-1],draft[index]]=[draft[index],draft[index-1]];render();};
      down.onclick=()=>{[draft[index+1],draft[index]]=[draft[index],draft[index+1]];render();};
      row.append(enabled,label,up,down);root.append(row);
    });
  }
  document.getElementById('studentMenuSave').onclick=()=>{
    if(draft.some(x=>!x.label.trim())){status.textContent='Tous les libellés doivent être renseignés.';return;}
    try{localStorage.setItem(KEY,JSON.stringify(normalizeMenu(draft)));status.textContent='Menu enregistré dans ce navigateur.';draft=readMenu();render();}
    catch{status.textContent='Impossible d’enregistrer le réglage dans ce navigateur.';}
  };
  document.getElementById('studentMenuReset').onclick=()=>{draft=defaultMenu();render();status.textContent='Menu rétabli. Cliquez sur Enregistrer pour appliquer.';};
  return {show(){draft=readMenu();render();status.textContent='';}};
}

