import test from 'node:test';
import assert from 'node:assert/strict';
import {PageHistory} from '../page-history.js';
test('Retour dans l’ordre réel des écrans et conservation en cas d’annulation',()=>{
  const h=new PageHistory();
  h.visit('schedule','plan');h.visit('plan','calendar');h.visit('calendar','classes');
  assert.equal(h.previous(),'calendar');assert.equal(h.previous(),'calendar');
  assert.equal(h.commitBack(),'calendar');
  assert.equal(h.commitBack(),'plan');
  assert.equal(h.commitBack(),'schedule');
  assert.equal(h.previous(),'schedule');
});
test('Actualiser le même écran ne crée pas de doublon et une nouvelle session efface l’historique',()=>{
  const h=new PageHistory();
  h.visit('schedule','seating');h.visit('seating','seating');
  assert.equal(h.previous(),'schedule');h.visit('seating','grouping');
  h.clear();assert.equal(h.previous(),'schedule');
});
