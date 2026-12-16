/* Taskhub: Peças de HTML e mapa de contribuições. */
'use strict';

/* ---------- HTML: peças ---------- */
const labelTag = (l) => `<span class="label">#${esc(l)}</span>`;
// Prioridade: alta e muito alta em texto com bolinha; as outras, só a bolinha. Nunca as duas na mesma linha.
const prioMark = (t) => (t.priority >= 4 ? prioTag(t.priority) : `<i class="pdot p${t.priority}" role="img" aria-label="Prioridade ${PRIO[t.priority].toLowerCase()}" title="Prioridade ${PRIO[t.priority].toLowerCase()}"></i>`);
// Em modo de seleção, o círculo de concluir vira caixa de marcar.
const checkBtn = (t) => (S.sel && S.route.view === 'project'
  ? `<button type="button" class="check sel-box ${S.sel.has(t.id) ? 'on' : ''}" data-action="sel-one" data-id="${t.id}" role="checkbox" aria-checked="${S.sel.has(t.id)}" aria-label="Selecionar ${esc(t.title)}">${icon('check', 14)}</button>`
  : `<button class="check" data-action="toggle-task" data-id="${t.id}" aria-label="${t.status === 'done' ? 'Reabrir' : 'Concluir'} tarefa">${icon('check', 14)}</button>`);
function taskRow(t, mode) {
  const due = dueInfo(t);
  return `<div class="task ${t.status === 'done' ? 'done' : ''} ${S.justDone === t.id ? 'just' : ''}" ${dragAttr()} data-card="${t.id}" data-action="open-task" data-id="${t.id}">
      ${checkBtn(t)}
      ${mode === 'proj' || mode === 'today' ? `<span title="${esc((getProject(t.project_id) || {}).name || '')}">${getProject(t.project_id) ? pmark(getProject(t.project_id)) : ''}</span>` : ''}
      <span class="t-title"><button type="button" class="t-link" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button></span>
      <span class="t-meta">
        ${t.recur_source ? `<span class="cl-chip" title="Gerada por uma recorrência">${icon('repeat', 13)}</span>` : ''}
        ${mode === 'grouped' || mode === 'today' ? '' : `${t.status === 'doing' ? '<span class="pill doing">Em andamento</span>' : ''}${t.status === 'waiting' || t.status === 'approval' ? `<span class="pill wait">${STATUS[t.status]}</span>` : ''}`}
        ${clChip(t)}
        ${t.labels.map(labelTag).join('')}
        ${prioMark(t)}
        ${due ? `<span class="due ${due.overdue ? 'overdue' : ''}">${icon('calendar', 13)}${due.label}</span>` : ''}
        ${timeChip(t)}
        ${playBtn(t)}
      </span>
    </div>`;
}
function tplRow(t) {
  return `<div class="task tpl" data-action="open-task" data-id="${t.id}" role="button" tabindex="0">
      <span class="tpl-ico">${icon('repeat', 16)}</span>
      <span class="t-title">${esc(t.title)}</span>
      <span class="t-meta">
        ${t.recurrence.paused ? '<span class="pill paused">Pausada</span>' : ''}
        <span class="due">${esc(describeRec(t.recurrence))}</span>
        ${t.recurrence.until ? `<span class="due">até ${shortDate(t.recurrence.until)}</span>` : ''}
        ${t.recurrence.until && !t.recur_next && !t.recurrence.paused ? '<span class="pill paused">Encerrada</span>' : ''}
        ${t.recur_next && !t.recurrence.paused ? `<span class="due">${icon('calendar', 13)}${shortDate(t.recur_next)}</span>` : ''}
      </span>
    </div>`;
}
function taskCard(t) {
  const due = dueInfo(t);
  return `<div class="card-t ${t.status === 'done' ? 'done' : ''} ${JUST.card === t.id ? 'moved' : ''}" ${dragAttr()} data-card="${t.id}" data-action="open-task" data-id="${t.id}">
      ${t.labels.length ? `<div class="row0">${t.labels.map(labelTag).join('')}</div>` : ''}
      <div class="row1">${S.sel ? checkBtn(t) : ''}<button type="button" class="name" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button></div>
      ${clStats(t).total ? `<div class="cl-progress"><i style="width:${Math.round((clStats(t).done / clStats(t).total) * 100)}%"></i></div>` : ''}
      <div class="row2">
        ${prioMark(t)}
        ${due ? `<span class="due ${due.overdue ? 'overdue' : ''}">${icon('calendar', 13)}${due.label}</span>` : ''}
        ${clChip(t)}${timeChip(t)}
        <span class="card-acts">${playBtn(t, 'sm')}<button class="icon-btn sm" data-action="task-menu" data-id="${t.id}" aria-label="Mover ou opções">${icon('more', 16)}</button></span>
      </div>
    </div>`;
}
// Tarefa em foco: a do cronômetro ligado ou a última em que você mexeu.
function focusTask(doing) {
  return doing.find((t) => t.timer_started_at) || [...doing].sort((a, b) => lastTouch(b).localeCompare(lastTouch(a)))[0] || null;
}
function lastTouch(t) {
  const a = S.activity.find((x) => x.task_id === t.id && (x.type === 'pause' || x.type === 'play' || x.type === 'doing'));
  return a ? a.created_at : t.updated_at || '';
}
function doingCard(t) {
  const p = getProject(t.project_id);
  const cl = clStats(t);
  const run = !!t.timer_started_at;
  return `<div class="dcard focus ${run ? 'run' : ''}" data-action="open-task" data-id="${t.id}">
      <div class="d-top"><span>${p ? pmark(p) : ''}${esc(p ? p.name : '')}</span>${prioTag(t.priority)}</div>
      <div class="d-title"><button type="button" class="t-link" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button></div>
      ${(() => { // o que falta fazer nesta tarefa: prazo, descrição e próximas etapas
        const due = dueInfo(t), next = t.checklist.filter((c) => !c.done).slice(0, 3), txt = String(t.description || '').trim();
        return `${due ? `<span class="due ${due.overdue ? 'overdue' : ''}">${icon('calendar', 13)}${due.label}</span>` : ''}${next.length ? `<ul class="d-next">${next.map((c) => `<li>${esc(c.text)}</li>`).join('')}</ul>` : txt ? `<p class="d-desc">${esc(txt.slice(0, 220))}</p>` : ''}`;
      })()}
      ${cl.total ? `<div class="d-cl"><div class="progress"><i style="width:${Math.round((cl.done / cl.total) * 100)}%"></i></div>${cl.done}/${cl.total}</div>` : ''}
      <div class="d-foot">
        <span class="d-time" data-elapsed="${t.id}">${fmtDur(elapsed(t))}</span>
        <span class="d-acts">${playBtn(t, 'lg')}<button class="play lg" data-action="toggle-task" data-id="${t.id}" aria-label="Concluir tarefa">${icon('check', 18)}</button></span>
      </div>
    </div>`;
}
// Junta 3 ou mais ações seguidas iguais (mesmo tipo, projeto e dia, com até 30 min entre elas) numa linha só.
function groupActs(items) {
  const out = [];
  for (const a of items) {
    const g = out[out.length - 1];
    const same = g && g.a.type === a.type && g.a.project_id === a.project_id && dayLabel(g.last.created_at) === dayLabel(a.created_at) && Math.abs(new Date(g.last.created_at) - new Date(a.created_at)) <= 18e5;
    if (same) { g.list.push(a); g.last = a; } else out.push({ a, list: [a], last: a });
  }
  return out.flatMap((g) => (g.list.length >= 3 ? [{ ...g.a, _group: g.list }] : g.list));
}
function timeline(items, opts) {
  opts = opts || {};
  if (!items.length) return `<div class="empty sm"><p>Nada por aqui ainda. Cada tarefa criada, iniciada ou concluída aparece neste histórico.</p></div>`;
  items = groupActs(items);
  if (opts.max) items = items.slice(0, opts.max);
  let html = `<div class="tl"${opts.fit ? ` data-fit="${opts.fit}"` : ''}>`;
  let lastDay = '';
  for (const a of items) {
    if (a._group) {
      const day = dayLabel(a.created_at);
      if (day !== lastDay) { html += `<div class="tl-day">${day}</div>`; lastDay = day; }
      const meta = ACT[a.type] || { verb: a.type, icon: 'activity' };
      const proj = opts.showProject && getProject(a.project_id);
      const names = a._group.map((x) => String(x.message).replace(/^#\d+\s+/, ''));
      const shown = names.slice(0, 3).map(esc).join(', ') + (names.length > 3 ? ` e mais ${names.length - 3}` : '');
      html += `<div class="tl-item act-${a.type} grouped">
          <span class="tl-dot">${icon(meta.icon, 14)}</span>
          <div class="tl-body">
            <div class="what"><b>${meta.verb}</b> ${plural(names.length, 'tarefa', 'tarefas')}${proj ? ` <span class="tl-proj">em ${pmark(proj)}${esc(proj.name)}</span>` : ''}</div>
            <div class="tl-names">${shown}</div>
            <div class="when">${timeLabel(a._group[a._group.length - 1].created_at)} a ${timeLabel(a.created_at)}</div>
          </div>
        </div>`;
      continue;
    }
    const day = dayLabel(a.created_at);
    if (day !== lastDay) { html += `<div class="tl-day">${day}</div>`; lastDay = day; }
    const meta = ACT[a.type] || { verb: a.type, icon: 'activity' };
    const proj = opts.showProject && getProject(a.project_id);
    const clickable = a.task_id && getTask(a.task_id);
    html += `<div class="tl-item act-${a.type} ${clickable ? 'click' : ''}" ${clickable ? `data-action="open-task" data-id="${a.task_id}"` : ''}>
        <span class="tl-dot">${icon(meta.icon, 14)}</span>
        <div class="tl-body">
          <div class="what"><b>${meta.verb}</b> ${esc(String(a.message).replace(/^#\d+\s+/, ''))}${proj ? ` <span class="tl-proj">em ${pmark(proj)}${esc(proj.name)}</span>` : ''}</div>
          <div class="when">${timeLabel(a.created_at)}</div>
        </div>
      </div>`;
  }
  return html + '</div>';
}

/* ---------- HTML: mapa de contribuições ---------- */
function heatSub(total, weeks) {
  const per = weeks >= 9 ? `${Math.round(weeks / 4.35)} meses` : `${weeks} semanas`;
  return `${plural(total, 'tarefa concluída', 'tarefas concluídas')} nos últimos ${per}`;
}
function heatmap(WEEKS = 26) {
  const counts = {};
  for (const t of realTasks()) {
    if (t.status === 'done' && t.completed_at) {
      const k = ymd(new Date(t.completed_at));
      counts[k] = (counts[k] || 0) + 1;
    }
  }
  const today = startOfDay(new Date());
  const start = new Date(today);
  start.setDate(start.getDate() - today.getDay() - (WEEKS - 1) * 7);
  let total = 0, cells = '';
  const months = [];
  let prevMonth = -1;
  for (let w = 0; w < WEEKS; w++) {
    const first = addDays(start, w * 7);
    months.push(first.getMonth() !== prevMonth ? MONTHS[first.getMonth()] : '');
    prevMonth = first.getMonth();
    for (let d = 0; d < 7; d++) {
      const day = addDays(first, d);
      if (day > today) { cells += '<i class="cell void"></i>'; continue; }
      const n = counts[ymd(day)] || 0;
      total += n;
      const lvl = n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4;
      const label = `${plural(n, 'tarefa concluída', 'tarefas concluídas')} em ${day.getDate()} de ${MONTHS[day.getMonth()]}`;
      const stop = S.heatDay ? S.heatDay === ymd(day) : day.getTime() === today.getTime();
      cells += `<i style="--c:${w}" class="cell ${day.getTime() === today.getTime() ? 'today' : ''} ${S.heatDay === ymd(day) ? 'sel' : ''}" role="button" tabindex="${stop ? 0 : -1}" aria-label="${label}" aria-pressed="${S.heatDay === ymd(day)}" data-l="${lvl}" data-tip="${label}" data-action="heat-day" data-value="${ymd(day)}"></i>`;
    }
  }
  if (months[1] && months[0]) months[0] = '';
  return { total, weeks: WEEKS, inner: `<div class="heat-inner">
      <div class="heat-months">${months.map((m) => `<span>${m}</span>`).join('')}</div>
      <div class="heat-days"><span></span><span>seg</span><span></span><span>qua</span><span></span><span>sex</span><span></span></div>
      <div class="heat" role="group" aria-label="Tarefas concluídas por dia. Use as setas para mudar o dia e Enter para ver as tarefas.">${cells}</div>
    </div>`, legend: `<div class="heat-legend">menos ${[0, 1, 2, 3, 4].map((l) => `<i class="cell" data-l="${l}"></i>`).join('')} mais</div>` };
}
let heatRO = null;
// Ajusta o mapa à largura do bloco: menos semanas quando estreito, sem rolagem
function fitHeat() {
  if (heatRO) { heatRO.disconnect(); heatRO = null; }
  const wraps = document.querySelectorAll('.heat-wrap');
  if (!wraps.length) return;
  const fit = (w) => {
    const avail = w.clientWidth - 4, gap = 3, label = 36;
    if (avail <= 0) return;
    const minCell = 14;
    const n = clamp(Math.floor((avail - label + gap) / (minCell + gap)), 4, 53);
    const cell = Math.min(18, Math.floor((avail - label - (n - 1) * gap) / n));
    if (+w.dataset.weeks !== n) {
      const h = heatmap(n);
      w.innerHTML = h.inner; w.dataset.weeks = n;
      const sub = w.closest('.card') && w.closest('.card').querySelector('.heat-sub');
      if (sub) sub.textContent = heatSub(h.total, n);
    }
    w.style.setProperty('--cell', Math.max(minCell - 1, cell) + 'px');
  };
  wraps.forEach(fit);
  if (window.ResizeObserver) {
    heatRO = new ResizeObserver(() => wraps.forEach(fit));
    wraps.forEach((w) => heatRO.observe(w));
  }
}
function streak() {
  const days = new Set(realTasks().filter((t) => t.status === 'done' && t.completed_at).map((t) => ymd(new Date(t.completed_at))));
  const c = startOfDay(new Date());
  if (!days.has(ymd(c))) c.setDate(c.getDate() - 1);
  let n = 0;
  while (days.has(ymd(c))) { n++; c.setDate(c.getDate() - 1); }
  return n;
}
