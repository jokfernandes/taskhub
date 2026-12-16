// Fila de envio e cópia para abrir sem internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, fakeIDB, FakeLS, TABLES } from './apoio.mjs';

const banco = () => Object.fromEntries(TABLES.map((t) => [t, []]));
const start = async (o) => { const a = load({ files: ['js/core.js'].slice(1), ...o }); await a.run('Store.getUser()'); return a; };
const img = 'data:image/jpeg;base64,' + 'A'.repeat(89000);

test('sem internet, 70 imagens e uma edição ficam todas guardadas', async () => {
  const db = banco(), state = {}, a = await start({ cloud: db, state });
  await a.run('Store.load()');
  state.off = true;
  a.ctx.img = img;
  a.run("for(let i=0;i<70;i++)Store.save('ref_nodes',{id:'r'+i,thumb:img}); Store.save('tasks',{id:'t1',title:'EDITADA'});");
  await a.wait(300);
  assert.equal(a.run('Store.pending()'), 71);
  const b = await start({ cloud: db, state, ls: a.ls, idb: fakeIDB(a.idb.data) }); // fecha e abre o app
  await b.wait(60);
  assert.equal(b.run('Store.pending()'), 71);
  state.off = false;
  await b.run('Store.flush()'); await b.wait(100);
  assert.equal(db.ref_nodes.length, 70);
  assert.equal(db.tasks[0].title, 'EDITADA');
  assert.equal(b.run('Store.pending()'), 0);
});
test('cópia offline funciona com muitas imagens', async () => {
  const db = banco(), state = {};
  db.projects.push({ id: 'p1', name: 'P' });
  for (let i = 0; i < 80; i++) db.ref_nodes.push({ id: 'n' + i, thumb: img });
  const a = await start({ cloud: db, state });
  await a.run('Store.load()'); await a.wait(80);
  state.off = true;
  const b = await start({ cloud: db, state, ls: a.ls, idb: fakeIDB(a.idb.data) });
  const d = await b.run('Store.load()');
  assert.equal(d._stale, true); assert.equal(d.ref_nodes.length, 80); assert.equal(d.projects[0].name, 'P');
});
test('fila no formato da v61 é aproveitada', async () => {
  const ls = new FakeLS(); ls.setItem('taskhub:queue:u1', JSON.stringify([{ op: 'save', table: 'tasks', row: { id: 't9', title: 'antiga' }, seq: 1, k: 'tasks:t9' }]));
  const db = banco(), a = await start({ cloud: db, ls });
  await a.wait(60);
  assert.equal(db.tasks[0].title, 'antiga');
});
test('sem IndexedDB e sem espaço, o aviso não diz que guardou', async () => {
  const db = banco(), state = { off: true }, a = await start({ cloud: db, state, idb: fakeIDB(new Map(), true) });
  a.run('var last; Store.onSync((s)=>{last=s})'); a.ctx.img = img;
  const quiet = console.error; console.error = () => {};
  a.run("for(let i=0;i<10;i++)Store.save('ref_nodes',{id:'r'+i,thumb:img})"); await a.wait(120);
  console.error = quiet;
  assert.equal(a.run('last.safe'), false);
});
test('tabela que falta no banco não derruba o app', async () => {
  const db = banco(); delete db.ref_nodes;
  const a = await start({ cloud: db }), d = await a.run('Store.load()');
  assert.equal(d.ref_nodes.length, 0); assert.equal(a.run("Store.has('ref_nodes')"), false); assert.equal(a.run("Store.has('tasks')"), true);
});
test('edição envia só os campos alterados', async () => {
  const db = banco(); db.tasks.push({ id: 't1', title: 'A', status: 'todo' });
  const a = await start({ cloud: db }); await a.run('Store.load()');
  db.tasks[0].status = 'done'; // outro aparelho concluiu
  await a.run("Store.save('tasks',{id:'t1',title:'B',status:'todo'})"); await a.wait();
  assert.deepEqual([db.tasks[0].title, db.tasks[0].status], ['B', 'done']);
});
