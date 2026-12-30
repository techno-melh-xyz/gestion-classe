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
