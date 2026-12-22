/* Taskhub: Seleção de várias tarefas (prazo, prioridade, status, projeto e exclusão em lote). */
'use strict';

S.sel = null; // null = desligado; Set com os ids = ligado
S.bulkPop = null; // menu aberto na barra: due | prio | status | move
let selLast = null;

const selTasks = () => (S.sel ? [...S.sel].map(getTask).filter(Boolean) : []);
const selVisible = () => [...app.querySelectorAll('#tasks-area .task[data-card], #tasks-area .card-t')].filter((n) => n.getClientRects().length).map((n) => n.dataset.id);
function selStart(id) { S.sel = new Set(id ? [id] : []); selLast = id || null; S.bulkPop = null; if (drawerId) closeOverlay(); render(); }
function selStop() { S.sel = null; S.bulkPop = null; selLast = null; render(); const b = document.querySelector('.sel-btn'); if (b) b.focus({ preventScroll: true }); }
function selFlip(id, range) {
  if (range && selLast) {
    const ids = selVisible(), a = ids.indexOf(selLast), b = ids.indexOf(id);
    if (a >= 0 && b >= 0) ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => S.sel.add(x));
  } else if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id);
  selLast = id;
  selPaint();
}
// Atualiza marcas e barra sem refazer a lista.
function selPaint() {
  const bar = document.getElementById('bulk');
  if (!S.sel) { if (bar) bar.remove(); document.body.classList.remove('selecting'); return; }
  document.body.classList.add('selecting');
  app.querySelectorAll('#tasks-area [data-card]').forEach((n) => {
    const on = S.sel.has(n.dataset.card), b = n.querySelector('.sel-box');
    n.classList.toggle('picked', on);
    if (b) { b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
  });
  const html = bulkBar();
  if (bar) bar.outerHTML = html.replace('class="bulk"', 'class="bulk still"');
  else document.querySelector('.shell').insertAdjacentHTML('beforeend', html);
}
// Ctrl ou Shift + clique numa tarefa já começa a seleção; com ela ligada, tocar na linha marca.
function selClick(e, el) {
  if (S.route.view !== 'project' || !el.closest('#tasks-area')) return false;
  const card = el.closest('[data-card]');
  if (!card || !['open-task', 'sel-one'].includes(el.dataset.action)) return false;
  const id = card.dataset.card;
  if (!S.sel) { if (!(e.ctrlKey || e.metaKey || e.shiftKey)) return false; e.preventDefault(); selStart(id); return true; }
  e.preventDefault();
  selFlip(id, e.shiftKey);
  return true;
}
function bulkBar() {
  if (!S.sel) return '';
  const n = S.sel.size, off = n ? '' : 'disabled', all = n && selVisible().every((x) => S.sel.has(x));
  const btn = (k, ic, l) => `<button type="button" class="bk-btn ${S.bulkPop === k ? 'on' : ''}" data-action="bulk-pop" data-value="${k}" aria-expanded="${S.bulkPop === k}" aria-label="${l}" ${off}>${icon(ic, 17)}<span>${l}</span></button>`;
  const P = S.bulkPop;
  const pop = !n ? '' : P === 'due' ? `<div class="bk-pop">${[['0', 'Hoje'], ['1', 'Amanhã'], ['7', 'Em 1 semana']].map(([v, l]) => `<button type="button" data-action="bulk-due" data-value="${v}">${l}</button>`).join('')}<label class="bk-date">Outro dia<input class="input" type="date" id="bulk-date" aria-label="Escolher prazo"></label><button type="button" data-action="bulk-due" data-value="none">Sem prazo</button></div>`
    : P === 'prio' ? `<div class="bk-pop">${[5, 4, 3, 2, 1].map((k) => `<button type="button" data-action="bulk-prio" data-value="${k}"><i class="pdot p${k}"></i>${PRIO[k]}</button>`).join('')}</div>`
    : P === 'status' ? `<div class="bk-pop">${Object.keys(STATUS).map((k) => `<button type="button" data-action="bulk-status" data-value="${k}"><i class="st-dot st-${k}"></i>${STATUS[k]}</button>`).join('')}</div>`
    : P === 'move' ? `<div class="bk-pop">${liveProjects().filter((p) => p.id !== S.route.id).map((p) => `<button type="button" data-action="bulk-move" data-value="${p.id}">${pmark(p)}${esc(pathName(p))}</button>`).join('') || '<p>Nenhum outro projeto.</p>'}</div>` : '';
  return `<div class="bulk" id="bulk" role="toolbar" aria-label="Ações para as tarefas selecionadas">${pop}
      <button type="button" class="bk-x" data-action="sel-toggle" aria-label="Sair da seleção">${icon('x', 17)}</button>
      <b aria-live="polite">${n ? `${n}<span class="bk-w"> ${n === 1 ? 'selecionada' : 'selecionadas'}</span>` : 'Toque nas tarefas'}</b>
      <button type="button" class="link-btn" data-action="sel-all">${all ? 'Nenhuma' : 'Todas'}</button><i class="bk-sep" aria-hidden="true"></i>
      ${btn('due', 'calendar', 'Prazo')}${btn('prio', 'flame', 'Prioridade')}${btn('status', 'board', 'Status')}${btn('move', 'folder', 'Projeto')}
      <button type="button" class="bk-btn danger" data-action="bulk-delete" aria-label="Excluir" ${off}>${icon('trash', 17)}<span>Excluir</span></button></div>`;
}
// Aplica a mudança em todas e oferece um único "Desfazer".
function bulkApply(text, fields, change) {
  const list = selTasks();
  if (!list.length) return;
  const prev = list.map((t) => [t, Object.fromEntries(fields.map((k) => [k, t[k]]))]);
  list.forEach(change);
  selStop();
  undoable(`${plural(list.length, 'tarefa', 'tarefas')}: ${text}`, () => { prev.forEach(([t, p]) => { if (getTask(t.id) === t) updateTask(t, p); }); refresh(); }, () => {});
}
document.addEventListener('click', (e) => {
  const el = e.target.closest && e.target.closest('[data-action]');
  if (!el) { if (S.bulkPop && !e.target.closest('#bulk')) { S.bulkPop = null; selPaint(); } return; }
  const v = el.dataset.value;
  switch (el.dataset.action) {
    case 'sheet-select': closeOverlay(); selStart(null); break;
    case 'sel-toggle': if (S.sel) selStop(); else selStart(null); break;
    case 'sel-all': { const ids = selVisible(), all = ids.length && ids.every((x) => S.sel.has(x)); S.sel = new Set(all ? [] : [...S.sel, ...ids]); selPaint(); break; }
    case 'bulk-pop': { S.bulkPop = S.bulkPop === v ? null : v; selPaint(); const b = document.querySelector(S.bulkPop ? '.bk-pop button' : `[data-action="bulk-pop"][data-value="${v}"]`); if (b) b.focus(); break; }
    case 'bulk-due': { const d = v === 'none' ? null : ymd(addDays(new Date(), Number(v))); bulkApply(d ? `prazo ${shortDate(d)}` : 'sem prazo', ['due_date'], (t) => updateTask(t, { due_date: d })); break; }
    case 'bulk-prio': bulkApply(`prioridade ${PRIO[v].toLowerCase()}`, ['priority'], (t) => updateTask(t, { priority: Number(v) })); break;
    case 'bulk-status': bulkApply(STATUS[v].toLowerCase(), ['status', 'completed_at'], (t) => setStatus(t, v)); break;
    case 'bulk-move': {
      const list = selTasks(), to = getProject(v);
      if (!to) break;
      const undo = list.map((t) => moveToProject(t, v, true));
      selStop();
      undoable(`${plural(list.length, 'tarefa movida', 'tarefas movidas')} para ${to.name}`, () => { undo.forEach((f) => f && f()); render(); }, () => {});
      break;
    }
    case 'bulk-delete': {
      const list = selTasks(), gone = new Set(list.map((t) => t.id));
      if (!list.length) break;
      S.tasks = S.tasks.filter((t) => !gone.has(t.id));
      selStop();
      undoable(`${plural(list.length, 'tarefa excluída', 'tarefas excluídas')}`, () => { S.tasks.push(...list.filter((t) => getProject(t.project_id))); render(); }, () => {
        list.forEach((t) => { logActivity('deleted', taskMsg(t), t.project_id, null); removeRow('tasks', t.id); });
      });
      break;
    }
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'bulk-date' && e.target.value >= '2000-01-01') { const d = e.target.value; bulkApply(`prazo ${shortDate(d)}`, ['due_date'], (t) => updateTask(t, { due_date: d })); }
});
