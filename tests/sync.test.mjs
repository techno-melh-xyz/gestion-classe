import test from 'node:test';
import assert from 'node:assert/strict';
import {Sync} from '../sync.js';
import {defaultRules} from '../school.js';

const plan=day=>({dates:{s2:'2027-01-'+day},rules:defaultRules(),lessons:[]});
function memory(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
function fixture(){
  const server={account:'teacher-a',rev:0,state:null,online:true};
  async function api(msg){
    if(!server.online)throw Error('offline');
    if(!msg)return structuredClone(server);
    assert.equal(msg.year,2026);
    assert.equal(msg.account,server.account);
    if(msg.rev!==server.rev)throw Object.assign(Error('conflict'),{status:409});
    server.rev++;
    server.state=structuredClone(msg.state);
    if(server.lost)throw Error('timeout');
    return {rev:server.rev};
  }
  function pc(store=memory()){
    const sync=new Sync(api,store,(status,message)=>Object.assign(sync,{status,message}),data=>sync.visible=data);
    return sync;
  }
  return {pc,server};
}
test('Un second ordinateur récupère la version enregistrée',async()=>{
  const {pc}=fixture(),a=pc(),b=pc();
  await a.load();
  await a.stage(plan(18));
  assert.equal(a.pending(),null);
  await b.load();
  assert.deepEqual(b.visible,plan(18));
  assert.equal(b.rev,1);
});
test('Un onglet ancien ne peut pas écraser une version plus récente',async()=>{
  const {pc,server}=fixture(),a=pc(),b=pc();
  await Promise.all([a.load(),b.load()]);
  await a.stage(plan(19));
  await b.stage(plan(20));
  assert.equal(b.conflict,true);
  assert.deepEqual(server.state,plan(19));
  assert.throws(()=>b.stage(plan(21)));
  await b.resolve(false,b.pending().id);
  assert.deepEqual(b.visible,plan(19));
  assert.equal(b.pending(),null);
});
test('Le remplacement explicite vérifie encore la révision avant écriture',async()=>{
  const {pc,server}=fixture(),a=pc(),b=pc();
  await Promise.all([a.load(),b.load()]);
  await a.stage(plan(19));await b.stage(plan(20));
  await b.load();
  await a.stage(plan(21));
  await b.resolve(true,b.pending().id);
  assert.deepEqual(server.state,plan(21));
  await b.resolve(true,b.pending().id);
  assert.deepEqual(server.state,plan(20));
  assert.equal(b.pending(),null);
});
test('Déconnexion réseau, reprise après fermeture et séparation par compte',async()=>{
  const {pc,server}=fixture(),storage=memory(),a=pc(storage);
  await a.load();server.online=false;
  await a.stage(plan(18));await a.stage(plan(19));
  assert.equal(a.status,'error');a.close();
  server.online=true;server.account='teacher-b';
  const b=pc(storage);await b.load();
  assert.equal(b.pending(),null);assert.equal(server.rev,0);b.close();
  server.account='teacher-a';
  const c=pc(storage);await c.load();
  assert.equal(server.rev,1);assert.deepEqual(server.state,plan(19));
  assert.equal(c.pending(),null);
});
test('Accusé de réception perdu, la copie identique est reconnue',async()=>{
  const {pc,server}=fixture(),a=pc();
  await a.load();server.lost=true;await a.stage(plan(20));
  assert.ok(a.pending());
  server.state.dates.n1='';
  await a.load();
  assert.equal(a.pending(),null);assert.equal(server.rev,1);assert.equal(a.conflict,false);
});
test('Un échec de lecture ne permet pas de publier des valeurs vides',async()=>{
  const {pc,server}=fixture(),a=pc();
  server.online=false;await a.load();
  assert.throws(()=>a.stage(plan(18)));assert.equal(server.rev,0);
});
test('Une requête terminée après fermeture ne modifie pas la nouvelle session',async()=>{
  const {pc,server}=fixture(),a=pc();
  const task=a.load();a.close();await task;
  assert.equal(a.loaded,false);assert.equal(server.rev,0);
});
test('Une reprise automatique après un délai dépassé ne crée pas de faux conflit',async()=>{
  const {pc,server}=fixture(),a=pc();
  await a.load();server.lost=true;await a.stage(plan(18));
  server.lost=false;await a.flush();
  assert.equal(a.pending(),null);assert.equal(server.rev,1);assert.equal(a.conflict,false);
});
test('Un deuxième onglet ne réexpédie pas la file du premier en arrière-plan',async()=>{
  const {pc,server}=fixture(),mem=memory(),a=pc(mem),b=pc(mem);
  await a.load();await b.load();server.online=false;
  await a.stage(plan(20));server.online=true;
  await b.flush();assert.equal(server.rev,0);assert.throws(()=>b.stage(plan(21)));
  await a.flush();assert.equal(server.rev,1);
});
