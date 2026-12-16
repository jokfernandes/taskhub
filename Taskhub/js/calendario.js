/* Taskhub: Calendário semanal. Tarefas, recorrências, contas, valores a receber e marcos no mesmo lugar.
   Arrastar muda o dia; no modo Horas, muda também o horário. */
'use strict';

const CAL_CATS = [['task', 'Tarefas'], ['bill', 'Contas a pagar'], ['recv', 'A receber'], ['ms', 'Marcos']];
const calStore = (k, d) => { try { return JSON.parse(localStorage.getItem('taskhub:cal:' + k)) ?? d; } catch (e) { return d; } };
S.calShift = 0; // semanas a partir da atual
S.calMode = calStore('mode', 'days');
S.calOff = calStore('off', []);
S.calTray = calStore('tray', true);
const calMonday = (d) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));
const calWeek = () => { const m = addDays(calMonday(new Date()), S.calShift * 7); return Array.from({ length: 7 }, (_, i) => addDays(m, i)); };
const calHours = () => S.calMode === 'hours' && !(window.matchMedia && matchMedia('(max-width: 860px)').matches);

// Tudo o que cai entre dois dias: [{ kind, id, day, time, title, color, done, amount }]
function calItems(from, to) {
  const out = [], inside = (d) => d >= from && d <= to, today = ymd(new Date());
  activeTasks().forEach((t) => { if (t.due_date && inside(t.due_date)) out.push({ kind: 'task', id: t.id, day: t.due_date, time: t.due_time || '', title: t.title, done: t.status === 'done', late: t.status !== 'done' && t.due_date < today, prio: t.priority, p: getProject(t.project_id) }); });
  templates().forEach((t) => {
    const r = t.recurrence;
    if (r.paused || !t.recur_next || inArchive(t)) return;
    for (let d = t.recur_next, i = 0; d && d <= to && i < 400 && !(r.until && d > r.until); d = nextOcc(r, d), i++) if (d >= from && d > today) out.push({ kind: 'task', rec: true, id: t.id, day: d, time: t.due_time || '', title: t.title, prio: t.priority, p: getProject(t.project_id) });
  });
  // Contas: o mês da semana e os anteriores, por causa dos pagamentos agendados.
  const m1 = to.slice(0, 7);
  for (let i = -3; i <= 0; i++) {
    const m = addMonths(m1, i);
    finEntries(m).forEach((e) => {
      const day = finDueYMD(e, m), recv = e.it.kind === 'receivable';
      if (!inside(day) || (recv && !(e.amount > 0))) return;
      out.push({ kind: recv ? 'recv' : 'bill', id: e.it.id, key: `${e.it.id}:${m}`, day, time: '', title: e.it.name, done: e.paid, late: !e.paid && day < today && !recv, amount: e.amount, left: e.paid ? 0 : Math.max(0, e.amount - (e.got || 0)), card: e.it.kind === 'card' });
    });
  }
  S.milestones.forEach((m) => { const p = getProject(m.project_id); if (m.due_date && inside(m.due_date) && p && !isArchived(p)) out.push({ kind: 'ms', id: m.id, day: m.due_date, time: '', title: m.title, p }); });
  const rank = { ms: 0, task: 1, bill: 2, recv: 3 };
  return out.sort((a, b) => a.day.localeCompare(b.day) || (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.time || '99').localeCompare(b.time || '99') || rank[a.kind] - rank[b.kind] || (b.prio || 0) - (a.prio || 0));
}
function calItem(x, tray) {
  const drag = x.kind === 'task' && !x.rec, act = x.kind === 'task' ? `data-action="open-task" data-id="${x.id}"` : x.kind === 'ms' ? `data-action="cal-go" data-value="#/p/${x.p.id}" data-id="${x.id}"` : `data-action="cal-go" data-value="#/financas${x.card || x.kind === 'recv' ? `/item/${x.id}` : ''}" data-id="${x.key}"`;
  const sub = [x.time ? hourText(x.time) : '', x.amount != null ? money(x.amount) : '', x.kind === 'ms' ? 'Marco' : '', x.rec ? 'Recorrente' : '', tray || ''].filter(Boolean).join(', ');
  return `<button type="button" class="cal-it c-${x.kind} ${x.rec ? 'rec' : ''} ${x.done ? 'done' : ''} ${x.late ? 'late' : ''}" ${act} data-kind="${x.rec ? 'rec' : x.kind}" ${drag ? 'data-cal-drag aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"' : ''} title="${esc(x.title)}">${x.p && x.kind !== 'ms' ? pmark(x.p) : x.done ? icon('check', 13) : ''}<span><b>${esc(x.title)}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
}
function calSum(items) {
  const open = items.filter((x) => x.kind === 'task' && !x.done).length, pay = items.filter((x) => x.kind === 'bill').reduce((n, x) => n + x.left, 0), inn = items.filter((x) => x.kind === 'recv').reduce((n, x) => n + x.left, 0);
  return [open ? plural(open, 'tarefa', 'tarefas') : '', pay ? `<span class="s-bill">${money(pay)}</span>` : '', inn ? `<span class="s-recv">+ ${money(inn)}</span>` : ''].filter(Boolean).join(' ');
}
function calendarView() {
  const days = calWeek(), from = ymd(days[0]), to = ymd(days[6]), today = ymd(new Date()), all = calItems(from, to), hours = calHours();
  const on = (k) => !S.calOff.includes(k), items = all.filter((x) => on(x.kind)), by = (d) => items.filter((x) => x.day === ymd(d));
  const range = days[0].getMonth() === days[6].getMonth() ? `${days[0].getDate()} a ${days[6].getDate()} de ${days[6].toLocaleDateString('pt-BR', { month: 'long' })}` : `${shortDate(from)} a ${shortDate(to)}`;
  const tray = activeTasks().filter((t) => t.status !== 'done' && (!t.due_date || (t.due_date < today && (t.due_date < from || t.due_date > to)))).sort((a, b) => (a.due_date ? 0 : 1) - (b.due_date ? 0 : 1) || b.priority - a.priority);
  const head = (d) => { const k = ymd(d); return `<span class="cal-wd">${d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span><b>${d.getDate()}</b><button type="button" class="icon-btn sm cal-add" data-action="cal-add" data-value="${k}" aria-label="Nova tarefa em ${d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}" title="Nova tarefa">${icon('plus', 15)}</button>`; };
  const cls = (d) => `${ymd(d) === today ? 'today' : ''} ${ymd(d) < today ? 'past' : ''} ${d.getDay() % 6 === 0 ? 'wend' : ''}`;
  let grid;
  if (hours) {
    const t = items.filter((x) => x.time).map((x) => +x.time.slice(0, 2)), h0 = Math.min(8, ...t), h1 = Math.max(19, ...t), now = new Date().getHours();
    const cell = (d, h) => { const k = ymd(d), hh = String(h).padStart(2, '0'); return `<div class="cal-cell ${cls(d)} ${k === today && h === now ? 'now' : ''}" data-cal-day="${k}" data-cal-hour="${hh}">${by(d).filter((x) => x.time && +x.time.slice(0, 2) === h).map((x) => calItem(x)).join('')}</div>`; };
    grid = `<div class="cal cal-h"><div class="cal-hr"></div>${days.map((d) => `<div class="cal-head ${cls(d)}">${head(d)}<small>${calSum(by(d)) || '&nbsp;'}</small></div>`).join('')}
      <div class="cal-hr">Dia</div>${days.map((d) => `<div class="cal-cell all ${cls(d)}" data-cal-day="${ymd(d)}" data-cal-hour="">${by(d).filter((x) => !x.time).map((x) => calItem(x)).join('')}</div>`).join('')}
      ${Array.from({ length: h1 - h0 + 1 }, (_, i) => h0 + i).map((h) => `<div class="cal-hr">${h}h</div>${days.map((d) => cell(d, h)).join('')}`).join('')}</div>`;
  } else grid = `<div class="cal cal-d">${days.map((d) => { const L = by(d); return `<section class="cal-col ${cls(d)}" id="cal-${ymd(d)}" data-cal-day="${ymd(d)}" aria-label="${d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}"><header class="cal-head">${head(d)}<small>${calSum(L) || (L.length ? '' : 'Livre')}</small></header><div class="cal-list">${L.map((x) => calItem(x)).join('')}</div></section>`; }).join('')}</div>`;
  return `<div class="page-head"><div><h1>Calendário</h1><p class="sub">${range}</p></div></div>
      <div class="cal-bar">
        <div class="cal-nav"><button type="button" class="icon-btn" data-action="cal-shift" data-value="-1" aria-label="Semana anterior">${icon('chevL', 18)}</button><button type="button" class="btn" data-action="cal-shift" data-value="0" ${S.calShift ? '' : 'disabled'}>Esta semana</button><button type="button" class="icon-btn" data-action="cal-shift" data-value="1" aria-label="Próxima semana">${icon('chev', 18)}</button></div>
        <div class="cal-cats" role="group" aria-label="O que mostrar">${CAL_CATS.map(([k, l]) => { const n = all.filter((x) => x.kind === k).length; return `<button type="button" class="c-${k} ${on(k) ? 'on' : ''}" data-action="cal-cat" data-value="${k}" aria-pressed="${on(k)}"><i aria-hidden="true"></i>${l}${n ? `<span>${n}</span>` : ''}</button>`; }).join('')}</div>
        <div class="segmented cal-mode" role="group" aria-label="Como ver">${[['days', 'Dias'], ['hours', 'Horas']].map(([k, l]) => `<button type="button" class="${S.calMode === k ? 'on' : ''}" data-action="cal-mode" data-value="${k}" aria-pressed="${S.calMode === k}">${l}</button>`).join('')}</div>
      </div>
      <nav class="cal-strip" aria-label="Dias da semana">${days.map((d) => { const L = by(d); return `<button type="button" class="${cls(d)}" data-action="cal-jump" data-value="${ymd(d)}"><span>${d.toLocaleDateString('pt-BR', { weekday: 'narrow' })}</span><b>${d.getDate()}</b><i>${['task', 'bill', 'recv', 'ms'].filter((k) => L.some((x) => x.kind === k)).slice(0, 3).map((k) => `<em class="c-${k}"></em>`).join('')}</i></button>`; }).join('')}</nav>
      ${tray.length && on('task') ? `<div class="cal-tray ${S.calTray ? 'open' : ''}"><button type="button" class="group-head" data-action="cal-tray" aria-expanded="${S.calTray}"><span class="chev ${S.calTray ? 'open' : ''}">${icon('chev', 15)}</span>Para encaixar <span class="n">${tray.length}</span></button>${S.calTray ? `<div class="cal-tray-l">${tray.slice(0, 20).map((t) => calItem({ kind: 'task', id: t.id, title: t.title, p: getProject(t.project_id), late: !!t.due_date, time: '' }, t.due_date ? `venceu ${shortDate(t.due_date)}` : '')).join('')}</div>` : ''}</div>` : ''}
      ${grid}`;
}
// Janela estreita: a semana rola para o lado. Começa no dia de hoje e guarda a posição entre os desenhos.
let calX = null;
function calAfterRender() {
  const el = document.querySelector('.cal');
  if (!el) { calX = null; return; }
  if (el.scrollWidth <= el.clientWidth + 2) return;
  if (calX === null) { const t = el.querySelector('.today'); calX = t ? Math.max(0, t.offsetLeft - el.offsetLeft - 60) : 0; }
  el.scrollLeft = calX;
  el.addEventListener('scroll', () => { calX = el.scrollLeft; }, { passive: true });
}
// Muda dia (e horário, quando hour não é undefined) com "Desfazer".
let calUndo = null;
function calMove(id, day, hour, ghost) {
  const t = getTask(id);
  if (!t) return;
  let time = t.due_time || null;
  if (hour !== undefined) time = hour ? `${hour}:${time && time.slice(0, 2) === hour ? time.slice(3, 5) : '00'}` : null;
  if (t.due_date === day && (t.due_time || null) === time) return;
  if (time && time !== t.due_time && !need14()) return;
  const old = { due_date: t.due_date, ...(t.due_time !== undefined ? { due_time: t.due_time } : {}) };
  updateTask(t, { due_date: day, ...(has14() && (time || t.due_time) ? { due_time: time } : {}) });
  render();
  const el = app.querySelector(`.cal-it[data-kind="task"][data-id="${id}"]`);
  if (el) {
    el.focus({ preventScroll: true });
    if (ghost && !motionOff()) { const r = el.getBoundingClientRect(); el.getAnimations().forEach((a) => a.cancel()); el.animate([{ transform: `translate(${ghost.left - r.left}px, ${ghost.top - r.top}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' }); }
  }
  if (drawerId === id) refreshDrawer();
  if (calUndo) calUndo.finish(false);
  calUndo = undoable(`Remarcada para ${shortDate(day)}${time ? `, ${hourText(time)}` : ''}`, () => { updateTask(t, old); render(); if (drawerId === id) refreshDrawer(); }, () => {});
}
document.addEventListener('click', (e) => {
  const el = e.target.closest && e.target.closest('[data-action]');
  if (!el) return;
  const v = el.dataset.value, keep = (k, x) => lsSet('taskhub:cal:' + k, JSON.stringify(x));
  const again = (sel) => { const b = document.querySelector(sel); if (b) b.focus({ preventScroll: true }); };
  switch (el.dataset.action) {
    case 'cal-shift': { S.calShift = v === '0' ? 0 : S.calShift + Number(v); calX = S.calShift ? 0 : null; render(); const c = document.querySelector('.cal'); if (c && Number(v) && !motionOff()) c.animate([{ opacity: 0, transform: `translateX(${Number(v) * 24}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' }); again(`[data-action="cal-shift"][data-value="${v}"]`); break; }
    case 'cal-cat': S.calOff = S.calOff.includes(v) ? S.calOff.filter((x) => x !== v) : [...S.calOff, v]; keep('off', S.calOff); render(); again(`[data-action="cal-cat"][data-value="${v}"]`); break;
    case 'cal-mode': S.calMode = v; keep('mode', v); render(); again(`[data-action="cal-mode"][data-value="${v}"]`); break;
    case 'cal-tray': S.calTray = !S.calTray; keep('tray', S.calTray); render(); again('[data-action="cal-tray"]'); break;
    case 'cal-add': newTaskSheet({ due: v }); break;
    case 'cal-go': location.hash = v; break;
    case 'cal-jump': { const s = document.getElementById('cal-' + v); if (s) s.scrollIntoView({ block: 'start', behavior: motionOff() ? 'auto' : 'smooth' }); break; }
  }
});
// Clique duplo num horário vazio cria a tarefa ali.
document.addEventListener('dblclick', (e) => { const c = e.target.classList && e.target.classList.contains('cal-cell') && e.target; if (c) newTaskSheet({ due: c.dataset.calDay, time: has14() ? (c.dataset.calHour ? `${c.dataset.calHour}:00` : '') : '' }); });
// Teclado: Alt + setas mudam o dia e, no modo Horas, o horário.
document.addEventListener('keydown', (e) => {
  const el = e.altKey && e.target.closest && e.target.closest('[data-cal-drag]');
  if (!el || !/^Arrow/.test(e.key)) return;
  const t = getTask(el.dataset.id), side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
  if (!t) return;
  if (side) { e.preventDefault(); const day = t.due_date ? ymd(addDays(parseYMD(t.due_date), side)) : ymd(new Date()), off = Math.round((calMonday(parseYMD(day)) - calMonday(new Date())) / (7 * DAY_MS)); S.calShift = off; calMove(t.id, day); }
  else if (calHours() && t.due_date) { e.preventDefault(); const h = t.due_time ? +t.due_time.slice(0, 2) + (e.key === 'ArrowUp' ? -1 : 1) : 9; calMove(t.id, t.due_date, h < 0 || h > 23 ? '' : String(h).padStart(2, '0')); }
});
// Arrastar: direto com o mouse, segurando com o dedo.
let calD = null;
const calStop = () => { if (!calD) return; clearTimeout(calD.hold); if (calD.ghost) calD.ghost.remove(); if (calD.el) calD.el.classList.remove('lifting'); document.querySelectorAll('.cal-over').forEach((n) => n.classList.remove('cal-over')); document.body.classList.remove('cal-dragging'); if (calD.on) dragId = null; calD = null; };
function calLift() {
  const r = calD.el.getBoundingClientRect(), g = calD.el.cloneNode(true);
  calD.on = true; dragId = calD.el.dataset.id;
  g.removeAttribute('data-id'); g.classList.add('cal-ghost'); g.style.width = r.width + 'px'; g.style.left = r.left + 'px'; g.style.top = r.top + 'px';
  document.body.appendChild(g); calD.ghost = g; calD.el.classList.add('lifting'); document.body.classList.add('cal-dragging');
  if (calD.touch && navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
}
document.addEventListener('pointerdown', (e) => {
  const el = e.button === 0 && e.target.closest && e.target.closest('[data-cal-drag]');
  if (!el || calD) return;
  calD = { el, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType === 'touch', on: false };
  if (calD.touch) calD.hold = setTimeout(() => { if (calD && !calD.on) calLift(); }, 380);
});
document.addEventListener('pointermove', (e) => {
  if (!calD || e.pointerId !== calD.id) return;
  const dx = e.clientX - calD.x, dy = e.clientY - calD.y;
  if (!calD.on) { if (Math.hypot(dx, dy) < 6) return; if (calD.touch) { calStop(); return; } calLift(); }
  calD.ghost.style.transform = `translate(${dx}px, ${dy}px) scale(1.02)`;
  const under = document.elementFromPoint(e.clientX, e.clientY), to = under && under.closest('[data-cal-day]');
  if (to !== calD.to) { if (calD.to) calD.to.classList.remove('cal-over'); if (to) to.classList.add('cal-over'); calD.to = to; }
  const edge = e.clientY < 90 ? -14 : e.clientY > window.innerHeight - 110 ? 14 : 0; // perto da borda, a página acompanha
  if (edge) window.scrollBy(0, edge);
});
document.addEventListener('pointerup', (e) => {
  if (!calD || e.pointerId !== calD.id) return;
  const { on, to, el, ghost } = calD, r = ghost && ghost.getBoundingClientRect(), id = el.dataset.id;
  calStop();
  if (!on) return;
  const block = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; // o clique que encerra o arrasto não abre a tarefa
  window.addEventListener('click', block, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', block, { capture: true }), 60);
  if (to) calMove(id, to.dataset.calDay, to.dataset.calHour, r);
});
document.addEventListener('pointercancel', calStop);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && calD && calD.on) { e.stopPropagation(); calStop(); } }, { capture: true });
document.addEventListener('touchmove', (e) => { if (calD && calD.on) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (calD && calD.touch) e.preventDefault(); });
if (window.matchMedia) matchMedia('(max-width: 860px)').addEventListener('change', () => { if (S.route.view === 'calendar' && !S.loading) render(); });
