/* Taskhub: Painel da tarefa, busca, avisos, exemplos e adição rápida. */
'use strict';

/* ---------- recorrência: campos reutilizáveis ---------- */
function recurFields(rec) {
  const days = rec.days || [];
  return `<div class="recur">
      <select class="select" data-recur="freq" aria-label="Frequência">
        ${[['daily', 'Todos os dias (ou a cada N dias)'], ['weekdays', 'Dias úteis (seg a sex)'], ['weekly', 'Dias da semana escolhidos'], ['monthly', 'Todo mês']].map(([k, l]) => `<option value="${k}" ${rec.freq === k ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
      ${rec.freq === 'daily' ? `<label class="inline">A cada <input class="input num" type="number" min="1" max="365" data-recur="interval" value="${rec.interval || 1}" aria-label="Intervalo em dias"> ${(rec.interval || 1) === 1 ? 'dia' : 'dias'}</label>` : ''}
      ${rec.freq === 'weekly' ? `<div class="wd">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button type="button" class="${days.includes(d) ? 'on' : ''}" data-action="recur-day" data-value="${d}" aria-pressed="${days.includes(d)}">${WD[d]}</button>`).join('')}</div>` : ''}
      ${rec.freq === 'monthly' ? `<div class="note" style="margin:0">Repete no mesmo dia do mês em que começar${rec.day ? ` (dia ${rec.day})` : ''}.</div>` : ''}
      <div class="until">
        <label class="inline">Repetir até <input class="input" type="date" data-recur="until" value="${esc(rec.until || '')}" min="${ymd(new Date())}" aria-label="Data final da repetição"></label>
        ${rec.until ? '<button type="button" class="link-btn" data-action="recur-until-clear">Sem fim</button>' : '<small>Opcional</small>'}
      </div>
    </div>`;
}
function editRec(mut) {
  if (dlgRec) {
    mut(dlgRec);
    const box = overlay.querySelector('.recur-box');
    if (box) { blurIn(box); box.innerHTML = recurFields(dlgRec); }
    return;
  }
  const t = drawerId && getTask(drawerId);
  if (!t || !t.recurrence) return;
  const rec = { ...t.recurrence, days: [...(t.recurrence.days || [])] };
  mut(rec);
  const today = ymd(new Date()), tomorrow = ymd(addDays(new Date(), 1));
  const base = t.recur_next && t.recur_next > today ? t.recur_next : tomorrow;
  if (rec.freq === 'monthly' && !rec.day) rec.day = parseYMD(base).getDate();
  if (rec.freq === 'weekly' && !rec.days.length) rec.days = [parseYMD(base).getDay()];
  let rn = rec.paused ? t.recur_next : alignOcc(rec, base);
  if (rec.until && rn && rn > rec.until) rn = null;
  updateTask(t, { recurrence: rec, recur_next: rn });
  refreshDrawer();
  render();
}

/* ---------- painel da tarefa ---------- */
// Link do Google Agenda (evento de dia inteiro no prazo). Não precisa de login nem de chave.
// Recorrente: começa na próxima ocorrência e repete na mesma frequência (RRULE).
const RR_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function rrule(rec) {
  let r;
  if (rec.freq === 'weekdays') r = 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
  else if (rec.freq === 'weekly') r = `FREQ=WEEKLY;BYDAY=${(rec.days && rec.days.length ? rec.days : [0]).map((d) => RR_DAYS[d]).join(',')}`;
  // Dias 29 e 30: o último que existir no mês (fevereiro não é pulado, igual ao app).
  else if (rec.freq === 'monthly') r = (rec.day || 1) >= 31 ? 'FREQ=MONTHLY;BYMONTHDAY=-1' : rec.day >= 29 ? `FREQ=MONTHLY;BYMONTHDAY=${rec.day === 29 ? '28,29' : '28,29,30'};BYSETPOS=-1` : `FREQ=MONTHLY;BYMONTHDAY=${rec.day || 1}`;
  else r = `FREQ=DAILY;INTERVAL=${Math.max(1, rec.interval || 1)}`;
  if (rec.until) r += `;UNTIL=${rec.until.replace(/-/g, '')}`;
  return 'RRULE:' + r;
}
function gcalUrl(t) {
  const d = parseYMD(t.recurrence ? t.recur_next : t.due_date);
  const f = (x) => ymd(x).replace(/-/g, '');
  const p = getProject(t.project_id);
  const details = [t.description, p ? `Projeto: ${p.name}` : ''].filter(Boolean).join('\n\n').slice(0, 1200);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: t.title, dates: `${f(d)}/${f(addDays(d, 1))}`, details });
  if (t.recurrence) q.set('recur', rrule(t.recurrence));
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}
const SEC = { details: true, checklist: true, links: false, refs: false, history: false };
function drawerHTML(t) {
  const p = getProject(t.project_id);
  const tpl = !!t.recurrence;
  const arch = inArchive(t), own = !!t.archived_at && !isArchived(p);
  const hist = S.activity.filter((a) => a.task_id === t.id);
  const cl = clStats(t);
  const run = !!t.timer_started_at;
  const ms = projMilestones(t.project_id);
  const seg = (name, map, cur) => `<div class="segmented sm">${Object.keys(map).map((k) => `<button type="button" class="${cur === k ? 'on' : ''}" data-action="set-${name}" data-value="${k}" aria-pressed="${cur === k}">${map[k]}</button>`).join('')}</div>`;
  const sec = (key, title, count, body) => `<section class="sec"><button type="button" class="sec-head" data-action="toggle-sec" data-value="${key}" aria-expanded="${SEC[key]}"><span class="chev ${SEC[key] ? 'open' : ''}">${icon('chev', 15)}</span>${title}${count ? `<small>${count}</small>` : ''}</button>${SEC[key] ? `<div class="sec-body">${body}</div>` : ''}</section>`;
  const details = `${tpl ? `<div class="field"><span class="lbl">Repetição</span><div class="recur-box">${recurFields(t.recurrence)}</div></div>
        <div class="field"><label for="d-next">Próxima tarefa gerada em</label>
          <div style="display:flex;gap:8px"><input class="input" type="date" id="d-next" value="${esc(t.recur_next || '')}" ${t.recurrence.paused ? 'disabled' : ''}>
          <button type="button" class="btn" data-action="recur-pause">${t.recurrence.paused ? 'Retomar' : 'Pausar'}</button></div>
          ${t.recur_next && !t.recurrence.paused ? `<button type="button" class="btn gcal" style="margin:8px 0 0" data-action="add-gcal">${icon('calendar', 15)}Adicionar ao Google Agenda (repetindo)</button>` : ''}</div>` : ''}
      ${!tpl && t.status === 'done' ? `<div class="field"><label for="d-done">Concluída em</label>
        <div style="display:flex;gap:8px"><input class="input" type="date" id="d-done" data-task="${t.id}" value="${ymd(new Date(t.completed_at || Date.now()))}" max="${ymd(new Date())}">
        <button type="button" class="btn" data-action="done-yesterday">Ontem</button></div></div>` : ''}`.trim();
  const checklist = `${cl.total ? `<div class="cl-progress ${cl.done === cl.total ? 'full' : ''}"><i style="width:${Math.round((cl.done / cl.total) * 100)}%"></i></div>` : ''}
      <div class="cl">${t.checklist.map((c) => `<div class="cl-item ${c.done ? 'done' : ''}" data-clid="${c.id}">${t.checklist.length > 1 ? `<button type="button" class="cl-grip" data-cl-grip aria-label="Mover etapa: ${esc(c.text)} (setas para cima e para baixo)" title="Arraste para mover">${icon('grip', 16)}</button>` : ''}<button type="button" class="check sm" data-action="cl-toggle" data-value="${c.id}" aria-label="${c.done ? 'Desmarcar' : 'Marcar'} etapa">${icon('check', 11)}</button><span>${esc(c.text)}</span><button type="button" class="icon-btn sm" data-action="cl-remove" data-value="${c.id}" aria-label="Remover etapa">${icon('x', 14)}</button></div>`).join('')}</div>
      <input class="input cl-add" id="d-check" placeholder="Adicionar etapa e Enter" aria-label="Nova etapa">`;
  const links = `${t.links.map((l) => `<div class="link-item"><a href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.title)}</a><button type="button" class="icon-btn sm" data-action="link-remove" data-value="${l.id}" aria-label="Remover link">${icon('x', 14)}</button></div>`).join('')}
      <div class="link-add"><input class="input" id="d-link-title" placeholder="Título (opcional)" aria-label="Título do link"><input class="input" id="d-link-url" placeholder="Cole o link e Enter" aria-label="Endereço do link"></div>`;
  return `<aside class="drawer" role="dialog" aria-label="${tpl ? 'Tarefa recorrente' : 'Tarefa'}">
      <div class="drawer-head"><span>${pmark(p)}${esc(p.name)} · ${tpl ? 'Recorrente' : 'Tarefa'}${arch ? ' · Arquivada' : ''}</span>
        <span><button type="button" class="icon-btn d-step" data-action="d-step" data-value="-1" aria-label="Tarefa anterior" title="Tarefa anterior (seta para cima)">${icon('up', 18)}</button><button type="button" class="icon-btn d-step" data-action="d-step" data-value="1" aria-label="Próxima tarefa" title="Próxima tarefa (seta para baixo)">${icon('down', 18)}</button><span class="d-menu-wrap"><button type="button" class="icon-btn" data-action="d-menu" aria-label="Mais ações" aria-expanded="false" aria-controls="d-menu">${icon('more', 20)}</button>
          <div class="d-menu" id="d-menu" hidden>
            <div data-pane="main">
              ${!tpl && !arch ? `<button type="button" class="nav-item" data-action="dup-task">${icon('copy', 17)}<span class="grow">Duplicar tarefa</span></button>
              <button type="button" class="nav-item" data-action="to-recurring">${icon('repeat', 17)}<span class="grow">Tornar recorrente</span></button>` : ''}
              ${canMove(t) ? `<button type="button" class="nav-item" data-action="d-menu-pane" data-value="move">${icon('folder', 17)}<span class="grow">Mover para outro projeto</span>${icon('chev', 15)}</button>` : ''}
              ${!tpl && !arch && has14() ? `<button type="button" class="nav-item" data-action="task-archive" data-id="${t.id}">${icon('archive', 17)}<span class="grow">Arquivar tarefa</span></button>` : ''}
              <button type="button" class="nav-item danger" data-action="delete-task">${icon('trash', 17)}<span class="grow">${tpl ? 'Excluir recorrência' : 'Excluir tarefa'}</span></button>
            </div>
            <div data-pane="move" hidden>
              <button type="button" class="nav-item" data-action="d-menu-pane" data-value="main">${icon('chevL', 17)}<span class="grow">Voltar</span></button>
              <div class="d-menu-cap">${tpl ? 'Mover recorrência para…' : 'Mover para… (número novo, sem marco)'}</div>
              ${projectChoices(t)}
            </div>
          </div></span><button type="button" class="icon-btn" data-action="close-overlay" aria-label="Fechar">${icon('x', 18)}</button></span></div>
      <div class="drawer-body">
        ${arch ? `<div class="arch-note">${icon('archive', 16)}<span>${own ? 'Esta tarefa está arquivada.' : 'Este projeto está arquivado.'}</span><button type="button" class="btn" data-action="${own ? 'task-restore' : 'restore-project'}" data-id="${own ? t.id : p.id}">Restaurar</button></div>` : ''}
        <input class="title-input" id="d-title" value="${esc(t.title)}" aria-label="Título">
        ${t.recur_source ? `<div class="note">${icon('repeat', 14)}Gerada automaticamente por uma tarefa recorrente</div>` : ''}
        ${descHTML(t)}
        ${(() => {
          const due = !tpl && dueInfo(t);
          const chip = (k, ic, txt, cls = '') => `<button type="button" class="prop ${cls} ${DPOP === k ? 'on' : ''}" data-action="d-pop" data-value="${k}" aria-expanded="${DPOP === k}" aria-haspopup="true">${ic}${txt}</button>`;
          const pop = DPOP === 'status' && !tpl ? `<div class="dpop" role="menu">${Object.keys(STATUS).map((k) => `<button type="button" role="menuitemradio" aria-checked="${t.status === k}" class="${t.status === k ? 'on' : ''}" data-action="set-status" data-value="${k}"><i class="st-dot st-${k}"></i>${STATUS[k]}</button>`).join('')}</div>`
            : DPOP === 'prio' ? `<div class="dpop" role="menu">${[5, 4, 3, 2, 1].map((n) => `<button type="button" role="menuitemradio" aria-checked="${t.priority === n}" class="${t.priority === n ? 'on' : ''}" data-action="set-priority" data-value="${n}"><i class="pdot p${n}"></i>${n} · ${PRIO[n]}</button>`).join('')}</div>`
            : DPOP === 'labels' ? `<div class="dpop wide">${t.labels.length ? `<div class="chips">${t.labels.map((l) => `<span class="label">#${esc(l)}<button type="button" data-action="remove-label" data-value="${esc(l)}" aria-label="Remover ${esc(l)}">${icon('x', 12)}</button></span>`).join('')}</div>` : ''}
                <input class="input" id="d-label" placeholder="Nova etiqueta e Enter" aria-label="Nova etiqueta" autocomplete="off" maxlength="24">
                ${(() => { const s = labelIdeas(t); return s.length ? `<div class="lb-ideas" role="group" aria-label="Etiquetas usadas">${s.map((l) => `<button type="button" data-action="add-label" data-value="${esc(l)}">#${esc(l)}</button>`).join('')}</div>` : ''; })()}</div>`
            : DPOP === 'ms' && !tpl ? `<div class="dpop" role="menu">${[{ id: '', title: 'Nenhum' }, ...ms].map((m) => `<button type="button" role="menuitemradio" aria-checked="${(t.milestone_id || '') === m.id}" class="${(t.milestone_id || '') === m.id ? 'on' : ''}" data-action="set-ms" data-value="${m.id}">${esc(m.title)}${m.due_date ? `<small>${shortDate(m.due_date)}</small>` : ''}</button>`).join('')}</div>`
            : DPOP === 'due' && !tpl ? `<div class="dpop wide"><input class="input" type="date" id="d-due" value="${esc(t.due_date || '')}" aria-label="Prazo">${quickDue(t.due_date)}${t.due_date ? `<button type="button" class="btn gcal" data-action="add-gcal">${icon('calendar', 15)}Adicionar ao Google Agenda</button>` : ''}</div>` : '';
 return `<div class="props" role="group" aria-label="Propriedades">
            ${!tpl ? chip('status', `<i class="st-dot st-${t.status}"></i>`, STATUS[t.status]) : ''}
            ${chip('prio', `<i class="pdot p${t.priority}"></i>`, `P${t.priority} · ${PRIO[t.priority]}`)}
            ${!tpl ? chip('due', icon('calendar', 14), due ? due.label : 'Sem prazo', due && due.overdue ? 'late' : '') : ''}
            ${chip('labels', '<span class="hash" aria-hidden="true">#</span>', t.labels.length ? `${esc(t.labels[0])}${t.labels.length > 1 ? ` +${t.labels.length - 1}` : ''}` : 'Etiqueta', t.labels.length ? '' : 'none')}
            ${!tpl && ms.length ? (() => { const m = ms.find((x) => x.id === t.milestone_id); return chip('ms', icon('flag', 14), m ? esc(m.title.length > 24 ? m.title.slice(0, 23) + '…' : m.title) : 'Marco', m ? '' : 'none'); })() : ''}
          </div>${pop}`;
        })()}
        ${!tpl ? `<div class="timer-box ${run ? 'run' : ''}">
            <div class="big"><span data-elapsed="${t.id}">${fmtDur(elapsed(t))}</span><small>tempo registrado${run ? '' : ` · <button type="button" class="link-btn" data-action="time-edit" aria-expanded="${!!S.timeEdit}">${S.timeEdit ? 'cancelar' : 'corrigir'}</button>`}</small></div>
            ${playBtn(t, 'lg') || ''}
            ${S.timeEdit && !run ? `<div class="time-fix">${hmFields(t.time_spent || 0, 'tf')}<button type="button" class="btn primary sm" data-action="time-save">Salvar</button>${t.time_spent ? '<button type="button" class="btn ghost sm" data-action="reset-time">Zerar</button>' : ''}</div>` : ''}
          </div>` : ''}
        ${details ? sec('details', tpl ? 'Repetição' : 'Conclusão', '', details) : ''}
        ${sec('checklist', 'Checklist', cl.total ? `${cl.done}/${cl.total}` : '', checklist)}
        ${sec('links', 'Links', t.links.length || '', links)}
        ${sec('refs', 'Referências', taskRefs(t).filter(getRef).length || '', refDrawerHTML(t))}
        ${sec('history', 'Histórico', hist.length || '', timeline(hist))}
      </div>
      ${tpl || arch ? '' : `<div class="drawer-foot"><button type="button" class="btn ${t.status === 'done' ? '' : 'primary'} big" data-action="d-done">${icon(t.status === 'done' ? 'reset' : 'check', 16)}${t.status === 'done' ? 'Reabrir' : 'Concluir'}</button>
        ${t.status === 'done' ? '' : `<button type="button" class="btn big" data-action="d-focus">${icon(PM.running && PM.taskId === t.id ? 'pause' : 'timer', 16)}${PM.running && PM.taskId === t.id ? `Pausar foco` : `Focar ${PM.cfg.focus} min`}</button>`}</div>`}</aside>`;
}
function setDrawerMenu(open, focus) {
  const m = overlay.querySelector('#d-menu');
  if (!m) return;
  m.hidden = !open;
  m.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== 'main'; });
  const b = overlay.querySelector('[data-action="d-menu"]');
  if (b) { b.setAttribute('aria-expanded', String(open)); if (focus) b.focus(); }
}
document.addEventListener('focusout', (e) => {
  const w = e.target.closest && e.target.closest('.d-menu-wrap');
  if (w && e.relatedTarget && !w.contains(e.relatedTarget)) setDrawerMenu(false);
});
// Descrição: em repouso é texto com links clicáveis; ao tocar, vira campo que cresce com o conteúdo.
const linkify = (s) => esc(s).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/^https?:\/\/(www\.)?/, '').replace(/^(.{44}).+$/, '$1…')}</a>`);
const descHTML = (t) => (S.descEdit || !String(t.description || '').trim()
  ? `<textarea class="textarea desc" id="d-desc" rows="1" placeholder="Adicionar descrição" aria-label="Descrição">${esc(t.description)}</textarea>`
  : `<div class="desc-view" data-action="desc-edit" tabindex="0" role="button" aria-label="Editar descrição">${linkify(t.description)}</div>`);
function growDesc() {
  const el = document.getElementById('d-desc');
  if (!el || (window.CSS && CSS.supports('field-sizing', 'content'))) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 2 + 'px';
}
function editDesc() {
  const t = getTask(drawerId), v = overlay.querySelector('.desc-view');
  if (!t || !v) return;
  S.descEdit = true;
  v.outerHTML = descHTML(t);
  const el = document.getElementById('d-desc');
  growDesc(); el.focus(); el.setSelectionRange(el.value.length, el.value.length);
}
document.addEventListener('focusout', (e) => {
  if (e.target.id !== 'd-desc') return;
  const el = e.target;
  setTimeout(() => { // espera o clique que tirou o foco terminar
    const t = getTask(drawerId);
    S.descEdit = false;
    if (!t || !el.isConnected || document.activeElement === el) return;
    flushDesc();
    if (String(t.description || '').trim()) el.outerHTML = descHTML(t);
  }, 120);
});
// Etiquetas já usadas: primeiro as do projeto, depois as mais comuns.
function labelIdeas(t) {
  const n = new Map();
  S.tasks.forEach((x) => x.labels.forEach((l) => { if (!t.labels.includes(l)) n.set(l, (n.get(l) || 0) + (x.project_id === t.project_id ? 100 : 1)); }));
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 8).map((x) => x[0]);
}

/* painel ao lado (tela larga): a lista continua à vista e clicável */
const sideOK = () => !!(window.matchMedia && matchMedia('(min-width: 1181px)').matches);
const sideOpen = () => !!overlay.querySelector('.overlay.side');
const modalOpen = () => !!overlay.firstElementChild && !sideOpen();
const typingNow = () => { const a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
function markOpen() {
  document.querySelectorAll('.is-open').forEach((n) => n.classList.remove('is-open'));
  if (drawerId && sideOpen()) app.querySelectorAll(`.task[data-id="${drawerId}"], .card-t[data-id="${drawerId}"], .dl-item[data-id="${drawerId}"], .cal-it[data-id="${drawerId}"]`).forEach((n) => n.classList.add('is-open'));
}
// Sequência visível na tela: é ela que as setas percorrem.
const openable = () => [...new Set([...app.querySelectorAll('.view .task[data-id], .view .card-t[data-id], .view .dl-item[data-id], .view .dcard[data-id], .view .cal-it[data-kind="task"]')].filter((n) => n.getClientRects().length).map((n) => n.dataset.id))];
function stepTask(dir) {
  const ids = openable(), i = ids.indexOf(drawerId), id = i < 0 ? ids[0] : ids[i + dir];
  if (!id || id === drawerId) return;
  openDrawer(id);
  const row = app.querySelector('.is-open');
  if (row) row.scrollIntoView({ block: 'nearest', behavior: motionOff() ? 'auto' : 'smooth' });
  announce(getTask(id).title);
}
function openDrawer(id) {
  const t = getTask(id);
  if (!t) return;
  drawerId = id; DPOP = null; S.timeEdit = false;
  S.descEdit = false;
  const side = sideOK(), again = side && sideOpen();
  blurIn(overlay);
  if (again) {
    const ov = overlay.firstElementChild;
    ov.innerHTML = drawerHTML(t);
    ov.querySelector('.drawer').style.animation = 'none';
    ov.querySelector('.drawer').setAttribute('tabindex', '-1');
    ov.querySelector('.drawer').focus({ preventScroll: true });
  } else overlay.innerHTML = `<div class="overlay ${side ? 'side' : ''}" ${side ? '' : 'data-action="close-overlay-bg"'}>${drawerHTML(t)}</div>`;
  growDesc();
  markOpen();
  loadHistory('task_id', id).then((ok) => { if (ok && drawerId === id && !overlay.querySelector('.drawer :is(input, textarea):focus')) refreshDrawer(); });
}
function refreshDrawer() {
  const t = drawerId && getTask(drawerId);
  const ov = overlay.firstElementChild;
  if (!t || !ov || !ov.querySelector('.drawer')) return;
  const body = ov.querySelector('.drawer-body');
  const top = body ? body.scrollTop : 0;
  blurIn(ov); ov.innerHTML = drawerHTML(t);
  ov.querySelector('.drawer').style.animation = 'none';
  growDesc();
  markOpen();
  const nb = ov.querySelector('.drawer-body');
  if (nb) nb.scrollTop = top;
}
let lastOutside = null, returnInfo = null, ovWasOpen = false;
document.addEventListener('focusin', (e) => { if (!overlay.contains(e.target)) lastOutside = e.target; });
new MutationObserver(() => {
  const open = !!overlay.firstElementChild;
  if (open && !ovWasOpen) {
    const l = lastOutside;
    returnInfo = l && l.isConnected && l !== document.body ? { el: l, id: l.dataset && l.dataset.id, action: l.dataset && l.dataset.action } : null;
  }
  ovWasOpen = open;
  const side = sideOpen();
  if (document.body.classList.contains('has-side') !== side) { document.body.classList.toggle('has-side', side); fitLists(); navPill(); if (!side) markOpen(); }
  const d = overlay.querySelector('[role="dialog"], [role="alertdialog"]');
  if (d && !d.hasAttribute('aria-modal')) {
    d.setAttribute('aria-modal', String(!side));
    d.setAttribute('tabindex', '-1');
    try { d.focus({ preventScroll: true }); } catch (err) {}
  }
}).observe(overlay, { childList: true });
function restoreFocus() {
  if (overlay.firstElementChild) return; // outra janela abriu no lugar: guarda a origem para depois
  const r = returnInfo;
  returnInfo = null;
  if (!r) return;
  const visible = (x) => x.getClientRects().length > 0;
  const el = r.el && r.el.isConnected ? r.el : r.action ? [...document.querySelectorAll(r.id ? `[data-action="${r.action}"][data-id="${r.id}"]` : `[data-action="${r.action}"]`)].find(visible) : null;
  if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (err) {} }
}
function closeOverlay() { blurIn(overlay); overlay.innerHTML = ''; drawerId = null; dlgRec = null; S.descEdit = false; setTimeout(restoreFocus, 0); }

function projectDialog(p, opts) {
  const emoji = p ? p.emoji : EMOJIS[0];
  const grp = isGroup(p), groups = liveGroups().filter((g) => !p || g.id !== p.id);
  const curParent = p ? (p.parent_id || '') : ((opts && opts.parent) || '');
  const ttl = p ? (grp ? 'Editar grupo' : 'Editar projeto') : 'Novo projeto';
  blurIn(overlay); overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${ttl}">
      <h2>${ttl}</h2>
      <form data-form="project" data-id="${p ? p.id : ''}">
        ${!p ? '<div class="field"><label for="pj-kind">Tipo</label><select class="select" id="pj-kind" name="kind"><option value="project">Projeto (tem tarefas)</option><option value="group">Grupo (reúne projetos)</option></select></div>' : ''}
        <div class="field"><label for="pj-name">Nome</label><input class="input" id="pj-name" name="name" value="${esc(p ? p.name : '')}" placeholder="Ex.: Site portfólio" required maxlength="60"></div>
        ${!grp && groups.length ? `<div class="field" id="pj-parent-wrap"><label for="pj-parent">Dentro de</label><select class="select" id="pj-parent" name="parent"><option value="">Nenhum grupo</option>${groups.map((g) => `<option value="${g.id}" ${g.id === curParent ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label for="pj-desc">Descrição</label><input class="input" id="pj-desc" name="description" value="${esc(p ? p.description : '')}" placeholder="Opcional" maxlength="120"></div>
        <input type="hidden" name="emoji" value="${esc(emoji)}">
        <div class="field"><span class="lbl">Cor</span><input type="hidden" name="color" value="${esc(colorOf(p))}">
          <div class="color-pick"><button type="button" class="sw none ${!colorOf(p) ? 'on' : ''}" data-action="pick-color" data-value="" aria-label="Cor automática" title="Cor automática" aria-pressed="${!colorOf(p)}"></button>${COLORS.map((c) => `<button type="button" class="sw ${colorOf(p) === c ? 'on' : ''}" style="background:${c}" data-action="pick-color" data-value="${c}" aria-label="${COLOR_NAMES[COLORS.indexOf(c)]}" title="${COLOR_NAMES[COLORS.indexOf(c)]}" aria-pressed="${colorOf(p) === c}"></button>`).join('')}</div></div>
        <div class="acts">
          ${p ? `<div class="l"><button type="button" class="btn" data-action="archive-project" data-id="${p.id}">${icon('archive', 15)}Arquivar</button><button type="button" class="btn danger ghost" data-action="delete-project" data-id="${p.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${p ? 'Salvar' : 'Criar'}</button></div>
        </div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('pj-name'); if (i) i.focus(); }, 30);
}
// Confirmação no estilo do app (no lugar do confirm() do navegador).
let askOk = null;
function askDialog(title, text, okLabel, onOk, danger) {
  askOk = onOk;
  blurIn(overlay); overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="alertdialog" aria-label="${esc(title)}" aria-describedby="ask-text">
      <h2>${esc(title)}</h2>
      <p class="dlg-text" id="ask-text">${esc(text)}</p>
      <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-action="ask-ok">${esc(okLabel)}</button></div></div>
    </div></div>`;
}
function deleteProjectDialog(p) {
  const ts = S.tasks.filter((t) => t.project_id === p.id);
  const recs = ts.filter((t) => t.recurrence).length, n = ts.length - recs;
  const open = ts.filter((t) => !t.recurrence && t.status !== 'done').length;
  const parts = [];
  if (n) parts.push(`<b>${plural(n, 'tarefa', 'tarefas')}</b>${open ? ` (${plural(open, 'aberta', 'abertas')})` : ''}`);
  if (recs) parts.push(`<b>${plural(recs, 'recorrência', 'recorrências')}</b>`);
  blurIn(overlay); overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="alertdialog" aria-label="Excluir projeto" aria-describedby="del-text">
      <h2>Excluir projeto?</h2>
      <p class="dlg-text" id="del-text">${isGroup(p) ? `Excluir o grupo “${esc(p.name)}” não apaga os ${plural(S.projects.filter((k) => k.parent_id === p.id).length, 'projeto', 'projetos')} dentro dele: eles voltam para a lista principal.` : parts.length ? `Excluir “${esc(p.name)}” apaga ${parts.join(' e ')}, com o histórico e os marcos.` : `“${esc(p.name)}” não tem tarefas. O histórico e os marcos também saem.`}${isArchived(p) ? '' : ' Para só tirar da tela, arquive.'}</p>
      <div class="acts"><button type="button" class="btn danger ghost" data-action="confirm-delete-project" data-id="${p.id}">Excluir projeto</button>
        <div class="r"><button type="button" class="btn" data-action="${isArchived(p) ? 'archived' : 'close-overlay'}">Cancelar</button>${isArchived(p) ? '' : `<button type="button" class="btn primary" data-action="archive-project" data-id="${p.id}">Arquivar</button>`}</div></div>
    </div></div>`;
}
function archivedDialog() {
  const list = archivedTop();
  if (!list.length) { closeOverlay(); return; }
  drawerId = null; dlgRec = null;
  blurIn(overlay); overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Projetos arquivados">
      <h2>Projetos arquivados</h2>
      <ul class="arch-list">${list.map((p) => `<li>${pmark(p, 'lg')}<span class="fin-txt"><b>${esc(p.name)}</b><small>${isGroup(p) ? plural(S.projects.filter((k) => k.parent_id === p.id).length, 'projeto', 'projetos') : plural(S.tasks.filter((t) => t.project_id === p.id && !t.recurrence).length, 'tarefa', 'tarefas')} · desde ${shortDate(ymd(new Date(p.archived_at)))}</small></span>
        <button type="button" class="btn" data-action="restore-project" data-id="${p.id}" aria-label="Restaurar ${esc(p.name)}">Restaurar</button>
        <button type="button" class="icon-btn" data-action="delete-project" data-id="${p.id}" aria-label="Excluir ${esc(p.name)}">${icon('trash', 17)}</button></li>`).join('')}</ul>
      <p class="dlg-text">A busca geral ainda encontra as tarefas destes projetos.</p>
      <div class="acts"><span></span><div class="r"><button type="button" class="btn primary" data-action="close-overlay">Pronto</button></div></div>
    </div></div>`;
}
function recurringDialog(projectId, src) {
  dlgRec = { freq: 'daily', interval: 1, days: [new Date().getDay()], day: null, paused: false };
  blurIn(overlay); overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Nova tarefa recorrente">
      <h2>Nova tarefa recorrente</h2>
      <form data-form="recurring" data-id="${projectId}"><input type="hidden" name="from" value="${(src && src.id) || ''}">
        <div class="field"><label for="rc-title">Título</label><input class="input" id="rc-title" name="title" value="${esc(src ? src.title : '')}" placeholder="Ex.: Revisar métricas da semana" required maxlength="120"></div>
        <div class="field"><span class="lbl">Frequência</span><div class="recur-box">${recurFields(dlgRec)}</div></div>
        <div class="split">
          <div class="field"><label for="rc-start">Começa em</label><input class="input" type="date" id="rc-start" name="start" value="${(src && src.start) || ymd(new Date())}" required></div>
          <div class="field"><label for="rc-prio">Prioridade</label><select class="select" id="rc-prio" name="priority">${[1, 2, 3, 4, 5].map((k) => `<option value="${k}" ${k === (src ? src.priority : 3) ? 'selected' : ''}>${PRIO[k]}</option>`).join('')}</select></div>
        </div>
        <div class="note">A cada ocorrência o Taskhub cria uma tarefa nova neste projeto, sozinho.</div>
        <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Criar recorrência</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('rc-title'); if (i) i.focus(); }, 30);
}

/* ---------- busca geral (Ctrl/Cmd + K) ---------- */
const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function searchData(query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const has = (text) => { const f = fold(text); return words.every((w) => f.includes(w)); };
  if (!words.length) return null;
  const tasks = S.tasks.filter((t) => getProject(t.project_id)
    && has([t.title, t.description, ...t.labels, ...t.checklist.map((c) => c.text), ...(t.links || []).map((l) => l.title)].join(' ')))
    .sort((a, b) => inArchive(a) - inArchive(b) || (a.status === 'done') - (b.status === 'done') || has(b.title) - has(a.title) || String(b.updated_at).localeCompare(String(a.updated_at)));
  const fin = [];
  S.finItems.forEach((it) => { if (has(it.name)) fin.push({ id: it.id, line: '', it, title: it.name, sub: FIN[it.kind].label }); });
  S.finLines.forEach((l) => {
    const it = finItem(l.item_id);
    if (!it) return;
    const people = [l.payer, ...(l.splits || []).map((s) => s.n)].filter(Boolean);
    if (has([l.name, ...people].join(' '))) fin.push({ id: it.id, line: l.id, it, title: l.name, sub: [`Lançamento em ${it.name}`, [...new Set(people)].join(', ')].filter(Boolean).join(' · ') });
  });
  return { tasks, fin };
}
// Comandos da busca. "keys" são palavras extras que também encontram o comando.
function commands() {
  const dark = document.documentElement.dataset.theme === 'dark', go = (h) => () => { location.hash = h; };
  const run = realTasks().find((t) => t.timer_started_at);
  return [
    { id: 'new-task', ic: 'plus', label: 'Nova tarefa', sub: 'N', keys: 'criar adicionar', run: () => newTaskSheet() },
    { id: 'focus', ic: PM.running ? 'pause' : 'timer', label: PM.running ? 'Pausar o Pomodoro' : `Iniciar foco de ${PM.cfg.focus} min`, keys: 'pomodoro timer concentrar', run: () => { if (PM.running) pomoPause(); else { if (PM.mode !== 'focus') pomoSetMode('focus'); pomoStart(); } render(); } },
    ...(run ? [{ id: 'stop', ic: 'pause', label: 'Pausar o cronômetro', sub: run.title, keys: 'parar tempo', run: () => { stopTimer(run); render(); } }] : []),
    { id: 'theme', ic: dark ? 'sun' : 'moon', label: dark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro', keys: 'aparencia cor modo', run: () => { setTheme(dark ? 'light' : 'dark'); render(); } },
    { id: 'home', ic: 'home', label: 'Ir para Visão geral', keys: 'inicio hoje', run: go('#/') },
    { id: 'cal', ic: 'calendar', label: 'Ir para Calendário', keys: 'semana agenda prazos', run: go('#/calendario') },
    { id: 'fin', ic: 'wallet', label: 'Ir para Finanças', keys: 'contas dinheiro', run: go('#/financas') },
    { id: 'pomo', ic: 'timer', label: 'Ir para Pomodoro', keys: 'foco', run: go('#/pomodoro') },
    { id: 'refs', ic: 'link', label: 'Ir para Referências', keys: 'moodboard quadro links', run: go('#/referencias') },
    { id: 'review', ic: 'listcheck', label: 'Ir para Revisão semanal', keys: '', run: go('#/revisao') },
    { id: 'new-project', ic: 'folder', label: 'Novo projeto', keys: 'criar', run: () => projectDialog(null) },
    { id: 'look', ic: 'palette', label: 'Abrir Aparência', keys: 'tema cores', run: () => appearanceDialog() },
    { id: 'backup', ic: 'download', label: 'Exportar backup', keys: 'salvar dados', run: () => exportBackup() }
  ];
}
let cmdText = '';
function runCommand(id) {
  closeOverlay();
  if (id === 'create') { newTaskSheet(); const i = document.getElementById('sa-title'); if (i) i.value = cmdText; return; }
  if (id.startsWith('proj:')) { location.hash = `#/p/${id.slice(5)}`; return; }
  if (id.startsWith('ref:')) { const n = getRef(id.slice(4)); if (!n) return; mb.sel = { t: 'i', id: n.id }; location.hash = isRefBox(n) ? `#/referencias/${n.id}` : `#/referencias${n.parent_id ? '/' + n.parent_id : ''}`; return; }
  const c = commands().find((x) => x.id === id);
  if (c) c.run();
}
const cmdRow = (c) => `<li><button type="button" class="search-row cmd" data-action="search-open" data-kind="cmd" data-id="${c.id}"><span class="search-ico">${c.mark || icon(c.ic, 17)}</span><span class="fin-txt"><b>${esc(c.label)}</b>${c.sub && c.sub.length > 1 ? `<small>${esc(c.sub)}</small>` : ''}</span>${c.sub && c.sub.length === 1 ? `<kbd class="kbd">${c.sub}</kbd>` : ''}</button></li>`;
function searchResults(query) {
  const r = searchData(query), words = fold(query).split(/\s+/).filter(Boolean);
  cmdText = String(query || '').trim();
  const block = (title, list) => (list.length ? `<section><h3>${title}</h3><ul>${list.map(cmdRow).join('')}</ul></section>` : '');
  const proj = (p) => ({ id: `proj:${p.id}`, mark: pmark(p), label: pathName(p), sub: `${projCounts(p.id).total - projCounts(p.id).done} abertas` });
  if (!r) return block('Ações', commands().filter((c) => !/^Ir para/.test(c.label)).slice(0, 4)) + block('Projetos', liveProjects().slice(0, 5).map(proj)) + block('Ir para', commands().filter((c) => /^Ir para/.test(c.label)));
  const hit = (s) => words.every((w) => fold(s).includes(w));
  const cmds = commands().filter((c) => hit(`${c.label} ${c.keys}`)).slice(0, 4), projs = treeLive().filter((p) => hit(pathName(p))).slice(0, 5).map(proj);
  const refs = S.refs.filter((n) => hit([n.title, n.url, n.note].join(' '))).slice(0, 5).map((n) => ({ id: `ref:${n.id}`, ic: isRefBox(n) ? 'folder' : n.kind === 'text' ? 'edit' : 'link', label: refName(n), sub: refKindLabel(n) }));
  const create = block('', [{ id: 'create', ic: 'plus', label: `Criar tarefa “${cmdText.length > 60 ? cmdText.slice(0, 59) + '…' : cmdText}”` }]).replace('<h3></h3>', '');
  if (!r.tasks.length && !r.fin.length && !cmds.length && !projs.length && !refs.length) return `<p class="search-hint">Nada encontrado para “${esc(cmdText)}”.</p>${create}`;
  const row = (kind, id, line, ico, title, sub, done) => `<li><button type="button" class="search-row ${done ? 'done' : ''}" data-action="search-open" data-kind="${kind}" data-id="${id}" data-line="${line}"><span class="search-ico">${ico}</span><span class="fin-txt"><b>${esc(title)}</b><small>${esc(sub)}</small></span></button></li>`;
  const group = (title, items, max, draw) => (items.length ? `<section><h3>${title} <small>${items.length}</small></h3><ul>${items.slice(0, max).map(draw).join('')}</ul>${items.length > max ? `<p class="search-hint">Mais ${items.length - max}. Digite mais para refinar.</p>` : ''}</section>` : '');
  return block('Ações', cmds) + block('Projetos', projs) + group('Tarefas', r.tasks, 20, (t) => { const p = getProject(t.project_id); return row('task', t.id, '', pmark(p), t.title, `${isArchived(p) ? 'Arquivada · ' : ''}${p.name} · ${t.recurrence ? 'Recorrente' : STATUS[t.status]}`, t.status === 'done'); })
    + group('Finanças', r.fin, 12, (f) => row('fin', f.id, f.line, icon(FIN[f.it.kind].ico, 16), f.title, f.sub)) + block('Referências', refs) + create;
}
function searchDialog() {
  blurIn(overlay); drawerId = null; dlgRec = null;
  overlay.innerHTML = `<div class="overlay center search-bg" data-action="close-overlay-bg"><div class="dialog search-dialog" role="dialog" aria-modal="true" aria-label="Busca geral">
      <div class="search-head"><label class="search">${icon('search', 17)}<input id="gs-q" type="search" placeholder="Buscar ou fazer algo" aria-label="Buscar tarefas, projetos, contas e comandos" autocomplete="off" enterkeyhint="search"></label>
        <button type="button" class="icon-btn" data-action="close-overlay" aria-label="Fechar busca">${icon('x', 18)}</button></div>
      <div class="search-results" id="gs-results" aria-live="polite">${searchResults('')}</div></div></div>`;
  const i = document.getElementById('gs-q'); if (i) i.focus();
}
function openFound(kind, id, lineId) {
  if (kind === 'task') { closeOverlay(); openDrawer(id); return; }
  const it = finItem(id);
  if (!it) return;
  const cur = monthKey(new Date()), go = (hash) => { closeOverlay(); if (location.hash === hash) render(); else location.hash = hash; };
  if (it.kind === 'card' || it.kind === 'receivable') {
    // abre no mês em que o lançamento aparece
    const l = lineId && S.finLines.find((x) => x.id === lineId);
    let m = cur;
    if (l && l.start_month && !finLineOcc(l, cur)) m = l.start_month > cur ? l.start_month : addMonths(l.start_month, (l.installments || 1) - 1);
    S.finMonth = m; go(`#/financas/item/${it.id}`);
  } else if (it.kind === 'account' || it.kind === 'saving' || it.kind === 'meal') { S.finTab = 'savings'; go('#/financas'); }
  else if (finOcc(it, cur)) { S.finMonth = cur; S.finTab = 'month'; S.finF = { q: it.name, type: 'all', status: 'all', sort: S.finF.sort }; go('#/financas'); }
  else { closeOverlay(); finDialog(null, it); }
}

/* ---------- toasts ---------- */
function toast(text, kind) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '');
  el.textContent = text;
  box.appendChild(el);
  toastFromTap(el);
  setTimeout(() => el.remove(), 3600);
}

function updateToast() {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = 'Nova versão pronta · <button type="button" class="toast-undo">Atualizar</button>';
  el.querySelector('button').addEventListener('click', () => { flushUndo(); location.reload(); });
  document.getElementById('toasts').appendChild(el);
}

/* ---------- exemplos ---------- */
function seedDemo() {
  const p = createProject({ name: 'Site portfólio', description: 'Redesenho do portfólio pessoal', emoji: '🎨' });
  const items = [
    ['Definir paleta e tipografia', 'done', 3, 12, ['design']],
    ['Montar grid da home', 'done', 3, 9, ['layout']],
    ['Escrever textos dos cases', 'done', 1, 5, ['conteúdo']],
    ['Exportar imagens otimizadas', 'done', 3, 3, []],
    ['Animações de entrada', 'doing', 5, null, ['motion']],
    ['Página de contato', 'todo', 3, null, []],
    ['Publicar no Cloudflare Pages', 'todo', 5, null, ['deploy']],
    ['Revisar acessibilidade', 'todo', 1, null, ['qa']]
  ];
  items.forEach(([title, status, priority, daysAgo, labels], i) => {
    const t = createTask(p.id, title, { priority, labels, position: Date.now() + i });
    if (title === 'Animações de entrada') {
      updateTask(t, { checklist: [{ id: uid(), text: 'Fade dos títulos', done: true }, { id: uid(), text: 'Parallax do hero', done: false }, { id: uid(), text: 'Hover dos cards', done: false }], time_spent: 2520 });
    }
    if (status !== 'todo') setStatus(t, status);
    if (status === 'done') {
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      updateTask(t, { completed_at: d.toISOString() });
    }
  });
  createTemplate(p.id, { title: 'Revisar métricas da semana', priority: 3, rec: { freq: 'weekly', days: [1], interval: 1, day: null, paused: false }, start: ymd(new Date()) });
  location.hash = `#/p/${p.id}`;
  render();
}

/* ---------- adição rápida: "Carrossel amanhã !4 #social" ---------- */
const WEEKDAYS = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
// Só lê atalhos no fim do texto, para não mexer em palavras que fazem parte do título.
function parseQuick(raw) {
  const words = String(raw).trim().split(/\s+/), out = { labels: [] };
  while (words.length > 1) {
    const w = words[words.length - 1], low = fold(w), before = fold(words[words.length - 2]);
    let m, due = null;
    if (/^![1-5]$/.test(w) && !out.priority) out.priority = Number(w[1]);
    else if (/^#\p{L}[\p{L}\p{N}_-]*$/u.test(w)) { const l = w.slice(1, 25); if (!out.labels.includes(l)) out.labels.unshift(l); }
    else {
      const today = startOfDay(new Date()), dayWord = !['a', 'da', 'de', 'do', 'na', 'no'].includes(before);
      if (low === 'hoje' && dayWord) due = today;
      else if (low === 'amanha' && dayWord) due = addDays(today, 1);
      else if (Object.prototype.hasOwnProperty.call(WEEKDAYS, low) && dayWord) due = addDays(today, ((WEEKDAYS[low] - today.getDay() + 6) % 7) + 1);
      else if ((m = /^(\d{1,2})\/(\d{1,2})$/.exec(w))) {
        const d = new Date(today.getFullYear(), m[2] - 1, +m[1]);
        if (d.getMonth() === m[2] - 1) { if (d < today) d.setFullYear(d.getFullYear() + 1); due = d; }
      }
      if (!due || out.due_date) break;
      out.due_date = ymd(due);
    }
    words.pop();
  }
  out.title = words.join(' ');
  return out;
}
function quickSummary(q) {
  const parts = [q.due_date ? `prazo ${shortDate(q.due_date)}` : '', q.priority ? `prioridade ${PRIO[q.priority].toLowerCase()}` : '', ...q.labels.map((l) => `#${l}`)].filter(Boolean);
  return parts.length ? `Tarefa criada · ${parts.join(' · ')}` : '';
}
