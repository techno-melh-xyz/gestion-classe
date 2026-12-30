import {seatClasses,namesFrom} from './seating.js?v=10';
import {openRoster} from './roster-bridge.js?v=1';

const $=id=>document.getElementById(id);
function el(tag,cls='',text=''){const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;}
export function initializeGroups(plans){
  const names=[...new Map(plans.flatMap(p=>p.names).map(n=>[n.toLocaleLowerCase('fr'),n])).values()];
  const one=new Set(plans[1].names),two=new Set(plans[2].names);
  return {names,group1:names.filter(n=>one.has(n)&&!two.has(n)),group2:names.filter(n=>two.has(n)&&!one.has(n))};
}
export function moveGroup(draft,name,destination){
  if(!draft.names.includes(name)||!['group1','group2','unassigned'].includes(destination))return draft;
  const next={names:draft.names,group1:draft.group1.filter(n=>n!==name),group2:draft.group2.filter(n=>n!==name)};
  if(destination!=='unassigned')next[destination].push(name);
  for(const key of ['group1','group2'])next[key]=draft.names.filter(n=>next[key].includes(n));
  return next;
}
export function replaceGroupRoster(draft,names){
  return {names,group1:names.filter(n=>draft.group1.includes(n)),group2:names.filter(n=>draft.group2.includes(n))};
}
export function unassignedNames(draft){return draft.names.filter(n=>!draft.group1.includes(n)&&!draft.group2.includes(n));}

export function setupGrouping({request,canUse}){
  let target=seatClasses[0],draft=null,revisions=null,original='',generation=0,transfer=null,saving=false,selected='',dragging='';
  const selector=$('groupClass'),status=msg=>{$('groupStatus').textContent=msg;};
  for(const cls of seatClasses)selector.add(new Option(cls,cls));
  const dirty=()=>!!draft&&JSON.stringify(draft)!==original;
  const leave=()=>!saving&&(!dirty()||confirm('Abandonner la répartition des groupes non enregistrée ?'));
  const cancelTransfer=()=>{transfer?.cancel();transfer=null;};
  function render(){
    const busy=saving||!!transfer;
    selector.disabled=saving;
    $('groupImport').disabled=!draft||busy;
    $('groupManual').disabled=!draft||busy;
    $('groupReload').disabled=saving;
    $('groupSave').disabled=!draft||busy||(!dirty()&&$('groupSave').dataset.managed==='true');
    $('groupCount').textContent=draft?draft.names.length+' élève(s) · '+unassignedNames(draft).length+' sans groupe':'';
    for(const key of ['unassigned','group1','group2']){
      const box=$('group-'+key),list=box.querySelector('.group-labels'),count=box.querySelector('.group-size'),button=box.querySelector('.group-place');
      const names=draft?(key==='unassigned'?unassignedNames(draft):draft[key]):[];
      count.textContent=String(names.length)+(key!=='unassigned'&&names.length>12?' · plus de 12 places aux tables':'');
      button.disabled=!selected||busy||!draft;
      list.replaceChildren();
      for(const name of names){
        const b=el('button','seat-pool-label'+(selected===name?' selected':''),name);b.type='button';b.draggable=!busy;b.disabled=busy;
        b.setAttribute('aria-pressed',String(selected===name));
        b.onclick=()=>{selected=selected===name?'':name;render();};
        b.ondragstart=e=>{dragging=name;selected=name;e.dataTransfer.setData('text/plain','techno-group');e.dataTransfer.effectAllowed='move';};
        b.ondragend=()=>{dragging='';document.querySelectorAll('.group-column.drop-hover').forEach(x=>x.classList.remove('drop-hover'));};
        list.append(b);
      }
    }
  }
  function place(name,key){
    if(!draft||!name||saving||transfer)return;
    draft=moveGroup(draft,name,key);selected=dragging='';render();status(dirty()?'Modifications non enregistrées.':'Répartition inchangée.');
  }
  for(const key of ['unassigned','group1','group2']){
    const box=$('group-'+key);
    box.querySelector('.group-place').onclick=()=>place(selected,key);
    box.ondragover=e=>{if(dragging&&!saving&&!transfer){e.preventDefault();e.dataTransfer.dropEffect='move';box.classList.add('drop-hover');}};
    box.ondragleave=e=>{if(!box.contains(e.relatedTarget))box.classList.remove('drop-hover');};
    box.ondrop=e=>{e.preventDefault();box.classList.remove('drop-hover');place(dragging,key);};
  }
  async function load(key){
    const id=++generation;cancelTransfer();target=key;selector.value=key;draft=null;revisions=null;original='';selected=dragging='';saving=false;render();
    if(!canUse()){status('Connectez-vous avec la synchronisation Moodle activée.');return;}
    status('Chargement depuis Moodle…');
    try{
      const data=await request({op:'groupsload',target:key});
      if(id!==generation)return;
      if(!Array.isArray(data.plans)||data.plans.length!==3||!Array.isArray(data.revisions)||data.revisions.length!==3)throw Error('Mise à jour du plugin Moodle Gestion de classe nécessaire.');
      draft=initializeGroups(data.plans);revisions=data.revisions;original=JSON.stringify(draft);
      $('groupSave').dataset.managed=String(data.managed===true);
      render();status(data.managed?'Répartition chargée depuis Moodle.':'Répartition à configurer : les listes déjà enregistrées sont reprises.');
    }catch(e){if(id===generation)status(e.status===422?'Installez le plugin Moodle Gestion de classe 0.3.0-alpha.':e.message);}
  }
  selector.onchange=()=>{if(!leave()){selector.value=target;return;}load(selector.value);};
  $('groupReload').onclick=()=>{if(leave())load(target);};
  function setNames(names){
    const removed=draft.names.filter(n=>!names.includes(n));
    if(removed.length&&!confirm('Retirer '+removed.length+' élève(s) de la classe et de leurs plans de classe lors de l’enregistrement ?'))return false;
    draft=replaceGroupRoster(draft,names);selected=dragging='';render();status('Liste mise à jour. Répartissez les élèves puis enregistrez.');return true;
  }
  $('groupImport').onclick=async()=>{
    if(!draft||saving||transfer)return;
    const id=generation;
    try{
      transfer=openRoster(target,'names');render();status('Autorisez le transfert de la classe entière depuis OVH.');
      const data=await transfer.promise;
      if(id!==generation)return;
      if(data.source!==target)throw Error('Choisissez le trombinoscope de la classe entière, pas celui d’un demi-groupe.');
      setNames(namesFrom(data.students.map(s=>s.name).join('\n')));
    }catch(e){if(id===generation)status(e.message);}
    finally{if(id===generation){transfer=null;render();}}
  };
  const dialog=$('groupNamesDialog');
  $('groupManual').onclick=()=>{
    if(!draft||saving||transfer)return;
    $('groupNames').value=draft.names.join('\n');$('groupNamesError').textContent='';dialog.showModal();
  };
  $('groupNamesConfirm').onclick=()=>{
    if(!draft)return;
    try{if(setNames(namesFrom($('groupNames').value)))dialog.close();}
    catch(e){$('groupNamesError').textContent=e.message;}
  };
  dialog.addEventListener('close',()=>{$('groupNames').value='';$('groupNamesError').textContent='';});
  $('groupSave').onclick=async()=>{
    if(!draft||saving||transfer)return;
    const missing=unassignedNames(draft).length;
    if(missing&&!confirm(missing+' élève(s) ne sont dans aucun groupe. Enregistrer quand même ?'))return;
    if(!draft.names.length&&!confirm('Enregistrer une classe vide et retirer toutes ses affectations ?'))return;
    if(!confirm('Enregistrer la répartition et actualiser les trois plans de classe ? Les places des élèves qui restent dans le même groupe seront conservées.'))return;
    const id=generation,submitted=structuredClone(draft);
    try{
      saving=true;selected=dragging='';render();status('Enregistrement sur Moodle…');
      const data=await request({op:'groupssave',target,revisions,...submitted});
      if(id!==generation)return;
      if(!Array.isArray(data.revisions)||data.revisions.length!==3||!revisions.every((r,i)=>data.revisions[i]===r+1))throw Error('Enregistrement non confirmé.');
      revisions=data.revisions;original=JSON.stringify(draft);$('groupSave').dataset.managed='true';
      status('Répartition enregistrée. Les trois plans de classe sont à jour.');
    }catch(e){if(id===generation)status(e.status===409?'Un plan a changé depuis le chargement. Rien n’a été enregistré. Rechargez avant de réessayer.':e.message);}
    finally{if(id===generation){saving=false;render();}}
  };
  return {show:()=>load(target),canLeave(){if(!leave())return false;generation++;cancelTransfer();return true;},close(){generation++;cancelTransfer();if(dialog.open)dialog.close();draft=null;original='';revisions=null;saving=false;selected=dragging='';render();status('');}};
}
