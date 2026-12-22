/* Taskhub: movimento avançado (v58 a v61). Reorganização suave (FLIP), destaque que desliza, dígitos que rolam,
   avisos que nascem do toque, gráficos que seguem o cursor, símbolo em SVG, abertura do dia e quadro de Referências vivo.
   Tudo respeita "Movimento: desligado" e o reduzir movimento do sistema (motionOff). */
'use strict';

/* ---------- símbolo em SVG: três pílulas, cores do tema ---------- */
const SYM_PATHS = [
  ['w', 'M31.35,93.81l9.62-77.62C42.23,6.07,51.45-1.11,61.57.14c10.12,1.26,17.31,10.48,16.05,20.6l-9.62,77.62c-1.26,10.12-10.48,17.3-20.6,16.05C37.28,113.15,30.09,103.93,31.35,93.81Z'],
  ['l', 'M107.51,34.84c-3.98-9.39-14.81-13.78-24.2-9.81L11.27,55.51c-9.39,3.97-13.78,14.81-9.81,24.2,3.98,9.39,14.81,13.78,24.2,9.81l72.04-30.48C107.09,55.07,111.48,44.24,107.51,34.84Z'],
  ['o', 'M79.75,92.37L11.33,54.48C2.41,49.54-.82,38.31,4.12,29.38c4.94-8.92,16.18-12.14,25.1-7.2l68.42,37.89c8.92,4.94,12.15,16.18,7.21,25.1C99.91,94.09,88.67,97.31,79.75,92.37Z'],
];
const sym = (cls = '', style = '') => `<svg class="sym ${cls}" viewBox="0 0 108.97 114.55" aria-hidden="true" focusable="false"${style ? ` style="${style}"` : ''}>${SYM_PATHS.map(([k, d]) => `<path class="sym-${k}" d="${d}"/>`).join('')}</svg>`;

/* ---------- FLIP: itens deslizam do lugar antigo para o novo depois do render ---------- */
const FLIP_SEL = '.task[data-id], .dl-item[data-id], .card-t[data-card], .hb[data-k], .proj-card, .fin-row, .search-row, .cal-it[data-id]:not(.rec), .rv-row[data-id]';
const flipGroup = (el) => (el.matches('.task, .dl-item') ? 'tarefa' : el.className.split(' ')[0]); // a linha segue a tarefa de um bloco a outro
const flipKey = (el) => el.dataset.id || el.dataset.card || el.dataset.k || el.getAttribute('href') || el.dataset.id;
function flipCapture() {
  if (motionOff()) return null;
  const m = new Map();
  document.querySelectorAll(FLIP_SEL).forEach((el) => { const k = flipKey(el); if (k) m.set(flipGroup(el) + '|' + k, el.getBoundingClientRect()); });
  return { m, hash: location.hash };
}
function flipPlay(F) {
  if (!F || F.hash !== location.hash || motionOff()) return;
  document.querySelectorAll(FLIP_SEL).forEach((el) => {
    const k = flipKey(el), r0 = k && F.m.get(flipGroup(el) + '|' + k);
    if (!r0 || !r0.width || el.hidden) return;
    const r1 = el.getBoundingClientRect(), dx = r0.left - r1.left, dy = r0.top - r1.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    if (Math.abs(dy) > window.innerHeight) return; // muito longe: não anima
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  });
}

/* ---------- do cartão ao projeto: o nome vira o título e a bolinha vira a barra de progresso (e o caminho de volta) ---------- */
function projMorphOff() { document.querySelectorAll('[data-vt]').forEach((el) => { el.style.viewTransitionName = ''; el.removeAttribute('data-vt'); }); }
function projMorph(id) {
  projMorphOff();
  if (!id) return () => {};
  const card = document.querySelector(`.view .proj-card[href="#/p/${id}"]`), inProj = S.route.view === 'project' || document.querySelector('.view .proj-head');
  const onPage = !card && inProj;
  const name = card ? card.querySelector('h3') : onPage ? document.querySelector('.view .proj-head h1') : null;
  const dot = card ? card.querySelector('.pmark') : onPage ? document.querySelector('.view .proj-prog .progress') : null;
  const set = (el, n) => { if (!el) return; const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > window.innerHeight) return; el.style.viewTransitionName = n; el.dataset.vt = n; };
  set(name, 'proj-name'); set(dot, 'proj-dot');
  return projMorphOff;
}

/* ---------- destaque que desliza nas abas e grupos de opções ---------- */
const SEG_LAST = new Map();
function segPills(root = document) {
  root.querySelectorAll('.segmented, .board-tabs').forEach((seg, i) => {
    const act = seg.querySelector(':scope > .on, :scope > [aria-selected="true"]');
    let pill = seg.querySelector(':scope > .seg-pill');
    if (!act) { if (pill) pill.remove(); return; }
    if (!pill) { pill = document.createElement('i'); pill.className = 'seg-pill'; pill.setAttribute('aria-hidden', 'true'); seg.prepend(pill); }
    seg.classList.add('has-pill');
    const box = { x: act.offsetLeft, y: act.offsetTop, w: act.offsetWidth, h: act.offsetHeight };
    const key = (seg.getAttribute('aria-label') || seg.className) + '|' + i + '|' + (location.hash.split('/').slice(0, 3).join('/'));
    const prev = SEG_LAST.get(key);
    const place = (b) => { pill.style.width = b.w + 'px'; pill.style.height = b.h + 'px'; pill.style.transform = `translate(${b.x}px, ${b.y}px)`; };
    pill.style.transition = 'none';
    if (prev && prev.act !== act.textContent && !motionOff()) {
      place(prev.box); void pill.offsetWidth; pill.style.transition = ''; place(box);
    } else { place(box); void pill.offsetWidth; pill.style.transition = ''; }
    SEG_LAST.set(key, { box, act: act.textContent });
    if (seg.scrollWidth > seg.clientWidth) seg.scrollLeft = act.offsetLeft - (seg.clientWidth - act.offsetWidth) / 2; // aba ativa sempre à vista
  });
}

/* ---------- dígitos que rolam (valores em reais) ---------- */
function rollText(el, oldTxt) {
  const txt = el.textContent;
  if (motionOff() || !oldTxt || oldTxt === txt) return;
  const up = parseFloat(txt.replace(/[^\d,-]/g, '').replace(',', '.')) >= parseFloat(oldTxt.replace(/[^\d,-]/g, '').replace(',', '.'));
  const a = [...txt], b = [...oldTxt], off = a.length - b.length;
  el.innerHTML = a.map((c, i) => `<span class="rd${/\d/.test(c) && c !== b[i - off] ? ' ch' : ''}">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
  [...el.querySelectorAll('.rd.ch')].reverse().forEach((s, k) => s.animate(
    [{ transform: `translateY(${up ? 55 : -55}%)`, opacity: 0, filter: 'blur(3px)' }, { transform: 'none', opacity: 1, filter: 'blur(0)' }],
    { duration: 420, delay: k * 28, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' }));
  setTimeout(() => { if (el.isConnected) el.textContent = txt; }, 420 + a.length * 28 + 60);
}

/* ---------- avisos nascem do último toque ---------- */
let lastTap = null;
document.addEventListener('pointerdown', (e) => { lastTap = { x: e.clientX, y: e.clientY, t: Date.now() }; }, { capture: true, passive: true });
function toastFromTap(el) {
  if (motionOff() || !lastTap || Date.now() - lastTap.t > 1500) return;
  requestAnimationFrame(() => {
    const r = el.getBoundingClientRect();
    const dx = lastTap.x - (r.left + r.width / 2), dy = lastTap.y - (r.top + r.height / 2);
    el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }],
      { duration: 460, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  });
}

/* ---------- gráficos e tabela seguem o cursor ---------- */
document.addEventListener('pointerover', (e) => {
  const td = e.target.closest && e.target.closest('.pl td, .pl thead th');
  const tb = td && td.closest('.pl');
  document.querySelectorAll('.pl .col-on').forEach((c) => c.classList.remove('col-on'));
  if (!tb || td.cellIndex < 1) return;
  tb.querySelectorAll('tr').forEach((tr) => { const c = tr.cells[td.cellIndex]; if (c && tr.cells.length > 2) c.classList.add('col-on'); });
}, { passive: true });

/* ---------- busca: realce que desliza entre os resultados ---------- */
document.addEventListener('focusin', (e) => {
  const row = e.target.closest && e.target.closest('.search-row');
  const box = document.getElementById('gs-results');
  if (!box) return;
  let hl = box.querySelector(':scope > .sr-hl');
  if (!row) { if (hl) hl.style.opacity = '0'; return; }
  if (!hl) { hl = document.createElement('i'); hl.className = 'sr-hl'; hl.setAttribute('aria-hidden', 'true'); box.prepend(hl); hl.style.transition = 'none'; }
  const br = box.getBoundingClientRect(), rr = row.getBoundingClientRect();
  hl.style.width = rr.width + 'px'; hl.style.height = rr.height + 'px';
  hl.style.transform = `translate(${rr.left - br.left}px, ${rr.top - br.top + box.scrollTop}px)`;
  hl.style.opacity = '1';
  void hl.offsetWidth; hl.style.transition = '';
});

/* ---------- Referências: pontos crescem perto do cursor e onda ao colar ---------- */
document.addEventListener('pointermove', (e) => {
  const mb = e.target.closest && e.target.closest('.mb');
  if (!mb || motionOff()) { document.querySelectorAll('.mb.lens').forEach((m) => m.classList.remove('lens')); return; }
  const r = mb.getBoundingClientRect();
  mb.style.setProperty('--mx', (e.clientX - r.left) + 'px');
  mb.style.setProperty('--my', (e.clientY - r.top) + 'px');
  mb.classList.add('lens');
}, { passive: true });
let waveFor = null; // item novo de Referências que ainda vai fazer a onda
function mbWaveAfterRender() {
  if (!waveFor) return;
  const it = document.querySelector(`.mb-item[data-id="${waveFor}"]`);
  waveFor = null;
  if (it) { const r = it.getBoundingClientRect(); mbWave(r.left + r.width / 2, r.top + r.height / 2); }
}
function mbWave(x, y) {
  const mb = document.querySelector('.mb');
  if (!mb || motionOff()) return;
  const r = mb.getBoundingClientRect();
  const w = document.createElement('i');
  w.className = 'mb-wave'; w.setAttribute('aria-hidden', 'true');
  w.style.left = ((x ?? r.left + r.width / 2) - r.left) + 'px'; w.style.top = ((y ?? r.top + r.height / 2) - r.top) + 'px';
  mb.appendChild(w);
  setTimeout(() => w.remove(), 1000);
}

/* ---------- símbolo: pílulas se separam e voltam (dia concluído, meta de água) ---------- */
function symBurst() {
  if (motionOff()) return;
  document.querySelectorAll('.brand .sym, .topbar .sym, .td-done .sym').forEach((el) => { el.classList.remove('burst'); void el.offsetWidth; el.classList.add('burst'); });
  const heat = document.querySelector('.view .heat');
  if (heat) { heat.classList.remove('wave'); void heat.offsetWidth; heat.classList.add('wave'); }
}

/* ---------- dia concluído: não sobrou nada em Hoje ---------- */
const inToday = (t) => t.status !== 'done' && !t.recurrence && (t.status === 'doing' || !!(t.due_date && t.due_date <= ymd(new Date())));
let winT = 0, winHot = false;
// Vale a última tarefa de Hoje. Se Hoje já estava vazio, uma tarefa sem prazo também comemora, mas só uma vez por dia.
function dayWin(hot) {
  winHot = winHot || hot;
  clearTimeout(winT);
  winT = setTimeout(() => {
    const day = ymd(new Date()), was = winHot, seen = (() => { try { return localStorage.getItem('taskhub:win') === day; } catch (e) { return false; } })();
    winHot = false;
    if (activeTasks().some(inToday) || !doneToday() || (!was && seen)) return;
    lsSet('taskhub:win', day);
    winShow();
  }, 90); // espera a tela mudar (e o lote terminar)
}
function winShow() {
  announce('Tudo feito por hoje');
  spinLogo();
  if (motionOff()) return;
  // Na Visão geral o símbolo grande já está em Hoje; fora dela, no celular ou com uma janela aberta, aparece no centro.
  const big = document.querySelector('.td-done .sym'), r = big && big.getBoundingClientRect();
  if (r && r.top > 40 && r.bottom < window.innerHeight - 60 && !modalOpen()) return;
  if (!calMob() && !modalOpen()) return;
  document.querySelectorAll('.win').forEach((n) => n.remove());
  const el = document.createElement('div');
  el.className = 'win'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div>${sym('burst')}<b>Tudo feito por hoje</b></div>`;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), 1700);
  setTimeout(() => el.remove(), 2100);
}

/* ---------- abertura: primeira vez no dia, ao carregar o app ---------- */
function introOnce() {
  let today = '';
  try { today = new Date().toISOString().slice(0, 10); if (localStorage.getItem('taskhub:intro') === today) return; localStorage.setItem('taskhub:intro', today); } catch (e) { return; }
  if (motionOff()) return;
  const el = document.createElement('div');
  el.className = 'intro'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = sym('intro-sym');
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), 1250);
  setTimeout(() => el.remove(), 1700);
}

/* ---------- ilha do tempo: cronômetro ou Pomodoro sempre à vista ---------- */
let islandOpen = false;
function islandState() {
  if (pomoFull) return null;
  const runs = runningTimers(), run = runs[runs.length - 1];
  // outros cronômetros ligados: linhas menores dentro do cartão (rolam a partir da 4ª)
  const more = runs.length > 1 ? runs.slice(0, -1).map((t) => ({ t, time: fmtDur(elapsed(t)) })) : [];
  if (PM.running || (PM.remaining < pomoTotal() && PM.remaining > 0 && !run)) {
    const t = PM.taskId && getTask(PM.taskId);
    const label = { focus: 'foco', short: 'pausa curta', long: 'pausa longa' }[PM.mode];
    return { kind: 'pomo', t, more: runs.map((r) => ({ t: r, time: fmtDur(elapsed(r)) })), on: PM.running, time: fmtDur(pomoLeft()), pct: 100 - (pomoLeft() / pomoTotal()) * 100, title: t ? t.title : 'Pomodoro', sub: `Pomodoro · ${label}` };
  }
  if (run) { const p = getProject(run.project_id); return { kind: 'timer', t: run, more, on: true, time: fmtDur(elapsed(run)), pct: ((elapsed(run) % 3600) / 3600) * 100, title: run.title, sub: `Cronômetro${p ? ' · ' + p.name : ''}` }; }
  return null;
}
function islandHTML() {
  const s = islandState();
  if (!s) { islandOpen = false; return ''; }
  const play = s.kind === 'pomo' ? 'data-action="pomo-toggle"' : `data-action="toggle-timer" data-id="${s.t.id}"`;
  // fase contínua: o giro e as barras não recomeçam quando a tela é recriada
  const fresh = !document.getElementById('island');
  const ph = (Date.now() % (s.on ? 6000 : 30000)) / 1000;
  const n = s.more.length;
  const moreHTML = s.more.map((m) => `<div class="isl-more"><button type="button" class="isl-mplay" data-action="toggle-timer" data-id="${m.t.id}" aria-label="Pausar cronômetro de ${esc(m.t.title)}">${icon('pause', 13)}</button><button type="button" class="isl-mt" data-action="open-task" data-id="${m.t.id}">${esc(m.t.title)}</button><b data-isl-more="${m.t.id}">${m.time}</b></div>`).join('');
  const list = n ? `<div class="isl-list ${n > 3 ? 'many' : ''}">${moreHTML}</div>` : '';
  return `<div class="island ${fresh ? 'fresh' : ''} ${islandOpen ? 'open' : ''} ${s.on ? '' : 'paused'} ${n ? 'two' : ''}" id="island" style="--isl-ph:-${ph}s;--isl-n:${Math.min(n, 3)}">
    <button type="button" class="isl-pill" data-action="island-open" aria-expanded="${islandOpen}" aria-label="${esc(s.sub)}: ${s.time}${n ? ` e mais ${n} ${n > 1 ? 'cronômetros ligados' : 'cronômetro ligado'}` : ''}. Abrir controles">${sym('spin')}<b data-isl-time>${s.time}</b>${n ? `<span class="isl-n" aria-hidden="true">+${n}</span>` : ''}<span class="isl-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span></button>
    <div class="isl-card" role="group" aria-label="Controles do tempo">
      <div class="isl-top">${sym('spin')}<div><strong>${esc(s.title)}</strong><small>${esc(s.sub)}</small></div><button type="button" class="isl-x" data-action="island-close" aria-label="Fechar">${icon('x', 16)}</button></div>
      <div class="isl-time" data-isl-time>${s.time}</div>
      <div class="isl-bar"><i data-isl-bar style="width:${s.pct.toFixed(1)}%"></i></div>
      <div class="isl-acts"><button type="button" class="isl-play" ${play} aria-label="${s.on ? 'Pausar' : 'Continuar'}">${icon(s.on ? 'pause' : 'play', 16)}</button>
        ${s.t && s.t.status !== 'done' ? `<button type="button" class="isl-done" data-action="island-done" data-id="${s.t.id}"><span class="tx">Concluir tarefa</span><span class="ld" aria-hidden="true">${sym()}</span><span class="ok" aria-hidden="true">${icon('check', 18)}</span></button>` : '<span class="isl-gap"></span>'}
        <button type="button" class="isl-open" ${s.kind === 'pomo' ? 'data-action="island-go"' : `data-action="open-task" data-id="${s.t.id}"`}>Abrir</button></div>
      ${list}
    </div></div>`;
}
function islandTick() {
  const el = document.getElementById('island');
  if (!el) return;
  const s = islandState();
  if (!s) { el.remove(); return; }
  // a quantidade de cronômetros mudou fora do render: recria a ilha
  if (el.querySelectorAll('[data-isl-more]').length !== s.more.length) { el.outerHTML = islandHTML(); return; }
  s.more.forEach((m) => { const b = el.querySelector(`[data-isl-more="${m.t.id}"]`); if (b) b.textContent = m.time; });
  el.querySelectorAll('[data-isl-time]').forEach((b) => { b.textContent = s.time; });
  const bar = el.querySelector('[data-isl-bar]');
  if (bar) bar.style.width = s.pct.toFixed(1) + '%';
}
function islandToggle(open) {
  islandOpen = open;
  const el = document.getElementById('island');
  if (!el) return;
  el.classList.toggle('open', open);
  el.querySelector('.isl-pill').setAttribute('aria-expanded', open);
  const f = open ? el.querySelector('.isl-play') : el.querySelector('.isl-pill');
  if (f) setTimeout(() => f.focus({ preventScroll: true }), open ? 200 : 0);
}
// Concluir pela ilha: o botão encolhe, as pílulas giram, vira check em limão e a tarefa é concluída
function islandDone(id, btn) {
  const t = getTask(id);
  if (!t) return;
  const finish = () => { if (t.timer_started_at) stopTimer(t); if (PM.taskId === id && PM.running) pomoPause(); islandOpen = false; toggleTask(id, null); };
  if (motionOff() || !btn) { finish(); return; }
  btn.classList.add('loading');
  setTimeout(() => btn.classList.replace('loading', 'done'), 650);
  setTimeout(finish, 1300);
}
