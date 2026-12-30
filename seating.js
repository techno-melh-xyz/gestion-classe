import {readMenu} from './student-menu.js?v=2';
import {openRoster,jpegUrl} from './roster-bridge.js?v=1';
export const seatClasses=['3-4','3-5','3-6','4-2','4-3','4-4','4-5'];
export const seatTargets=seatClasses.flatMap(c=>[c,c+' · Gr 1',c+' · Gr 2']);
export function seatTarget(label,known=''){
  if(/ANNUL[ÉE]|ABSENT|SUPPRIM[ÉE]/i.test(label))return '';
  if(seatTargets.includes(known))return known;
  const s=label.toUpperCase().replace(/[–‑−]/g,'-');
  const classes=[...new Set([...s.matchAll(/(?:^|[^0-9])([34])(?:E|ÈME|EME)?[ ._-]*([2-6])(?!\d)/g)].map(m=>m[1]+'-'+m[2]))];
  const gr=[...new Set([...s.matchAll(/(?:GR(?:OUPE)?\.?|\bG)[ ._-]*([12])(?!\d)/g)].map(m=>m[1]))];
  if(classes.length!==1||gr.length>1||(!gr.length&&/GROUPE|\bGR\b/.test(s)))return '';
  const key=classes[0]+(gr.length?' · Gr '+gr[0]:'');
  return seatTargets.includes(key)?key:'';
}
export const half=target=>target.includes(' · Gr ');
// Vue depuis le bureau : extérieur gauche, allée centrale, allée centrale, extérieur droit.
export const halfSeatSide=col=>col%2===0?'left':'right';
export const tableIds=target=>Array.from({length:12},(_,i)=>half(target)?['T'+(i+1)+'A']:['T'+(i+1)+'A','T'+(i+1)+'B']).flat();
export const pcIds=target=>half(target)?Array.from({length:14},(_,i)=>'PC'+(i+1)):[];
export const emptyPlan=()=>({names:[],tables:{},pcs:{}});
export const firstName=label=>label.split('.')[0];
const validName=/^[\p{L}\p{M}][\p{L}\p{M} ’'\-]{0,44}\.[\p{L}]{1,3}\.?$/u;
export function namesFrom(text){
  const names=text.split(/\r?\n/).map(x=>x.trim().normalize('NFC')).filter(Boolean);
  if(names.length>40||names.some(n=>!validName.test(n)))throw Error('Indiquez un prénom et une initiale par ligne (ex. Prénom.D), maximum 40 élèves.');
  if(new Set(names.map(x=>x.toLocaleLowerCase('fr'))).size!==names.length)throw Error('Deux libellés identiques : ajoutez une autre initiale pour les distinguer.');
  return names;
}
export function assign(plan,area,place,name){
  const map={...plan[area]};
  if(name){for(const k of Object.keys(map))if(map[k]===name)delete map[k];map[place]=name;}
  else delete map[place];
  return {...plan,[area]:map};
}
// Une étiquette déplacée depuis une place occupée échange les deux élèves.
export function moveTable(plan,place,name){
  if(!plan.names.includes(name)||!/^T(?:[1-9]|1[0-2])[AB]$/.test(place))return plan;
  const tables={...plan.tables},from=Object.keys(tables).find(k=>tables[k]===name);
  if(from===place)return plan;
  const previous=tables[place];
  if(from){if(previous)tables[from]=previous;else delete tables[from];}
  tables[place]=name;
  return {...plan,tables};
}
// Les placements aux tables et aux PC sont indépendants, y compris en séance.
export function moveLiveSeat(plan,target,area,place,name){
  if(!plan.names.includes(name)||!['tables','pcs'].includes(area))return plan;
  if(!(area==='tables'?tableIds(target):pcIds(target)).includes(place))return plan;
  const map={...plan[area]},from=Object.keys(map).find(k=>map[k]===name);
  if(from===place)return plan;
  const previous=map[place];
  if(from){if(previous)map[from]=previous;else delete map[from];}
  map[place]=name;
  return {...plan,[area]:map};
}
export function releaseLiveSeat(plan,area,name){
  if(!['tables','pcs'].includes(area)||!Object.values(plan[area]).includes(name))return plan;
  return {...plan,[area]:Object.fromEntries(Object.entries(plan[area]).filter(([,n])=>n!==name))};
}
function randomArea(plan,area,ids,random){
  const names=[...plan.names];
  for(let i=names.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[names[i],names[j]]=[names[j],names[i]];}
  return {...plan,[area]:Object.fromEntries(ids.slice(0,names.length).map((id,i)=>[id,names[i]]))};
}
export const randomTables=(plan,target,random=Math.random)=>randomArea(plan,'tables',tableIds(target),random);
export const randomPCs=(plan,target,random=Math.random)=>half(target)?randomArea(plan,'pcs',pcIds(target),random):plan;
export const unplacedIn=(plan,area)=>plan.names.filter(n=>!Object.values(plan[area]).includes(n));
export const compactFrontZone=[2,76,14,21];
export const compactPCZone=[54,2,28,23];
export const editorPCZone=[54,2,28,12]; // Sous la limite haute de PC8 (15 %).
export const compactBackY=12; // PC7 et CNC proches de l'alignement de PC5 (15 %).
export function originalGeometry(target,metrics,availableWidth=0){
  const w=Math.max(156,...[...metrics.values()].map(m=>m.w)),h=Math.max(180,...[...metrics.values()].map(m=>m.h));
  const pcw=half(target)?w+16:108,pch=half(target)?h+36:37,baseTw=2*w+18,th=h+40;
  const minWidth=2*pcw+4*baseTw+158;
  const tw=baseTw+Math.max(0,availableWidth-minWidth)/4;
  const x1=pcw+28,x2=x1+tw+16,x3=x2+tw+70,x4=x3+tw+16,rx=x4+tw+16;
  const top=pch+30,gap=2*pch+16;
  const rear=top+gap,mid=rear+th+gap,front=mid+th+gap,bottom=front+th+44;
  const totalW=rx+pcw+12,totalH=bottom+Math.max(pch+10,62)+12;
  const cncWidth=Math.min(tw,220),pcZoneX=x2+cncWidth+16,backY=top-12;
  return {w:totalW,h:totalH,cols:[x1,x2,x3,x4],rows:[front,mid,rear],tw,th,pcw,pch,
    pcs:[[12,mid+th+8],[12,mid+th+8+pch],[12,rear+th+8],[12,rear+th+8+pch],[12,top],[12,top+pch],
    [x1,backY],[rx,top],[rx,top+pch],[rx,rear+th+8],[rx,rear+th+8+pch],[rx,mid+th+8],[rx,mid+th+8+pch],[rx,bottom]],
    frontZone:[12,front-4,x1-24,bottom+60-(front-4)],pcZone:[pcZoneX,10,rx-pcZoneX-12,rear-20],teacher:[x1,bottom+24,x4+tw-x1,36],cnc:[x2,backY,cncWidth,42]};
}
function px(e,x,y,w,h){Object.assign(e.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});return e;}
const $=id=>document.getElementById(id);
function el(tag,cls='',text=''){const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;}
function position(e,x,y,w,h){Object.assign(e.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%'});return e;}
export function room(target,plan,editable,onChange,portraits=new Map(),visible=new Set(),opts={}){
  const geometry=opts.original?originalGeometry(target,opts.metrics,opts.availableWidth):null;
  const floor=el('div','tech-room'+(geometry?' original-room':''));
  if(geometry){floor.style.width=geometry.w+'px';floor.style.height=geometry.h+'px';}

  function seat(area,id){
    const value=plan[area][id]||'';
    const wrap=el('div','tech-seat'+(value?' filled':''));
    if(editable){
      const label=el('button','seat-label'+(value&&value===opts.selected&&area===opts.selectedArea?' selected':''),value||'Libre');label.type='button';
      label.setAttribute('aria-label',id+' : '+(value||'Libre'));
      label.draggable=!!value;
      label.onclick=()=>opts.pickSeat(area,id,value);
      if(value){label.ondragstart=e=>opts.startDrag(e,value,area);label.ondragend=opts.endDrag;}
      wrap.ondragover=e=>{if(opts.canEditDrop(area)){e.preventDefault();e.dataTransfer.dropEffect='move';wrap.classList.add('drop-hover');}};
      wrap.ondragleave=()=>wrap.classList.remove('drop-hover');
      wrap.ondrop=e=>{e.preventDefault();wrap.classList.remove('drop-hover');opts.dropSeat(area,id);};
      wrap.append(label);
    }else{
      if(value){
        const name=el('button','tech-name tech-student',value);name.type='button';
        name.title='Menu de l’élève';name.setAttribute('aria-haspopup','true');
        name.onclick=()=>onChange?.(value,name);
        if(opts.live){
          name.draggable=true;name.title='Glisser pour déplacer · cliquer pour le menu';
          name.ondragstart=e=>opts.startLiveDrag(e,value,area);name.ondragend=opts.endLiveDrag;
        }
        if(visible.has(value)&&portraits.has(value)){
          const image=el('img','tech-portrait');image.src=portraits.get(value);image.alt='Portrait illustré';image.draggable=false;
          wrap.append(image);
        }
        wrap.append(name);
      }else wrap.append(el('span','tech-name','Libre'));
      if(opts.live){
        wrap.ondragover=e=>{if(opts.canDrop(area)){e.preventDefault();e.dataTransfer.dropEffect='move';wrap.classList.add('drop-hover');}};
        wrap.ondragleave=()=>wrap.classList.remove('drop-hover');
        wrap.ondrop=e=>{e.preventDefault();wrap.classList.remove('drop-hover');opts.dropLive(area,id);};
      }
    }
    return wrap;
  }
  for(let row=0;row<3;row++){
    for(let col=0;col<4;col++){
      const n=row*4+col+1;
      const desk=geometry?px(el('div','tech-table'),geometry.cols[col],geometry.rows[row],geometry.tw,geometry.th):position(el('div','tech-table'),[17,33,53,69][col],[73,50,27][row],14,11);
      desk.append(el('div','tech-label','T'+n));
      const slots=el('div','tech-slots'+(half(target)?' half-'+halfSeatSide(col):''));slots.append(seat('tables','T'+n+'A'));
      if(!half(target))slots.append(seat('tables','T'+n+'B'));
      desk.append(slots);floor.append(desk);
    }
  }
  const pcPositions=[[2,61],[2,68],[2,38],[2,45],[2,15],[2,22],[17,editable?2:compactBackY],[84,15],[84,22],[84,38],[84,45],[84,61],[84,68],[84,85]];
  pcPositions.forEach(([x,y],i)=>{
    const label='PC'+(i+1),pcClass='tech-pc'+(!half(target)?' inactive':'');
    const pc=geometry?px(el('div',pcClass),...geometry.pcs[i],geometry.pcw,geometry.pch):position(el('div',pcClass),x,y,14,i===13?13:7);
    pc.append(el('div','tech-label',label));
    if(half(target))pc.append(seat('pcs',label));floor.append(pc);
  });
  floor.append(geometry?px(el('div','tech-machine','CNC'),...geometry.cnc):position(el('div','tech-machine','CNC'),34,editable?2:compactBackY,18,6));
  function addZone(area){
    const isPC=area==='pcs';
    const zone=geometry?px(el('div',isPC?'tech-pc-zone':'tech-front-zone'),...(isPC?geometry.pcZone:geometry.frontZone))
      :position(el('div',isPC?'tech-pc-zone':'tech-front-zone'),...(isPC?(editable?editorPCZone:compactPCZone):compactFrontZone));
    const labelText=isPC?'ordinateurs':'tables';
    zone.setAttribute('aria-label','Élèves à placer aux '+labelText);
    zone.title='Déposez ici les étiquettes pour libérer des places aux '+labelText;
    for(const value of unplacedIn(plan,area)){
      const selected=editable&&value===opts.selected&&area===opts.selectedArea;
      const label=el('button','tech-front-label'+(selected?' selected':''),value);label.type='button';label.draggable=true;
      label.title='Glisser vers '+(isPC?'un ordinateur':'une table')+(editable?'':' · cliquer pour le menu');
      label.onclick=()=>editable?opts.pickLabel(area,value):onChange?.(value,label);
      label.ondragstart=e=>editable?opts.startDrag(e,value,area):opts.startLiveDrag(e,value,area);
      label.ondragend=editable?opts.endDrag:opts.endLiveDrag;
      zone.append(label);
    }
    const canDrop=()=>editable?opts.canEditDrop(area):opts.canDrop(area);
    zone.ondragover=e=>{if(canDrop()){e.preventDefault();e.dataTransfer.dropEffect='move';zone.classList.add('drop-hover');}};
    zone.ondragleave=()=>zone.classList.remove('drop-hover');
    zone.ondrop=e=>{e.preventDefault();zone.classList.remove('drop-hover');if(canDrop()){if(editable)opts.dropZone(area);else opts.dropZoneLive(area);}};
    floor.append(zone);
  }
  if(opts.live)addZone('tables');
  if(half(target)&&(opts.live||editable))addZone('pcs');
  floor.append(geometry?px(el('div','tech-teacher','Bureau professeur'),...geometry.teacher):position(el('div','tech-teacher','Bureau professeur'),23,92,55,5));
  return floor;
}
export function setupSeating({request,canUse}){
  let target=seatTargets[0],draft=null,rev=0,generation=0,dirty=false,saving=false,editTransfer=null;
  let selected='',dragging='',selectedArea='tables',draggingArea='tables',groupsManaged=false;
  const selector=$('seatTarget');
  for(const key of seatTargets)selector.add(new Option(key.includes('Gr')?key:key+' · Classe entière',key));
  function status(msg){$('seatStatus').textContent=msg;}
  function listApplied(){
    if(!draft)return false;
    if($('seatNames').value!==draft.names.join('\n')){status('Appliquez d’abord la liste modifiée.');return false;}
    return true;
  }
  function place(name,area,id){
    if(!listApplied()||!name)return;
    const next=moveLiveSeat(draft,target,area,id,name);
    if(next===draft)return;
    draft=next;selected=dragging='';dirty=true;renderEdit();status('Modifications non enregistrées.');
  }
  function unplace(area,name){
    if(!listApplied()||!name)return;
    const next=releaseLiveSeat(draft,area,name);
    if(next===draft)return;
    draft=next;selected=dragging='';dirty=true;renderEdit();status('Modifications non enregistrées.');
  }
  function startDrag(e,name,area='tables'){
    if(!listApplied()){e.preventDefault();return;}
    dragging=name;selected=name;draggingArea=selectedArea=area;e.dataTransfer.setData('text/plain','techno-place');e.dataTransfer.effectAllowed='move';
  }
  function endDrag(){dragging='';}
  function canEditDrop(area){return !!dragging&&draggingArea===area;}
  function pickLabel(area,name){
    if(!listApplied())return;
    selected=selectedArea===area&&selected===name?'':name;selectedArea=area;renderEdit();
  }
  function pickSeat(area,id,value){
    if(!listApplied())return;
    if(selected&&selectedArea===area&&selected!==value){place(selected,area,id);return;}
    pickLabel(area,value);
  }
  function renderPool(){
    const active=!!draft;
    $('seatDragTools').hidden=!active;$('seatPool').replaceChildren();
    $('seatRandom').disabled=!active||!draft.names.length;
    $('seatRandomPC').hidden=!half(target);
    $('seatRandomPC').disabled=!active||!half(target)||!draft.names.length;
    $('seatUnassign').disabled=!active||!Object.values(draft[selectedArea]).includes(selected);
    if(!active)return;
    const remaining=unplacedIn(draft,'tables');
    $('seatDragHint').textContent=selected?selected+' → choisissez '+(selectedArea==='pcs'?'un PC.':'une table.'):remaining.length?remaining.length+' élève(s) à placer aux tables':'';
    for(const name of remaining){
      const b=el('button','seat-pool-label'+(selectedArea==='tables'&&selected===name?' selected':''),name);b.type='button';b.draggable=true;
      b.ondragstart=e=>startDrag(e,name);b.ondragend=endDrag;b.onclick=()=>pickLabel('tables',name);
      $('seatPool').append(b);
    }
    if(!remaining.length)$('seatPool').append(el('span','muted','Tous les élèves sont placés aux tables.'));
  }
  $('seatPool').ondragover=e=>{if(canEditDrop('tables')){e.preventDefault();e.dataTransfer.dropEffect='move';}};
  $('seatPool').ondrop=e=>{e.preventDefault();if(canEditDrop('tables'))unplace('tables',dragging);};
  $('seatUnassign').onclick=()=>unplace(selectedArea,selected);
  $('seatRandom').onclick=()=>{
    if(!listApplied()||!draft.names.length)return;
    if(Object.keys(draft.tables).length&&!confirm('Remplacer les affectations actuelles par une répartition aléatoire ?'))return;
    draft=randomTables(draft,target);selected=dragging='';dirty=true;renderEdit();
    status('Répartition aléatoire aux tables effectuée. Ajustez les places puis enregistrez sur Moodle.');
  };
  $('seatRandomPC').onclick=()=>{
    if(!listApplied()||!half(target)||!draft.names.length)return;
    if(Object.keys(draft.pcs).length&&!confirm('Remplacer les affectations actuelles aux ordinateurs ?'))return;
    draft=randomPCs(draft,target);selected=dragging='';dirty=true;renderEdit();
    status('Répartition aléatoire aux ordinateurs effectuée. Ajustez les places puis enregistrez sur Moodle.');
  };
  function renderEdit(){
    $('seatNames').value=draft?.names.join('\n')||'';
    $('seatRoom').replaceChildren();
    $('seatSave').disabled=!draft||saving;
    $('seatApplyNames').disabled=!draft||!!editTransfer||groupsManaged;
    $('seatNames').disabled=!draft||groupsManaged;
    $('seatImport').disabled=!draft||groupsManaged;
    $('seatImportOVH').disabled=!draft||!!editTransfer||groupsManaged;
    renderPool();
    if(!draft)return;
    $('seatRoom').append(room(target,draft,true,null,new Map(),new Set(),{
      selected,selectedArea,pickLabel,pickSeat,startDrag,endDrag,canEditDrop,
      dropSeat:(area,id)=>{if(canEditDrop(area))place(dragging,area,id);},
      dropZone:area=>{if(canEditDrop(area))unplace(area,dragging);}
    }));
    $('seatCount').textContent=draft.names.length+' élève(s) · '+Object.keys(draft.tables).length+'/'+tableIds(target).length+' places aux tables'+(half(target)?' · '+Object.keys(draft.pcs).length+'/14 postes PC':'');
  }
  async function loadEdit(key){
    const id=++generation;editTransfer?.cancel();editTransfer=null;saving=false;selected=dragging='';target=key;selector.value=key;draft=null;dirty=false;groupsManaged=false;renderEdit();$('seatCount').textContent='';
    if(!canUse()){status('Connectez-vous avec la synchronisation Moodle activée pour gérer les affectations.');return;}
    status('Chargement depuis Moodle…');
    try{const data=await request({op:'seatload',target:key});
      if(id!==generation)return;
      if(!Number.isInteger(data.seatrev)||!data.seating)throw Error('Installez la mise à jour du plugin Moodle Gestion de classe.');
      draft=data.seating;rev=data.seatrev;groupsManaged=data.groupsmanaged===true;renderEdit();status(groupsManaged?'Plan chargé · Liste gérée dans Paramètres → Répartition des groupes.':'Plan chargé depuis Moodle.');
    }catch(e){if(id===generation)status(e.status===422?'Mettez à jour le plugin Moodle Gestion de classe (version 0.2.0-alpha).':e.message);}
  }
  function applyNames(text=$('seatNames').value){
    if(!draft||groupsManaged)return false;
    try{
      const names=namesFrom(text);
      const keep=area=>Object.fromEntries(Object.entries(draft[area]).filter(([,n])=>names.includes(n)));
      const tables=keep('tables'),pcs=keep('pcs');
      if(Object.keys(tables).length+Object.keys(pcs).length<Object.keys(draft.tables).length+Object.keys(draft.pcs).length&&!confirm('Retirer les affectations des élèves supprimés de la liste ?'))return false;
      draft={names,tables,pcs};selected=dragging='';dirty=true;renderEdit();status('Liste mise à jour. Enregistrez sur Moodle.');return true;
    }catch(e){status(e.message);if(namesDialog.open)$('seatNamesError').textContent=e.message;return false;}
  }
  const unsaved=()=>dirty||!!draft&&$('seatNames').value!==draft.names.join('\n');
  selector.onchange=()=>{if(unsaved()&&!confirm('Abandonner les modifications non enregistrées ?')){selector.value=target;return;}loadEdit(selector.value);};
  const namesDialog=$('seatNamesDialog');
  $('seatApplyNames').onclick=()=>{
    if(!draft||editTransfer||groupsManaged)return;
    $('seatNames').value=draft.names.join('\n');$('seatNamesError').textContent='';
    namesDialog.showModal();
  };
  $('seatNamesConfirm').onclick=()=>{if(applyNames())namesDialog.close();};
  namesDialog.addEventListener('close',()=>{if(!namesDialog.open){$('seatNames').value=draft?.names.join('\n')||'';$('seatNamesError').textContent='';}});
  $('seatImportOVH').onclick=async()=>{
    if(!draft||editTransfer||groupsManaged)return;
    const id=generation;
    try{
      const transfer=openRoster(target,'names');editTransfer=transfer;$('seatImportOVH').disabled=true;$('seatApplyNames').disabled=true;
      status('Autorisez le transfert de la liste dans la fenêtre OVH.');
      const data=await transfer.promise;
      if(id!==generation||!draft)return;
      const names=namesFrom(data.students.map(s=>s.name).join('\n'));
      if(applyNames(names.join('\n')))status(names.length+' élèves importés depuis OVH. Affectez les places et enregistrez sur Moodle.');
    }catch(e){if(id===generation)status(e.message);}
    finally{if(id===generation){editTransfer=null;$('seatImportOVH').disabled=!draft||groupsManaged;$('seatApplyNames').disabled=!draft||groupsManaged;}}
  };
  $('seatImport').onclick=()=>$('seatFile').click();
  $('seatFile').onchange=async()=>{
    const file=$('seatFile').files[0],id=generation;$('seatFile').value='';
    if(!file||!draft||groupsManaged)return;
    try{if(file.size>20*1024*1024)throw Error('Fichier trop volumineux.');
      const obj=JSON.parse(await file.text());
      if(id!==generation)return;
      if(!Array.isArray(obj.students))throw Error('JSON de l’atelier attendu.');
      applyNames(obj.students.map(s=>s.name).join('\n'));
    }catch(e){if(id===generation)status(e.message);}
  };
  $('seatSave').onclick=async()=>{
    if(!draft||saving)return;
    if($('seatNames').value!==draft.names.join('\n')&&!applyNames())return;
    const id=generation,submitted=structuredClone(draft);
    saving=true;$('seatSave').disabled=true;status('Enregistrement sur Moodle…');
    try{const result=await request({op:'seatsave',target,seatrev:rev,seating:submitted});
      if(id!==generation)return;
      if(result.seatrev!==rev+1)throw Error('Enregistrement non confirmé.');
      rev=result.seatrev;dirty=JSON.stringify(draft)!==JSON.stringify(submitted);
      status(dirty?'Version enregistrée ; autres modifications à sauvegarder.':'Affectations enregistrées sur Moodle.');
    }catch(e){if(id===generation)status(e.status===409?'Ce plan a changé sur un autre appareil. Vos modifications restent affichées ; rechargez le plan avant de réessayer.':e.message);}
    finally{if(id===generation){saving=false;$('seatSave').disabled=false;}}
  };
  $('seatReload').onclick=()=>{if(!unsaved()||confirm('Abandonner les modifications non enregistrées ?'))loadEdit(target);};
  let viewGeneration=0,viewKey='',viewPlan=emptyPlan(),viewTransfer=null,baseStatus='',portraitsLoaded=false,original=false;
  let viewRev=0,viewLoaded=false,viewDirty=false,viewSaving=false,liveDrag=null,viewManaged=false;
  const portraits=new Map(),visible=new Set(),metrics=new Map();
  const actionMenu=$('studentActionMenu');
  function closeStudentMenu(){actionMenu.hidden=true;actionMenu.replaceChildren();}
  function openStudentMenu(name,anchor){
    closeStudentMenu();
    const heading=el('strong','student-action-title',name);actionMenu.append(heading);
    for(const item of readMenu().filter(x=>x.enabled)){
      const b=el('button','student-action-item',item.label);b.type='button';
      b.onclick=()=>{
        if(item.id==='portrait'){closeStudentMenu();showIndividualPortrait(name);}
        else{const msg=el('p','muted',item.label+' : rubrique à définir dans les prochaines évolutions.');actionMenu.querySelector('p')?.remove();actionMenu.append(msg);}
      };actionMenu.append(b);
    }
    actionMenu.hidden=false;const r=anchor.getBoundingClientRect();const mw=actionMenu.offsetWidth,mh=actionMenu.offsetHeight;
    actionMenu.style.left=Math.max(6,Math.min(r.left,innerWidth-mw-8))+'px';
    actionMenu.style.top=Math.max(6,Math.min(r.bottom+4,innerHeight-mh-8))+'px';
    actionMenu.querySelector('button')?.focus();
  }
  document.addEventListener('pointerdown',e=>{if(!actionMenu.hidden&&!actionMenu.contains(e.target)&&!e.target.closest('.tech-student,.tech-front-label'))closeStudentMenu();});
  $('seatDialog').addEventListener('keydown',e=>{if(e.key==='Escape'&&!actionMenu.hidden){e.preventDefault();e.stopPropagation();closeStudentMenu();}});
  const portraitDialog=$('studentPortraitDialog');
  portraitDialog.addEventListener('close',()=>{$('studentPortraitContent').replaceChildren();$('studentPortraitTitle').textContent='';});
  function clearPortraits(){
    if(portraitDialog.open)portraitDialog.close();
    $('studentPortraitContent').replaceChildren();
    viewTransfer?.cancel();viewTransfer=null;
    for(const url of portraits.values())URL.revokeObjectURL(url);
    portraits.clear();visible.clear();metrics.clear();portraitsLoaded=false;original=false;closeStudentMenu();
  }
  function assignedNames(){return new Set([...Object.values(viewPlan.tables),...Object.values(viewPlan.pcs)]);}
  function countView(){
    return Object.keys(viewPlan.tables).length+' aux tables'+(half(viewKey)?' · '+Object.keys(viewPlan.pcs).length+' aux ordinateurs':'')+' · '+viewPlan.names.filter(n=>!Object.values(viewPlan.tables).includes(n)).length+' sans place aux tables'+(half(viewKey)?' · '+unplacedIn(viewPlan,'pcs').length+' sans PC':'');
  }
  function updateViewStatus(message){
    baseStatus=countView()+' · Glissez les étiquettes ou cliquez pour ouvrir le menu.';
    $('seatViewStatus').textContent=message||baseStatus+(viewDirty?' · Modifications non enregistrées.':'');
  }
  function startLiveDrag(e,name,area){
    if(!viewLoaded||viewSaving||!viewPlan.names.includes(name)){e.preventDefault();return;}
    closeStudentMenu();liveDrag={name,area};e.dataTransfer.setData('text/plain','techno-place');e.dataTransfer.effectAllowed='move';
  }
  function endLiveDrag(){liveDrag=null;}
  function canDrop(area){return !!liveDrag&&viewLoaded&&!viewSaving&&liveDrag.area===area;}
  function changedView(next){
    if(next===viewPlan)return;
    viewPlan=next;viewDirty=true;renderView();updateViewStatus();
  }
  function dropLive(area,id){
    if(!canDrop(area))return;
    const name=liveDrag.name;liveDrag=null;changedView(moveLiveSeat(viewPlan,viewKey,area,id,name));
  }
  function dropZoneLive(area){
    if(!canDrop(area))return;
    const name=liveDrag.name;liveDrag=null;changedView(releaseLiveSeat(viewPlan,area,name));
  }
  function randomView(area){
    if(!viewLoaded||viewSaving||!viewPlan.names.length||(area==='pcs'&&!half(viewKey)))return;
    if(Object.keys(viewPlan[area]).length&&!confirm('Remplacer les affectations actuelles '+(area==='pcs'?'aux ordinateurs':'aux tables')+' par une répartition aléatoire ?'))return;
    liveDrag=null;
    changedView(area==='pcs'?randomPCs(viewPlan,viewKey):randomTables(viewPlan,viewKey));
  }
  $('seatViewRandomTables').onclick=()=>randomView('tables');
  $('seatViewRandomPC').onclick=()=>randomView('pcs');
  $('seatViewSave').onclick=async()=>{
    if(!viewLoaded||!viewDirty||viewSaving)return;
    const id=viewGeneration,submitted=structuredClone(viewPlan);
    viewSaving=true;liveDrag=null;renderView();updateViewStatus('Enregistrement des places sur Moodle…');
    try{
      const data=await request({op:'seatsave',target:viewKey,seatrev:viewRev,seating:submitted});
      if(id!==viewGeneration)return;
      if(data.seatrev!==viewRev+1)throw Error('Enregistrement non confirmé.');
      viewRev=data.seatrev;viewDirty=false;updateViewStatus('Places enregistrées sur Moodle.');
    }catch(e){if(id===viewGeneration)updateViewStatus(e.status===409?'Ce plan a changé sur un autre appareil. Vos changements ne sont pas enregistrés. Fermez puis rechargez le plan.':e.message);}
    finally{if(id===viewGeneration){viewSaving=false;renderView();}}
  };
  function requestCloseView(){
    if(viewSaving){updateViewStatus('Attendez la fin de l’enregistrement sur Moodle.');return;}
    if(viewDirty&&!confirm('Fermer sans enregistrer les changements de place ?'))return;
    $('seatDialog').close();
  }
  $('seatViewClose').onclick=requestCloseView;
  $('seatDialog').addEventListener('cancel',e=>{e.preventDefault();requestCloseView();});
  function renderView(){
    closeStudentMenu();
    $('seatViewRoom').classList.toggle('original-view',original);
    $('seatViewRoom').replaceChildren(room(viewKey,viewPlan,false,openStudentMenu,portraits,visible,{original,metrics,availableWidth:Math.max(0,$('seatViewRoom').clientWidth-10),live:viewLoaded,startLiveDrag,endLiveDrag,canDrop,dropLive,dropZoneLive}));
    $('seatPortraitAll').disabled=!assignedNames().size||!!viewTransfer;
    $('seatPortraitHide').disabled=!visible.size;
    $('seatPortraitCompact').disabled=!original;
    $('seatViewRandomTables').disabled=!viewLoaded||viewSaving||!viewPlan.names.length;
    $('seatViewRandomPC').hidden=!half(viewKey);
    $('seatViewRandomPC').disabled=!viewLoaded||viewSaving||!viewPlan.names.length||!half(viewKey);
    $('seatViewSave').disabled=!viewLoaded||!viewDirty||viewSaving;
    $('seatViewClose').disabled=viewSaving;
  }
  async function getPortraits(){
    if(portraitsLoaded)return true;
    if(viewTransfer)return false;
    const id=viewGeneration;
    try{
      const transfer=openRoster(viewManaged?viewKey.slice(0,3):viewKey,'portraits');viewTransfer=transfer;
      $('seatViewStatus').textContent='Autorisez la consultation dans la fenêtre OVH.';
      $('seatPortraitAll').disabled=true;
      const data=await transfer.promise;
      if(id!==viewGeneration||!$('seatDialog').open)return false;
      if(viewManaged&&data.source!==viewKey.slice(0,3))throw Error('Choisissez le trombinoscope de la classe entière.');
      const assigned=new Set(viewPlan.names);
      for(const s of data.students){
        const name=s.name.trim().normalize('NFC');
        if(!assigned.has(name)||portraits.has(name))continue;
        try{portraits.set(name,jpegUrl(s.portrait));}catch{/* Un portrait invalide est ignoré. */}
      }
      await Promise.all([...portraits].map(async([name,url])=>{
        const img=new Image();img.src=url;
        try{await img.decode();if(id===viewGeneration)metrics.set(name,{w:img.naturalWidth,h:img.naturalHeight});}catch{}
      }));
      if(id!==viewGeneration||!$('seatDialog').open)return false;
      portraitsLoaded=true;
      $('seatViewStatus').textContent=baseStatus+' · '+portraits.size+' portrait(s) disponible(s).'+(viewDirty?' · Modifications non enregistrées.':'');
      return true;
    }catch(e){if(id===viewGeneration)$('seatViewStatus').textContent=e.message;return false;}
    finally{if(id===viewGeneration){viewTransfer=null;renderView();}}
  }
  async function showIndividualPortrait(name){
    const id=viewGeneration;
    if(!await getPortraits()||id!==viewGeneration||!$('seatDialog').open)return;
    if(!portraits.has(name)){$('seatViewStatus').textContent='Portrait indisponible : vérifiez le libellé et le groupe sur OVH.';return;}
    $('studentPortraitTitle').textContent=name;
    const image=el('img','individual-portrait');image.src=portraits.get(name);image.alt='Portrait illustré de '+name;image.draggable=false;
    $('studentPortraitContent').replaceChildren(image);
    if(!portraitDialog.open)portraitDialog.showModal();
  }
  $('seatPortraitAll').onclick=async()=>{
    const id=viewGeneration;
    if(!await getPortraits()||id!==viewGeneration)return;
    for(const name of assignedNames())if(portraits.has(name))visible.add(name);
    original=visible.size>0;renderView();
  };
  $('seatPortraitCompact').onclick=()=>{original=false;renderView();};
  $('seatPortraitHide').onclick=()=>{visible.clear();original=false;renderView();};
  async function view(key){
    const id=++viewGeneration;clearPortraits();viewKey=key;viewPlan=emptyPlan();viewRev=0;viewLoaded=false;viewDirty=false;viewSaving=false;liveDrag=null;viewManaged=false;
    $('seatViewTitle').textContent='Techno1 — '+key+(half(key)?'':' · Classe entière');
    baseStatus=canUse()?'Chargement depuis Moodle…':'Plan vierge · synchronisation Moodle nécessaire.';
    $('seatViewStatus').textContent=baseStatus;renderView();
    $('seatDialog').showModal();
    if(!canUse())return;
    try{const data=await request({op:'seatload',target:key});
      if(id!==viewGeneration||!$('seatDialog').open)return;
      if(!data.seating||!Number.isInteger(data.seatrev))throw Error('Mise à jour du plugin Moodle nécessaire.');
      viewPlan=data.seating;viewRev=data.seatrev;viewManaged=data.groupsmanaged===true;viewLoaded=true;renderView();
      updateViewStatus(viewPlan.names.length?'':'Aucun élève affecté. Paramètres → Plans de classe.');
    }catch(e){if(id===viewGeneration&&$('seatDialog').open)$('seatViewStatus').textContent=e.message;}
  }
  $('seatDialog').addEventListener('close',()=>{viewGeneration++;clearPortraits();viewPlan=emptyPlan();viewLoaded=viewDirty=viewSaving=false;liveDrag=null;$('seatViewRoom').replaceChildren();$('seatViewStatus').textContent='';});
  return {show:()=>loadEdit(target),view,canLeave:()=>{
      if(unsaved()&&!confirm('Abandonner les modifications non enregistrées ?'))return false;
      generation++;editTransfer?.cancel();editTransfer=null;return true;
    },
    close(){if(namesDialog.open)namesDialog.close();generation++;viewGeneration++;editTransfer?.cancel();editTransfer=null;clearPortraits();viewPlan=emptyPlan();viewLoaded=viewDirty=viewSaving=false;liveDrag=null;saving=false;draft=null;dirty=false;renderEdit();$('seatCount').textContent='';status('');$('seatDialog').close();$('seatViewRoom').replaceChildren();}};
}


