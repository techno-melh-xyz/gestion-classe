import test from 'node:test';
import assert from 'node:assert/strict';
import {groups,defaultRules,typeWeek,weekOf,ymd,monday,cycle,identify,timetable,dateError,lessonError} from '../school.js';
const rules=defaultRules();
const dates={s1:'2026-09-01',e1:'2027-01-17',n1:'2027-01-14',s2:'2027-01-18',e2:'2027-07-02',n2:'2027-06-11'};
const sample={id:'a',target:groups[1],start:'2027-01-19',time:'14:50',end:'2027-01-26',limit:'2027-02-01'};
test('Les semaines scolaires et les vacances restent indépendantes du changement d’année',()=>{
  assert.equal(ymd(monday(1)),'2026-08-31');
  assert.equal(weekOf(Date.parse('2026-12-13')),15);
  assert.equal(cycle(15),'SP');
  assert.equal(cycle(16),'SI');
  assert.equal(ymd(monday(19)),'2027-01-04');
  assert.equal(ymd(monday(45)),'2027-07-05');
  for(const w of [8,9,17,18,24,25,32,33])assert.deepEqual(typeWeek(w,rules),[]);
});
test('Six demi-groupes par semaine et les trois classes entières une semaine sur deux',()=>{
  const targets=w=>typeWeek(w,rules).map(r=>r.target).filter(Boolean).sort();
  assert.deepEqual(targets(21),groups);
  assert.deepEqual(targets(22),groups.filter((_,i)=>i%3));
  assert.equal(targets(16).length,0);
  assert.equal(typeWeek(16,rules).filter(r=>r.label==='Classe absente').length,6);
  assert.equal(typeWeek(16,rules).filter(r=>r.label==='Sortie pédagogique').length,2);
  assert.equal(typeWeek(22,rules).find(r=>r.target==='3-6 · Gr 2').time,'13:55');
  assert.equal(typeWeek(22,rules).find(r=>r.target==='3-6 · Gr 1').time,'14:50');
  const custom=defaultRules();
  custom[0].when='SI';
  assert.ok(typeWeek(22,custom).some(r=>r.target==='3-4'));
});
test('Identification des cours PRONOTE et des libellés personnalisés',()=>{
  for(const g of groups)assert.equal(identify('TECHNOLOGIE - '+g,rules),g);
  assert.equal(identify('3e 4 Groupe 2',rules),groups[2]);
  assert.equal(identify('3-4 G1',rules),groups[1]);
  assert.equal(identify('3-4 · Gr 2 annulé',rules),'');
  assert.equal(identify('4-5 · Gr 2',rules),'');
  assert.equal(identify('3-4, 3-5',rules),'');
  const custom=defaultRules();
  custom[4].alias='T35A';
  assert.equal(identify('Technologie t35a',custom),groups[4]);
});
test('Un cours daté supplante la semaine type, sans affecter les autres semaines',()=>{
  const events=[{day:Date.parse(sample.start),time:'15:45',label:'3-4 · Gr 1'}];
  const w=timetable(21,events,rules);
  assert.equal(w.actual,true);
  assert.equal(w.rows.length,1);
  assert.equal(w.rows[0].target,sample.target);
  assert.equal(timetable(22,events,rules).actual,false);
});
test('Cohérence des dates et des échéances, gestion des collisions',()=>{
  assert.equal(dateError(dates),'');
  assert.ok(dateError({...dates,n2:'2026-12-31'}));
  assert.ok(dateError({...dates,e1:dates.s2}));
  assert.equal(lessonError(sample,dates,[]),'');
  assert.ok(lessonError({...sample,end:'2027-02-02'},dates,[]));
  assert.ok(lessonError({...sample,start:dates.e1},dates,[]));
  assert.ok(lessonError({...sample,limit:'2027-07-03'},dates,[]));
  assert.ok(lessonError({...sample,id:'b'},dates,[sample]));
  assert.equal(lessonError({...sample,id:'b',target:groups[2]},dates,[sample]),'');
});
