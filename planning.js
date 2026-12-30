import {seatTarget} from './seating.js?v=11';
import {fetchCalendar} from './moodle-login.js?v=7';
import {day,monday,weekOf,date,paris,today,holidays,kind,cycle,hours,timetable} from './school.js?v=1';
import {setupPlanner,rules} from './planner.js?v=14';
const $ = id => document.getElementById(id);
const current=()=>weekOf(today());
// Les semaines scolaires déterminent les cours. Le jeudi fixe l’année ISO.
function iso(w){
  const thursday=monday(w)+3*day;
  const year=new Date(thursday).getUTCFullYear();
  return 1+Math.floor((thursday-Date.UTC(year,0,1))/(7*day));
}
const period = w => 'du '+date(monday(w),{dateStyle:'short'})+' au '+date(monday(w)+6*day,{dateStyle:'short'});
let week=current(), events=null, revision=0, timer;
const weekData=w=>timetable(w,events,rules());
const planner=setupPlanner({weekData,goWeek:(w=current())=>render(w),refresh:()=>render(week)});
function cell(row,tag,value,css=''){
  const el=document.createElement(tag);
  el.textContent=value;
  el.className=css;
  row.append(el);
  return el;
}
function render(w){
  week=Math.max(1,Math.min(44,w));
  const first=monday(week);
  $('prev').disabled=week===1;
  $('next').disabled=week===44;
  $('range').textContent='Semaine scolaire '+week+' · '+cycle(week)+' · '+period(week);
  $('range').className=kind(week);
  const strip=$('weeks');
  for(const b of strip.children)b.setAttribute('aria-pressed',String(+b.value===week));
  const selected=strip.children[week-1];
  strip.scrollLeft=selected.offsetLeft-strip.offsetLeft-strip.clientWidth/2+selected.offsetWidth/2;
  const table=$('weekGrid');
  table.replaceChildren();
  const {rows:displayed,actual}=weekData(week);
  const extras=planner.weekExtras(week,displayed);
  // Dernière fin de cours à 16h40 : aucun créneau ne débute à partir de cette heure.
  const endOfDay='16:40';
  const rows=[...displayed,...extras.manual].filter(e=>e.time<endOfDay);
  const days=[0,1,2,3,4,5,6].filter(d=>(d>=1 && d<=4) || rows.some(e=>e.day===first+d*day));
  const columns=document.createElement('colgroup');
  cell(columns,'col','','week-time-col');
  for(const d of days)cell(columns,'col','',d===2?'week-wednesday-col':'');
  table.append(columns);
  const head=table.createTHead().insertRow();
  cell(head,'th','Horaires');
  for(const d of days){
    const ms=first+d*day;
    const fullDate=date(ms,{weekday:'long',day:'numeric',month:'short'});
    const heading=cell(head,'th',d===2?'Merc '+date(ms,{day:'numeric',month:'short'}):fullDate,
      [ms===today()?'current':'',d===2?'week-wednesday-heading':''].filter(Boolean).join(' '));
    if(d===2)heading.setAttribute('aria-label',fullDate);
  }
  const body=table.createTBody();
  const slots=[...new Set([...hours,...rows.map(e=>e.time)])].filter(time=>time<endOfDay).sort();
  for(const time of slots){
    const row=body.insertRow();
    cell(row,'th',time.replace(':','h'));
    for(const d of days){
      const matches=rows.filter(e=>e.day===first+d*day && e.time===time);
      if(!matches.length){
        cell(row,'td','—',!actual && !holidays.has(week) && d===2 && time>='13:55'?'closed':'');
        continue;
      }
      const css=matches.every(r=>r.label==='À confirmer')?'':matches.some(r=>r.alert || r.manual)?'alert':'course';
      const td=cell(row,'td','',css+(d===2?' week-wednesday-cell':''));
      if(!actual)cell(td,'small','TECHNOLOGIE');
      for(const r of matches){
        const line=cell(td,'div','','week-course-line');
        cell(line,'span',r.label,'week-course-label');
        const target=seatTarget(r.label,r.target);
        if(target){const b=cell(line,'button','Plan de classe','seat-course');b.type='button';b.onclick=()=>planner.showSeating(target);}
        extras.course(td,r);
      }
    }
  }
  $('source').textContent=actual?$('notice').textContent+' · Calendrier · Horaires de Paris':
    (events?'Aucun événement importé cette semaine. ':'')+
    (holidays.has(week)?'Vacances scolaires.':'Horaires types prévisionnels · Réglables dans Paramètres → Calendrier et horaires → Horaires.')+
    (week===16?' Changements ponctuels du 15 au 18 décembre 2026.':'');
}
for(let w=1;w<=44;w++){
  const b=document.createElement('button');
  b.value=w;
  b.className=kind(w);
  cell(b,'small','ISO '+iso(w),'iso');
  cell(b,'strong',String(w)+(holidays.has(w)?' · F':''),'school');
  cell(b,'small',date(monday(w),{day:'numeric',month:'short'}));
  b.title='Semaine scolaire '+w+' · '+cycle(w)+' · '+period(w)+' · ISO 8601 : '+iso(w);
  b.setAttribute('aria-label',b.title);
  b.onclick=()=>render(w);
  $('weeks').append(b);
}
$('prev').onclick=()=>render(week-1);
$('next').onclick=()=>render(week+1);
$('today').onclick=()=>render(current());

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
  clearInterval(timer); timer=null;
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
    if(remote && !events)$('source').textContent+=' '+$('notice').textContent;
  }
  await refresh();
  if(watch && id===revision && (events || remote))timer=setInterval(refresh,remote?900000:60000);
}
function syncMoodle(){
  load(fetchCalendar,true,true);
}
$('sync').onclick=syncMoodle;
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
let connected=false;
new MutationObserver(()=>{
  if($('app').hidden){
    connected=false;
    stop();
    document.querySelector('.actions').append($('logout'));
    $('weekGrid').replaceChildren();
    $('source').textContent='';
    planner.close();
  }else{
    $('session').append($('logout'));
    if(!connected){connected=true;planner.open();syncMoodle();}
  }
}).observe($('app'),{attributes:true,attributeFilter:['hidden']});
if(!$('app').hidden){$('session').append($('logout'));connected=true;planner.open();syncMoodle();}




