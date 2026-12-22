// Ordem da fila de envio, sessão vencida e criações em sequência: nada pode se perder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, TABLES, fakeIDB } from './apoio.mjs';

const banco = () => Object.fromEntries(TABLES.map((t) => [t, []]));
const start = async (state, db = banco()) => { const a = load({ cloud: db, state }); await a.run('Store.getUser()'); a.run("S.user={id:'u1'}"); return { a, db }; };
const titles = (db) => db.tasks.map((t) => t.title).sort();

test('projeto e tarefas criados sem internet chegam todos ao banco', async () => {
  const state = { fk: true, off: true }, { a, db } = await start(state);
  a.run("var p=createProject({name:'Novo'})"); await a.wait();
  for (const t of ['T1', 'T2', 'T3']) { a.run(`createTask(p.id,'${t}')`); await a.wait(); }
  state.off = false; await a.run('Store.flush()'); await a.wait(150);
  assert.deepEqual(titles(db), ['T1', 'T2', 'T3']);
  assert.equal(db.projects[0].task_counter, 3);
  assert.equal(db.activity.length, 4);
  assert.equal(state.refused, undefined);
  assert.equal(a.run('Store.pending()'), 0);
});
test('fila guardada na ordem errada por uma versão antiga também chega inteira', async () => {
  const state = { fk: true, off: true }, { a, db } = await start(state);
  a.ls.setItem('taskhub:queue:u1', JSON.stringify({ stamp: Date.now() + 1e6, q: [
    { op: 'save', table: 'activity', row: { id: 'a1', project_id: 'p1', message: 'x' }, k: 'activity:a1' },
    { op: 'save', table: 'tasks', row: { id: 't1', project_id: 'p1', title: 'T1' }, k: 'tasks:t1' },
    { op: 'save', table: 'projects', row: { id: 'p1', name: 'P', parent_id: 'g1' }, k: 'projects:p1' },
    { op: 'save', table: 'projects', row: { id: 'g1', name: 'Grupo' }, k: 'projects:g1' }] }));
  state.off = false;
  const b = load({ cloud: db, state, ls: a.ls, idb: fakeIDB() }); await b.run('Store.getUser()'); await b.wait(150);
  assert.deepEqual([db.projects.length, db.tasks.length, db.activity.length], [2, 1, 1]);
  assert.equal(state.refused, undefined);
});
test('projeto movido para um grupo criado depois', async () => {
  const state = { fk: true, off: true }, { a, db } = await start(state);
  a.run("var p=createProject({name:'P'}); var g=createProject({name:'G',is_group:true}); updateProject(p,{parent_id:g.id})"); await a.wait();
  state.off = false; await a.run('Store.flush()'); await a.wait(150);
  assert.equal(db.projects.find((x) => x.name === 'P').parent_id, db.projects.find((x) => x.name === 'G').id);
});
test('tarefa tirada de um projeto que foi excluído em seguida não some', async () => {
  const state = {}, db = banco();
  db.projects.push({ id: 'A', name: 'A' }, { id: 'B', name: 'B' }); db.tasks.push({ id: 't', project_id: 'A', title: 'T' });
  const { a } = await start(state, db); await a.run('Store.load()'); state.off = true;
  a.run("Store.save('projects',{id:'B',name:'B2'}); Store.save('tasks',{id:'t',project_id:'B',title:'T'}); Store.remove('projects','A'); Store.save('tasks',{id:'t',project_id:'B',title:'T editada'})"); await a.wait();
  const order = JSON.parse(a.ls.getItem('taskhub:queue:u1')).q.map((e) => e.op + ':' + (e.row ? e.row.title : e.id));
  assert.deepEqual(order, ['save:undefined', 'save:T editada', 'remove:A']);
});
test('várias tarefas de uma vez, com internet lenta, são todas salvas', async () => {
  const state = { fk: true, lag: 15 }, { a, db } = await start(state);
  a.run("var p=createProject({name:'P'}); for(let i=0;i<8;i++)createTask(p.id,'T'+i)"); await a.wait(900);
  assert.equal(db.tasks.length, 8);
  assert.equal(a.run('Store.pending()'), 0);
});
test('sessão vencida: a alteração espera e sai depois do novo login', async () => {
  const state = { fk: true }, { a, db } = await start(state);
  a.run('var last; Store.onSync((s)=>{last=s})');
  a.run("var p=createProject({name:'P'})"); await a.wait(80);
  state.expired = true;
  a.run("createTask(p.id,'T1')"); await a.wait(120);
  assert.ok(a.run('Store.pending()') > 0); assert.equal(a.run('last.expired'), true); assert.equal(db.tasks.length, 0);
  state.expired = false; state.auth('TOKEN_REFRESHED', { user: { id: 'u1' } }); await a.wait(150);
  assert.deepEqual(titles(db), ['T1']); assert.equal(a.run('Store.pending()'), 0); assert.equal(a.run('last.expired'), false);
});
