// Les jours sont représentés en UTC à minuit. Les heures sont celles de Paris.
export const day = 86400000;
export const start = Date.UTC(2026,7,31);
export const monday = w => start+(w-1)*7*day;
export const weekOf = ms => Math.floor((ms-start)/(7*day))+1;
export const ymd = ms => new Date(ms).toISOString().slice(0,10);
export const date = (ms, options) => new Date(ms).toLocaleDateString('fr-FR',{timeZone:'UTC',...options});
export const paris = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'short',hourCycle:'h23'});
export const today = () => Date.parse(paris.format(new Date()).slice(0,10));
export const holidays = new Set([8,9,17,18,24,25,32,33]);
export const kind = w => holidays.has(w)?'off':w%2?'even':'odd';
export const cycle = w => holidays.has(w)?'Vacances':w%2?'SP':'SI';
export const classes = ['3-4','3-5','3-6'];
export const labelOf = (cls,group) => cls+(group?' · Gr '+group:'');
export const groups = classes.flatMap(c=>[0,1,2].map(g=>labelOf(c,g)));
export const hours = ['08:05','09:00','10:15','11:10','12:05','13:00','13:55',
  '14:50','15:45','17:00','17:55','18:45','19:20'];

export function defaultRules(){
  // Jour (lundi = 0), rang de l'heure dans la grille, alternance.
  return [[3,9,'SP'],[1,8,'*'],[1,9,'*'],[1,3,'SP'],[4,1,'*'],[4,2,'*'],
    [3,4,'SP'],[4,8,'*'],[4,7,'*']].map(([d,s,when])=>({d,time:hours[s-1],when,alias:''}));
}

const fourth = {
  odd:{
    1:{4:'4-5',6:'4-3 · Gr 1',7:'4-3 · Gr 2'},
    3:{1:'4-5 · Gr 1',2:'4-5 · Gr 2',7:'4-2 · Gr 1',8:'4-2 · Gr 2'},
    4:{3:'4-4 · Gr 2',4:'4-4 · Gr 1'}
  },
  even:{
    1:{3:'4-2',4:'4-4',6:'4-3 · Gr 1',7:'4-3 · Gr 2'},
    3:{5:'4-3',7:'4-2 · Gr 1',8:'4-2 · Gr 2'},
    4:{3:'4-4 · Gr 2',4:'4-4 · Gr 1'}
  }
};
export function typeWeek(w,rules){
  if(holidays.has(w))return [];
  const rows=[];
  const add=(d,time,label,target='',alert=false)=>rows.push({day:monday(w)+d*day,time,label,target,alert});
  for(const [d,slots] of Object.entries(fourth[kind(w)])){
    for(const [s,name] of Object.entries(slots)){
      const uncertain=cycle(w)==='SI' && +d===3 && +s<=2;
      const label=uncertain?(w===16?'Sortie pédagogique':'À confirmer'):name;
      add(+d,hours[s-1],label,'',uncertain && w===16);
    }
  }
  rules.forEach(({d,time,when},i)=>{
    if(when!=='*' && cycle(w)!==when)return;
    const absent=w===16 && i%3!==0;
    add(d,time,absent?'Classe absente':groups[i],absent?'':groups[i],absent);
  });
  return rows;
}
export function identify(label,rules){
  const text=label.toUpperCase().replace(/[–‑−]/g,'-');
  if(/ANNUL[ÉE]|ABSENT|SUPPRIM[ÉE]/.test(text))return '';
  const aliases=rules.flatMap((r,i)=>r.alias && text.includes(r.alias.toUpperCase())?[i]:[]);
  if(aliases.length)return aliases.length===1?groups[aliases[0]]:'';
  const matches=[...text.matchAll(/(?:^|[^0-9])3(?:E|ÈME|EME)?[ ._-]*([456])(?!\d)/g)];
  if(matches.length!==1)return '';
  const gr=text.match(/(?:GR(?:OUPE)?\.?|G)[ ._-]*([12])(?!\d)/);
  if(!gr && /GROUPE|\bGR\b/.test(text))return '';
  return labelOf('3-'+matches[0][1],gr?.[1]);
}
// Un import peut ne couvrir qu'une partie du semestre. Ne jamais combler
// les trous d'une semaine datée avec des cours théoriques.
export function timetable(w,events,rules){
  const first=monday(w);
  const dated=events?.filter(e=>e.day>=first && e.day<first+7*day);
  if(dated?.length)return {actual:true,rows:dated.map(e=>({...e,target:identify(e.label,rules)}))};
  return {actual:false,rows:typeWeek(w,rules)};
}
export function dateError({s1,e1,n1,s2,e2,n2}){
  if((s1 && e1 && s1>e1)||(s2 && e2 && s2>e2))return 'La fin de chaque semestre doit suivre son début.';
  if([s1,e1].some(a=>a && [s2,e2].some(b=>b && a>=b)))return 'Les deux semestres doivent se suivre sans se chevaucher.';
  if((n1 && ((s1 && n1<s1)||(e1 && n1>e1)))||(n2 && ((s2 && n2<s2)||(e2 && n2>e2))))
    return 'L’arrêt des notes doit se situer dans le semestre correspondant.';
  return '';
}
export function lessonError(lesson,dates,others){
  const {start,end,limit,time,target}=lesson;
  if(!dates.s2 || !dates.e2 || start<dates.s2 || limit>dates.e2)return 'Choisissez des dates comprises dans le 2ᵉ semestre.';
  if(!start || !time || !end || !limit || start>end || end>limit)return 'Respectez l’ordre du début, de la fin planifiée et de la date au plus tard.';
  if(others.some(l=>l.id!==lesson.id && l.start===start && l.time===time && l.target===target))
    return 'Une séance existe déjà pour '+target+' à cet horaire.';
  return '';
}
