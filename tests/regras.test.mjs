// Dinheiro, recorrência e cronômetro. Rodar na raiz: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './apoio.mjs';

process.env.TZ = 'America/Sao_Paulo';
const app = load({ now: '2026-12-16T12:00:00-03:00' });

test('parseMoney entende milhar e centavos', () => {
  const cases = { '1.500': 1500, '1.500,50': 1500.5, 'R$ 2.000': 2000, '10,5': 10.5, '10.50': 10.5, '1500': 1500, abc: null, '': null };
  for (const [k, v] of Object.entries(cases)) assert.equal(app.run(`parseMoney(${JSON.stringify(k)})`), v, k);
});
test('recorrência: dias úteis, semana, mês curto e intervalo', () => {
  assert.equal(app.run("nextOcc({freq:'weekdays'}, '2026-12-18')"), '2026-12-21');
  assert.equal(app.run("nextOcc({freq:'weekly',days:[1,4]}, '2026-12-17')"), '2026-12-21');
  assert.equal(app.run("nextOcc({freq:'monthly',day:31}, '2027-01-31')"), '2027-02-28');
  assert.equal(app.run("nextOcc({freq:'monthly',day:31}, '2027-02-28')"), '2027-03-31');
  assert.equal(app.run("nextOcc({freq:'daily',interval:3}, '2026-12-30')"), '2027-01-02');
});
test('recorrência gera só a ocorrência mais recente e não duplica', () => {
  const a = load({ now: '2026-12-16T12:00:00-03:00' });
  a.run("S.loading=false; var p=createProject({name:'P'}); createTemplate(p.id,{title:'Diária',priority:3,rec:{freq:'daily',interval:1,days:[]},start:'2026-12-10'}); runRecurrences(); runRecurrences();");
  assert.deepEqual(a.json("realTasks().map(t=>t.due_date)"), ['2026-12-16']);
});
test('totais do mês: atrasado fica à parte e recebível não vira gasto', () => {
  const a = load({ now: '2026-12-16T12:00:00-03:00' });
  a.run(`S.finItems=[{id:'a',kind:'bill',name:'Aluguel',amount:1000,due_day:10,start_month:'2026-11',installments:null,created_at:'2026-11-01'},{id:'b',kind:'receivable',name:'Salário',amount:3000,due_day:5,start_month:'2026-12',installments:null,created_at:'2026-12-01'}]; S.finPays=[];`);
  const t = a.json("finTotals(finMonthList('2026-12').filter(e=>!e.overdue))");
  assert.equal(t.out, 1000); assert.equal(t.inn, 3000);
  assert.equal(a.run("finMonthList('2026-12').filter(e=>e.overdue).length"), 1);
});
test('marcar como paga não mexe no saldo', () => {
  const a = load({ now: '2026-12-16T12:00:00-03:00' });
  a.run(`S.finItems=[{id:'c',kind:'account',name:'Banco',amount:500},{id:'a',kind:'bill',name:'Luz',amount:100,due_day:10,start_month:'2026-12',created_at:'2026-12-01'}]; S.finPays=[]; finToggle('a');`);
  assert.equal(a.run("finItem('c').amount"), 500);
  assert.equal(a.run("finPay('a','2026-12').paid"), true);
});
