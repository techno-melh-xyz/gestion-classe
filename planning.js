const $ = id => document.getElementById(id);
const day = 86400000;
const start = Date.UTC(2026,7,31);
const date = (ms, options) => new Date(ms).toLocaleDateString('fr-FR',{timeZone:'UTC',...options});
const paris = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'short',hourCycle:'h23'});
const today = () => Date.parse(paris.format(new Date()).slice(0,10));
const current = () => Math.floor((today()-start)/(7*day))+1;
const holidays = new Set([8,9,17,18,24,25,32,33]);
const kind = w => holidays.has(w)?'off':w%2?'odd':'even';
const monday = w => start+(w-1)*7*day;
let week=current(), events=null, revision=0, timer;
const patterns = {
  odd:{
    1:{3:'3-5',4:'4-5',6:'4-3 · Gr 1',7:'4-3 · Gr 2',8:'3-4 · Gr 1',9:'3-4 · Gr 2'},
    3:{1:'4-5 · Gr 1',2:'4-5 · Gr 2',4:'3-6',7:'4-2 · Gr 1',8:'4-2 · Gr 2',9:'3-4'},
    4:{1:'3-5 · Gr 1',2:'3-5 · Gr 2',3:'4-4 · Gr 2',4:'4-4 · Gr 1',7:'3-6 · Gr 2',8:'3-6 · Gr 1'}
  },
  even:{
    1:{3:'4-2',4:'4-4',6:'4-3 · Gr 1',7:'4-3 · Gr 2'},
    3:{5:'4-3',7:'4-2 · Gr 1',8:'4-2 · Gr 2'},
    4:{3:'4-4 · Gr 2',4:'4-4 · Gr 1'}
  }
};
function exception(d,s){
  if(week%2)return '';
  if(d===3 && s<=2)return week===16?'Sortie pédagogique':'À confirmer';
  if((d===1 && s>=8)||(d===4 && [1,2,7,8].includes(s)))return week===16?'Classe absente':'À confirmer';
  return '';
}
function cell(row,tag,value,css=''){
  const el=document.createElement(tag);
  el.textContent=value;
  el.className=css;
  row.append(el);
  return el;
}
function render(w){
  week=Math.max(1,Math.min(44,w));
  const first=monday(week), type=kind(week);
  $('prev').disabled=week===1;
  $('next').disabled=week===44;
  $('range').textContent='Semaine '+week+' · '+({odd:'impaire',even:'paire',off:'vacances'})[type]+'  |  '+date(first+day,{day:'numeric',month:'long'})+' – '+date(first+4*day,{day:'numeric',month:'long',year:'numeric'});
  const strip=$('weeks');
  for(const b of strip.children)b.setAttribute('aria-pressed',String(+b.value===week));
  const selected=strip.children[week-1];
  strip.scrollLeft=selected.offsetLeft-strip.offsetLeft-strip.clientWidth/2+selected.offsetWidth/2;
  const table=document.querySelector('table');
  table.replaceChildren();
  const head=table.createTHead().insertRow();
  cell(head,'th',events?'Heure':'Créneau');
  for(let d=1;d<5;d++){
    const ms=first+d*day;
    cell(head,'th',date(ms,{weekday:'long',day:'numeric',month:'short'}),ms===today()?'current':'');
  }
  const body=table.createTBody();
  const list=events?.filter(e=>e.day>=first+day && e.day<first+5*day);
  const slots=list?[...new Set(list.map(e=>e.time))].sort():type==='off'?[]:[1,2,3,4,5,6,7,8,9];
  if(!slots.length)cell(body.insertRow(),'td',events?'Aucun cours dans cet export pour cette semaine.':'Vacances scolaires').colSpan=6;
  for(const s of slots){
    const row=body.insertRow();
    cell(row,'th',s);
    for(let d=1;d<5;d++){
      if(list){
        const matches=list.filter(e=>e.day===first+d*day && e.time===s);
        cell(row,'td',matches.map(e=>e.label).join('\n')||'—',matches.length?'course':'');
        continue;
      }
      const alert=exception(d,s), label=alert||patterns[type][d]?.[s];
      const td=cell(row,'td',label||'—',alert==='À confirmer'?'':alert?'alert':label?'course':d===2&&s>=7?'closed':'');
      if(label){
        const subject=document.createElement('small');
        subject.textContent='TECHNOLOGIE';
        td.prepend(subject);
      }
    }
  }
  $('source').textContent=events?$('notice').textContent+' · Calendrier · Horaires de Paris · Du mardi au vendredi':'Semaines types d’après les captures des 8 et 15 décembre 2026 · Horaires à préciser. Les changements ponctuels connus figurent en semaine 16.';
}
for(let w=1;w<=44;w++){
  const b=document.createElement('button');
  b.value=w;
  b.className=kind(w);
  b.textContent=holidays.has(w)?'F':w;
  b.title='Semaine '+w+' du '+date(monday(w)+day,{dateStyle:'long'});
  b.setAttribute('aria-label',b.title+(holidays.has(w)?', vacances':w%2?', impaire':', paire'));
  cell(b,'small',date(monday(w)+day,{month:'short'}));
  b.onclick=()=>render(w);
  $('weeks').append(b);
}
$('prev').onclick=()=>render(week-1);
$('next').onclick=()=>render(week+1);
$('home').onclick=$('today').onclick=()=>render(current());

function parse(raw){
  const data=raw.replace(/\r?\n[ \t]/g,'').replaceAll('\r','');
  if(!data.includes('END:VCALENDAR') || /^(RRULE|RDATE|EXDATE)[:;]/m.test(data))
    throw Error('Choisissez un export .ics avec un événement par cours, sans règle de récurrence.');
  const result=[];
  for(const [,block] of data.matchAll(/BEGIN:VEVENT\n([\s\S]*?)END:VEVENT/g)){
    if(/^STATUS:CANCELLED/m.test(block))continue;
    const match=block.match(/^DTSTART([^:]*):(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(?:\d\d)?(Z?)$/m);
    if(!match)continue;
    const [,zone,y,m,d,h,min,z]=match;
    if(zone.includes('TZID')&&!zone.includes('Europe/Paris'))throw Error('Fuseau horaire non pris en charge.');
    const iso=y+'-'+m+'-'+d+'T'+h+':'+min;
    const local=z?paris.format(new Date(iso+'Z')):iso;
    const label=block.match(/^SUMMARY(?:;[^:\n]*)?:(.*)$/m)?.[1]?.replace(/\\n/gi,' ').replace(/\\([,;])/g,'$1')||'Cours';
    result.push({day:Date.parse(local.slice(0,10)),time:local.slice(-5),label});
  }
  if(!result.length)throw Error('Aucun cours daté avec horaire dans ce fichier.');
  return result;
}
function stop(){
  revision++;
  clearInterval(timer);
  if($('ical')) $('ical').value='';
  $('file').value='';
  $('notice').textContent='';
  events=null;
}
async function load(getFile,watch,remote=false){
  stop();
  const id=revision;
  async function refresh(){
    try{
      const data=parse(await (await getFile()).text());
      if(id!==revision)return;
      events=data;
      $('notice').textContent=(remote?'PRONOTE · actualisation toutes les 15 min':watch?'Suivi du fichier local actif':'Import ponctuel')+' · '+new Date().toLocaleTimeString('fr-FR');
    }catch(error){
      if(id!==revision)return;
      $('notice').textContent='Lecture impossible. '+error.message;
    }
    render(week);
  }
  await refresh();
  if(watch && id===revision && events)timer=setInterval(refresh,remote?900000:60000);
}
function calendarAction(download){
  const input=$('ical').value.trim().replace(/^webcal:/i,'https:');
  let url;
  try { url=new URL(input); } catch {}
  if(!url || url.origin!=='https://0783122v.index-education.net' || url.protocol!=='https:' || url.username || url.password || url.pathname!=='/pronote/ical/mesinformations.ics' || !url.searchParams.get('icalsecurise')){
    $('notice').textContent='Utilisez le lien iCal privé de votre établissement.';
    return;
  }
  if(download){
    const link=document.createElement('a');
    link.href=url.href;
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.click();
    $('notice').textContent='Ouvrez ensuite le fichier .ics téléchargé.';
    return;
  }
  load(async()=>{
    try{
      const response=await fetch(url,{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
      if(response.ok)return await response.blob();
    }catch{}
    throw Error('Accès direct impossible. Vérifiez le lien ou ouvrez le fichier .ics si PRONOTE bloque les accès externes (CORS).');
  },true,true);
};
if($('sync')) $('sync').onclick=()=>calendarAction(false);
if($('download')) $('download').onclick=()=>calendarAction(true);
$('open').onclick=async()=>{
  if(!window.showOpenFilePicker)return $('file').click();
  const id=revision;
  try{
    const [handle]=await window.showOpenFilePicker({types:[{description:'iCalendar',accept:{'text/calendar':['.ics']}}]});
    if(id===revision)load(()=>handle.getFile(),true);
  }catch(e){if(e.name!=='AbortError' && id===revision)$('file').click();}
};
$('file').onchange=()=>{
  const file=$('file').files[0];
  if(file)load(()=>file,false);
};
$('reset').onclick=()=>{stop();render(week);};
new MutationObserver(()=>{
  if($('app').hidden){
    stop();
    document.querySelector('.actions').append($('logout'));
    document.querySelector('table').replaceChildren();
  }else{
    $('session').append($('logout'));
    render(current());
  }
}).observe($('app'),{attributes:true,attributeFilter:['hidden']});
if(!$('app').hidden){$('session').append($('logout'));render(current());}
