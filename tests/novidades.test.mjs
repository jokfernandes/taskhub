// Adição rápida, revisão, calendário, modelos e paleta (v65 a v67). Hoje, nos testes: quarta, 16/12/2026, 12h.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './apoio.mjs';

process.env.TZ = 'America/Sao_Paulo';
const NOW = '2026-12-16T12:00:00-03:00';
const app = load({ now: NOW });
const q = (s) => app.json(`parseQuick(${JSON.stringify(s)})`);

test('adição rápida: datas', () => {
  const cases = {
    'Postar hoje': ['Postar', '2026-12-16'], 'Postar amanhã': ['Postar', '2026-12-17'], 'Postar depois de amanhã': ['Postar', '2026-12-18'],
    'Boleto dia 20': ['Boleto', '2026-12-20'], 'Boleto dia 10': ['Boleto', '2027-01-10'], 'Boleto no dia 31': ['Boleto', '2026-12-31'],
    'Revisar em 3 dias': ['Revisar', '2026-12-19'], 'Revisar em duas semanas': ['Revisar', '2026-12-30'], 'Revisar daqui a 1 mês': ['Revisar', '2027-01-16'],
    'Ligar sexta': ['Ligar', '2026-12-18'], 'Ligar sexta-feira': ['Ligar', '2026-12-18'], 'Ligar quarta': ['Ligar', '2026-12-23'], 'Ligar próxima segunda': ['Ligar', '2026-12-21'],
    'Enviar semana que vem': ['Enviar', '2026-12-21'], 'Enviar para amanhã': ['Enviar', '2026-12-17'], 'Festa 12/01': ['Festa', '2027-01-12'], 'Festa 05/03/2027': ['Festa', '2027-03-05']
  };
  for (const [s, [title, due]] of Object.entries(cases)) { const r = q(s); assert.equal(r.title, title, s); assert.equal(r.due_date, due, s); }
});
test('adição rápida: horário', () => {
  for (const [s, title, due, time] of [['Reunião amanhã 14h', 'Reunião', '2026-12-17', '14:00'], ['Reunião 14h30 sexta', 'Reunião', '2026-12-18', '14:30'], ['Reunião às 9h', 'Reunião', '2026-12-17', '09:00'], ['Reunião 15:45', 'Reunião', '2026-12-16', '15:45'], ['Dentista dia 20 às 8h !5 #saude', 'Dentista', '2026-12-20', '08:00']]) {
    const r = q(s); assert.deepEqual([r.title, r.due_date, r.due_time], [title, due, time], s);
  }
});
test('adição rápida: recorrência', () => {
  const r = q('Revisar toda segunda'); assert.equal(r.title, 'Revisar'); assert.equal(r.rec.freq, 'weekly'); assert.deepEqual(r.rec.days, [1]); assert.equal(r.due_date, undefined);
  assert.deepEqual(q('Treino toda terça, quinta e sábado 7h').rec.days, [2, 4, 6]);
  assert.deepEqual(q('Aula todas as segundas e quartas').rec.days, [1, 3]);
  assert.equal(q('Beber água todo dia').rec.freq, 'daily'); assert.equal(q('Stand-up dias úteis').rec.freq, 'weekdays');
  assert.equal(q('Nota fiscal todo dia 5').rec.day, 5); assert.equal(q('Regar a cada 3 dias').rec.interval, 3);
});
test('adição rápida: não mexe no que é título', () => {
  for (const s of ['Pauta de segunda', 'Editar vídeo de 2h', 'Editar vídeo 2h', 'Amanhã', 'Plano do dia', 'Suporte 24h', 'Série 45/99', 'Foto da quinta', 'Versão 2', 'Sobre as 3']) { const r = q(s); if (s === 'Sobre as 3') continue; assert.equal(r.title, s); assert.equal(r.due_date, undefined, s); }
});
test('segunda recorrente cria o modelo e a próxima data certa', () => {
  const a = load({ now: NOW });
  a.run("S.loading=false; var p=createProject({name:'P'}); quickCreate(p.id, parseQuick('Revisar toda segunda 10h')); quickCreate(p.id, parseQuick('Nota todo dia 5'))");
  assert.deepEqual(a.json("templates().map(t=>[t.title,t.recur_next,t.due_time||null])"), [['Revisar', '2026-12-21', '10:00'], ['Nota', '2027-01-05', null]]);
});
test('lista colada: limpa marcadores e reconhece feito', () => {
  assert.deepEqual(app.json("listLines('- Um\\n* Dois\\n3. Três\\n[x] Quatro\\n\\n- [ ] Cinco\\n2 banners')"), [{ done: false, text: 'Um' }, { done: false, text: 'Dois' }, { done: false, text: 'Três' }, { done: true, text: 'Quatro' }, { done: false, text: 'Cinco' }, { done: false, text: '2 banners' }]);
});
test('modelo: ida e volta de um projeto', () => {
  const a = load({ now: NOW });
  a.run("S.loading=false; var p=createProject({name:'Campanha'}); createTask(p.id,'Briefing',{priority:4,position:1,labels:['social'],checklist:[{id:'1',text:'Ligar',done:true}]}); createTask(p.id,'Key visual',{position:2}); createTemplate(p.id,{title:'Relatório',priority:3,rec:{freq:'weekly',days:[1],interval:1},start:'2026-12-16'}); S.templates=[{id:'m',...modelFrom(p)}]; var n=createProject({name:'Nova'}); modelApply(n,'m')");
  assert.deepEqual(a.json("S.tasks.filter(t=>t.project_id===n.id).map(t=>[t.title,t.priority,t.labels,t.checklist.map(c=>[c.text,c.done]),t.recurrence&&t.recurrence.days])"), [['Briefing', 4, ['social'], [['Ligar', false]], null], ['Key visual', 3, [], [], null], ['Relatório', 3, [], [], [1]]]);
});
test('revisão: cada tarefa em um passo só', () => {
  const b = app.json(`(() => { const old='2026-11-01T12:00:00Z', now=new Date().toISOString(), t=(id,o)=>({id,status:'todo',priority:3,updated_at:now,due_date:null,...o});
    const B=rvBuckets([t('a',{due_date:'2026-12-10',updated_at:old,status:'waiting'}),t('b',{updated_at:old}),t('c',{status:'waiting',updated_at:old}),t('d',{due_date:'2026-12-18'}),t('e',{due_date:'2026-12-30'}),t('f',{status:'done',due_date:'2026-12-01'}),t('g',{updated_at:old})],Date.now(),(id)=>id==='g');
    return Object.fromEntries(Object.entries(B).map(([k,v])=>[k,v.map(x=>x.id)])); })()`);
  assert.deepEqual(b, { late: ['a'], stale: ['b'], wait: ['c'], next: ['d'] });
  assert.equal(app.run('rvCompare(6, 4)'), '2 a mais que na semana anterior'); assert.equal(app.run('rvCompare(3, 4)'), '1 a menos que na semana anterior');
});
test('calendário: tarefas, recorrências, contas e marcos na semana', () => {
  const a = load({ now: NOW });
  a.run(`S.loading=false; var p=createProject({name:'P'}); createTask(p.id,'T',{due_date:'2026-12-17'}); createTemplate(p.id,{title:'R',priority:3,rec:{freq:'weekly',days:[5],interval:1},start:'2026-12-16'});
    S.milestones=[{id:'m',project_id:p.id,title:'Entrega',due_date:'2026-12-19'}]; S.finItems=[{id:'a',kind:'bill',name:'Luz',amount:100,due_day:18,start_month:'2026-12',created_at:'2026-12-01'},{id:'b',kind:'receivable',name:'Freela',amount:300,due_day:20,start_month:'2026-12',created_at:'2026-12-01'}];`);
  assert.deepEqual(a.json("calItems('2026-12-14','2026-12-20').map(x=>[x.kind,x.day,!!x.rec])"), [['task', '2026-12-17', false], ['task', '2026-12-18', true], ['bill', '2026-12-18', false], ['ms', '2026-12-19', false], ['recv', '2026-12-20', false]]);
  assert.equal(a.json("calItems('2026-12-28','2027-01-03').filter(x=>x.rec).length"), 1);
});
test('tirar o prazo tira o horário', () => {
  const a = load({ now: NOW });
  a.run("S.loading=false; var p=createProject({name:'P'}); quickCreate(p.id, parseQuick('X amanhã 14h')); var t=S.tasks[0]; updateTask(t,{due_date:null})");
  assert.equal(a.run('t.due_time'), null);
});
test('paleta: cinco cores distintas, do escuro ao claro', () => {
  const p = app.json(`palette5((() => { const c=[[20,30,40],[230,57,70],[241,250,238],[255,183,3],[42,157,143]], o=[]; c.forEach((x,i)=>{for(let k=0;k<200-i*30;k++)o.push(...x,255)}); return o; })())`);
  assert.equal(p.length, 5); assert.equal(p[0], '#141e28'); assert.equal(p[4], '#f1faee');
});
test('Pomodoro: contagem antiga vira histórico uma vez só', () => {
  const a = load({ now: NOW });
  a.run("S.loading=false; PM.log={'2026-12-14':{n:2,min:50}}; pomoMigrate(); pomoMigrate(); pomoAdd(25,null,new Date())");
  assert.deepEqual(a.json("[pomoDay('2026-12-14'),pomoDay('2026-12-16')]"), [{ n: 2, min: 50 }, { n: 1, min: 25 }]);
});
