/* Taskhub: Visão geral editável e relógio. */
'use strict';

/* ---------- visão geral: mover e redimensionar blocos direto na tela ---------- */
const hbBox = () => document.getElementById('home-blocks');
const hbEls = () => [...document.querySelectorAll('#home-blocks > .hb')];
const hbName = (el) => { const n = el.querySelector('.hb-name'); return n ? n.textContent : ''; };
function hbDim(el) {
  const d = el.querySelector('.hb-dim');
  if (d) d.textContent = `${el.dataset.span}/12${parseInt(el.style.getPropertyValue('--h'), 10) > 0 ? ` · ${parseInt(el.style.getPropertyValue('--h'), 10)}px` : ''}`;
}
function hbSave() {
  const cfg = homeCfg(), span = {}, height = {};
  hbEls().forEach((e) => {
    span[e.dataset.k] = Number(e.dataset.span);
    const h = parseInt(e.style.getPropertyValue('--h'), 10) || 0;
    if (h > 0) height[e.dataset.k] = h;
  });
  delete cfg.size;
  saveHomeCfg({ ...cfg, order: hbEls().map((e) => e.dataset.k), span, height });
}
function hbButtons() {
  const els = hbEls();
  els.forEach((e, i) => {
    const u = e.querySelector('[data-action="home-nudge"][data-dir="-1"]'), d = e.querySelector('[data-action="home-nudge"][data-dir="1"]');
    if (u) u.disabled = i === 0;
    if (d) d.disabled = i === els.length - 1;
  });
}
// FLIP: os outros blocos deslizam para o novo lugar em vez de pular
function hbFlip(mutate) {
  const first = new Map(hbEls().map((e) => [e, e.getBoundingClientRect()]));
  mutate();
  if (reduceMotion()) return;
  hbEls().forEach((e) => {
    const a = first.get(e), b = e.getBoundingClientRect();
    if (!a || e.classList.contains('dragging')) return;
    const dx = a.left - b.left, dy = a.top - b.top;
    if (!dx && !dy) return;
    e.style.transition = 'none';
    e.style.transform = `translate(${dx}px, ${dy}px)`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      e.style.transition = 'transform .18s cubic-bezier(.2, .8, .2, 1)';
      e.style.transform = '';
      setTimeout(() => { e.style.transition = ''; }, 220);
    }));
  });
}
function hbMove(k, dir) {
  const els = hbEls(), el = els.find((e) => e.dataset.k === k), i = els.indexOf(el), j = i + dir;
  if (!el || j < 0 || j >= els.length) return false;
  hbFlip(() => { if (dir < 0) els[j].before(el); else els[j].after(el); });
  hbSave(); hbButtons();
  announce(`${hbName(el)}, posição ${j + 1} de ${els.length}`);
  return true;
}
const hbSetSpan = (el, n) => { n = Math.max(SPAN_MIN, Math.min(SPAN_MAX, Math.round(n))); el.style.setProperty('--span', n); el.dataset.span = n; hbDim(el); return n; };
const hbSetH = (el, px) => { px = px > 0 ? Math.round(px / 10) * 10 : 0; el.style.setProperty('--h', `${px}px`); hbDim(el); return px; };
let hbDrag = null;
function hbStop(cancel) {
  const d = hbDrag;
  if (!d) return;
  hbDrag = null;
  cancelAnimationFrame(d.raf);
  window.removeEventListener('pointermove', hbOnMove);
  window.removeEventListener('pointerup', hbOnUp);
  window.removeEventListener('pointercancel', hbOnUp);
  document.body.classList.remove('hb-dragging');
  d.el.classList.remove('dragging', 'resizing');
  if (d.chip) d.chip.remove();
  if (cancel && d.type === 'move') {
    const box = hbBox(), map = new Map(hbEls().map((e) => [e.dataset.k, e]));
    d.startOrder.forEach((k) => { if (map.get(k)) box.appendChild(map.get(k)); });
  }
  if (cancel && d.type === 'x') hbSetSpan(d.el, d.startSpan);
  if (cancel && d.type === 'y') hbSetH(d.el, d.startH);
  hbSave(); hbButtons(); fitLists();
  if (d.type === 'move') announce(`${hbName(d.el)}, posição ${hbEls().indexOf(d.el) + 1} de ${hbEls().length}`);
}
function hbOnUp() { hbStop(false); }
function hbOnMove(e) {
  const d = hbDrag;
  if (!d || e.pointerId !== d.pid) return;
  d.x = e.clientX; d.y = e.clientY;
  if (d.type === 'move') {
    d.chip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
    if (performance.now() < d.cool) return;
    const t = document.elementsFromPoint(e.clientX, e.clientY).map((n) => n.closest && n.closest('#home-blocks > .hb')).find((h) => h && h !== d.el);
    if (!t) return;
    const r = t.getBoundingClientRect(), dx = (e.clientX - (r.left + r.width / 2)) / r.width, dy = (e.clientY - (r.top + r.height / 2)) / r.height;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.12) return;
    const before = Math.abs(dx) > Math.abs(dy) ? dx < 0 : dy < 0;
    if (before ? t.previousElementSibling === d.el : t.nextElementSibling === d.el) return;
    hbFlip(() => { if (before) t.before(d.el); else t.after(d.el); });
    d.cool = performance.now() + 160;
  } else if (d.type === 'x') {
    const left = d.el.getBoundingClientRect().left;
    hbSetSpan(d.el, (e.clientX - left + d.gap) / (d.col + d.gap));
  } else {
    const px = e.clientY - d.el.getBoundingClientRect().top;
    hbSetH(d.el, px <= d.nat + 6 ? 0 : px);
  }
}
function hbScrollLoop() {
  const d = hbDrag;
  if (!d || d.type !== 'move') return;
  if (d.y < 90) window.scrollBy(0, -14); else if (d.y > window.innerHeight - 90) window.scrollBy(0, 14);
  d.raf = requestAnimationFrame(hbScrollLoop);
}
document.addEventListener('pointerdown', (e) => {
  if (hbDrag || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const g = e.target.closest && e.target.closest('[data-hb-grip]'), z = e.target.closest && e.target.closest('[data-hb-rz]');
  const el = (g || z) && (g || z).closest('#home-blocks > .hb');
  if (!el) return;
  e.preventDefault();
  const d = { el, pid: e.pointerId, x: e.clientX, y: e.clientY, cool: 0, raf: 0 };
  if (g) {
    d.type = 'move';
    d.startOrder = hbEls().map((x) => x.dataset.k);
    d.chip = document.createElement('div');
    d.chip.className = 'hb-chip';
    d.chip.textContent = hbName(el);
    d.chip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
    document.body.appendChild(d.chip);
    el.classList.add('dragging');
  } else {
    const box = hbBox(), gap = parseFloat(getComputedStyle(box).columnGap) || 14;
    d.type = z.dataset.hbRz;
    d.gap = gap; d.col = (box.clientWidth - gap * 11) / 12;
    d.startSpan = Number(el.dataset.span); d.startH = parseInt(el.style.getPropertyValue('--h'), 10) || 0;
    const prev = el.style.getPropertyValue('--h');
    el.style.setProperty('--h', '0px');
    d.nat = el.getBoundingClientRect().height;
    el.style.setProperty('--h', prev || '0px');
    el.classList.add('resizing');
  }
  document.body.classList.add('hb-dragging');
  hbDrag = d;
  window.addEventListener('pointermove', hbOnMove);
  window.addEventListener('pointerup', hbOnUp);
  window.addEventListener('pointercancel', hbOnUp);
  if (g) d.raf = requestAnimationFrame(hbScrollLoop);
});
document.addEventListener('dblclick', (e) => {
  const z = e.target.closest && e.target.closest('[data-hb-rz="y"]');
  if (!z) return;
  const el = z.closest('.hb');
  hbSetH(el, 0); hbSave();
  announce(`${hbName(el)}: altura automática`);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && hbDrag) { e.preventDefault(); hbStop(true); return; }
  const g = e.target.closest && e.target.closest('[data-hb-grip]');
  if (!g || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const el = g.closest('.hb'), k = el.dataset.k;
  if (e.shiftKey) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const n = hbSetSpan(el, Number(el.dataset.span) + (e.key === 'ArrowRight' ? 1 : -1));
      hbSave(); announce(`${hbName(el)}: ${n} de 12 colunas`);
    } else {
      const cur = parseInt(el.style.getPropertyValue('--h'), 10) || Math.round(el.getBoundingClientRect().height);
      const n = hbSetH(el, cur + (e.key === 'ArrowDown' ? 40 : -40));
      hbSave(); announce(n ? `${hbName(el)}: altura mínima ${n} pixels` : `${hbName(el)}: altura automática`);
    }
    return;
  }
  hbMove(k, e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1);
  g.focus();
});
// Projetos: Alt + seta move o projeto em foco (alternativa ao arrastar)
document.addEventListener('keydown', (e) => {
  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  const row = e.target.closest && e.target.closest('.nav-row[data-pid]');
  if (!row) return;
  e.preventDefault();
  const id = row.dataset.pid, p = getProject(id), inSheet = !!row.closest('.sheet');
  moveProject(id, e.key === 'ArrowUp' ? -1 : 1);
  refreshProjectViews(); if (inSheet) refreshSheet();
  const a = document.querySelector(`.nav-row[data-pid="${id}"] > a`);
  if (a) a.focus();
  const sibs = p ? sibsOf(p) : [];
  if (p) announce(`${p.name}, posição ${sibs.findIndex((x) => x.id === id) + 1} de ${sibs.length}`);
});

/* checklist: arrastar pela alça (mouse e toque) ou usar as setas */
let clDrag = null;
function clFlip(list, change) {
  const items = [...list.children];
  const before = items.map((x) => x.getBoundingClientRect().top);
  change();
  if (reduceMotion()) return;
  items.forEach((x, i) => {
    const dy = before[i] - x.getBoundingClientRect().top;
    if (dy && x.animate) x.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
  });
}
function clSave(list) {
  const t = getTask(drawerId);
  if (!t) return;
  const ids = [...list.children].map((x) => x.dataset.clid);
  const pos = (c) => { const i = ids.indexOf(c.id); return i < 0 ? ids.length : i; };
  if (t.checklist.every((c, i) => c.id === ids[i])) return;
  updateTask(t, { checklist: [...t.checklist].sort((a, b) => pos(a) - pos(b)) });
  afterTaskChange(t.id);
}
function clOnMove(e) {
  const d = clDrag;
  if (!d || e.pointerId !== d.pid) return;
  const sc = d.list.closest('.drawer-body');
  if (sc) {
    const r = sc.getBoundingClientRect();
    if (e.clientY < r.top + 48) sc.scrollTop -= 12; else if (e.clientY > r.bottom - 48) sc.scrollTop += 12;
  }
  const next = [...d.list.children].filter((x) => x !== d.item)
    .find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }) || null;
  if (next !== d.item.nextElementSibling) clFlip(d.list, () => d.list.insertBefore(d.item, next));
}
function clStop(cancel) {
  const d = clDrag;
  if (!d) return;
  clDrag = null;
  window.removeEventListener('pointermove', clOnMove);
  window.removeEventListener('pointerup', clOnUp);
  window.removeEventListener('pointercancel', clOnUp);
  document.body.classList.remove('hb-dragging');
  d.item.classList.remove('dragging');
  if (!d.list.isConnected) return;
  if (cancel) d.start.forEach((x) => d.list.appendChild(x));
  else clSave(d.list);
}
function clOnUp(e) { if (clDrag && e.pointerId === clDrag.pid) clStop(e.type === 'pointercancel'); }
document.addEventListener('pointerdown', (e) => {
  if (clDrag || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const g = e.target.closest && e.target.closest('[data-cl-grip]');
  if (!g) return;
  e.preventDefault();
  const item = g.closest('.cl-item'), list = item.parentElement;
  clDrag = { item, list, pid: e.pointerId, start: [...list.children] };
  item.classList.add('dragging');
  document.body.classList.add('hb-dragging');
  window.addEventListener('pointermove', clOnMove);
  window.addEventListener('pointerup', clOnUp);
  window.addEventListener('pointercancel', clOnUp);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && clDrag) { e.preventDefault(); e.stopImmediatePropagation(); clStop(true); return; }
  const g = e.target.closest && e.target.closest('[data-cl-grip]');
  if (!g || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const item = g.closest('.cl-item'), list = item.parentElement, id = item.dataset.clid;
  const other = e.key === 'ArrowUp' ? item.previousElementSibling : item.nextElementSibling;
  if (!other) return;
  list.insertBefore(item, e.key === 'ArrowUp' ? other : other.nextElementSibling);
  const n = [...list.children].indexOf(item) + 1, total = list.children.length;
  clSave(list);
  const a = overlay.querySelector(`.cl-item[data-clid="${id}"] [data-cl-grip]`);
  if (a) a.focus();
  announce(`Etapa na posição ${n} de ${total}`);
}, true);

/* swipe nas tarefas (toque): direita conclui, esquerda abre opções */
let sw = null, lastSwipe = 0;
document.addEventListener('touchstart', (e) => {
  const row = e.target.closest && e.target.closest('.task[data-card]');
  if (!row || S.sel || e.touches.length !== 1 || e.target.closest('button:not(.t-link), input, select, a')) { sw = null; return; }
  sw = { row, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, lock: false };
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!sw) return;
  const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
  if (!sw.lock) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
    if (Math.abs(dx) < 10) return;
    sw.lock = true;
    sw.row.classList.add('swiping');
  }
  e.preventDefault();
  sw.dx = clamp(dx, -140, 140);
  sw.row.style.setProperty('--sx', sw.dx + 'px');
  sw.row.classList.toggle('sw-right', sw.dx > 0);
  sw.row.classList.toggle('sw-left', sw.dx < 0);
}, { passive: false });
function endSwipe(commit) {
  if (!sw) return;
  const { row, dx, lock } = sw;
  sw = null;
  if (!lock) return;
  lastSwipe = Date.now();
  row.classList.remove('swiping', 'sw-right', 'sw-left');
  row.style.removeProperty('--sx');
  if (!commit) return;
  if (dx > 80) toggleTask(row.dataset.card, row);
  else if (dx < -80) taskSheet(row.dataset.card);
}
document.addEventListener('touchend', () => endSwipe(true));
document.addEventListener('touchcancel', () => endSwipe(false));

/* arrastar para baixo fecha painel, folhas e diálogos (celular) */
let dn = null;
const isMobile = () => !!(window.matchMedia && matchMedia('(max-width: 860px)').matches);
document.addEventListener('touchstart', (e) => {
  dn = null;
  if (!isMobile() || e.touches.length !== 1) return;
  const box = e.target.closest && e.target.closest('.sheet, .drawer, .dialog');
  if (!box || e.target.closest('input, textarea, select, [data-cl-grip]')) return;
  const sc = box.querySelector('.drawer-body, .search-results') || box;
  if (sc.scrollTop > 0) return;
  dn = { box, sc, x: e.touches[0].clientX, y: e.touches[0].clientY, dy: 0, lock: false };
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!dn) return;
  const dy = e.touches[0].clientY - dn.y, dx = e.touches[0].clientX - dn.x;
  if (!dn.lock) {
    if (dy < -4 || Math.abs(dx) > 10) { dn = null; return; }
    if (dy < 10 || Math.abs(dx) > dy) return;
    if (dn.sc.scrollTop > 0) { dn = null; return; }
    dn.lock = true;
    dn.box.style.transition = 'none';
  }
  e.preventDefault();
  dn.dy = Math.max(0, dy);
  dn.box.style.transform = `translateY(${dn.dy}px)`;
}, { passive: false });
function endDown(commit) {
  if (!dn) return;
  const { box, dy, lock } = dn;
  dn = null;
  if (!lock) return;
  lastSwipe = Date.now();
  if (commit && dy > 110) { closeOverlay(); return; }
  box.style.transition = 'transform .2s';
  box.style.transform = '';
  setTimeout(() => { box.style.transition = ''; }, 220);
}
document.addEventListener('touchend', () => endDown(true));
document.addEventListener('touchcancel', () => endDown(false));

/* ---------- virada do dia: a aba aberta à meia-noite passa a mostrar o dia novo ---------- */
let curDay = ymd(new Date()), turning = false;
async function dayTurn() {
  if (turning || document.hidden || overlay.firstElementChild || dragId || S.homeEdit || S.loading || S.loadError || pendingUndo.size) return; // tenta de novo no próximo segundo
  turning = true;
  try {
    curDay = ymd(new Date());
    if (Store.mode === 'cloud' && S.user && navigator.onLine && !Store.pending()) await loadData(); // confere o servidor antes de gerar recorrências
    runRecurrences();
    render();
  } finally { turning = false; }
}

/* ---------- relógio (1 vez por segundo) ---------- */
let forgotAt = 0;
function tick() {
  if (new Date().getDate() !== Number(curDay.slice(8))) dayTurn();
  if (Date.now() > forgotAt) { forgotAt = Date.now() + 60000; checkForgotten(); }
  if (PM.running && Date.now() >= PM.endsAt) { pomoComplete(); return; }
  if (document.hidden || (!PM.running && !S.tasks.some((t) => t.timer_started_at))) return;
  document.querySelectorAll('[data-elapsed]').forEach((el) => {
    const t = getTask(el.dataset.elapsed);
    if (t) el.textContent = fmtDur(elapsed(t));
  });
  if (PM.running && Date.now() >= PM.endsAt) { pomoComplete(); return; }
  if (PM.running) { updatePomoLive(); setDocTitle(baseTitle); }
  islandTick();
}
setInterval(tick, 1000);
