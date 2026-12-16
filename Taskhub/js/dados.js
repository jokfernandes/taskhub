/* Taskhub: Cronômetro, água, marcos, ordenação, recorrência e formatação. */
'use strict';

/* ---------- cronômetro das tarefas ---------- */
const elapsed = (t) => (t.time_spent || 0) + (t.timer_started_at ? Math.max(0, (Date.now() - Date.parse(t.timer_started_at)) / 1000) : 0);
function stopTimer(t, silent) {
  if (!t.timer_started_at) return;
  const add = Math.round(Math.max(0, (Date.now() - Date.parse(t.timer_started_at)) / 1000));
  updateTask(t, { time_spent: (t.time_spent || 0) + add, timer_started_at: null });
  if (!silent) logActivity('pause', taskMsg(t), t.project_id, t.id);
}
function startTimer(t) {
  if (t.timer_started_at || t.recurrence || t.status === 'done' || inArchive(t)) return;
  realTasks().forEach((o) => { if (o.timer_started_at && o.id !== t.id) stopTimer(o); }); // um cronômetro por vez
  const wasTodo = t.status === 'todo';
  updateTask(t, { timer_started_at: nowISO() });
  if (wasTodo) setStatus(t, 'doing');
  else logActivity('play', taskMsg(t), t.project_id, t.id);
}
// Cronômetro esquecido: depois de 4 horas seguidas, pergunta uma vez se o tempo está certo.
const TIMER_LONG = 4 * 3600;
const sinceTimer = (t) => Math.max(0, (Date.now() - Date.parse(t.timer_started_at)) / 1000);
function checkForgotten() {
  if (overlay.firstElementChild || document.hidden || S.loading || S.loadError) return;
  const t = activeTasks().find((x) => x.timer_started_at && sinceTimer(x) > TIMER_LONG);
  if (!t) return;
  let ack = '';
  try { ack = localStorage.getItem('taskhub:timerack') || ''; } catch (e) {}
  if (ack === t.timer_started_at) return;
  forgottenDialog(t);
}
const hmFields = (sec, id) => `<div class="hm"><label><input class="input num" type="number" inputmode="numeric" min="0" max="999" id="${id}-h" value="${Math.floor(sec / 3600)}" aria-label="Horas"> h</label><label><input class="input num" type="number" inputmode="numeric" min="0" max="59" id="${id}-m" value="${Math.floor((sec % 3600) / 60)}" aria-label="Minutos"> min</label></div>`;
function hmRead(id) {
  const n = (k, max) => { const el = document.getElementById(`${id}-${k}`); return clamp(Math.floor(Number(el && el.value) || 0), 0, max); };
  return n('h', 999) * 3600 + n('m', 59) * 60;
}
function forgottenDialog(t) {
  const st = new Date(t.timer_started_at), sec = sinceTimer(t);
  blurIn(overlay); overlay.innerHTML = `<div class="overlay center" data-action="timer-keep" data-id="${t.id}"><div class="dialog" role="alertdialog" aria-label="Cronômetro ligado há muito tempo" aria-describedby="fg-text">
      <h2>O cronômetro ficou ligado?</h2>
      <p class="dlg-text" id="fg-text">“${esc(t.title)}” está contando desde ${dayLabel(t.timer_started_at).toLowerCase()} às ${timeLabel(t.timer_started_at)}. Ajuste o tempo desta vez, se precisar.</p>
      <div class="field"><span class="lbl">Tempo desta vez</span>${hmFields(sec, 'fg')}</div>
      <div class="acts"><button type="button" class="btn ghost" data-action="timer-keep" data-id="${t.id}">Continuar contando</button><div class="r"><button type="button" class="btn primary" data-action="timer-fix" data-id="${t.id}">Parar e salvar</button></div></div>
    </div></div>`;
}
function playBtn(t, cls) {
  if (t.recurrence || t.status === 'done' || inArchive(t)) return '';
  const on = !!t.timer_started_at;
  return `<button class="play ${on ? 'on' : ''} ${cls || ''}" data-action="toggle-timer" data-id="${t.id}" aria-label="${on ? 'Pausar' : 'Iniciar'} cronômetro">${icon(on ? 'pause' : 'play', cls === 'lg' ? 18 : 13)}</button>`;
}
const timeChip = (t) => (elapsed(t) >= 1 || t.timer_started_at
  ? `<span class="tchip ${t.timer_started_at ? 'run' : ''}" data-elapsed="${t.id}">${fmtDur(elapsed(t))}</span>` : '');
const clChip = (t) => { const c = clStats(t); return c.total ? `<span class="cl-chip">${icon('listcheck', 13)}${c.done}/${c.total}</span>` : ''; };
// Em telas de toque o arrastar do HTML5 atrapalha o swipe: lá se usa o menu "Mover para…".
const dragAttr = () => (window.matchMedia && matchMedia('(pointer: coarse)').matches ? '' : 'draggable="true"');

/* ---------- v4: água, marcos, ordenação, cor, links, importar, revisão ---------- */
const colorOf = (p) => (p && COLORS.includes(p.color) ? p.color : '');
// Marca do projeto: bolinha colorida (projeto) ou pasta colorida (grupo). Sem cor escolhida, uma cor fixa pelo id.
const pcolor = (p) => colorOf(p) || COLORS[[...String(p.id || p.name || '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];
const pmark = (p, size) => (p ? (isGroup(p) ? `<span class="pmark fold ${size || ''}" style="--pc:${pcolor(p)}" aria-hidden="true">${icon('folder', size === 'lg' ? 20 : 15)}</span>` : `<i class="pmark dot ${size || ''}" style="--pc:${pcolor(p)}" aria-hidden="true"></i>`) : '');
const pdot = (p) => (colorOf(p) ? `<i class="pdot" style="background:${colorOf(p)}"></i>` : '');
const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : '#');
const density = () => { try { return localStorage.getItem('taskhub:density') === 'compact' ? 'compact' : 'comfortable'; } catch (e) { return 'comfortable'; } };
const saveDensity = (v) => { try { localStorage.setItem('taskhub:density', v); } catch (e) {} prefsSoon(); };
const applyDensity = () => { document.documentElement.dataset.density = density(); };

function saveSort(v) { S.sort = v; try { localStorage.setItem('taskhub:sort', v); } catch (e) {} prefsSoon(); }
function taskSorter() {
  if (S.sort === 'due') return (a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || b.priority - a.priority;
  if (S.sort === 'created') return (a, b) => b.created_at.localeCompare(a.created_at);
  if (S.sort === 'manual') return (a, b) => a.position - b.position;
  return (a, b) => b.priority - a.priority || a.position - b.position;
}

// Água: uma linha por dia. A meta é do dia; dia novo herda a meta do último registro.
const waterRow = (day) => S.water.find((w) => w.day === day);
const waterLast = () => waterRow(ymd(new Date())) || [...S.water].sort((a, b) => b.day.localeCompare(a.day))[0];
function waterGoal() { const r = waterLast(); return r ? r.goal : 8; }
// Recipiente e volume: copo ou garrafa, em ml. Linhas antigas sem esses campos ficam como copo de 250 ml.
function waterUnit() { const r = waterLast(); return { unit: r && r.unit === 'bottle' ? 'bottle' : 'cup', ml: r && r.ml ? r.ml : (r && r.unit === 'bottle' ? 500 : 250) }; }
function waterSet(patch) {
  const day = ymd(new Date());
  let r = waterRow(day);
  if (!r) {
    const prev = waterLast();
    r = { id: detUUID(`water:${(S.user && S.user.id) || 'local'}:${day}`), day, cups: 0, goal: waterGoal() };
    if (prev && prev.unit) { r.unit = prev.unit; r.ml = prev.ml; }
    S.water.push(r);
  }
  Object.assign(r, patch);
  persist('water_log', r);
}
const litros = (ml) => (ml >= 1000 ? `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L` : `${ml} ml`);
function waterCard() {
  const cups = (waterRow(ymd(new Date())) || {}).cups || 0;
  const goal = waterGoal(), { unit, ml } = waterUnit();
  const one = unit === 'bottle' ? 'garrafa' : 'copo', many = unit === 'bottle' ? 'garrafas' : 'copos';
  const pct = clamp(cups / goal, 0, 1), full = cups >= goal;
  const lvl = (1 - pct) * 100; // 0 = cheio
  return `<section class="card water ${full ? 'full' : ''}">
      <button type="button" class="w-orb" data-action="water-add" aria-label="Tomei ${unit === 'bottle' ? 'uma' : 'um'} ${one} de ${ml} ml. ${cups} de ${goal} hoje.">
        <svg viewBox="0 0 120 120" aria-hidden="true"><defs>
          <clipPath id="w-clip"><circle cx="60" cy="60" r="54"/></clipPath>
          <linearGradient id="w-grad" gradientUnits="userSpaceOnUse" x1="60" y1="114" x2="60" y2="6"><stop offset="0" stop-color="var(--blob2)"/><stop offset=".5" stop-color="var(--blob1)"/><stop offset="1" stop-color="var(--blob3)"/></linearGradient>
          <mask id="w-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120"><g class="w-level" style="transform:translateY(${(6 + lvl * 1.08).toFixed(1)}px)">
            <path class="w-wave w2" d="M0 8 Q15 0 30 8 T60 8 T90 8 T120 8 T150 8 T180 8 T210 8 T240 8 V140 H0Z"/>
            <path class="w-wave" d="M0 8 Q15 16 30 8 T60 8 T90 8 T120 8 T150 8 T180 8 T210 8 T240 8 V140 H0Z"/></g></mask></defs>
          <circle cx="60" cy="60" r="54" class="w-glass"/>
          <rect x="0" y="0" width="120" height="120" fill="url(#w-grad)" mask="url(#w-mask)" clip-path="url(#w-clip)"/>
          <circle cx="60" cy="60" r="54" class="w-rim"/>
        </svg>
        <span class="w-num"><b>${cups}</b></span>
      </button>
      <div class="w-info">
        <div class="w-top"><span class="w-lbl">${icon('droplet', 14)}Água hoje</span>
          <span class="w-tools"><button type="button" class="icon-btn sm" data-action="water-sub" aria-label="Desfazer ${unit === 'bottle' ? 'uma' : 'um'} ${one}" title="Desfazer ${one}" ${cups ? '' : 'disabled'}>${icon('reset', 15)}</button><button type="button" class="icon-btn sm ${S.waterEdit ? 'on' : ''}" data-action="water-edit" aria-expanded="${S.waterEdit}" aria-label="Editar meta e recipiente" title="Editar meta e recipiente">${icon('sliders', 15)}</button></span></div>
        <b class="w-vol">${litros(cups * ml)}<small> de ${litros(goal * ml)}</small></b>
        <p class="w-sub">${cups} de ${goal} ${many}. ${full ? 'Meta do dia batida.' : `Faltam ${goal - cups} ${goal - cups === 1 ? one : many} de ${ml} ml. Toque no círculo a cada ${one}.`}</p>
        ${S.waterEdit ? `<div class="w-edit">
          <div class="segmented sm" role="group" aria-label="Recipiente">${[['cup', 'Copo'], ['bottle', 'Garrafa']].map(([k, l]) => `<button type="button" class="${unit === k ? 'on' : ''}" data-action="water-unit" data-value="${k}" aria-pressed="${unit === k}">${l}</button>`).join('')}</div>
          <label class="w-field">ml cada<input class="input" type="number" id="water-ml" min="50" max="3000" step="50" value="${ml}"></label>
          <label class="w-field">Meta<input class="input" type="number" id="water-goal" min="1" max="30" value="${goal}" aria-label="Meta de ${many} por dia"></label>
        </div>` : ''}
      </div></section>`;
}

// Marcos
const projMilestones = (pid) => S.milestones.filter((m) => m.project_id === pid).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
function msStats(m) {
  const ts = realTasks().filter((t) => t.milestone_id === m.id);
  const d = ts.filter((t) => t.status === 'done').length;
  return { done: d, total: ts.length, pct: ts.length ? Math.round((d / ts.length) * 100) : 0 };
}
function saveMilestone(m) {
  const i = S.milestones.findIndex((x) => x.id === m.id);
  if (i >= 0) S.milestones[i] = m; else S.milestones.push(m);
  persist('milestones', m);
}
function deleteMilestone(m) {
  const affected = S.tasks.filter((t) => t.milestone_id === m.id);
  S.milestones = S.milestones.filter((x) => x.id !== m.id);
  affected.forEach((t) => { t.milestone_id = null; });
  undoable('Marco excluído', () => {
    S.milestones.push(m);
    affected.forEach((t) => { t.milestone_id = m.id; });
    render();
  }, () => removeRow('milestones', m.id));
}
function milestonesBlock(p) {
  const ms = projMilestones(p.id);
  const today = ymd(new Date());
  if (!ms.length) return `<div class="ms-box none"><button class="btn ghost ms-add" data-action="new-milestone" data-id="${p.id}">${icon('plus', 15)}Adicionar marco</button></div>`;
  return `<div class="ms-box" role="group" aria-label="Marcos"><div class="ms-head"><span class="section-label">Marcos</span><button class="btn ghost" data-action="new-milestone" data-id="${p.id}">${icon('plus', 15)}Marco</button></div>
      ${ms.length ? `<div class="ms-list">${ms.map((m) => {
        const s = msStats(m);
        const late = m.due_date && m.due_date < today && s.pct < 100;
        const on = S.filters.ms === m.id;
        // Com tarefas: tocar filtra a lista. Sem tarefas: abre a edição.
        return `<div class="ms-wrap"><button type="button" class="ms ${on ? 'on' : ''}" data-action="${s.total ? 'filter-milestone' : 'edit-milestone'}" data-id="${m.id}"${s.total ? ` aria-pressed="${on}"` : ''}><span class="ms-title">${esc(m.title)}</span>
          ${s.total ? `<span class="progress-row" style="margin:0"><span class="progress"><i style="width:${s.pct}%"></i></span><small>${s.done}/${s.total}</small></span>` : '<small class="ms-none">Sem tarefas ligadas</small>'}
          ${m.due_date ? `<span class="due ${late ? 'overdue' : ''}">${icon('calendar', 13)}${shortDate(m.due_date)}</span>` : ''}</button>
          ${s.total ? `<button type="button" class="icon-btn sm ms-edit" data-action="edit-milestone" data-id="${m.id}" aria-label="Editar marco ${esc(m.title)}">${icon('edit', 14)}</button>` : ''}</div>`;
      }).join('')}</div>` : ''}</div>`;
}
function milestoneDialog(projectId, m) {
  blurIn(overlay); overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${m ? 'Editar marco' : 'Novo marco'}">
      <h2>${m ? 'Editar marco' : 'Novo marco'}</h2>
      <form data-form="milestone" data-id="${m ? m.id : ''}" data-project="${projectId}">
        <div class="field"><label for="ms-title">Nome</label><input class="input" id="ms-title" name="title" value="${esc(m ? m.title : '')}" placeholder="Ex.: Lançamento da v1" required maxlength="80"></div>
        <div class="field"><label for="ms-date">Data</label><input class="input" type="date" id="ms-date" name="due" value="${esc((m && m.due_date) || '')}"></div>
        <div class="note">O progresso vem das tarefas ligadas a este marco, no painel de cada tarefa.</div>
        <div class="acts">${m ? '<button type="button" class="btn danger ghost" data-action="delete-milestone">Excluir</button>' : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${m ? 'Salvar' : 'Criar marco'}</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('ms-title'); if (i) i.focus(); }, 30);
}

// Heatmap: lista do dia clicado
// Atualizações locais: refazem só o bloco que mudou, sem redesenhar a tela inteira.
function patchWater(action) {
  const el = document.querySelector('section.card.water');
  if (!el || S.waterEdit) { render(); return; }
  const oldLvl = el.querySelector('.w-level'), from = oldLvl ? oldLvl.style.transform : '', wasFull = el.classList.contains('full');
  el.outerHTML = waterCard();
  const lvl = document.querySelector('section.card.water .w-level');
  if (lvl && from) { const to = lvl.style.transform; lvl.style.transform = from; void lvl.getBoundingClientRect(); lvl.style.transform = to; }
  if (action === 'water-add') {
    const c = document.querySelector('section.card.water'), o = c && c.querySelector('.w-orb');
    if (o) o.classList.add('pop');
    if (c && !wasFull && c.classList.contains('full')) { c.classList.add('hit'); spinLogo(); }
  }
  const b = document.querySelector(`section.card.water [data-action="${action}"]`);
  if (b) b.focus({ preventScroll: true });
}
function patchHeat() {
  const sec = document.querySelector('.hb[data-k="heat"] > section');
  if (!sec) return false;
  sec.querySelectorAll('.heat .cell[data-value]').forEach((c) => {
    const on = c.dataset.value === S.heatDay;
    c.classList.toggle('sel', on);
    c.setAttribute('aria-pressed', String(on));
  });
  const old = sec.querySelector('.heat-day');
  if (old) old.remove();
  const html = heatDayList();
  if (html) sec.insertAdjacentHTML('beforeend', html);
  return true;
}
function heatDayList() {
  if (!S.heatDay) return '';
  const items = realTasks().filter((t) => t.status === 'done' && t.completed_at && ymd(new Date(t.completed_at)) === S.heatDay);
  const d = parseYMD(S.heatDay);
  return `<div class="heat-day"><div class="group-head">${d.getDate()} de ${MONTHS[d.getMonth()]} <span class="n">${plural(items.length, 'concluída', 'concluídas')}</span></div>
      ${items.length ? `<div class="list">${items.map((t) => taskRow(t)).join('')}</div>` : '<div class="empty sm"><p>Nada concluído neste dia.</p></div>'}</div>`;
}
const tip = document.createElement('div');
tip.id = 'tip';
document.body.appendChild(tip);
document.addEventListener('mouseover', (e) => {
  const c = e.target.closest && e.target.closest('[data-tip]');
  if (!c) { tip.style.display = 'none'; return; }
  tip.textContent = c.dataset.tip;
  tip.style.display = 'block';
  const r = c.getBoundingClientRect();
  tip.style.left = Math.round(clamp(r.left + r.width / 2 - tip.offsetWidth / 2, 8, window.innerWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = Math.round(r.top - tip.offsetHeight - 8) + 'px';
});

// Revisão semanal
function reviewView() {
  const from = startOfDay(new Date());
  from.setDate(from.getDate() - 6);
  const all = realTasks();
  const done = all.filter((t) => t.status === 'done' && t.completed_at && new Date(t.completed_at) >= from).sort((a, b) => b.completed_at.localeCompare(a.completed_at));
  const live = activeTasks();
  const stale = live.filter((t) => t.status !== 'done' && !t.timer_started_at && Date.now() - Date.parse(t.updated_at) > 7 * DAY_MS).sort((a, b) => a.updated_at.localeCompare(b.updated_at));
  const waiting = live.filter((t) => t.status === 'waiting' || t.status === 'approval');
  const late = live.filter((t) => { const d = dueInfo(t); return d && d.overdue; });
  const block = (title, items, empty) => `<section class="card" style="margin-top:14px"><h2>${title} <small>${items.length}</small></h2>
      ${items.length ? `<div class="list">${items.map((t) => taskRow(t, 'proj')).join('')}</div>` : `<div class="empty sm"><p>${empty}</p></div>`}</section>`;
  return `<div class="page-head"><div><h1>Revisão semanal</h1><p class="sub">${shortDate(ymd(from))} a ${shortDate(ymd(new Date()))}</p></div></div>
      ${(() => {
        const days = Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i), k = ymd(d); return { d, n: done.filter((t) => ymd(new Date(t.completed_at)) === k).length }; });
        const max = Math.max(1, ...days.map((x) => x.n)), top = Math.max(...days.map((x) => x.n));
        const zero = (n, one, many) => `<span class="${n ? 'has' : ''}"><b>${n}</b> ${n === 1 ? one : many}</span>`;
        return `<div class="rv-top">
          <div class="stat hero"><b>${done.length}</b><span>${done.length === 1 ? 'concluída' : 'concluídas'} na semana</span></div>
          <section class="card rv-week"><h2>Por dia</h2>
            <div class="rv-bars" role="img" aria-label="Concluídas por dia: ${days.map((x) => `${x.d.toLocaleDateString('pt-BR', { weekday: 'long' })} ${x.n}`).join(', ')}">${days.map((x) => `<div class="rv-day ${top && x.n === top ? 'best' : ''}"><b>${x.n || ''}</b><i style="height:${Math.max(4, Math.round((x.n / max) * 100))}%"></i><span>${x.d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span></div>`).join('')}</div>
            <p class="rv-line">${zero(stale.length, 'parada há 7+ dias', 'paradas há 7+ dias')}${zero(waiting.length, 'aguardando', 'aguardando')}${zero(late.length, 'atrasada', 'atrasadas')}</p>
          </section></div>`;
      })()}
      ${block('Concluídas', done, 'Nada concluído nos últimos 7 dias.')}
      ${stale.length ? block('Paradas', stale, '') : ''}
      ${waiting.length ? block('Aguardando e em aprovação', waiting, '') : ''}
      ${late.length ? block('Atrasadas', late, '') : ''}
      ${timeReport()}`;
}

async function exportBackup() {
  const { json, partial } = await Store.exportAll(S);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.download = `taskhub-backup-${ymd(new Date())}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  if (!partial) lsSet('taskhub:lastbackup', Date.now());
  if (S.route.view === 'home') render();
  toast(partial ? 'Sem conexão: o backup saiu só com o histórico recente.' : 'Backup exportado', partial ? 'error' : '');
}

// Tempo por projeto: o app guarda o total de cada tarefa, então o período é o da conclusão.
const TIME_PERIODS = [['month', 'Concluídas este mês'], ['last', 'Concluídas no mês passado'], ['all', 'Tudo, com as abertas']];
function timeTasks() {
  const per = S.timePeriod || 'month', now = new Date();
  const key = monthKey(per === 'last' ? new Date(now.getFullYear(), now.getMonth() - 1, 1) : now);
  return realTasks().filter((t) => elapsed(t) >= 60 && getProject(t.project_id)
    && (per === 'all' || (t.status === 'done' && t.completed_at && monthKey(new Date(t.completed_at)) === key)));
}
const hours = (sec) => `${Math.floor(sec / 3600)}h ${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}min`;
function timeReport() {
  const ts = timeTasks(), by = new Map();
  ts.forEach((t) => by.set(t.project_id, (by.get(t.project_id) || 0) + elapsed(t)));
  const rows = [...by].sort((a, b) => b[1] - a[1]), total = rows.reduce((n, r) => n + r[1], 0), max = rows.length ? rows[0][1] : 1;
  return `<section class="card time-rep" style="margin-top:14px"><h2>Tempo por projeto <small>${hours(total)}</small></h2>
      <div class="time-tools"><select class="select" id="time-period" aria-label="Período do relatório">${TIME_PERIODS.map(([k, l]) => `<option value="${k}" ${(S.timePeriod || 'month') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button type="button" class="btn" data-action="time-csv" ${ts.length ? '' : 'disabled'}>${icon('download', 15)}Exportar CSV</button></div>
      ${rows.length ? `<ul class="time-list">${rows.map(([pid, sec]) => { const p = getProject(pid); return `<li><span class="time-name">${pmark(p)}${esc(pathName(p))}</span><b>${hours(sec)}</b><span class="progress"><i style="width:${Math.round((sec / max) * 100)}%"></i></span></li>`; }).join('')}</ul>`
        : '<div class="empty sm"><p>Nenhum tempo registrado neste período. Use o cronômetro das tarefas.</p></div>'}</section>`;
}
function timeCsv() {
  // Aspas em tudo e apóstrofo antes de =, +, - e @ para a planilha não tratar como fórmula.
  const cell = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [['Projeto', 'Tarefa', 'Status', 'Concluída em', 'Horas'], ...timeTasks().map((t) => [pathName(getProject(t.project_id)), t.title, STATUS[t.status],
    t.status === 'done' && t.completed_at ? new Date(t.completed_at).toLocaleDateString('pt-BR') : '', (elapsed(t) / 3600).toFixed(2).replace('.', ',')])];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  link.download = `taskhub-tempo-${ymd(new Date())}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Lembrete de backup: depois de 30 dias (ou se nunca foi feito e já há bastante coisa).
const lsNum = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch (e) { return 0; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) {} };
function backupReminder() {
  const last = lsNum('taskhub:lastbackup'), days = Math.floor((Date.now() - last) / DAY_MS);
  if (Date.now() < lsNum('taskhub:backupsnooze') || (last ? days < 30 : realTasks().length < 10)) return '';
  return `<div class="card backup-note" role="note"><span>${last ? `Seu último backup foi há ${days} dias.` : 'Você ainda não fez backup neste aparelho.'}</span>
      <span class="r"><button type="button" class="btn ghost" data-action="backup-later">Depois</button><button type="button" class="btn" data-action="export">${icon('download', 15)}Exportar backup</button></span></div>`;
}

// Importar backup (junta com o que existe; nada é apagado)
async function importBackup(file) {
  let d;
  try { d = JSON.parse(await file.text()); } catch (e) { toast('Arquivo inválido.', 'error'); return; }
  const pick = (k) => (Array.isArray(d[k]) ? d[k].filter((r) => r && r.id).map((r) => { const { user_id, ...row } = r; return row; }) : []);
  const set = { projects: pick('projects'), milestones: pick('milestones'), tasks: pick('tasks'), activity: pick('activity'), water_log: pick('water_log'), finance_items: pick('finance_items'), finance_payments: pick('finance_payments'), finance_lines: pick('finance_lines'), finance_receipts: pick('finance_receipts'), finance_meal: pick('finance_meal'), ref_nodes: pick('ref_nodes'), ref_edges: pick('ref_edges') };
  if (has14()) { set.pomo_log = pick('pomo_log'); set.project_templates = pick('project_templates'); } // aparência não entra: vale a deste aparelho
  else set.tasks.forEach((t) => { delete t.due_time; delete t.archived_at; });
  set.projects.sort((a, b) => (a.parent_id ? 1 : 0) - (b.parent_id ? 1 : 0));
  { // pastas antes do que está dentro delas
    const by = new Map(set.ref_nodes.map((n) => [n.id, n])), depth = (n) => { let d = 0; for (let c = n; c && c.parent_id && by.has(c.parent_id) && d < 30; c = by.get(c.parent_id)) d++; return d; };
    set.ref_nodes.sort((a, b) => depth(a) - depth(b));
  }
  if (!Object.values(set).some((a) => a.length)) { toast('Nenhum dado encontrado no arquivo.', 'error'); return; }
  askDialog('Importar backup?', `${plural(set.projects.length, 'projeto', 'projetos')} e ${plural(set.tasks.length, 'tarefa', 'tarefas')}. Itens com o mesmo id são atualizados; nada é apagado.`, 'Importar', () => runImport(set));
}
async function runImport(set) {
  closeOverlay();
  toast('Importando backup…');
  for (const table of Object.keys(set)) {
    try { await Store.saveMany(table, set[table]); } catch (e) { console.error(e); toast('Falha ao importar. Importação interrompida.', 'error'); return; }
  }
  await loadData();
  runRecurrences();
  closeOverlay();
  render();
  toast('Backup importado');
}

function addLink() {
  const t = getTask(drawerId);
  const urlEl = document.getElementById('d-link-url'), titleEl = document.getElementById('d-link-title');
  if (!t || !urlEl) return;
  let raw = urlEl.value.trim();
  if (!raw) return;
  if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  let u;
  try { u = new URL(raw); } catch (e) { toast('Link inválido', 'error'); return; }
  const title = (titleEl.value.trim() || u.hostname.replace(/^www\./, '')).slice(0, 60);
  updateTask(t, { links: [...t.links, { id: uid(), title, url: u.href }] });
  refreshDrawer(); render();
  const i = document.getElementById('d-link-url'); if (i) i.focus();
}

/* ---------- recorrência ---------- */
function alignOcc(rec, startStr) {
  let d = parseYMD(startStr);
  if (rec.freq === 'weekdays') while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
  if (rec.freq === 'weekly') {
    const days = rec.days && rec.days.length ? rec.days : [d.getDay()];
    for (let i = 0; i < 7 && !days.includes(d.getDay()); i++) d = addDays(d, 1);
  }
  return ymd(d);
}
function nextOcc(rec, fromStr) {
  const d = parseYMD(fromStr);
  if (rec.freq === 'weekdays') {
    let n = addDays(d, 1);
    while (n.getDay() === 0 || n.getDay() === 6) n = addDays(n, 1);
    return ymd(n);
  }
  if (rec.freq === 'weekly') {
    const days = rec.days && rec.days.length ? rec.days : [d.getDay()];
    let n = addDays(d, 1);
    for (let i = 0; i < 7 && !days.includes(n.getDay()); i++) n = addDays(n, 1);
    return ymd(n);
  }
  if (rec.freq === 'monthly') {
    const day = rec.day || d.getDate();
    const mi = d.getMonth() + 1;
    const last = new Date(d.getFullYear(), mi + 1, 0).getDate();
    return ymd(new Date(d.getFullYear(), mi, Math.min(day, last)));
  }
  return ymd(addDays(d, Math.max(1, rec.interval || 1)));
}
function describeRec(rec) {
  if (rec.freq === 'weekdays') return 'Dias úteis';
  if (rec.freq === 'weekly') {
    const days = [...(rec.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    return days.length === 7 ? 'Todos os dias' : `Toda ${days.map((d) => WD[d]).join(', ')}`;
  }
  if (rec.freq === 'monthly') return `Todo dia ${rec.day || '?'} do mês`;
  return (rec.interval || 1) === 1 ? 'Todos os dias' : `A cada ${rec.interval} dias`;
}
// Gera as tarefas das recorrências vencidas. Se ficou dias sem abrir o app, gera só a mais recente.
function runRecurrences() {
  const today = ymd(new Date());
  let changed = false;
  for (const tpl of templates()) {
    if (tpl.recurrence.paused || !tpl.recur_next || tpl.recur_next > today || inArchive(tpl)) continue;
    const until = tpl.recurrence.until || null;
    let occ = null, next = tpl.recur_next, guard = 0;
    while (next && next <= today && guard++ < 800) {
      if (until && next > until) { next = null; break; }
      occ = next; next = nextOcc(tpl.recurrence, next);
    }
    if (until && next && next > until) next = null; // passou da data final: encerra
    const id = detUUID(`${tpl.id}:${occ}`);
    const p = getProject(tpl.project_id);
    if (occ && p && !getTask(id)) {
      p.task_counter = (p.task_counter || 0) + 1;
      const t = baseTask(p.id, p.task_counter, tpl.title, {
        id, description: tpl.description, priority: tpl.priority, labels: [...tpl.labels],
        checklist: tpl.checklist.map((c) => ({ id: uid(), text: c.text, done: false })),
        due_date: occ, recur_source: tpl.id, links: (tpl.links || []).map((l) => ({ ...l, id: uid() }))
      });
      S.tasks.push(t);
      // Só insere se o servidor ainda não tiver: não sobrescreve o que outro aparelho já concluiu.
      const act = { id: detUUID(`recurred:${id}`), project_id: p.id, task_id: id, type: 'recurred', message: taskMsg(t), created_at: nowISO() };
      S.activity.unshift(act);
      persist('projects', p).then(() => createRow('tasks', t)).then(() => createRow('activity', act));
    }
    updateTask(tpl, { recur_next: next });
    changed = true;
  }
  return changed;
}
function createTemplate(projectId, { title, priority, rec, start, extra }) {
  let rn = alignOcc(rec, start);
  if (rec.until && rn > rec.until) rn = null;
  const t = baseTask(projectId, 0, title, { priority, recurrence: rec, recur_next: rn, ...(extra || {}) });
  S.tasks.push(t);
  persist('tasks', t).then(() => logActivity('recurring', `${title} (${describeRec(rec).toLowerCase()})`, projectId, t.id));
  return t;
}

/* ---------- formatação ---------- */
function dueInfo(t) {
  if (!t.due_date) return null;
  const dt = parseYMD(t.due_date);
  const diff = Math.round((dt - startOfDay(new Date())) / DAY_MS);
  const label = diff === 0 ? 'Hoje' : diff === 1 ? 'Amanhã' : diff === -1 ? 'Ontem' : `${dt.getDate()} ${MONTHS[dt.getMonth()]}`;
  return { label, overdue: diff < 0 && t.status !== 'done', diff };
}
function dayLabel(iso) {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY_MS);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
}
const timeLabel = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const shortDate = (s) => { const d = parseYMD(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
