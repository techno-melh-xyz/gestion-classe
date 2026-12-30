import test from 'node:test';
import assert from 'node:assert/strict';
import {seatTarget,seatTargets,tableIds,pcIds,emptyPlan,namesFrom,assign,halfSeatSide} from '../seating.js';
test('Reconnaissance des classes et groupes PRONOTE',()=>{
  assert.equal(seatTarget('TECHNOLOGIE - 3-5'),'3-5');
  assert.equal(seatTarget('TECHNOLOGIE - [4-3_GR 1] - <4-3> Gr 1'),'4-3 · Gr 1');
  assert.equal(seatTarget('TECHNOLOGIE - [4-3_GR 2] - <4-3> Gr 2'),'4-3 · Gr 2');
  assert.equal(seatTarget('4-5 · Gr 1'),'4-5 · Gr 1');
  assert.equal(seatTarget('Classe absente','3-4'),'');
  assert.equal(seatTarget('À confirmer'),'');
  assert.equal(seatTarget('TECHNOLOGIE - 4-3 Gr 1 / Gr 2'),'');
  assert.equal(seatTargets.length,21);
});
test('Capacité et séparation des classes entières et demi-groupes',()=>{
  assert.equal(tableIds('3-4').length,24);
  assert.equal(tableIds('3-4 · Gr 1').length,12);
  assert.equal(pcIds('3-4').length,0);
  assert.equal(pcIds('3-4 · Gr 2').length,14);
});
test('Un élève peut avoir une table et un ordinateur mais pas deux tables',()=>{
  let p={...emptyPlan(),names:['Élève.A','Élève.B']};
  p=assign(p,'tables','T1A','Élève.A');
  p=assign(p,'pcs','PC2','Élève.A');
  p=assign(p,'tables','T3A','Élève.A');
  assert.deepEqual(p.tables,{T3A:'Élève.A'});
  assert.deepEqual(p.pcs,{PC2:'Élève.A'});
  assert.deepEqual(assign(p,'tables','T3A','').tables,{});
});
test('Import des seuls libellés, contrôle des doublons et formes',()=>{
  assert.deepEqual(namesFrom("Élève.A\nAnne-Marie.B"),['Élève.A','Anne-Marie.B']);
  assert.throws(()=>namesFrom("Élève.A\nélève.a"));
  assert.throws(()=>namesFrom("Nom Complet"));
});

test('Places de demi-classe de gauche à droite, sur les trois rangées',()=>{
  assert.deepEqual([0,1,2,3].map(halfSeatSide),['left','right','left','right']);
});

import {firstName} from '../seating.js';
import {ovhTarget,validBridgeMessage,jpegUrl} from '../roster-bridge.js';
test('Affichage du prénom seul, sans initiale',()=>{
  assert.equal(firstName('Anne-Marie.D'),'Anne-Marie');
  assert.equal(firstName('Élève.A.'),'Élève');
});
test('Réponse OVH liée au groupe, au mode et au nonce',()=>{
  const data={type:'trombi:roster',nonce:'abc123',mode:'names',target:'4-3-g1',source:'4-3',students:[{name:'Élève.A'}]};
  assert.equal(ovhTarget('4-3 · Gr 1'),'4-3-g1');
  assert.equal(validBridgeMessage(data,'abc123','names','4-3 · Gr 1'),true);
  assert.equal(validBridgeMessage(data,'different','names','4-3 · Gr 1'),false);
  assert.equal(validBridgeMessage({...data,source:'4-4'},'abc123','names','4-3 · Gr 1'),false);
  assert.equal(validBridgeMessage(data,'abc123','portraits','4-3 · Gr 1'),false);
  assert.equal(validBridgeMessage({...data,students:Array(41).fill({name:'Élève.A'})},'abc123','names','4-3 · Gr 1'),false);
  assert.throws(()=>jpegUrl('invalid'));
});

import {moveTable,randomTables} from '../seating.js';
import {defaultMenu,normalizeMenu} from '../student-menu.js';
test('Glisser-déposer échange les élèves déjà placés et conserve les autres places',()=>{
  const plan={names:['Élève.A','Élève.B','Élève.C'],tables:{T1A:'Élève.A',T1B:'Élève.B'},pcs:{}};
  const moved=moveTable(plan,'T1B','Élève.A');
  assert.deepEqual(moved.tables,{T1A:'Élève.B',T1B:'Élève.A'});
  assert.deepEqual(moveTable(moved,'T2A','Élève.A').tables,{T1A:'Élève.B',T2A:'Élève.A'});
  assert.deepEqual(moveTable(plan,'T1A','Élève.C').tables,{T1A:'Élève.C',T1B:'Élève.B'});
  assert.equal(moveTable(plan,'T13A','Élève.C'),plan);
});
test('Répartition aléatoire : 24 places sans doublon et excédents non placés',()=>{
  const names=Array.from({length:28},(_,i)=>'Élève.'+i);
  const plan={names,tables:{},pcs:{}};
  const result=randomTables(plan,'3-4',()=>.5);
  assert.equal(Object.keys(result.tables).length,24);
  assert.equal(new Set(Object.values(result.tables)).size,24);
  assert.equal(names.filter(n=>!Object.values(result.tables).includes(n)).length,4);
  assert.deepEqual(plan.tables,{});
});
test('Menu par défaut, ordre et validation des réglages',()=>{
  const menu=defaultMenu();assert.deepEqual(menu.map(x=>x.label),['Participation','Rigueur et comportement','Trombinoscope']);
  const custom=normalizeMenu([{id:'conduct',label:'Comportement',enabled:false},{id:'portrait',label:'Portrait',enabled:true}]);
  assert.deepEqual(custom.map(x=>x.id),['conduct','portrait','participation']);
  assert.equal(custom[0].enabled,false);
});

import {moveLiveSeat,releaseLiveSeat} from '../seating.js';
test('Déplacer en séance, échanger les places et mettre devant les tables',()=>{
  const plan={names:['Élève.A','Élève.B','Élève.C'],tables:{T1A:'Élève.A',T1B:'Élève.B'},pcs:{}};
  const moved=moveLiveSeat(plan,'3-4','tables','T2A','Élève.A');
  assert.deepEqual(moved.tables,{T1B:'Élève.B',T2A:'Élève.A'});
  const swapped=moveLiveSeat(moved,'3-4','tables','T1B','Élève.A');
  assert.deepEqual(swapped.tables,{T1B:'Élève.A',T2A:'Élève.B'});
  const released=releaseLiveSeat(swapped,'tables','Élève.A');
  assert.deepEqual(released.tables,{T2A:'Élève.B'});
  assert.deepEqual(released.names,plan.names);
  assert.deepEqual(moveLiveSeat(released,'3-4','tables','T3B','Élève.A').tables,{T2A:'Élève.B',T3B:'Élève.A'});
});
test('En demi-classe, les PC et les tables restent indépendants et les places invalides sont refusées',()=>{
  const plan={names:['Élève.A','Élève.B'],tables:{T1A:'Élève.A'},pcs:{PC1:'Élève.A',PC2:'Élève.B'}};
  const swapped=moveLiveSeat(plan,'3-4 · Gr 1','pcs','PC2','Élève.A');
  assert.deepEqual(swapped.pcs,{PC1:'Élève.B',PC2:'Élève.A'});
  assert.deepEqual(swapped.tables,plan.tables);
  assert.equal(moveLiveSeat(plan,'3-4 · Gr 1','tables','T1B','Élève.A'),plan);
  assert.equal(moveLiveSeat(plan,'3-4','pcs','PC2','Élève.A'),plan);
});
test('Migration de l’ancien ordre du menu : Trombinoscope en dernière position',async()=>{
  const {readMenu}=await import('../student-menu.js');
  const data=new Map([['gestion-classe:menu-eleve:v1',JSON.stringify([
    {id:'portrait',label:'Portrait',enabled:true},{id:'conduct',label:'Comportement',enabled:true},{id:'participation',label:'Participation',enabled:false}
  ])]]);
  const old=globalThis.localStorage;
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  try{
    const menu=readMenu();
    assert.deepEqual(menu.map(x=>x.id),['conduct','participation','portrait']);
    assert.equal(menu[1].enabled,false);assert.equal(menu[2].label,'Portrait');
    assert.ok(data.has('gestion-classe:menu-eleve:v2'));
  }finally{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;}
});

import {compactFrontZone,originalGeometry} from '../seating.js';
test('Affectation aléatoire en demi-classe : 12 places et PC conservés',()=>{
  const names=Array.from({length:14},(_,i)=>'Élève.'+i);
  const plan={names,tables:{},pcs:{PC1:names[0]}};
  const result=randomTables(plan,'3-4 · Gr 1',()=>.5);
  assert.deepEqual(Object.keys(result.tables),tableIds('3-4 · Gr 1'));
  assert.equal(new Set(Object.values(result.tables)).size,12);
  assert.deepEqual(result.pcs,plan.pcs);
});
test('Zone de dépôt sous PC2 à gauche des tables et du bureau, dans les deux vues',()=>{
  const [x,y,w,h]=compactFrontZone;
  assert.ok(y>=75 && x+w<17 && y+h===97);
  for(const key of ['3-4','3-4 · Gr 1']){
    const g=originalGeometry(key,new Map([['Élève.A',{w:220,h:320}]]),1900);
    const [zx,zy,zw,zh]=g.frontZone;
    assert.ok(zy>=g.pcs[1][1]+g.pch);
    assert.ok(zx+zw<g.cols[0]);
    assert.ok(zy+zh===g.teacher[1]+g.teacher[3]);
  }
});

import {initializeGroups,replaceGroupRoster,moveGroup,unassignedNames} from '../grouping.js';
test('Reprise des groupes existants, doublons entre groupes à arbitrer',()=>{
  const roster=initializeGroups([{names:['Léa.A','Paul.B','Emma.C']},{names:['Léa.A','Paul.B']},{names:['Paul.B','Emma.C']}]);
  assert.deepEqual(roster.group1,['Léa.A']);
  assert.deepEqual(roster.group2,['Emma.C']);
  assert.deepEqual(unassignedNames(roster),['Paul.B']);
});
test('Déplacement exclusif entre groupes et retrait temporaire',()=>{
  let roster={names:['Léa.A','Paul.B'],group1:['Léa.A'],group2:['Paul.B']};
  roster=moveGroup(roster,'Léa.A','group2');
  assert.deepEqual(roster.group1,[]);
  assert.deepEqual(roster.group2,['Léa.A','Paul.B']);
  roster=moveGroup(roster,'Paul.B','unassigned');
  assert.deepEqual(unassignedNames(roster),['Paul.B']);
  assert.equal(moveGroup(roster,'Intrus.C','group1'),roster);
});
test('Import actualisé préserve les groupes existants et laisse les nouveaux élèves à répartir',()=>{
  const roster=replaceGroupRoster({names:['Léa.A','Paul.B'],group1:['Léa.A'],group2:['Paul.B']},['Léa.A','Emma.C']);
  assert.deepEqual(roster,{names:['Léa.A','Emma.C'],group1:['Léa.A'],group2:[]});
  assert.deepEqual(unassignedNames(roster),['Emma.C']);
});

import {randomPCs,unplacedIn,compactPCZone,room} from '../seating.js';
test('Affectation aléatoire des PC indépendante des tables, 14 postes maximum',()=>{
  const names=Array.from({length:16},(_,i)=>'Élève.'+i);
  const plan={names,tables:{T1A:names[0]},pcs:{PC1:names[1]}};
  const result=randomPCs(plan,'3-4 · Gr 1',()=>.5);
  assert.deepEqual(result.tables,plan.tables);
  assert.equal(Object.keys(result.pcs).length,14);
  assert.equal(new Set(Object.values(result.pcs)).size,14);
  assert.equal(unplacedIn(result,'pcs').length,2);
  assert.equal(randomPCs(plan,'3-4'),plan);
});
test('Les deux zones libèrent indépendamment tables et PC',()=>{
  const plan={names:['Léa.A','Paul.B'],tables:{T1A:'Léa.A'},pcs:{PC1:'Léa.A',PC2:'Paul.B'}};
  const released=releaseLiveSeat(plan,'pcs','Léa.A');
  assert.deepEqual(released.tables,plan.tables);
  assert.deepEqual(unplacedIn(released,'pcs'),['Léa.A']);
  assert.deepEqual(unplacedIn(released,'tables'),['Paul.B']);
  assert.deepEqual(moveLiveSeat(released,'3-4 · Gr 1','pcs','PC3','Léa.A').pcs,{PC2:'Paul.B',PC3:'Léa.A'});
});
test('Zone PC à droite de la CNC sans chevauchement en vue compacte ou originale',()=>{
  const [x,y,w,h]=compactPCZone;
  assert.ok(x>52 && x+w<84 && y+h<27);
  const g=originalGeometry('3-4 · Gr 1',new Map([['Léa.A',{w:220,h:320}]]),1900);
  const [zx,zy,zw,zh]=g.pcZone;
  assert.ok(zx>g.cnc[0]+g.cnc[2] && zx+zw<g.pcs[7][0] && zy+zh<g.rows[2] && zw>0 && zh>0);
});
test('Rendu des zones : seuls les élèves sans affectation correspondante sont affichés',()=>{
  // DOM minimal : contrôle des éléments créés et de leurs événements, sans données réelles.
  const prev=globalThis.document;
  globalThis.document={createElement(tag){return {tag,className:'',textContent:'',style:{},children:[],
    append(...children){this.children.push(...children);},setAttribute(){},classList:{add(){},remove(){}}};}};
  try{
    const plan={names:['Léa.A','Paul.B'],tables:{T1A:'Léa.A'},pcs:{PC2:'Paul.B'}};
    const options={live:true,canDrop:area=>area==='pcs',dropZoneLive:area=>drops.push(area),startLiveDrag(){},endLiveDrag(){}};
    const drops=[];
    const rendered=room('3-4 · Gr 1',plan,false,()=>{},new Map(),new Set(),options);
    const table=rendered.children.find(e=>e.className==='tech-front-zone');
    const pc=rendered.children.find(e=>e.className==='tech-pc-zone');
    assert.deepEqual(table.children.map(e=>e.textContent),['Paul.B']);
    assert.deepEqual(pc.children.map(e=>e.textContent),['Léa.A']);
    pc.ondrop({preventDefault(){}});table.ondrop({preventDefault(){}});
    assert.deepEqual(drops,['pcs']);
    assert.ok(!room('3-4',plan,false,()=>{},new Map(),new Set(),options).children.some(e=>e.className==='tech-pc-zone'));
    const edit=room('3-4 · Gr 1',plan,true,null,new Map(),new Set(),{});
    assert.ok(edit.children.some(e=>e.className==='tech-pc-zone'));
  }finally{if(prev===undefined)delete globalThis.document;else globalThis.document=prev;}
});

import {compactBackY} from '../seating.js';
test('PC7 et CNC rapprochés de PC5, sans recouvrir la rangée du fond',()=>{
  assert.ok(compactBackY>=10 && compactBackY<15 && compactBackY+7<27);
  for(const key of ['3-4','3-4 · Gr 1']){
    const g=originalGeometry(key,new Map([['Léa.A',{w:220,h:320}]]),1900);
    assert.ok(g.pcs[4][1]-g.pcs[6][1]===12);
    assert.equal(g.cnc[1],g.pcs[6][1]);
    assert.ok(g.pcs[6][1]+g.pch<g.rows[2]);
    assert.ok(g.cnc[1]+g.cnc[3]<g.rows[2]);
  }
});
