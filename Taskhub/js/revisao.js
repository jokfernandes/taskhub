/* Taskhub: Revisão semanal em passos. Cada tarefa aparece em um passo só. */
'use strict';

const RV_STEPS = [
  ['late', 'Atrasadas', 'O prazo passou. Escolha um novo dia, conclua ou tire da frente.', 'Nada atrasado.'],
  ['stale', 'Paradas', 'Sem mudança há mais de 7 dias. Ainda fazem sentido?', 'Nenhuma tarefa parada.'],
  ['wait', 'Aguardando', 'Dependem de alguém. Vale cobrar uma resposta?', 'Nada aguardando resposta.'],
  ['next', 'Próximos 7 dias', 'O que vem pela frente. Cabe na semana?', 'Nenhum prazo nos próximos 7 dias.']
];
S.rvStep = 0; S.rvPop = null; S.rvDone = false;
// "Manter" vale até a próxima semana e fica neste aparelho.
const rvKeep = (() => {
  const week = () => { const d = startOfDay(new Date()); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
  const read = () => { try { const v = JSON.parse(localStorage.getItem('taskhub:review') || 'null'); return v && v.w === week() ? v.ids : []; } catch (e) { return []; } };
  return { has: (id) => read().includes(id), set: (id, on) => lsSet('taskhub:review', JSON.stringify({ w: week(), ids: on ? [...new Set([...read(), id])] : read().filter((x) => x !== id) })) };
})();
function rvBuckets(tasks, now, kept) {
  const today = startOfDay(new Date(now)), out = { late: [], stale: [], wait: [], next: [] };
  tasks.forEach((t) => {
    if (t.status === 'done' || kept(t.id)) return;
    const diff = t.due_date ? Math.round((parseYMD(t.due_date) - today) / DAY_MS) : null;
    if (diff !== null && diff < 0) out.late.push(t);
    else if (t.status === 'waiting' || t.status === 'approval') out.wait.push(t);
    else if (!t.timer_started_at && now - Date.parse(t.updated_at) > 7 * DAY_MS) out.stale.push(t);
    else if (diff !== null && diff > 0 && diff <= 7) out.next.push(t);
  });
  out.late.sort((a, b) => a.due_date.localeCompare(b.due_date) || b.priority - a.priority);
  out.next.sort((a, b) => a.due_date.localeCompare(b.due_date) || b.priority - a.priority);
  ['stale', 'wait'].forEach((k) => out[k].sort((a, b) => a.updated_at.localeCompare(b.updated_at)));
  return out;
}
function rvRow(t, step) {
  const d = dueInfo(t), days = Math.floor((Date.now() - Date.parse(t.updated_at)) / DAY_MS), p = getProject(t.project_id);
  const note = step === 'late' ? `<span class="late">${d.diff === -1 ? 'venceu ontem' : `atrasada há ${-d.diff} dias`}</span>` : step === 'next' ? `<span>${cap(parseYMD(t.due_date).toLocaleDateString('pt-BR', { weekday: 'long' }))}, ${shortDate(t.due_date)}</span>`
    : `<span>${step === 'wait' ? `${STATUS[t.status].toLowerCase()}, ` : ''}${days < 1 ? 'mexida hoje' : `sem mudança há ${plural(days, 'dia', 'dias')}`}</span>`;
  const mon = addDays(startOfDay(new Date()), ((8 - new Date().getDay()) % 7) || 7), opts = [['Hoje', 0], ['Amanhã', 1], ['Segunda', Math.round((mon - startOfDay(new Date())) / DAY_MS)], ['Em 2 semanas', 14]].filter((x, i, a) => a.findIndex((y) => y[1] === x[1]) === i);
  const b = (act, ic, l, x) => `<button type="button" class="rv-b" data-action="${act}" data-id="${t.id}" ${x || ''}>${icon(ic, 15)}${l}</button>`;
  return `<li class="rv-row" data-flip="rv-${t.id}" data-id="${t.id}"><div class="rv-t">${pmark(p)}<div><button type="button" class="t-link" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button><small>${esc(p ? p.name : '')} · ${note}</small></div></div>
      <div class="rv-acts" role="group" aria-label="Ações para ${esc(t.title)}">${b('rv-pop', 'calendar', 'Remarcar', `aria-expanded="${S.rvPop === t.id}"`)}${b('rv-done', 'check', 'Concluir')}${b('rv-arch', 'archive', 'Arquivar')}${b('rv-keep', 'chev', 'Manter')}</div>
      ${S.rvPop === t.id ? `<div class="rv-dates" role="group" aria-label="Novo prazo">${opts.map(([l, n]) => `<button type="button" data-action="rv-date" data-id="${t.id}" data-value="${ymd(addDays(new Date(), n))}">${l}</button>`).join('')}<button type="button" data-action="rv-date" data-id="${t.id}" data-value="">Sem prazo</button><label>Outro dia<input class="input" type="date" data-rv-date="${t.id}"></label></div>` : ''}</li>`;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function rvCompare(now, before) {
  const d = now - before;
  if (!now && !before) return '';
  return d === 0 ? 'igual à semana anterior' : `${Math.abs(d)} a ${d > 0 ? 'mais' : 'menos'} que na semana anterior`;
}
function reviewView() {
  const from = addDays(startOfDay(new Date()), -6), prevFrom = addDays(from, -7);
  const fin = realTasks().filter((t) => t.status === 'done' && t.completed_at).map((t) => [t, new Date(t.completed_at)]);
  const done = fin.filter((x) => x[1] >= from).map((x) => x[0]).sort((a, b) => b.completed_at.localeCompare(a.completed_at));
  const before = fin.filter((x) => x[1] >= prevFrom && x[1] < from).length;
  const B = rvBuckets(activeTasks(), Date.now(), rvKeep.has), left = RV_STEPS.reduce((n, s) => n + B[s[0]].length, 0);
  const days = Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i), k = ymd(d); return { d, n: done.filter((t) => ymd(new Date(t.completed_at)) === k).length }; });
  const max = Math.max(1, ...days.map((x) => x.n)), top = Math.max(...days.map((x) => x.n));
  const step = S.rvStep, end = step >= RV_STEPS.length;
  const [key, title, help, none] = RV_STEPS[Math.min(step, RV_STEPS.length - 1)], items = B[key], nextName = RV_STEPS[step + 1] ? RV_STEPS[step + 1][1] : '';
  const shown = S.rvDone ? done : done.slice(0, 6);
  return `<div class="page-head"><div><h1>Revisão semanal</h1><p class="sub">${shortDate(ymd(from))} a ${shortDate(ymd(new Date()))}</p></div></div>
      <div class="rv-top">
        <div class="stat hero"><b>${done.length}</b><span>${done.length === 1 ? 'concluída' : 'concluídas'}${rvCompare(done.length, before) ? `, ${rvCompare(done.length, before)}` : ' na semana'}</span></div>
        <section class="card rv-week"><h2>Por dia</h2>
          <div class="rv-bars" role="img" aria-label="Concluídas por dia: ${days.map((x) => `${x.d.toLocaleDateString('pt-BR', { weekday: 'long' })} ${x.n}`).join(', ')}">${days.map((x) => `<div class="rv-day ${top && x.n === top ? 'best' : ''}"><b>${x.n || ''}</b><i style="height:${Math.max(4, Math.round((x.n / max) * 100))}%"></i><span>${x.d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span></div>`).join('')}</div>
        </section></div>
      <section class="card rv-guide" id="rv-guide" aria-label="Revisão em passos">
        <ol class="rv-steps">${RV_STEPS.map(([k, l], i) => `<li><button type="button" class="${i === step ? 'on' : ''} ${B[k].length ? '' : 'ok'}" data-action="rv-step" data-value="${i}" ${i === step ? 'aria-current="step"' : ''}><i aria-hidden="true">${B[k].length ? i + 1 : icon('check', 13)}</i><span>${l}</span>${B[k].length ? `<b>${B[k].length}</b>` : ''}</button></li>`).join('')}</ol>
        ${end ? `<div class="rv-end">${sym('rv-sym')}<h2>${left ? 'Você passou por todos os passos' : 'Revisão em dia'}</h2><p>${left ? `${plural(left, 'tarefa ainda espera', 'tarefas ainda esperam')} uma decisão.` : 'Tudo decidido. Boa semana.'}</p><div class="rv-nav"><button type="button" class="btn" data-action="rv-step" data-value="0">Rever desde o início</button><a class="btn primary" href="#/calendario">Abrir calendário</a></div></div>`
      : `<h2 class="rv-h" tabindex="-1">${title}${items.length ? ` <small>${items.length}</small>` : ''}</h2><p class="rv-help">${help}</p>
        ${items.length ? `<ul class="rv-list">${items.map((t) => rvRow(t, key)).join('')}</ul>` : `<div class="empty sm"><p>${none}</p></div>`}
        <div class="rv-nav">${step ? '<button type="button" class="btn" data-action="rv-step" data-value="' + (step - 1) + '">Voltar</button>' : '<span></span>'}<button type="button" class="btn primary" data-action="rv-step" data-value="${step + 1}">${nextName ? `Seguir para ${nextName.toLowerCase()}` : 'Terminar revisão'}</button></div>`}
      </section>
      <section class="card" style="margin-top:14px"><h2>Concluídas <small>${done.length}</small></h2>
        ${done.length ? `<div class="list">${shown.map((t) => taskRow(t, 'proj')).join('')}</div>${done.length > 6 ? `<button type="button" class="link-btn" data-action="rv-all" aria-expanded="${S.rvDone}">${S.rvDone ? 'Ver menos' : `Ver todas as ${done.length}`}</button>` : ''}` : '<div class="empty sm"><p>Nada concluído nos últimos 7 dias.</p></div>'}</section>
      ${timeReport()}`;
}
let rvUndo = null;
// Ação decidida: a próxima tarefa da lista recebe o foco, para seguir sem procurar.
function rvAct(id, text, fn, undo) {
  const t = getTask(id);
  if (!t) return;
  const rows = [...document.querySelectorAll('.rv-row')].map((n) => n.dataset.id), i = rows.indexOf(id), nextId = rows[i + 1] || rows[i - 1];
  if (fn(t) === false) return;
  S.rvPop = null;
  render();
  const n = (nextId && document.querySelector(`.rv-row[data-id="${nextId}"] .rv-b`)) || document.querySelector('.rv-nav .primary');
  if (n) n.focus({ preventScroll: true });
  if (rvUndo) rvUndo.finish(false); // só o último "Desfazer" fica na tela
  rvUndo = text ? undoable(text, () => { undo(t); render(); }, () => {}) : null;
}
document.addEventListener('click', (e) => {
  const el = e.target.closest && e.target.closest('[data-action]');
  if (!el) return;
  const id = el.dataset.id, v = el.dataset.value;
  switch (el.dataset.action) {
    case 'rv-step': { S.rvStep = clamp(Number(v), 0, RV_STEPS.length); S.rvPop = null; render(); const h = document.querySelector('.rv-h'); if (h) h.focus({ preventScroll: true }); const g = document.getElementById('rv-guide'); if (g && g.getBoundingClientRect().top < 0) g.scrollIntoView({ block: 'start' }); break; }
    case 'rv-all': S.rvDone = !S.rvDone; render(); break;
    case 'rv-pop': { S.rvPop = S.rvPop === id ? null : id; render(); const b = document.querySelector(S.rvPop ? '.rv-dates button' : `.rv-row[data-id="${id}"] .rv-b`); if (b) b.focus({ preventScroll: true }); break; }
    case 'rv-date': rvMove(id, v || null); break;
    case 'rv-done': { const t0 = getTask(id), old = t0 && { status: t0.status, completed_at: t0.completed_at }; rvAct(id, 'Tarefa concluída', (t) => { setStatus(t, 'done'); }, (t) => updateTask(t, old)); }; break;
    case 'rv-arch': rvAct(id, 'Tarefa arquivada', (t) => archiveTask(t, true), (t) => archiveTask(t, false)); break;
    case 'rv-keep': rvAct(id, '', (t) => rvKeep.set(t.id, true)); break;
    case 'task-archive': { const t = getTask(id); closeOverlay(); if (t && archiveTask(t, true)) { render(); undoable('Tarefa arquivada', () => { archiveTask(t, false); render(); }, () => {}); } break; }
    case 'task-restore': { const t = getTask(id); if (t && archiveTask(t, false)) { render(); if (drawerId === id) refreshDrawer(); toast('Tarefa restaurada'); } break; }
    case 'toggle-arch': S.showArch = !S.showArch; renderTasksArea(); break;
  }
});
function rvMove(id, day) {
  const t = getTask(id), old = t && t.due_date;
  rvAct(id, day ? `Remarcada para ${shortDate(day)}` : 'Prazo removido', (x) => { updateTask(x, { due_date: day }); }, (x) => updateTask(x, { due_date: old }));
}
document.addEventListener('change', (e) => { const id = e.target.dataset && e.target.dataset.rvDate; if (id && e.target.value >= '2000-01-01') rvMove(id, e.target.value); });
