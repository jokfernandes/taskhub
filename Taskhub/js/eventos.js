/* Taskhub: Eventos (cliques, formulários, teclado, arrastar). */
'use strict';

/* ---------- eventos ---------- */
function addLabel(t, raw) {
  const v = raw.trim().replace(/,+$/, '').slice(0, 24);
  if (!v || t.labels.includes(v)) return;
  updateTask(t, { labels: [...t.labels, v] });
}
function afterTaskChange(id) {
  refresh();
  markOpen();
  if (drawerId && (!id || drawerId === id)) refreshDrawer();
}
const reduceMotion = () => motionOff();
let lastDoneUndo = null;
// Conclui/reabre. Ao concluir numa lista, a linha desliza para fora antes de ir para "Concluídas".
function toggleTask(id, row) {
  const t = getTask(id);
  if (!t) return;
  const go = () => {
    const finishing = t.status !== 'done';
    const prev = { status: t.status, completed_at: t.completed_at };
    const today = ymd(new Date()), forToday = (x) => x.status === 'doing' || (x.due_date && x.due_date <= today);
    const wasToday = finishing && forToday(t);
    if (finishing) {
      S.justDone = t.id; setTimeout(() => { S.justDone = null; }, 800);
      try { if (navigator.vibrate && !reduceMotion()) navigator.vibrate(12); } catch (err) {}
    }
    setStatus(t, finishing ? 'done' : 'todo');
    afterTaskChange(id);
    if (!finishing) return;
    if (wasToday && !activeTasks().some((x) => x.status !== 'done' && !x.recurrence && forToday(x))) setTimeout(spinLogo, 60);
    // Concluir sem querer (toque ou swipe) tem volta rápida pelo aviso.
    const act = S.activity[0] && S.activity[0].task_id === t.id && S.activity[0].type === 'done' ? S.activity[0] : null;
    if (lastDoneUndo) lastDoneUndo.finish(false);
    const entry = undoable('Tarefa concluída', () => {
      if (!getTask(t.id)) return;
      updateTask(t, prev);
      if (act) { S.activity = S.activity.filter((x) => x !== act); removeRow('activity', act.id); }
      afterTaskChange(t.id);
    }, () => {});
    lastDoneUndo = entry;
    const end = entry.finish;
    entry.finish = (u) => { if (lastDoneUndo === entry) lastDoneUndo = null; end(u); };
  };
  if (row && t.status !== 'done' && !reduceMotion()) {
    if (row.classList.contains('leaving')) return;
    row.style.height = row.offsetHeight + 'px';
    void row.offsetHeight;
    row.classList.add('leaving');
    setTimeout(go, 460);
  } else go();
}

document.addEventListener('click', (e) => {
  if (Date.now() - lastSwipe < 450) return;
  if (overlay.querySelector('#d-menu:not([hidden])') && !e.target.closest('.d-menu-wrap')) {
    setDrawerMenu(false);
    if (e.target.matches('[data-action="close-overlay-bg"]')) return; // o primeiro toque fora só fecha o menu
  }
  if (e.target.closest('.desc-view a')) return; // link dentro da descrição: abre o link, não o campo
  const el = e.target.closest('[data-action]');
  if (!el) return;
  if (selClick(e, el)) return;
  if (el.closest('.sheet') && !['appearance', 'new-project', 'quick-due', 'sheet-recurring'].includes(el.dataset.action)) closeOverlay();
  const a = el.dataset.action;
  const id = el.dataset.id;
  switch (a) {
    case 'open-sidebar': S.sidebarOpen = true; render(); break;
    case 'close-sidebar': S.sidebarOpen = false; render(); break;
    case 'theme': setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); render(); break;
    case 'appearance': S.sidebarOpen = false; render(); appearanceDialog(); break;
    case 'set-theme': setTheme(el.dataset.value); render(); appearanceDialog(); break;
    case 'set-skin': setSkin(el.dataset.value); render(); appearanceDialog(); break;
    case 'set-accent': saveAccent(el.dataset.value === 'default' ? null : { id: el.dataset.value }); applyAccent(); render(); appearanceDialog(); break;
    case 'reset-appearance': setPref('accent2', null); setPref('motion', null); saveAccent(null); setTheme('system'); saveDensity('comfortable'); applyDensity(); render(); appearanceDialog(); break;
    case 'export': {
      exportBackup();
      break;
    }
    case 'signout': Store.signOut(); break;
    case 'retry-load': retryLoad(); break;
    case 'auth-mode': {
      const em = document.getElementById('au-email');
      const keepEmail = em ? em.value : '';
      S.authMode = el.dataset.value; S.authMsg = null; render();
      const n = document.getElementById('au-email');
      if (n) { n.value = keepEmail; (keepEmail ? document.getElementById('au-pass') || n : n).focus(); }
      break;
    }
    case 'pass-eye': {
      const inp = el.parentElement.querySelector('input');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      el.setAttribute('aria-pressed', String(show));
      el.setAttribute('aria-label', show ? 'Esconder senha' : 'Mostrar senha');
      el.innerHTML = icon(show ? 'eyeOff' : 'eye', 18);
      break;
    }
    case 'new-project': S.sidebarOpen = false; render(); projectDialog(null, { parent: el.dataset.parent || '' }); break;
    case 'edit-project': projectDialog(getProject(id)); break;
    case 'new-recurring': recurringDialog(id); break;
    case 'sheet-recurring': {
      const f = new FormData(el.closest('form'));
      recurringDialog(String(f.get('project')), { title: String(f.get('title')).trim(), priority: Number(f.get('priority')) || 3, start: String(f.get('due')) });
      break;
    }
    case 'project-menu': projectSheet(id); break;
    case 'home-edit': S.homeEdit = !S.homeEdit; render(); { const t = document.querySelector('.ph-acts [data-action="home-edit"]'); if (t) t.focus(); } break;
    case 'home-nudge': {
      const k = el.dataset.value, dir = Number(el.dataset.dir);
      if (hbMove(k, dir)) {
        const q = (d) => document.querySelector(`[data-action="home-nudge"][data-value="${k}"][data-dir="${d}"]`);
        const b2 = q(dir) && !q(dir).disabled ? q(dir) : q(-dir);
        if (b2) b2.focus();
      }
      break;
    }
    case 'home-hide': {
      const k = el.dataset.value, off = homeHidden();
      saveHomeHidden(off.includes(k) ? off.filter((x) => x !== k) : [...off, k]);
      render();
      { const t = document.querySelector(`[data-action="home-hide"][data-value="${k}"]`); if (t) t.focus(); }
      break;
    }
    case 'home-reset':
      try { localStorage.removeItem('taskhub:homecfg'); localStorage.removeItem('taskhub:home'); } catch (e) {}
      prefsSoon();
      render();
      announce('Visão geral restaurada ao padrão');
      break;
    case 'reorder-toggle': reorderMode = !reorderMode; refreshProjectViews(); if (el.closest('.sheet')) refreshSheet(); announce(reorderMode ? 'Ordenando projetos' : 'Ordem dos projetos salva'); break;
    case 'proj-move': {
      const dir = Number(el.dataset.dir), inSheet = !!el.closest('.sheet');
      moveProject(id, dir);
      refreshProjectViews(); if (inSheet) refreshSheet();
      const q = (d) => document.querySelector(`[data-action="proj-move"][data-id="${id}"][data-dir="${d}"]`);
      const b = q(dir) && !q(dir).disabled ? q(dir) : q(-dir);
      if (b && !b.disabled) b.focus();
      break;
    }
    case 'proj-fold': { if (foldSet.has(id)) foldSet.delete(id); else foldSet.add(id); saveFold(); refreshProjectViews(); if (el.closest('.sheet')) refreshSheet(); break; }
    case 'search': searchDialog(); break;
    case 'search-open': if (el.dataset.kind === 'cmd') runCommand(id); else openFound(el.dataset.kind, id, el.dataset.line); break;
    case 'd-menu': {
      const m = overlay.querySelector('#d-menu');
      if (m) setDrawerMenu(m.hidden);
      break;
    }
    case 'd-menu-pane': {
      const m = el.closest('#d-menu');
      m.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== el.dataset.value; });
      const b = m.querySelector('[data-pane]:not([hidden]) button'); if (b) b.focus();
      break;
    }
    case 'move-project-sheet': moveSheet(id); break;
    case 'move-project': {
      const t = getTask(id);
      if (t) { moveToProject(t, el.dataset.value); render(); refreshDrawer(); }
      const b = overlay.querySelector('[data-action="d-menu"]'); if (b) b.focus();
      break;
    }
    case 'pick-emoji': {
      const form = el.closest('form');
      form.elements.emoji.value = el.dataset.value;
      form.querySelectorAll('.emoji-pick button').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', String(b === el)); });
      break;
    }
    case 'skip-main': { const m = document.getElementById('main'); if (m) m.focus(); break; }
    case 'ask-ok': { const f = askOk; askOk = null; closeOverlay(); if (f) f(); break; }
    case 'delete-project': if (getProject(id)) deleteProjectDialog(getProject(id)); break;
    case 'confirm-delete-project': {
      const p = getProject(id);
      if (!p) break;
      const was = isArchived(p);
      deleteProject(p);
      if (was) { render(); archivedDialog(); break; }
      closeOverlay();
      location.hash = '#/';
      render();
      break;
    }
    case 'archive-project': {
      const p = getProject(id);
      if (!p) break;
      closeOverlay();
      const ts = nowISO(), kids = isGroup(p) ? kidsOf(p) : [];
      const sub = kids.map((k) => ({ k, resume: archiveProject(k, ts, true) }));
      archiveProject(p, ts, false, sub);
      location.hash = '#/';
      render();
      break;
    }
    case 'restore-project': {
      const p = getProject(id);
      if (!p) break;
      const inDrawer = !!el.closest('.drawer');
      restoreProject(p);
      render();
      if (inDrawer) { refreshDrawer(); const b = overlay.querySelector('[data-action="d-menu"]'); if (b) b.focus(); } else archivedDialog();
      break;
    }
    case 'archived': if (S.sidebarOpen) { S.sidebarOpen = false; render(); } archivedDialog(); break;
    case 'seed': seedDemo(); break;
      case 'heat-day': S.heatDay = S.heatDay === el.dataset.value ? null : el.dataset.value; if (!patchHeat()) render(); break;
      case 'water-add': waterSet({ cups: ((waterRow(ymd(new Date())) || {}).cups || 0) + 1 }); patchWater(a); break;
      case 'water-sub': waterSet({ cups: Math.max(0, ((waterRow(ymd(new Date())) || {}).cups || 0) - 1) }); patchWater(a); break;
      case 'set-density': saveDensity(el.dataset.value); applyDensity(); render(); appearanceDialog(); break;
      case 'set-accent2': setPref('accent2', el.dataset.value === 'limao' ? null : el.dataset.value); appearanceDialog(); break;
      case 'set-motion': setPref('motion', el.dataset.value === 'off' ? 'off' : null); markStart(); appearanceDialog(); break;
      case 'pick-color': {
        const form = el.closest('form');
        form.elements.color.value = el.dataset.value;
        form.querySelectorAll('.color-pick .sw').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', String(b === el)); });
        break;
      }
      case 'new-milestone': milestoneDialog(id, null); break;
      case 'edit-milestone': { const m = S.milestones.find((x) => x.id === id); if (m) milestoneDialog(m.project_id, m); break; }
      case 'delete-milestone': {
        const m = S.milestones.find((x) => x.id === el.closest('form').dataset.id);
        if (m) { deleteMilestone(m); closeOverlay(); render(); }
        break;
      }
      case 'import': {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'application/json,.json';
        inp.onchange = () => { if (inp.files[0]) importBackup(inp.files[0]); };
        inp.click();
        break;
      }
      case 'dup-task': {
        const t = getTask(drawerId);
        if (!t || t.recurrence) break;
        const n = createTask(t.project_id, `${t.title} (cópia)`, {
          description: t.description, priority: t.priority, labels: [...t.labels], due_date: t.due_date, milestone_id: t.milestone_id,
          checklist: t.checklist.map((c) => ({ id: uid(), text: c.text, done: false })),
          links: t.links.map((l) => ({ ...l, id: uid() }))
        });
        render(); openDrawer(n.id); toast('Tarefa duplicada');
        break;
      }
      case 'to-recurring': { const t = getTask(drawerId); if (t) recurringDialog(t.project_id, t); break; }
      case 'link-remove': {
        const t = getTask(drawerId);
        if (t) { updateTask(t, { links: t.links.filter((l) => l.id !== el.dataset.value) }); afterTaskChange(t.id); }
        break;
      }
    case 'focus-quick': {
      const q = S.route.view === 'project' && document.getElementById('quick');
      if (q && q.getClientRects().length) q.focus(); else newTaskSheet();
      break;
    }
    case 'today-more': S.todayAll = !S.todayAll; refresh(); break;
    case 'toggle-done': S.showDone = !S.showDone; renderTasksArea(); break;
    case 'toggle-task': toggleTask(id, el.closest('.task')); break;
    case 'toggle-timer': {
      const t = getTask(id);
      if (!t) break;
      if (t.timer_started_at) stopTimer(t); else startTimer(t);
      afterTaskChange(null);
      break;
    }
    case 'timer-keep': {
      if (el.classList.contains('overlay') && e.target !== el) break;
      const t = getTask(id);
      if (t) lsSet('taskhub:timerack', t.timer_started_at);
      closeOverlay();
      break;
    }
    case 'timer-fix': {
      const t = getTask(id), sec = hmRead('fg');
      if (!t || !t.timer_started_at) { closeOverlay(); break; }
      const prev = { time_spent: t.time_spent, timer_started_at: t.timer_started_at };
      updateTask(t, { time_spent: (t.time_spent || 0) + sec, timer_started_at: null });
      logActivity('pause', taskMsg(t), t.project_id, t.id);
      lsSet('taskhub:timerack', prev.timer_started_at);
      closeOverlay(); render();
      undoable(`Tempo salvo: ${hours(sec)}`, () => { if (getTask(t.id) && !t.timer_started_at) { updateTask(t, prev); render(); } }, () => {});
      break;
    }
    case 'time-edit': { S.timeEdit = !S.timeEdit; refreshDrawer(); const i = document.getElementById(S.timeEdit ? 'tf-h' : ''); if (i) { i.focus(); i.select(); } break; }
    case 'time-save': {
      const t = getTask(drawerId), sec = hmRead('tf');
      if (!t) break;
      const prev = t.time_spent || 0;
      S.timeEdit = false;
      if (sec !== prev) {
        updateTask(t, { time_spent: sec });
        undoable('Tempo corrigido', () => { if (getTask(t.id)) { updateTask(t, { time_spent: prev }); afterTaskChange(t.id); } }, () => {});
      }
      afterTaskChange(t.id);
      break;
    }
    case 'reset-time': {
      const t = getTask(drawerId);
      if (!t) break;
      S.timeEdit = false;
      const prev = { time_spent: t.time_spent, timer_started_at: t.timer_started_at };
      updateTask(t, { time_spent: 0, timer_started_at: null });
      afterTaskChange(t.id);
      undoable('Tempo zerado', () => { if (getTask(t.id)) { updateTask(t, prev); afterTaskChange(t.id); } }, () => {});
      break;
    }
    case 'done-yesterday': {
      blurIn(overlay);
      const t = getTask(drawerId);
      if (t && t.status === 'done') { setDoneDate(t, addDays(new Date(), -1).toISOString()); afterTaskChange(t.id); }
      break;
    }
    case 'quick-due': {
      const day = ymd(addDays(new Date(), Number(el.dataset.value)));
      const form = el.closest('form');
      if (form && form.elements.due) { form.elements.due.value = day; form.querySelectorAll('.qd-btn').forEach((b) => b.classList.toggle('on', b === el)); break; }
      const t = getTask(drawerId);
      if (t) { updateTask(t, { due_date: day }); afterTaskChange(t.id); }
      break;
    }
    case 'fin-month': S.finMonth = addMonths(S.finMonth, parseInt(el.dataset.value, 10) || 0); render(); break;
    case 'fin-new-sheet': finKindSheet(); break;
    case 'fin-hide': {
      S.hideValues = !S.hideValues;
      try { localStorage.setItem('taskhub:hidevalues', S.hideValues ? '1' : '0'); } catch (err) {}
      render();
      const b = document.querySelector('.fin-eye'); if (b) b.focus({ preventScroll: true });
      break;
    }
    case 'fin-new': finDialog(el.dataset.value, null); break;
    case 'fin-meal-new': finMealDialog(el.dataset.id, el.dataset.value); break;
    case 'fin-meal-del': {
      const x = S.finMeal.find((y) => y.id === el.dataset.id);
      if (!x) break;
      finRemove('Lançamento removido', 'finance_meal', x.id, { finMeal: (y) => y.id === x.id });
      render();
      break;
    }
    case 'fin-edit': { const it = finItem(el.dataset.id); if (it) finDialog(null, it); break; }
    case 'fin-pay': finPayDialog(el.dataset.id, el.dataset.month); break;
    case 'fin-date': finDateDialog(el.dataset.id, el.dataset.month); break;
    case 'fin-rec-date': finRecDateDialog(el.dataset.id); break;
    case 'fin-date-clear': {
      const it = finItem(el.dataset.id);
      if (it) { finSetPay(it, el.dataset.month, { paid: false, paid_at: null }); closeOverlay(); render(); toast('Data removida'); }
      break;
    }
    case 'fin-pay-clear': { const it = finItem(el.dataset.id); if (it) { finSetPay(it, S.finMonth, { amount: null }); render(); toast('Usando a soma dos lançamentos'); } break; }
    case 'fin-tab': S.finTab = el.dataset.value; render(); if (S.finTab === 'plan') window.scrollTo(0, 0); break;
    case 'fin-open-plan': S.finMonth = el.dataset.month; S.finTab = 'month'; render(); break;
    case 'fin-type': S.finF.type = el.dataset.value; render(); break;
    case 'fin-clear': S.finF = { q: '', type: 'all', status: 'all', sort: S.finF.sort }; render(); break;
    case 'fin-line-new': finLineDialog(el.dataset.id, null); break;
    case 'fin-line-edit': {
      const l = S.finLines.find((x) => x.id === el.dataset.id), par = l && finItem(l.item_id);
      if (l && par) { if (par.kind === 'receivable') finExtraDialog(par.id, null, l); else if (isShare(l)) finShareDialog(par.id, l); else finLineDialog(par.id, l); }
      break;
    }
    case 'fin-extra-new': finExtraDialog(el.dataset.id, el.dataset.value, null); break;
    case 'fin-share-new': finShareDialog(el.dataset.id, null); break;
    case 'fin-fill': { const i = document.getElementById('fr-amt'); if (i) { i.value = el.dataset.value; i.focus(); } break; }
    case 'fin-line-end': {
      const l = S.finLines.find((x) => x.id === el.dataset.id);
      if (l && l.start_month) { finSaveLine({ ...l, installments: Math.max(1, monthIdx(S.finMonth) - monthIdx(l.start_month) + 1) }); closeOverlay(); render(); toast('Encerrado a partir do próximo mês'); }
      break;
    }
    case 'fin-line-delete': {
      const l = S.finLines.find((x) => x.id === el.dataset.id);
      if (!l) break;
      finRemove('Lançamento excluído', 'finance_lines', l.id, { finLines: (x) => x.id === l.id, finRecs: (x) => x.line_id === l.id });
      closeOverlay(); render();
      break;
    }
    case 'fin-rec-new': finRecDialog(el.dataset.id, el.dataset.month, el.dataset.line || null, el.dataset.person || null); break;
    case 'fin-rec-del': {
      const r = S.finRecs.find((x) => x.id === el.dataset.id);
      if (!r) break;
      finRemove('Recebimento removido', 'finance_receipts', r.id, { finRecs: (x) => x.id === r.id });
      render();
      break;
    }
    case 'fin-toggle': finToggle(el.dataset.id, el.dataset.month); break;
    case 'fin-open-month': S.finMonth = el.dataset.month; location.hash = `#/financas/item/${el.dataset.id}`; break;
    case 'fin-split-add': { const box = document.getElementById('fl-splits'); if (box) { box.insertAdjacentHTML('beforeend', finSplitRow(null)); const i = box.lastElementChild.querySelector('input'); if (i) i.focus(); finSplitPreview(); } break; }
    case 'fin-split-del': { const r = el.closest('.fin-split-row'); if (r) r.remove(); finSplitPreview(); break; }
    case 'fin-pay-split': finPaySplit(el.dataset.id, el.dataset.line, el.dataset.person, el.dataset.month); break;
    case 'fin-person-paid': finPersonPaid(el.dataset.id, el.dataset.person, el.dataset.month); break;
    case 'fin-end': {
      const it = finItem(el.dataset.id);
      if (it && it.start_month) { finSave({ ...it, installments: Math.max(1, monthIdx(S.finMonth) - monthIdx(it.start_month) + 1) }); closeOverlay(); render(); toast('Encerrado a partir do próximo mês'); }
      break;
    }
    case 'fin-delete': {
      const it = finItem(el.dataset.id);
      if (!it) break;
      const mine = (x) => x.item_id === it.id;
      finRemove('Item excluído', 'finance_items', it.id, { finItems: (x) => x.id === it.id, finPays: mine, finLines: mine, finRecs: mine, finMeal: mine });
      closeOverlay();
      if (S.route.item === it.id) location.hash = '#/financas'; else render();
      break;
    }
    case 'water-edit': S.waterEdit = !S.waterEdit; render(); break;
    case 'water-unit': { const u = el.dataset.value, cur = waterUnit(); waterSet({ unit: u, ml: u === cur.unit ? cur.ml : u === 'bottle' ? 500 : 250 }); render(); break; }
    case 'toggle-filters': { S.filtersOpen = !S.filtersOpen; const tl = document.querySelector('.tools'); if (tl) tl.classList.toggle('open', S.filtersOpen); el.setAttribute('aria-expanded', String(S.filtersOpen)); break; }
    case 'time-csv': timeCsv(); break;
    case 'backup-later': lsSet('taskhub:backupsnooze', Date.now() + 7 * DAY_MS); render(); break;
    case 'board-done-more': { S.boardDoneAll = !S.boardDoneAll; renderTasksArea(); const b = document.querySelector('[data-action="board-done-more"]'); if (b) b.focus({ preventScroll: true }); break; }
    case 'filter-milestone': {
      S.filters.ms = S.filters.ms === id ? 'all' : id;
      if (S.route.tab === 'activity') break;
      if (S.filters.ms !== 'all') S.showDone = true;
      render();
      const b = document.querySelector(`[data-action="filter-milestone"][data-id="${id}"]`); if (b) b.focus({ preventScroll: true });
      break;
    }
    case 'late-fold': { const k = el.dataset.value; if (lateOpen.has(k)) lateOpen.delete(k); else lateOpen.add(k); const box = document.getElementById('fin-list-box'); if (box) { box.innerHTML = finListHtml(finMonthList(S.finMonth)); const b = box.querySelector(`[data-action="late-fold"][data-value="${k}"]`); if (b) b.focus({ preventScroll: true }); } break; }
    case 'board-tab': S.boardTab = el.dataset.value; renderTasksArea(); break;
    case 'new-task-sheet': newTaskSheet(S.route.view === 'calendar' && calMob() && calMode() === 'month' ? { due: ymd(calRef()) } : {}); break;
    case 'open-task': islandOpen = false; openDrawer(id); break;
    case 'island-open': islandToggle(true); break;
    case 'island-close': islandToggle(false); break;
    case 'island-go': islandOpen = false; location.hash = '#/pomodoro'; break;
    case 'island-done': islandDone(id, el); break;
    case 'tab-sheet': reorderMode = false; sheet(el.dataset.value); break;
    case 'task-menu': taskSheet(id); break;
    case 'move-to': if (getTask(id)) moveTask(id, el.dataset.value, null); break;
    case 'sheet-delete': { const t = getTask(id); if (t) { deleteTask(t); render(); } break; }
    case 'd-pop': DPOP = DPOP === el.dataset.value ? null : el.dataset.value; refreshDrawer(); { const b = overlay.querySelector(`[data-action="d-pop"][data-value="${el.dataset.value}"]`); if (b) b.focus(); } break;
    case 'toggle-sec': SEC[el.dataset.value] = !SEC[el.dataset.value]; refreshDrawer(); break;
    case 'add-gcal': { const t = getTask(drawerId); if (t && (t.recurrence ? t.recur_next : t.due_date)) window.open(gcalUrl(t), '_blank', 'noopener'); break; }
    case 'pomo-full': setPomoFull(!pomoFull); break;
    case 'close-overlay': closeOverlay(); break;
    case 'close-overlay-bg': if (e.target === el) closeOverlay(); break;
    case 'set-status': {
      DPOP = null;
      const t = getTask(drawerId);
      if (t) { setStatus(t, el.dataset.value); afterTaskChange(t.id); }
      break;
    }
    case 'set-priority': {
      DPOP = null;
      const t = getTask(drawerId);
      if (t) { updateTask(t, { priority: Number(el.dataset.value) }); afterTaskChange(t.id); }
      break;
    }
    case 'remove-label': {
      const t = getTask(drawerId);
      if (t) { updateTask(t, { labels: t.labels.filter((l) => l !== el.dataset.value) }); afterTaskChange(t.id); const i = document.getElementById('d-label'); if (i) i.focus(); }
      break;
    }
    case 'add-label': { const t = getTask(drawerId); if (t) { addLabel(t, el.dataset.value); afterTaskChange(t.id); const i = document.getElementById('d-label'); if (i) i.focus(); } break; }
    case 'set-ms': { DPOP = null; const t = getTask(drawerId); if (t) { updateTask(t, { milestone_id: el.dataset.value || null }); afterTaskChange(t.id); } break; }
    case 'desc-edit': editDesc(); break;
    case 'd-step': stepTask(Number(el.dataset.value)); break;
    case 'd-done': { const b = overlay.querySelector('.drawer'); toggleTask(drawerId, null); if (b) { const n = overlay.querySelector('[data-action="d-done"]'); if (n) n.focus(); } break; }
    case 'd-focus': {
      const t = getTask(drawerId);
      if (!t) break;
      if (PM.running && PM.taskId === t.id) pomoPause();
      else {
        if (t.timer_started_at) stopTimer(t, true); // um relógio por vez: o foco soma o tempo no fim
        if (PM.mode !== 'focus' || PM.taskId !== t.id) pomoSetMode('focus');
        PM.taskId = t.id; pomoStart();
        if (t.status === 'todo') setStatus(t, 'doing');
      }
      afterTaskChange(t.id);
      break;
    }
    case 'ref-new': refDialog(null, el.dataset.value, S.route.ref || ''); break;
    case 'ref-edit': { const n = getRef(el.dataset.id); if (n) refDialog(n); break; }
    case 'ref-delete': refDelete(el.dataset.id); break;
    case 'mb-del': if (mb.sel && mb.sel.t === 'i') refDelete(mb.sel.id); break;
    case 'mb-edge-del': if (mb.sel && mb.sel.t === 'e') mbEdgeDel(mb.sel.id); break;
    case 'mb-enter': if (mb.sel && mb.sel.t === 'i') location.hash = `#/referencias/${mb.sel.id}`; break;
    case 'mb-link': if (mb.sel && mb.sel.t === 'i') { mb.linkFrom = mb.sel.id; mbHint(); } break;
    case 'mb-link-cancel': mb.linkFrom = null; mbHint(); break;
    case 'mb-fit': mbFit(); break;
    case 'mb-zoom-in': case 'mb-zoom-out': { const bx = mbEl(); if (bx && mb.view) mbZoomAt(bx.clientWidth / 2, bx.clientHeight / 2, mb.view.z * (el.dataset.action === 'mb-zoom-in' ? 1.25 : 0.8)); break; }
    case 'ref-pick-file': refPickFile(el.dataset.id || null); break;
    case 'ref-clear-thumb': { const n = getRef(el.dataset.id); if (n) { refSave(n, { thumb: '' }); refPreview(n); refRefresh(); } break; }
    case 'ref-fetch-thumb': {
      const n = getRef(el.dataset.id), u = document.getElementById('rf-url');
      if (!n) break;
      let raw = u ? u.value.trim() : n.url;
      if (raw && !/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
      if (!raw) { toast('Cole o link primeiro', 'error'); break; }
      refSave(n, { url: raw, thumb: '' });
      toast('Buscando miniatura…');
      refAutoThumb(n).then((ok) => { if (!ok) toast('Não achei miniatura. Envie uma imagem.', 'error'); });
      break;
    }
    case 'ref-open-task': closeOverlay(); openDrawer(el.dataset.value); break;
    case 'ref-attach-task': refAttach(el.dataset.id, el.dataset.value); refAfterLink('rf-tq'); break;
    case 'ref-detach-task': refDetach(el.dataset.id, el.dataset.value); refAfterLink('rf-tq'); break;
    case 'ref-attach': refAttach(el.dataset.value, drawerId); refAfterLink('d-ref-q'); break;
    case 'ref-detach': refDetach(el.dataset.value, drawerId); refAfterLink('d-ref-q'); break;
    case 'cl-toggle': {
      const t = getTask(drawerId);
      if (t) { updateTask(t, { checklist: t.checklist.map((c) => (c.id === el.dataset.value ? { ...c, done: !c.done } : c)) }); afterTaskChange(t.id); }
      break;
    }
    case 'cl-remove': {
      const t = getTask(drawerId);
      if (t) { updateTask(t, { checklist: t.checklist.filter((c) => c.id !== el.dataset.value) }); afterTaskChange(t.id); }
      break;
    }
    case 'recur-day': {
      const d = Number(el.dataset.value);
      editRec((rec) => {
        const days = rec.days || [];
        rec.days = days.includes(d) ? (days.length > 1 ? days.filter((x) => x !== d) : days) : [...days, d];
      });
      break;
    }
    case 'recur-until-clear': editRec((rec) => { rec.until = null; }); break;
    case 'recur-pause': editRec((rec) => { rec.paused = !rec.paused; }); break;
    case 'delete-task': {
      const t = getTask(drawerId);
      if (t) { deleteTask(t); closeOverlay(); render(); }
      break;
    }
    case 'pomo-toggle': if (PM.running) pomoPause(); else pomoStart(); render(); break;
    case 'pomo-reset': PM.running = false; PM.remaining = pomoTotal(); savePomo(); render(); break;
    case 'pomo-skip': pomoSetMode(pomoNext()); render(); break;
    case 'pomo-cfg': S.pomoCfg = !S.pomoCfg; render(); { const b = document.querySelector('[data-action="pomo-cfg"]'); if (b) b.focus({ preventScroll: true }); } break;
    case 'pomo-pick-open': S.pomoPick = !S.pomoPick; render(); { const i = document.getElementById(S.pomoPick ? 'pomo-q' : 'pomo-pick-btn'); if (i) i.focus({ preventScroll: true }); } break;
    case 'pomo-pick': PM.taskId = el.dataset.value || null; S.pomoPick = false; savePomo(); render(); { const b = document.getElementById('pomo-pick-btn'); if (b) b.focus({ preventScroll: true }); } break;
    case 'pomo-mode': pomoSetMode(el.dataset.value); render(); break;
  }
});

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form;
  if (kind === 'quick-add') {
    const input = document.getElementById('quick');
    const title = input.value.trim();
    const p = getProject(S.route.id);
    if (!title || !p) return;
    const msg = quickCreate(p.id, parseQuick(title));
    input.value = '';
    refresh();
    quickRead(document.getElementById('quick'));
    document.getElementById('quick').focus();
    if (msg) toast(msg);
  } else if (kind === 'project') {
    const f = new FormData(form);
    const name = String(f.get('name')).trim();
    if (!name) return;
    const data = { name, description: String(f.get('description')).trim(), emoji: String(f.get('emoji') || '').trim() || '📁', color: COLORS.includes(String(f.get('color'))) ? String(f.get('color')) : '' };
    const isG = String(f.get('kind') || '') === 'group';
    const parId = String(f.get('parent') || '');
    const par = parId ? liveGroups().find((g) => g.id === parId) : null;
    if (form.dataset.id) {
      const cur = getProject(form.dataset.id);
      if (!isGroup(cur) && f.has('parent') && (cur.parent_id || null) !== (par ? par.id : null)) {
        data.parent_id = par ? par.id : null;
        data.position = (par ? kidsOf(par) : topLive()).reduce((m, x) => Math.max(m, x.position || 0), 0) + 1;
      }
      updateProject(cur, data);
      closeOverlay();
      render();
    } else {
      const p = createProject({ ...data, is_group: isG, parent_id: isG || !par ? null : par.id });
      if (f.get('model')) modelApply(p, String(f.get('model')));
      closeOverlay();
      location.hash = `#/p/${p.id}`;
      render();
    }
  } else if (kind === 'recurring') {
    const f = new FormData(form);
    const title = String(f.get('title')).trim();
    const start = String(f.get('start')) || ymd(new Date());
    if (!title || !dlgRec) return;
    const rec = { ...dlgRec, days: [...(dlgRec.days || [])] };
    if (rec.freq === 'monthly') rec.day = parseYMD(start).getDate();
    if (rec.freq === 'weekly' && !rec.days.length) rec.days = [parseYMD(start).getDay()];
    if (rec.until && rec.until < start) { toast('A data final precisa ser depois do início', 'error'); return; }
    const src = getTask(String(f.get('from') || ''));
    const tpl = createTemplate(form.dataset.id, {
      title, priority: Number(f.get('priority')), rec, start,
      extra: src && !src.recurrence ? { description: src.description, labels: [...src.labels], checklist: src.checklist.map((c) => ({ id: uid(), text: c.text, done: false })), links: src.links.map((l) => ({ ...l, id: uid() })) } : null
    });
    runRecurrences();
    closeOverlay();
    render();
    if (tpl.recur_next) openDrawer(tpl.id);
    toast('Recorrência criada');
  } else if (kind === 'finance') {
    finSubmit(form);
  } else if (kind === 'findate') {
    finDateSubmit(form);
  } else if (kind === 'finrecdate') {
    finRecDateSubmit(form);
  } else if (kind === 'finrecv') {
    finRecvSubmit(form);
  } else if (kind === 'refadd') {
    const inp = document.getElementById('ref-url'), parts = (inp ? inp.value : '').split(/\s+/).filter(Boolean);
    if (!parts.length) return;
    const ok = parts.map((u) => refAddUrl(u)).filter(Boolean).length;
    if (inp && ok) { inp.value = ''; }
    if (ok) { render(); const i = document.getElementById('ref-url'); if (i) i.focus(); if (ok > 1) toast(`${ok} links adicionados`); }
  } else if (kind === 'refnew') {
    refNewSubmit(form);
  } else if (kind === 'ref') {
    refSubmit(form);
  } else if (kind === 'finmeal') {
    finMealSubmit(form);
  } else if (kind === 'finextra') {
    finExtraSubmit(form);
  } else if (kind === 'finshare') {
    finShareSubmit(form);
  } else if (kind === 'finline') {
    finLineSubmit(form);
  } else if (kind === 'finrec') {
    finRecSubmit(form);
  } else if (kind === 'finpay') {
    const it = finItem(form.dataset.id), v = parseMoney(new FormData(form).get('amount'));
    if (!it || v == null) { toast('Informe um valor válido', 'error'); return; }
    finSetPay(it, S.finMonth, { amount: v });
    closeOverlay(); render();
  } else if (kind === 'milestone') {
    const f = new FormData(form);
    const title = String(f.get('title')).trim();
    if (!title) return;
    const old = form.dataset.id && S.milestones.find((x) => x.id === form.dataset.id);
    saveMilestone({ ...(old || { id: uid(), project_id: form.dataset.project, created_at: nowISO() }), title, due_date: String(f.get('due')) || null });
    closeOverlay();
    render();
  } else if (kind === 'sheet-add') {
    const f = new FormData(form);
    const title = String(f.get('title')).trim();
    const p = getProject(String(f.get('project')));
    if (!title || !p) return;
    const q = parseQuick(title), due = String(f.get('due')) || null;
    if (!q.due_date && due) q.due_date = due;
    if (!q.due_time && form.dataset.time) q.due_time = form.dataset.time;
    if (!q.priority) q.priority = Number(f.get('priority')) || 3;
    const msg = quickCreate(p.id, q);
    closeOverlay();
    render();
    toast(msg || 'Tarefa criada');
  } else if (kind === 'auth') {
    const f = new FormData(form);
    const email = String(f.get('email') || '').trim();
    const password = String(f.get('password') || '');
    const mode = S.authMode;
    const fail = (text) => { S.authMsg = { ok: false, text }; render(); };
    if (mode !== 'newpass' && !/^\S+@\S+\.\S+$/.test(email)) return fail('Digite um e-mail válido, como nome@exemplo.com.');
    if (mode !== 'reset' && password.length < 6) return fail('A senha precisa ter pelo menos 6 caracteres.');
    const btn = form.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
    try {
      if (mode === 'reset') {
        await Store.resetPassword(email);
        S.authMsg = { ok: true, text: `Se ${email} tiver conta, o link chega em instantes. Confira também o spam.` };
        S.authMode = 'signin';
        render();
      } else if (mode === 'newpass') {
        await Store.updatePassword(password);
        S.recovery = false; S.authMode = 'signin'; S.authMsg = null;
        render();
        toast('Senha alterada');
      } else if (mode === 'signup') {
        const res = await Store.signUp(email, password);
        if (!res.session) {
          S.authMsg = { ok: true, text: 'Conta criada. Confirme o e-mail que enviamos e depois entre.' };
          S.authMode = 'signin';
          render();
        }
      } else {
        await Store.signIn(email, password);
      }
    } catch (err) {
      const m = String((err && err.message) || '');
      if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); }
      S.authMsg = { ok: false, text: /invalid login/i.test(m) ? 'E-mail ou senha incorretos.' : /rate limit|too many|seconds/i.test(m) ? 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.' : /different from the old|same password/i.test(m) ? 'Use uma senha diferente da anterior.' : /already registered/i.test(m) ? 'Este e-mail já tem conta. Use Entrar.' : /confirm/i.test(m) ? 'Confirme seu e-mail antes de entrar.' : 'Não foi possível continuar. Tente novamente.' };
      render();
    }
  }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.closest && el.closest('[data-form="finline"]')) finSplitPreview();
  if (el.id === 'pomo-q') { const b = document.getElementById('pomo-res'); if (b) b.innerHTML = pomoPickList(el.value); return; }
  if (el.id === 'gs-q') { const box = document.getElementById('gs-results'); if (box) { box.innerHTML = searchResults(el.value); box.scrollTop = 0; } }
  else if (el.id === 'd-ref-q') { const t = getTask(drawerId), box = document.getElementById('d-ref-res'); if (t && box) box.innerHTML = refPickResults(el.value, t); }
  else if (el.id === 'rf-tq') { const box = document.getElementById('rf-tres'); if (box) box.innerHTML = refTaskResults(el.value, el.dataset.ref); }
  else if (el.dataset && el.dataset.fin === 'q') { S.finF.q = el.value; const box = document.getElementById('fin-list-box'); if (box) box.innerHTML = finListHtml(finMonthList(S.finMonth)); }
  else if (el.dataset && el.dataset.filter === 'q') { S.filters.q = el.value; renderTasksArea(); updFilterDot(); }
  else if (el.id === 'accent-custom') { saveAccent({ custom: el.value }); applyAccent(); }
  else if (el.id === 'pj-emoji') {
    const g = lastGrapheme(el.value);
    if (el.value !== g) el.value = g;
    el.form.querySelectorAll('.emoji-pick button').forEach((b) => { b.classList.toggle('on', b.dataset.value === g); b.setAttribute('aria-pressed', String(b.dataset.value === g)); });
  }
});
document.addEventListener('focusin', (e) => { if (e.target.id === 'pj-emoji') e.target.select(); });
// Descrição: salva 1 s depois de parar de digitar (o celular pode fechar o app sem avisar).
let descTimer = 0, descSave = null;
const flushDesc = () => { clearTimeout(descTimer); if (descSave) descSave(); };
document.addEventListener('input', (e) => {
  const el = e.target, t = el.id === 'd-desc' && drawerId && getTask(drawerId);
  if (!t) return;
  clearTimeout(descTimer);
  descSave = () => { descSave = null; if (getTask(t.id) === t && t.description !== el.value) updateTask(t, { description: el.value }); };
  descTimer = setTimeout(flushDesc, 1000);
});
document.addEventListener('input', (e) => { if (e.target.id === 'd-desc') growDesc(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) flushDesc(); });
window.addEventListener('pagehide', flushDesc);
document.addEventListener('change', (e) => {
  const el = e.target;
  const ds = el.dataset || {};
  if (el.closest && el.closest('[data-form="finline"]')) { finSplitPreview(); return; }
  // "Já paguei" não aceita data futura: volta para hoje
  if (el.name === 'state' && el.closest('[data-form="findate"]')) {
    const d = document.getElementById('fd-date'), today = ymd(new Date());
    if (d && el.value === 'done' && d.value > today) d.value = today;
    return;
  }
  if (el.name === 'mode' && el.closest('[data-form="finrecv"]')) {
    const once = el.value === 'once', w = document.getElementById('fn-inst-wrap'), h = document.getElementById('fn-amt-hint');
    if (w) w.hidden = once;
    if (h) h.textContent = once ? 'Valor total que você tem a receber.' : 'Valor de cada mês.';
    return;
  }
  if (ds.fin === 'status' || ds.fin === 'sort') { S.finF[ds.fin] = el.value; render(); return; }
  if (el.id === 'accent-custom') { appearanceDialog(); return; }
  if (el.id === 'time-period') { S.timePeriod = el.value; render(); const s = document.getElementById('time-period'); if (s) s.focus({ preventScroll: true }); return; }
  if (el.id === 'pj-kind') { const g = el.value === 'group', w = document.getElementById('pj-parent-wrap'), sl = document.getElementById('pj-parent'); if (w) w.hidden = g; if (sl) sl.disabled = g; return; }
  if (el.id === 'water-ml') { waterSet({ unit: waterUnit().unit, ml: clamp(Math.round(parseInt(el.value, 10) || waterUnit().ml), 50, 3000) }); render(); return; }
  if (el.id === 'water-goal') { waterSet({ goal: clamp(parseInt(el.value, 10) || waterGoal(), 1, 30) }); render(); return; }
  if (el.id === 'sheet-due') {
    const tt = getTask(el.closest('.sheet').dataset.task);
    if (tt) { updateTask(tt, { due_date: el.value || null }); closeOverlay(); refresh(); toast('Prazo atualizado'); }
    return;
  }
  if (ds.filter === 'sort') { saveSort(el.value); renderTasksArea(); updFilterDot(); return; }
  if (ds.filter === 'due' || ds.filter === 'label') { S.filters[ds.filter] = el.value; renderTasksArea(); updFilterDot(); return; }
  if (ds.filter === 'priority') { S.filters.priority = el.value; renderTasksArea(); updFilterDot(); return; }
  if (ds.pomo) {
    if (ds.pomo === 'auto') PM.cfg.auto = el.checked;
    else {
      PM.cfg[ds.pomo] = clamp(parseInt(el.value, 10) || PM_DEFAULT().cfg[ds.pomo], 1, 180);
      if (!PM.running && ds.pomo === PM.mode) PM.remaining = pomoTotal();
    }
    savePomo(); prefsSoon(); updatePomoLive(); return;
  }
  if (ds.recur) {
    if (ds.recur === 'freq') editRec((rec) => { rec.freq = el.value; if (rec.freq === 'weekly' && !(rec.days || []).length) rec.days = [new Date().getDay()]; });
    else if (ds.recur === 'interval') editRec((rec) => { rec.interval = clamp(parseInt(el.value, 10) || 1, 1, 365); });
    else if (ds.recur === 'until') editRec((rec) => { rec.until = el.value || null; });
    return;
  }
  const t = drawerId && getTask(drawerId);
  if (!t) return;
  if (el.id === 'd-title') {
    const v = el.value.trim();
    if (v && v !== t.title) { updateTask(t, { title: v }); refresh(); } else el.value = t.title;
  } else if (el.id === 'd-time') {
    updateTask(t, { due_time: el.value || null }); afterTaskChange(t.id);
  } else if (el.id === 'd-due') {
    updateTask(t, { due_date: el.value || null }); afterTaskChange(t.id);
  } else if (el.id === 'd-next') {
    if (el.value) { updateTask(t, { recur_next: el.value }); runRecurrences(); afterTaskChange(t.id); }
  } else if (el.id === 'd-desc') {
    updateTask(t, { description: el.value });
  }
});
// "Concluída em" só salva ao sair do campo ou no Enter: o "change" dispara a cada dígito, com a data ainda pela metade.
function saveDoneInput(el) {
  const t = getTask(el.dataset.task);
  if (!t || t.status !== 'done') return;
  const old = new Date(t.completed_at || Date.now());
  if (el.value === ymd(old)) return;
  if (el.value < '2000-01-01' || el.value > ymd(new Date())) {
    el.value = ymd(old);
    toast('Escolha uma data até hoje.', 'error');
    return;
  }
  const [y, m, d] = el.value.split('-').map(Number);
  const nd = new Date(y, m - 1, d, old.getHours(), old.getMinutes(), old.getSeconds());
  setDoneDate(t, (nd > new Date() ? new Date() : nd).toISOString());
  render();
}
document.addEventListener('focusout', (e) => { if (e.target.id === 'd-done') saveDoneInput(e.target); });
// Mapa de contribuições: setas andam pelos dias (colunas são semanas), Enter ou espaço abre o dia.
document.addEventListener('keydown', (e) => {
  const c = e.target.closest && e.target.closest('.heat .cell[data-value]');
  if (!c) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    const v = c.dataset.value;
    c.click();
    const n = document.querySelector(`.heat .cell[data-value="${v}"]`);
    if (n) n.focus();
    return;
  }
  const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
  if (!step) return;
  e.preventDefault();
  const cells = [...c.parentElement.children];
  let i = cells.indexOf(c) + step;
  while (cells[i] && !cells[i].dataset.value) i += step > 0 ? 1 : -1;
  const next = cells[i];
  if (next && next.dataset.value) { c.tabIndex = -1; next.tabIndex = 0; next.focus(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'd-done') { e.preventDefault(); saveDoneInput(e.target); return; }
  if (e.key === 'Tab' && modalOpen()) {
    const box = overlay.querySelector('.drawer, .dialog, .sheet');
    const f = box ? [...box.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])')].filter((x) => x.offsetParent !== null) : [];
    if (f.length) {
      const first = f[0], last = f[f.length - 1], cur = document.activeElement;
      if (!box.contains(cur)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && (cur === first || cur === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
    }
  }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
    if (S.loading || S.loadError || pomoFull || (Store.mode === 'cloud' && !S.user)) return;
    e.preventDefault();
    if (overlay.querySelector('.search-dialog')) closeOverlay();
    else if (!overlay.querySelector('.dialog form, .sheet form')) searchDialog(); // não descarta um formulário aberto
    return;
  }
  // Menu de propriedade: setas andam pelas opções. Painel ao lado: setas trocam de tarefa.
  const pop = e.target.closest && e.target.closest('.dpop[role="menu"], .prop.on');
  if (pop && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const bs = [...overlay.querySelectorAll('.dpop[role="menu"] button')];
    if (bs.length) { e.preventDefault(); const i = bs.indexOf(e.target); bs[clamp(i < 0 ? (e.key === 'ArrowDown' ? 0 : bs.length - 1) : i + (e.key === 'ArrowDown' ? 1 : -1), 0, bs.length - 1)].focus(); return; }
  }
  if (sideOpen() && !typing && !DPOP && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && !(e.target.closest && e.target.closest('[data-cl-grip], .heat, .d-menu, [data-hb-grip]'))) {
    e.preventDefault(); stepTask(e.key === 'ArrowDown' ? 1 : -1); return;
  }
  if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('desc-view')) { e.preventDefault(); editDesc(); return; }
  if (e.key === 'Escape' && e.target.id === 'd-desc') { e.preventDefault(); e.target.blur(); overlay.querySelector('.drawer').focus(); return; }
  const gs = e.target.closest && e.target.closest('.search-dialog');
  if (gs && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
    const input = document.getElementById('gs-q'), rows = [...gs.querySelectorAll('.search-row')], i = rows.indexOf(e.target);
    if (e.key === 'Enter') { if (e.target === input && rows[0]) { e.preventDefault(); rows[0].click(); } return; }
    if (!rows.length) return;
    e.preventDefault();
    const next = e.key === 'ArrowDown' ? rows[Math.min(i + 1, rows.length - 1)] : i > 0 ? rows[i - 1] : input;
    next.focus();
    return;
  }
  if (e.target.closest && e.target.closest('.pk') && ['Escape', 'Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
    const bs = [...document.querySelectorAll('#pomo-res button')], i = bs.indexOf(e.target);
    if (e.key === 'Escape') { e.preventDefault(); S.pomoPick = false; render(); const b = document.getElementById('pomo-pick-btn'); if (b) b.focus(); return; }
    if (e.key === 'Enter') { if (e.target.id === 'pomo-q' && bs[0]) { e.preventDefault(); bs[0].click(); } return; }
    e.preventDefault();
    const n = e.key === 'ArrowDown' ? bs[Math.min(i + 1, bs.length - 1)] : i > 0 ? bs[i - 1] : document.getElementById('pomo-q');
    if (n) n.focus();
    return;
  }
  if (e.key === 'Escape' && overlay.querySelector('#d-menu:not([hidden])')) { e.preventDefault(); setDrawerMenu(false, true); return; }
  // Menu de propriedade aberto no painel: Esc fecha só o menu.
  if (e.key === 'Escape' && DPOP && overlay.querySelector('.dpop')) {
    e.preventDefault();
    const k = DPOP; DPOP = null; refreshDrawer();
    const b = overlay.querySelector(`[data-action="d-pop"][data-value="${k}"]`); if (b) b.focus();
    return;
  }
  if (e.key === 'Escape') {
    if (pomoFull) { setPomoFull(false); return; }
    if (overlay.firstElementChild) closeOverlay();
    else if (S.sel) selStop();
    else if (S.sidebarOpen) { S.sidebarOpen = false; render(); }
    return;
  }
  if (e.key === 'Enter' && e.target.id === 'd-label') {
    e.preventDefault();
    const t = getTask(drawerId);
    const raw = e.target.value;
    e.target.value = '';
    if (t) { addLabel(t, raw); afterTaskChange(t.id); const i = document.getElementById('d-label'); if (i) i.focus(); }
    return;
  }
  if (e.key === 'Enter' && /^tf-[hm]$/.test(e.target.id)) { e.preventDefault(); const b = overlay.querySelector('[data-action="time-save"]'); if (b) b.click(); return; }
  if (e.key === 'Enter' && e.target.id === 'd-link-url') { e.preventDefault(); addLink(); return; }
  if (e.key === 'Enter' && e.target.id === 'd-check') {
    e.preventDefault();
    const t = getTask(drawerId);
    const raw = e.target.value.trim();
    e.target.value = '';
    if (t && raw) {
      updateTask(t, { checklist: [...t.checklist, { id: uid(), text: raw.slice(0, 160), done: false }] });
      afterTaskChange(t.id);
      const i = document.getElementById('d-check'); if (i) i.focus();
    }
    return;
  }
  if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-action="open-task"]') && e.target.tagName !== 'BUTTON') {
    openDrawer(e.target.dataset.id);
    return;
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey || modalOpen() || S.loadError) return;
  if (e.key === 'n' || e.key === 'N') {
    e.preventDefault();
    const btn = document.querySelector('[data-action="focus-quick"]');
    if (S.route.view === 'project') { const q = document.getElementById('quick'); if (q && q.getClientRects().length) q.focus(); else newTaskSheet(); }
    else if (!liveProjects().length) projectDialog(null);
    else if (btn) btn.click();
  } else if (e.key === '/' && document.getElementById('search')) {
    e.preventDefault();
    document.getElementById('search').focus();
  }
});
document.addEventListener('focusout', (e) => {
  if (e.target.id === 'd-label' && e.target.value.trim() && drawerId) {
    const t = getTask(drawerId);
    const raw = e.target.value;
    e.target.value = '';
    if (t) { addLabel(t, raw); setTimeout(() => afterTaskChange(t.id), 0); }
  }
});

/* arrastar e soltar no quadro */
document.addEventListener('dragstart', (e) => {
  const c = e.target.closest && e.target.closest('[data-card]');
  if (!c) return;
  dragId = c.dataset.card;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragId);
  setTimeout(() => c.classList.add('dragging'), 0);
});
document.addEventListener('dragend', () => {
  dragId = null;
  document.querySelectorAll('.dragging, .over').forEach((n) => n.classList.remove('dragging', 'over'));
});
document.addEventListener('dragover', (e) => {
  const col = dragId && e.target.closest && e.target.closest('[data-col]');
  if (!col) return;
  e.preventDefault();
  document.querySelectorAll('.col.over, .list.over').forEach((n) => n !== col && n.classList.remove('over'));
  col.classList.add('over');
});
document.addEventListener('drop', (e) => {
  const col = dragId && e.target.closest && e.target.closest('[data-col]');
  if (!col) return;
  e.preventDefault();
  const before = e.target.closest('[data-card]');
  const id = dragId;
  dragId = null;
  const t = getTask(id);
  if (!t) return;
  const prevSort = S.sort, prev = { status: t.status, position: t.position, completed_at: t.completed_at };
  const toManual = col.classList.contains('list') && prevSort !== 'manual';
  if (toManual) saveSort('manual');
  justSet('card', id);
  moveTask(id, col.dataset.col, before && before.dataset.card !== id ? before.dataset.card : null);
  if (toManual) undoable('Ordem mudada para manual', () => {
    saveSort(prevSort);
    const cur = getTask(id);
    if (cur) { setStatus(cur, prev.status); updateTask(cur, { position: prev.position, completed_at: prev.completed_at }); }
    render();
  }, () => {});
});

/* arrastar projetos no menu lateral (desktop) */
const pdropZone = (e, r, src) => {
  const tgt = getProject(r.dataset.pdrag), b = r.getBoundingClientRect(), y = (e.clientY - b.top) / b.height;
  if (tgt && isGroup(tgt) && src && !isGroup(src) && y > 0.28 && y < 0.72) return 'into';
  return y < 0.5 ? 'before' : 'after';
};
const pdropClear = () => document.querySelectorAll('.nav-row.dragging, .drop-before, .drop-after, .drop-into').forEach((n) => n.classList.remove('dragging', 'drop-before', 'drop-after', 'drop-into'));
document.addEventListener('dragstart', (e) => {
  const r = e.target.closest && e.target.closest('[data-pdrag]');
  if (!r) return;
  pdragId = r.dataset.pdrag;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', pdragId);
  setTimeout(() => r.classList.add('dragging'), 0);
});
document.addEventListener('dragover', (e) => {
  if (!pdragId) return;
  const r = e.target.closest && e.target.closest('[data-pdrag]');
  if (!r || r.dataset.pdrag === pdragId) return;
  e.preventDefault();
  const z = pdropZone(e, r, getProject(pdragId));
  document.querySelectorAll('.drop-before, .drop-after, .drop-into').forEach((n) => n.classList.remove('drop-before', 'drop-after', 'drop-into'));
  r.classList.add('drop-' + z);
});
document.addEventListener('drop', (e) => {
  if (!pdragId) return;
  const id = pdragId;
  pdragId = null;
  const r = e.target.closest && e.target.closest('[data-pdrag]');
  if (!r) { pdropClear(); return; }
  e.preventDefault();
  const z = pdropZone(e, r, getProject(id));
  pdropClear();
  dropProject(id, r.dataset.pdrag, z);
  refreshProjectViews();
});
document.addEventListener('dragend', () => { pdragId = null; pdropClear(); });
