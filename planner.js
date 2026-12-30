import {setupMenuSettings} from './student-menu.js?v=2';
import {PageHistory} from './page-history.js?v=1';
import {setupSeating} from './seating.js?v=11';
import {setupGrouping} from './grouping.js?v=4';
import {classes,groups,defaultRules,labelOf,day,start,monday,weekOf,ymd,date,today,holidays,
  cycle,dateError,lessonError} from './school.js?v=1';
import {setupDocuments,localFiles,upload} from './documents.js?v=2';
import {Sync,localKey as key,validPlan} from './sync.js?v=1';
import {cloudEnabled,exchange} from './moodle-login.js?v=7';

const $=id=>document.getElementById(id);
const short=d=>date(Date.parse(d),{day:'numeric',month:'short'});
const full=d=>date(Date.parse(d),{dateStyle:'short'});
const first=ymd(start), last=ymd(monday(45)-day);
let cloud=null;
const fields={s1:'Début du 1ᵉʳ semestre',e1:'Fin du 1ᵉʳ semestre',n1:'Arrêt des notes · S1',
  s2:'Début du 2ᵉ semestre',e2:'Fin du 2ᵉ semestre',n2:'Arrêt des notes · S2'};

function node(tag,text='',css=''){
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=css;
  return el;
}
function button(text,action,css=''){
  const b=node('button',text,css);
  b.type='button';
  b.onclick=action;
  return b;
}
function field(name,input){
  const label=node('label',name);
  label.append(input);
  return label;
}
function input(type,value='',min=first,max=last){
  const el=node('input');
  el.type=type;
  if(type==='date'){el.min=min;el.max=max;}
  el.value=value;
  return el;
}
function select(entries,value){
  const el=node('select');
  for(const [id,title] of entries)el.add(new Option(title,id));
  el.value=String(value);
  return el;
}
const fresh=()=>({dates:{},rules:defaultRules(),lessons:[]});
let state=fresh(),snapshot,toastTimer;
export const rules=()=>state.rules;

function feedback(message){
  clearTimeout(toastTimer);
  $('feedback').textContent=message;
  $('feedback').hidden=false;
  toastTimer=setTimeout(()=>$('feedback').hidden=true,4200);
}
function save(changes,error){
  const next={...state,...changes};
  try{
    if(cloud){
      cloud.stage(next).catch(e=>{if(cloud)$(error).textContent=e.message;});
      state=next;
      $(error).textContent='';
      return true;
    }
    if(localStorage.getItem(key)!==snapshot){
      $(error).textContent='Le planning a changé dans un autre onglet. Rechargez la page pour voir la dernière version.';
      return false;
    }
    const raw=JSON.stringify(next);
    localStorage.setItem(key,raw);
    snapshot=raw;
    state=next;
    $(error).textContent='';
    return true;
  }catch(e){
    $(error).textContent=cloud?e.message:'Échec de l’enregistrement. Vérifiez le stockage local du navigateur.';
    return false;
  }
}

export function setupPlanner({weekData,goWeek,refresh}){
  const docs=setupDocuments(feedback,()=>cloud);
  const menuSettings=setupMenuSettings();
  const seating=setupSeating({request:body=>cloud.call(body),canUse:()=>!!cloud?.loaded});
  const grouping=setupGrouping({request:body=>cloud.call(body),canUse:()=>!!cloud?.loaded});
  const localHelp=$('pdfHelp').textContent;
  let timer,localPlan=null,files=[];
  function signal(kind,message){
    const labels={local:'Mode local',ready:'Synchronisé',busy:'Synchronisation…',error:'À vérifier'};
    $('workspace').inert=!!cloud && !cloud.loaded && kind==='busy';
    $('syncStatus').dataset.kind=kind;
    $('syncStatus').textContent=labels[kind];
    $('syncStatus').title=message;
    $('syncInfo').textContent=message;
    $('syncAlertText').textContent=message;
    $('syncAlert').hidden=kind!=='error' && !(kind==='ready' && !cloud?.rev && localPlan);
    $('enableCloud').hidden=!!cloud;
    $('retrySync').hidden=!cloud;
    $('recovery').hidden=true;
    if(kind==='error' && cloud?.loaded){
      try{$('recovery').hidden=!cloud.pending();}catch{}
    }
    $('migrate').hidden=!cloud?.loaded || kind==='busy';
    $('importPlan').disabled=!localPlan || !!cloud?.rev || !!cloud?.conflict || kind==='error';
    $('importFiles').disabled=!files.length;
    $('retrySync').disabled=kind==='busy';
  }
  async function inspectLocal(){
    const instance=cloud;
    if(!instance?.loaded)return;
    $('importFiles').disabled=true;
    try{
      $('localPreview').textContent=localPlan?localPlan.lessons.length+' séance(s) et paramètres.':'Aucun planning local.';
      const found=await localFiles();
      if(instance!==cloud)return;
      files=found;
      $('importFiles').disabled=!files.length;
      $('localPreview').textContent=(localPlan?localPlan.lessons.length+' séance(s) et paramètres. ':'Aucun planning local. ')+
        (files.length?'PDF locaux · '+files.map(f=>f.name).join(', '):'Aucun PDF local.');
    }catch{
      if(instance===cloud)$('localPreview').textContent+=' Impossible de lire les PDF locaux.';
    }
  }
  function details(){
    menu(false);
    $('syncResult').textContent='';
    if(!$('syncDialog').open)$('syncDialog').showModal();
    inspectLocal();
  }
  $('syncStatus').onclick=$('syncMenu').onclick=$('syncDetails').onclick=details;
  $('retrySync').onclick=async()=>{
    if(!cloud || cloud.busy)return;
    if(['calendar','classes'].includes(page) && !confirm('Recharger les données ? Les champs non enregistrés de cette page seront réinitialisés.'))return;
    $('syncResult').textContent='';
    await cloud.load();
    await inspectLocal();
  };
  $('importPlan').onclick=async()=>{
    if(!cloud || cloud.rev || !localPlan || cloud.pending())return;
    if(localStorage.getItem(key)!==snapshot){
      $('syncResult').textContent='Le planning local a changé. Rechargez la page avant de l’importer.';
      return;
    }
    if(!confirm('Copier les paramètres et '+localPlan.lessons.length+' séance(s) de ce navigateur vers votre compte Moodle ?'))return;
    try{
      const done=cloud.stage(localPlan);
      applyCloud(localPlan);
      await done;
    }catch(e){$('syncResult').textContent=e.message;}
  };
  $('importFiles').onclick=async()=>{
    const instance=cloud;
    if(!instance || !files.length || !confirm('Copier ces '+files.length+' PDF sur votre compte Moodle ?'))return;
    $('importFiles').disabled=true;
    let count=0;
    try{
      for(const doc of files){
        $('syncResult').textContent='Import du PDF '+(count+1)+' sur '+files.length+'…';
        await upload(instance,doc);
        count++;
      }
      $('syncResult').textContent=count+' PDF disponibles sur Moodle.';
    }catch(e){
      if(instance===cloud)$('syncResult').textContent=count+' PDF confirmés. '+e.message+' Vous pouvez relancer l’import.';
    }finally{
      if(instance===cloud){
        $('importFiles').disabled=false;
        if(page==='calendar')docs.list();
      }
    }
  };
  $('exportDraft').onclick=()=>{
    const draft=cloud?.pending();
    if(!draft)return;
    const link=node('a');
    link.download='Planning-en-attente-2026-2027.json';
    link.href=URL.createObjectURL(new Blob([JSON.stringify(draft.state,null,2)],{type:'application/json'}));
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  };
  for(const id of ['keepDraft','discardDraft']){
    $(id).onclick=async()=>{
      try{
        const draft=cloud?.pending();
        const keep=id==='keepDraft';
        if(!draft || cloud.busy)return;
        if(!confirm(keep?'Remplacer tout le planning Moodle par cette copie en attente ? Les PDF resteront inchangés.':
             'Supprimer les modifications en attente et recharger le planning Moodle ?'))return;
        await cloud.resolve(keep,draft.id);
      }catch(e){$('syncResult').textContent=e.message;}
    };
  }
  function applyCloud(next){
    state=next||fresh();
    if(page==='schedule')refresh();
    else if(!['seating','grouping'].includes(page))show(page);
  }
  function retry(){
    if(!cloud || cloud.busy || cloud.conflict || $('app').hidden || !navigator.onLine)return;
    if(!cloud.loaded){if(page==='schedule')cloud.load();return;}
    cloud.flush().catch(e=>signal('error',e.message));
  }
  window.addEventListener('online',retry);

  let page='schedule', editing=null, gantt=true, pending=null;
  const pageHistory=new PageHistory('schedule');
  function subMenu(name,open){
    $(name+'MenuToggle').setAttribute('aria-expanded',String(open));
    $(name+'Submenu').hidden=!open;
  }
  function menu(open){
    $('settings').setAttribute('aria-expanded',open);
    $('submenu').hidden=!open;
    if(!open){subMenu('seat',false);subMenu('calendar',false);}
  }
  $('settings').onclick=()=>menu($('submenu').hidden);
  for(const name of ['seat','calendar'])$(name+'MenuToggle').onclick=()=>{
    const open=$(name+'Submenu').hidden;
    subMenu(name==='seat'?'calendar':'seat',false);
    subMenu(name,open);
  };
  document.addEventListener('click',e=>{if(!e.target.closest('.dropdown'))menu(false);});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !$('submenu').hidden){
      const open=['seat','calendar'].find(name=>!$(name+'Submenu').hidden);
      if(open){subMenu(open,false);$(open+'MenuToggle').focus();}
      else{menu(false);$('settings').focus();}
    }
  });
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  function show(id,w,back=false){
    if(page==='grouping' && id===page){menu(false);return;}
    if(page==='seating' && id!==page && !seating.canLeave())return;
    if(page==='grouping' && id!==page && !grouping.canLeave())return;
    menu(false);
    if(page!==id){
      if(back)pageHistory.commitBack();
      else pageHistory.visit(page,id);
    }
    page=id;
    if(id!=='calendar')pending=null;
    for(const pane of document.querySelectorAll('.pane'))pane.hidden=pane.id!==id;
    for(const b of document.querySelectorAll('nav button'))b.removeAttribute('aria-current');
    $(id==='schedule'?'home':id==='plan'?'planner':'settings').setAttribute('aria-current','page');
    if(id==='schedule'){if(back&&w===undefined)refresh();else goWeek(w);}
    if(id==='plan')renderPlan();
    if(id==='classes')classFields(state.rules);
    if(id==='seating')seating.show();
    if(id==='grouping')grouping.show();
    if(id==='studentmenu')menuSettings.show();
    if(id==='calendar'){
      for(const k of Object.keys(fields))$(k).value=state.dates[k]||'';
      $('dateError').textContent='';
      docs.list();
    }
    window.scrollTo(0,0);
  }
  $('planner').onclick=()=>show('plan');
  $('home').onclick=()=>show('schedule');
  document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>show(b.dataset.page));
  document.querySelectorAll('.pane .page-back').forEach(b=>b.onclick=()=>show(pageHistory.previous(),undefined,true));
  for(const n of [1,2]){
    const row=node('fieldset','','semester');
    row.append(node('legend',n===1?'1ᵉʳ semestre':'2ᵉ semestre'));
    for(const [k,text] of [['s','Début'],['e','Fin'],['n','Arrêt des notes']]){
      const el=input('date');
      el.id=k+n;
      row.append(field(text,el));
    }
    $('semesters').append(row);
  }
  $('datesForm').onsubmit=e=>{
    e.preventDefault();
    const dates=Object.fromEntries(Object.keys(fields).map(k=>[k,$(k).value]));
    const error=dateError(dates);
    if(error){$('dateError').textContent=error;return;}
    const outside=state.lessons.filter(l=>lessonError(l,dates,[]));
    if(outside.length && !confirm(outside.length+' séance(s) seront hors semestre. Elles resteront disponibles dans le planificateur. Continuer ?'))return;
    if(!save({dates},'dateError'))return;
    feedback(cloud?'Dates mises à jour.':'Dates enregistrées sur cet appareil.');
    if(pending && ready()){
      const slot=pending;
      pending=null;
      show('plan');
      edit(null,slot);
    }
  };

  function classFields(rules){
    $('classError').textContent='';
    $('rules').replaceChildren();
    const weekdays=['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
    rules.forEach((rule,i)=>{
      const row=node('div','','rule');
      const d=select(weekdays.map((n,j)=>[j,n]),rule.d);
      const time=input('time',rule.time);
      time.required=true;
      const when=select([['*','Chaque semaine'],['SP','SP uniquement'],['SI','SI uniquement']],rule.when);
      const alias=input('text',rule.alias);
      alias.placeholder='Automatique';
      alias.maxLength=100;
      row.append(node('strong',groups[i]+(i%3?'':' · Entière')),field('Jour',d),field('Heure',time),
        field('Fréquence',when),field('Libellé PRONOTE',alias));
      row.read=()=>({d:+d.value,time:time.value,when:when.value,alias:alias.value.trim()});
      $('rules').append(row);
    });
  }
  $('restore').onclick=()=>classFields(defaultRules());
  $('classForm').onsubmit=e=>{
    e.preventDefault();
    const rules=Array.from($('rules').children,row=>row.read());
    for(const [i,r] of rules.entries()){
      for(const other of rules.slice(0,i)){
        if(r.alias && r.alias.toUpperCase()===other.alias.toUpperCase()){
          $('classError').textContent='Utilisez un libellé PRONOTE différent pour chaque groupe.';return;
        }
        if(r.d===other.d && r.time===other.time && (r.when===other.when || [r.when,other.when].includes('*'))){
          $('classError').textContent='Deux formations ont le même créneau. Vérifiez les jours et les fréquences.';return;
        }
      }
    }
    if(save({rules},'classError'))feedback('Horaires mis à jour. Les séances déjà placées conservent leurs dates.');
  };

  const ready=()=>state.dates.s2 && state.dates.e2;
  const slotKey=l=>l.start+'T'+l.time;
  const compare=(a,b)=>slotKey(a).localeCompare(slotKey(b)) || a.target.localeCompare(b.target);
  const toWeek=l=>show('schedule',weekOf(Date.parse(l.start)));
  const inRange=l=>ready() && l.start>=state.dates.s2 && l.limit<=state.dates.e2;
  function status(l){
    if(!inRange(l))return 'Hors semestre';
    const week=weekData(weekOf(Date.parse(l.start)));
    if(!week.rows.some(e=>e.target===l.target && e.time===l.time && ymd(e.day)===l.start))return 'Créneau à vérifier';
    if(state.dates.n2 && l.end>state.dates.n2)return 'Après l’arrêt des notes';
    return '';
  }
  function optionsFor(target){
    const choices=[];
    for(let w=weekOf(Date.parse(state.dates.s2));w<=weekOf(Date.parse(state.dates.e2));w++){
      const {rows,actual}=weekData(w);
      for(const r of rows){
        const d=ymd(r.day);
        if(r.target!==target || d<state.dates.s2 || d>state.dates.e2)continue;
        const key=d+'T'+r.time;
        const taken=state.lessons.some(l=>l.id!==editing?.id && l.target===target && slotKey(l)===key);
        if(!taken)choices.push([key,date(r.day,{weekday:'short',day:'numeric',month:'short'})+' · '+r.time+' · '+(actual?'Import':'Type '+cycle(w))]);
      }
    }
    return choices.sort((a,b)=>a[0].localeCompare(b[0]));
  }
  function assignment(target,initial){
    const {s2,e2}=state.dates;
    const row=node('fieldset','','assignment');
    const slots=optionsFor(target);
    const suggested=slots.find(([key])=>key.slice(0,10)>=ymd(today())) || slots[0];
    const chosen=initial?slotKey(initial):suggested?.[0]||'';
    const choice=select([...slots,['','Autre créneau…']],slots.some(([k])=>k===chosen)?chosen:'');
    const begin=input('date',chosen.slice(0,10),s2,e2);
    const time=input('time',chosen.slice(11));
    const end=input('date',initial?.end||begin.value,s2,e2);
    const limit=input('date',initial?.limit||end.value,s2,e2);
    for(const el of [begin,time,end,limit])el.required=true;
    const manual=node('div','','pair');
    manual.append(field('Date de début',begin),field('Heure',time));
    manual.hidden=!!choice.value;
    let prev=begin.value,prevEnd=end.value;
    function shiftLimit(){
      if(limit.value===prevEnd || limit.value<end.value)limit.value=end.value;
      prevEnd=end.value;
    }
    function shift(){
      if(end.value===prev || end.value<begin.value)end.value=begin.value;
      prev=begin.value;
      shiftLimit();
    }
    begin.onchange=shift;
    end.onchange=shiftLimit;
    choice.onchange=()=>{
      manual.hidden=!!choice.value;
      if(choice.value){
        [begin.value,time.value]=choice.value.split('T');
        shift();
      }
    };
    const pair=node('div','','pair');
    pair.append(field('Fin planifiée',end),field('Date au plus tard',limit));
    row.append(node('legend',target),field('Créneau de début',choice),manual,pair);
    row.read=()=>({target,start:begin.value,time:time.value,end:end.value,limit:limit.value});
    return row;
  }

  for(const c of classes){
    $('filterClass').add(new Option(c,c));
    const box=input('checkbox',c);
    $('classChecks').append(field(c,box));
  }
  function rebuild(initial){
    const box=$('assignments');
    const old=new Map(Array.from(box.children,row=>[row.read().target,row]));
    const modes=$('mode').value==='both'?[1,2]:[+$('mode').value];
    box.replaceChildren();
    for(const c of $('classChecks').querySelectorAll('input:checked')){
      for(const g of modes){
        const t=labelOf(c.value,g);
        box.append(old.get(t)||assignment(t,initial?.target===t?initial:null));
      }
    }
    const n=box.children.length;
    $('saveLesson').textContent=n>1?'Créer les '+n+' séances':'Enregistrer';
    $('modeHint').textContent=editing?'Vous modifiez uniquement cette séance.':'Chaque groupe sélectionné aura sa propre séance. Les créneaux proposés sont libres dans votre planning.';
  }
  $('mode').onchange=$('classChecks').onchange=()=>rebuild();
  function edit(l=null,slot=null){
    if(!ready() && !l){
      pending=slot||{};
      show('calendar');
      $('dateError').textContent='Renseignez le début et la fin du 2ᵉ semestre pour planifier une séance.';
      $('s2').focus();
      return;
    }
    pending=null;
    editing=l;
    const initial=l||slot;
    const idx=groups.indexOf(initial?.target);
    $('editTitle').textContent=l?'Modifier la séance':'Nouvelle séance';
    $('removeLesson').hidden=!l;
    $('topic').value=l?.title||'';
    $('lessonError').textContent='';
    const c=idx>=0?classes[Math.floor(idx/3)]:$('filterClass').value||classes[0];
    for(const box of $('classChecks').querySelectorAll('input')){
      box.checked=box.value===c;
      box.type=l?'radio':'checkbox';
      box.name='class';
    }
    $('mode').querySelector('option[value=both]').disabled=!!l;
    $('mode').value=idx>=0?String(idx%3):$('filterGroup').value||'both';
    $('assignments').replaceChildren();
    rebuild(initial);
    $('lesson').showModal();
    $('lesson').scrollTop=0;
    $('topic').focus();
  }
  $('createLesson').onclick=()=>edit();
  function updated(lessons,msg){
    if(!save({lessons},'lessonError'))return;
    $('lesson').close();
    if(page==='plan'){
      $('filterClass').value=$('filterGroup').value='';
      renderPlan();
    }else refresh();
    feedback(cloud?'Planning mis à jour. Vérifiez le statut de synchronisation.':msg);
  }
  $('editForm').onsubmit=e=>{
    e.preventDefault();
    const title=$('topic').value.trim();
    const rows=Array.from($('assignments').children,r=>r.read());
    if(!title || !rows.length){$('lessonError').textContent='Saisissez un intitulé et choisissez au moins une classe.';return;}
    const lessons=state.lessons.filter(l=>l.id!==editing?.id);
    for(const r of rows){
      const item={...r,id:editing?.id||crypto.randomUUID(),title};
      const err=lessonError(item,state.dates,lessons);
      if(err){$('lessonError').textContent=err;return;}
      lessons.push(item);
    }
    updated(lessons.sort(compare),rows.length>1?rows.length+' séances enregistrées.':'Séance enregistrée.');
  };
  $('removeLesson').onclick=()=>{
    if(editing && confirm('Supprimer « '+editing.title+' » pour '+editing.target+' ?'))
      updated(state.lessons.filter(l=>l.id!==editing.id),'Séance supprimée.');
  };

  function summary(l){
    return l.title+' · '+l.target+'\nDébut le '+full(l.start)+' à '+l.time+
      '\nFin planifiée le '+full(l.end)+'\nAu plus tard le '+full(l.limit);
  }
  function chart(lessons){
    const wrapper=node('div','','ganttScroll');
    const chart=node('div','','chart');
    wrapper.append(chart);
    const dates=state.dates;
    const min=Math.min(...lessons.map(l=>Date.parse(l.start)),Date.parse(dates.s2||lessons[0].start));
    const max=Math.max(...lessons.map(l=>Date.parse(l.limit)),Date.parse(dates.e2||lessons.at(-1).limit));
    const from=monday(weekOf(min)),until=monday(weekOf(max)+1);
    const weeks=(until-from)/(day*7);
    chart.style.setProperty('--weeks',weeks);
    const pos=d=>(d-from)/(until-from)*100+'%';
    function segment(parent,cls,a,b,text=''){
      const el=node('div',text,cls);
      el.style.left=pos(a);
      if(b)el.style.width=(b-a)/(until-from)*100+'%';
      parent.append(el);
      return el;
    }
    const header=node('div','','axis');
    chart.append(node('strong','Séance et classe','fixed'),header);
    for(let d=from;d<until;d+=7*day){
      const w=weekOf(d);
      const tick=segment(header,'tick '+kindOfTick(w),d,d+7*day);
      tick.append(node('strong','S'+w),node('small',date(d,{day:'2-digit',month:'2-digit'})));
      tick.title='Semaine scolaire '+w+' · '+cycle(w);
    }
    function kindOfTick(w){return holidays.has(w)?'vacation':'';}
    for(const l of lessons){
      const left=node('div','','fixed');
      const name=button(l.title,()=>edit(l),'textButton');
      name.title=summary(l);
      left.append(name,button(l.target+' · '+short(l.start)+' ↗',()=>toWeek(l),'weekLink'));
      left.append(node('small','Fin '+short(l.end)+' · Limite '+short(l.limit),'bounds'));
      const warning=status(l);
      if(warning)left.append(node('small',warning,'warn'));
      const lane=node('div','','lane');
      for(let d=from;d<until;d+=7*day)if(holidays.has(weekOf(d)))segment(lane,'vacation',d,d+7*day);
      const begin=Date.parse(l.start),end=Date.parse(l.end)+day,limit=Date.parse(l.limit);
      if(limit>=end)segment(lane,'slack',end,limit+day/2);
      const bar=button('',()=>edit(l),'bar');
      bar.style.left=pos(begin);
      bar.style.width=(end-begin)/(until-from)*100+'%';
      bar.title=summary(l);
      bar.setAttribute('aria-label',bar.title);
      lane.append(bar);
      segment(lane,'diamond',limit+day/2).title='Au plus tard le '+full(l.limit);
      if(dates.n2)segment(lane,'cutoff',Date.parse(dates.n2)+day/2).title='Arrêt des notes le '+full(dates.n2);
      chart.append(left,lane);
    }
    return wrapper;
  }
  function renderPlan(){
    const dates=state.dates;
    const hint=$('datesHint');
    hint.replaceChildren(node('span',ready()?'Du '+full(dates.s2)+' au '+full(dates.e2)+(dates.n2?' · Arrêt des notes le '+full(dates.n2):''):'Pour commencer, indiquez les dates du 2ᵉ semestre.'),
      button(ready()?'Modifier les dates':'Définir les dates',()=>show('calendar'),'textButton'));
    const cls=$('filterClass').value,mode=$('filterGroup').value;
    const rows=state.lessons.filter(l=>(!cls || l.target.startsWith(cls)) && (!mode || groups.indexOf(l.target)%3===+mode));
    $('count').textContent=rows.length+' séance'+(rows.length===1?'':'s');
    const root=$('timeline');
    root.replaceChildren();
    if(!rows.length){
      const empty=node('div','','card empty');
      empty.append(node('h3',state.lessons.length?'Aucune séance pour cette sélection':'Aucune séance planifiée'),
        node('p','Les cours en classe entière et en demi-groupes apparaîtront ici et dans votre emploi du temps.'));
      empty.append(button('＋ Nouvelle séance',()=>edit(),'primary'));
      root.append(empty);
    }else if(gantt){
      const legend=node('div','','chartLegend');
      for(const [css,txt] of [['planned','Début → fin planifiée'],['margin','Marge'],['due','Au plus tard'],['holiday','Vacances'],['notes','Arrêt des notes']]){
        if(css!=='notes'||dates.n2)legend.append(node('span',txt,css));
      }
      root.append(legend,chart(rows),node('p','Semaines scolaires · Cliquez sur un titre pour modifier la séance ou sur sa classe pour ouvrir la semaine.','muted'));
    }else{
      const wrapper=node('div','','scroll'),table=node('table','','listTable');
      wrapper.append(table);
      const head=table.createTHead().insertRow();
      for(const title of ['Séance','Classe','Début','Fin planifiée','Au plus tard','Calendrier'])head.append(node('th',title));
      const body=table.createTBody();
      for(const l of rows){
        const tr=body.insertRow(),title=tr.insertCell();
        title.append(button(l.title,()=>edit(l),'textButton'));
        const warning=status(l);
        if(warning)title.append(node('small',warning,'warn'));
        for(const txt of [l.target,full(l.start)+' · '+l.time,full(l.end),full(l.limit)])tr.insertCell().textContent=txt;
        tr.insertCell().append(button('Voir ↗',()=>toWeek(l)));
      }
      root.append(wrapper);
    }
    root.append(node('p',cloud?'Planning rattaché à votre compte Moodle · 2026 – 2027':'Planning et paramètres enregistrés uniquement dans ce profil de navigateur.','muted'));
  }
  for(const id of ['filterGroup','filterClass'])$(id).onchange=renderPlan;
  for(const id of ['ganttView','listView'])$(id).onclick=()=>{
    gantt=id==='ganttView';
    $('ganttView').setAttribute('aria-pressed',gantt);
    $('listView').setAttribute('aria-pressed',!gantt);
    renderPlan();
  };

  function weekExtras(w,displayed){
    const marks=$('milestones');
    marks.replaceChildren();
    const within=d=>weekOf(Date.parse(d))===w;
    const manual=[];
    const lessons=state.lessons.filter(l=>within(l.start));
    const tags=[];
    for(const [key,text] of Object.entries(fields)){
      const d=state.dates[key];
      if(d && within(d))tags.push([d,button(short(d)+' · '+text,()=>show('calendar'),'mark')]);
    }
    for(const l of state.lessons){
      for(const [d,txt] of [[l.end,'Fin'],[l.limit,'Au plus tard']]){
        if(!within(d) || (txt==='Fin' && (d===l.start || d===l.limit)))continue;
        if(l.start===l.limit)continue;
        tags.push([d,button(short(d)+' · '+txt+' · '+l.target+' · '+l.title,()=>edit(l),'mark')]);
      }
    }
    tags.sort(([a],[b])=>a.localeCompare(b)).forEach(([,el])=>marks.append(el));
    if(page==='plan')renderPlan();
    for(const l of lessons){
      if(!displayed.some(r=>ymd(r.day)===l.start && r.time===l.time && r.target===l.target))
        manual.push({day:Date.parse(l.start),time:l.time,target:l.target,label:l.target,manual:true});
    }
    return {
      manual,
      course(td,r){
        if(!r.target)return;
        const d=ymd(r.day);
        const item=lessons.find(l=>l.start===d && l.time===r.time && l.target===r.target);
        if(!item && (!ready() || d<state.dates.s2 || d>state.dates.e2))return;
        if(r.manual)td.append(node('small','Créneau à vérifier','warn'));
        const b=button(item?item.title:'＋ Séance',()=>edit(item||null,{target:r.target,start:d,time:r.time}),item?'lessonChip':'addChip');
        b.title=item?summary(item):'Planifier pour '+r.target+' à '+r.time;
        td.append(b);
      }
    };
  }
  function open(){
    localPlan=null;
    try{
      snapshot=localStorage.getItem(key);
      localPlan=snapshot?JSON.parse(snapshot):null;
      if(snapshot && !validPlan(localPlan))throw Error();
    }catch{
      localPlan=null;
      snapshot=undefined;
      feedback('Planning local illisible. La copie locale sera conservée.');
    }
    if(cloudEnabled()){
      cloud=new Sync(exchange,{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),
        removeItem:k=>localStorage.removeItem(k)},signal,applyCloud);
      $('pdfHelp').textContent='PDF privés du compte Moodle · 5 Mo maximum par fichier, 100 Mo par année. Connexion requise pour charger ou retirer un document.';
    }else{
      state=localPlan||fresh();
      $('pdfHelp').textContent=localHelp;
      signal('local','Enregistrement sur cet ordinateur uniquement. Après installation du plugin, reconnectez-vous avec la synchronisation pour importer votre planning.');
    }
    pageHistory.clear();page='schedule';
    show('schedule',weekOf(today()));
    if(cloud){
      cloud.load();
      timer=setInterval(retry,45000);
    }
  }
  function close(){
    clearInterval(timer);
    $('workspace').inert=false;
    cloud?.close();
    cloud=null;
    localPlan=null;
    files=[];
    $('syncDialog').close();
    for(const id of ['syncResult','localPreview','syncInfo','syncAlertText'])$(id).textContent='';
    $('syncAlert').hidden=true;
    docs.close();
    seating.close();
    grouping.close();
    $('lesson').close();
    $('editForm').reset();
    for(const id of ['timeline','assignments','rules','milestones','datesHint'])$(id).replaceChildren();
    $('datesForm').reset();
    $('feedback').hidden=true;
    $('filterClass').value=$('filterGroup').value='';
    pending=editing=null;
    state=fresh();
    snapshot=undefined;
  }
  return {open,close,weekExtras,showSeating:seating.view};
}




