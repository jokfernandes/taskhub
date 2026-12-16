// Próximos meses de Finanças e animação do dia concluído (v70). Hoje, nos testes: quarta, 16/12/2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './apoio.mjs';

process.env.TZ = 'America/Sao_Paulo';
const open = () => {
  const a = load({ now: '2026-12-16T12:00:00-03:00' });
  a.run(`S.loading=false; S.finItems=[{id:'c',kind:'account',name:'Banco',amount:1000},
    {id:'s',kind:'receivable',name:'Salário',amount:3000,due_day:5,start_month:'2026-12',created_at:'2026-12-01'},
    {id:'a',kind:'bill',name:'Aluguel',amount:1200,due_day:10,start_month:'2026-11',created_at:'2026-11-01'},
    {id:'d',kind:'debt',name:'Notebook',amount:400,due_day:22,start_month:'2026-11',installments:4,created_at:'2026-11-01'},
    {id:'k',kind:'card',name:'Cartão',amount:0,due_day:17,start_month:'2026-12',created_at:'2026-12-01'}];
    S.finLines=[{id:'l',item_id:'k',name:'Monitor',amount:200,start_month:'2026-12',installments:2,splits:[{n:'Ana',v:50,pct:true}],note:''}];
    S.finPays=[{id:'1',item_id:'a',month:'2026-12',paid:true,amount:null},{id:'2',item_id:'s',month:'2026-12',paid:true,amount:null},{id:'3',item_id:'a',month:'2026-11',paid:true,amount:null}]; S.finRecs=[];`);
  return a;
};
test('saldo previsto não conta de novo o que já foi pago ou recebido', () => {
  const a = open(), c = a.json("planData('2026-12', 4).cols.map(c=>c.bal)");
  // dez: 1000 + 100 (Ana) − 400 (dez) − 400 (nov, atrasada) − 200 (cartão) = 100; jan: +3000 + 100 − 1200 − 400 − 200 = 1400
  assert.deepEqual(c, [100, 1400, 2800, 4600]);
  assert.deepEqual(a.json("['2026-12','2027-01','2027-02','2027-03'].map(m=>finForecast(m,1000))"), c);
});
test('começar em outro mês não pula os do meio, e mês passado não tem saldo', () => {
  const a = open();
  assert.equal(a.run("planData('2027-03', 3).cols[0].bal"), 4600);
  assert.deepEqual(a.json("planData('2026-11', 2).cols.map(c=>c.bal)"), [null, 100]);
});
test('as linhas fecham com os totais em todos os meses', () => {
  const a = open();
  const r = a.json(`(() => { const D=planData('2026-12',6); return D.cols.map((c,i)=>{const s=(f)=>D.groups.filter(f).reduce((t,g)=>t+g.sum[i],0); return [s(g=>g.k==='in')===c.inn, s(g=>g.k!=='in')===c.out];}); })()`);
  assert.ok(r.flat().every(Boolean), JSON.stringify(r));
});
test('última parcela aparece no mês certo, com a minha parte', () => {
  assert.deepEqual(open().json("planData('2026-12',6).ends.map(x=>[x.name,x.m,x.v])"), [['Monitor', '2027-01', 100], ['Notebook', '2027-02', 400]]);
});
test('dia concluído: dispara por qualquer caminho e só quando Hoje fica vazio', () => {
  const a = load({ now: '2026-12-16T12:00:00-03:00' });
  a.run(`S.loading=false; var calls=[]; dayWin=(hot)=>calls.push([hot, activeTasks().filter(inToday).length]);
    var p=createProject({name:'P'}); createTask(p.id,'A',{due_date:'2026-12-16'}); createTask(p.id,'B',{}); createTask(p.id,'C',{status:'doing'}); createTask(p.id,'D',{due_date:'2026-12-20'});
    var g=(n)=>S.tasks.find(t=>t.title===n);`);
  assert.equal(a.run('activeTasks().filter(inToday).length'), 2);
  a.run("setStatus(g('A'),'done'); setStatus(g('B'),'done'); setStatus(g('C'),'waiting')");
  assert.deepEqual(a.json('calls.map(c=>c[0])'), [true, false]);
  assert.equal(a.run('activeTasks().filter(inToday).length'), 0);
});
