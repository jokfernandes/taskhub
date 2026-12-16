// Calendário: dias mostrados em cada modo e navegação (v68). Hoje, nos testes: quarta, 16/12/2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './apoio.mjs';

process.env.TZ = 'America/Sao_Paulo';
const open = () => load({ now: '2026-12-16T12:00:00-03:00' });

test('calendário abre no mês, com semanas inteiras', () => {
  const a = open();
  assert.equal(a.run('S.calMode'), 'month');
  assert.deepEqual(a.json('(() => { const d = calDays(); return [ymd(d[0]), ymd(d[d.length - 1]), d.length]; })()'), ['2026-11-30', '2027-01-03', 35]);
  a.run("S.calAt='2027-02-10'"); assert.equal(a.run('calDays().length'), 28); // fevereiro de 2027 cabe em quatro semanas
  a.run("S.calAt='2027-05-10'"); assert.equal(a.run('calDays().length'), 42);
});
test('calendário: anda por mês ou por semana e volta para hoje', () => {
  const a = open();
  a.run('calShiftBy(1)'); assert.equal(a.run('S.calAt'), '2027-01-01');
  a.run('calShiftBy(-1)'); assert.equal(a.run('S.calAt'), null);
  a.run("S.calMode='days'; calShiftBy(1)"); assert.equal(a.run('ymd(calDays()[0])'), '2026-12-21');
  a.run("S.calAt=null; S.calMode='list'"); assert.equal(a.run('calDays().length'), 31);
});
