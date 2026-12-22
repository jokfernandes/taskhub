/* Taskhub: Pomodoro, aparência e movimento. */
'use strict';

/* ---------- Pomodoro ---------- */
const PM_KEY = 'taskhub:pomodoro';
const MODE_LABEL = { focus: 'Foco', short: 'Pausa curta', long: 'Pausa longa' };
const PM_DEFAULT = () => ({ cfg: { focus: 25, short: 5, long: 15, every: 4, auto: false }, mode: 'focus', cycle: 0, running: false, endsAt: 0, remaining: 25 * 60, taskId: null, log: {} });
function loadPomo() {
  try {
    const raw = JSON.parse(localStorage.getItem(PM_KEY) || 'null');
    if (raw) { const d = PM_DEFAULT(); return { ...d, ...raw, cfg: { ...d.cfg, ...(raw.cfg || {}) }, log: raw.log || {} }; }
  } catch (e) {}
  return PM_DEFAULT();
}
let PM = loadPomo();
let pomoFull = false;
function setPomoFull(on) {
  pomoFull = on;
  try {
    if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  } catch (e) {}
  render();
}
const savePomo = () => { try { localStorage.setItem(PM_KEY, JSON.stringify(PM)); } catch (e) {} };
const pomoTotal = () => PM.cfg[PM.mode] * 60;
const pomoLeft = () => (PM.running ? Math.max(0, Math.ceil((PM.endsAt - Date.now()) / 1000)) : PM.remaining);
function pomoStart() {
  if (PM.running) return;
  if ('Notification' in window && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (e) {} }
  PM.endsAt = Date.now() + PM.remaining * 1000;
  PM.running = true;
  savePomo();
}
function pomoPause() { PM.remaining = pomoLeft(); PM.running = false; savePomo(); }
function pomoSetMode(m) { PM.mode = m; PM.running = false; PM.remaining = pomoTotal(); savePomo(); }
function pomoNext() { return PM.mode !== 'focus' ? 'focus' : PM.cycle > 0 && PM.cycle % PM.cfg.every === 0 ? 'long' : 'short'; }
function beep() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.22, 0.44].forEach((d, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = i === 2 ? 988 : 784;
      o.connect(g); g.connect(ac.destination);
      const t0 = ac.currentTime + d;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      o.start(t0); o.stop(t0 + 0.22);
    });
  } catch (e) {}
}
// No Android o aviso só funciona pelo service worker; nos outros, o construtor serve de reserva.
async function notify(body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = 'serviceWorker' in navigator && (await navigator.serviceWorker.getRegistration());
    if (reg && reg.showNotification) await reg.showNotification(APP_NAME, { body, icon: 'icons/icon-192.png', tag: 'pomodoro' });
    else new Notification(APP_NAME, { body });
  } catch (e) {}
}
/* histórico: um registro por foco, no banco (ou no navegador, no modo local) */
const pomoDB = () => Store.mode === 'local' || Store.has('pomo_log');
function pomoAdd(min, taskId, at) {
  const day = ymd(at);
  if (!pomoDB()) { const d = PM.log[day] || { n: 0, min: 0 }; d.n += 1; d.min += min; PM.log[day] = d; return; }
  const row = { id: uid(), day, minutes: min, task_id: taskId || null, ended_at: at.toISOString() };
  S.pomo.unshift(row);
  persist('pomo_log', row);
}
// Contagem antiga, que ficava só neste aparelho: vira registros uma única vez.
function pomoMigrate() {
  const days = Object.keys(PM.log || {});
  if (!days.length || !pomoDB()) return;
  const rows = days.flatMap((day) => { const d = PM.log[day], n = Math.max(1, d.n || 1); return Array.from({ length: n }, (_, i) => ({ id: uid(), day, minutes: Math.round((d.min || 0) / n), task_id: null, ended_at: new Date(`${day}T12:${String(i % 60).padStart(2, '0')}:00`).toISOString() })); });
  PM.log = {}; savePomo();
  S.pomo.push(...rows);
  Store.saveMany('pomo_log', rows).catch((e) => console.error(e));
}
function pomoDay(k) {
  if (!pomoDB()) { const d = PM.log[k] || { n: 0, min: 0 }; return { n: d.n, min: d.min }; }
  const rows = S.pomo.filter((r) => r.day === k);
  return { n: rows.length, min: rows.reduce((a, r) => a + (r.minutes || 0), 0) };
}
function pomoComplete() {
  const was = PM.mode;
  if (was === 'focus') {
    // Se o app estava fechado quando o tempo acabou, vale a hora em que acabou.
    pomoAdd(PM.cfg.focus, PM.taskId, new Date(Math.min(Date.now(), PM.endsAt || Date.now())));
    PM.cycle += 1;
    const t = PM.taskId && getTask(PM.taskId);
    if (t && !t.timer_started_at && !inArchive(t)) updateTask(t, { time_spent: (t.time_spent || 0) + PM.cfg.focus * 60 });
  }
  PM.mode = pomoNext();
  PM.remaining = pomoTotal();
  PM.running = PM.cfg.auto;
  if (PM.running) PM.endsAt = Date.now() + PM.remaining * 1000;
  savePomo();
  beep();
  flashAura();
  const msg = was === 'focus' ? `Foco concluído. Hora da ${MODE_LABEL[PM.mode].toLowerCase()}.` : 'Pausa concluída. Vamos focar?';
  toast(msg);
  notify(msg);
  render();
}
function updatePomoLive() {
  const left = pomoLeft(), total = pomoTotal();
  const tm = document.getElementById('pomo-time');
  if (tm) tm.textContent = fmtDur(left);
  const fg = document.getElementById('pomo-fg');
  if (fg) { const C = 2 * Math.PI * 104; fg.setAttribute('stroke-dashoffset', (C * (1 - left / total)).toFixed(2)); }
  const dots = document.querySelector('.dots');
  if (dots) {
    const every = PM.cfg.every;
    const filled = PM.cycle % every || (PM.mode === 'long' ? every : 0);
    dots.innerHTML = Array.from({ length: every }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('');
  }
}
function pomoFullView() {
  const total = pomoTotal(), left = pomoLeft(), C = 2 * Math.PI * 104;
  const label = PM.running ? 'Pausar' : left < total ? 'Continuar' : 'Iniciar';
  return `<div class="pomo-full" role="dialog" aria-label="Pomodoro em tela cheia">
      <button class="icon-btn pf-close" data-action="pomo-full" aria-label="Sair da tela cheia">${icon('x', 20)}</button>
      <div class="ring ${PM.mode === 'focus' ? '' : 'break'}">
        <svg viewBox="0 0 240 240" aria-hidden="true"><circle class="bg" cx="120" cy="120" r="104" fill="none" stroke-width="12"/><circle class="fg" id="pomo-fg" cx="120" cy="120" r="104" fill="none" stroke-width="12" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - left / total)).toFixed(2)}"/></svg>
        <div class="ring-in"><div class="ring-time" id="pomo-time" role="timer">${fmtDur(left)}</div><div class="ring-sub">${MODE_LABEL[PM.mode]}</div></div>
      </div>
      <button class="btn primary big" data-action="pomo-toggle">${icon(PM.running ? 'pause' : 'play', 16)}${label}</button>
    </div>`;
}
const minLabel = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}min` : ''}` : `${m} min`);
function pomoSide(num) {
  const today = startOfDay(new Date()), days = Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i - 6); return { d, ...pomoDay(ymd(d)) }; });
  const max = Math.max(1, ...days.map((x) => x.min)), top = Math.max(...days.map((x) => x.min)), sum = days.reduce((n, x) => n + x.min, 0), t = days[6];
  const from = ymd(days[0].d), by = new Map();
  if (pomoDB()) S.pomo.forEach((r) => { if (r.day >= from && r.task_id && getTask(r.task_id)) by.set(r.task_id, (by.get(r.task_id) || 0) + (r.minutes || 0)); });
  const list = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4);
  return `<section class="card pomo-side ${sum || S.pomoCfg ? '' : 'empty-7'}">
      <h2>Últimos 7 dias<button type="button" class="icon-btn sm ${S.pomoCfg ? 'on' : ''}" data-action="pomo-cfg" aria-expanded="${!!S.pomoCfg}" aria-label="Ajustar durações" title="Ajustar durações">${icon('sliders', 16)}</button></h2>
      ${S.pomoCfg ? `<div class="pomo-cfg"><div class="cfg">
          ${num('pc-focus', PM.cfg.focus, 'Foco (min)')}${num('pc-short', PM.cfg.short, 'Pausa curta (min)')}
          ${num('pc-long', PM.cfg.long, 'Pausa longa (min)')}${num('pc-every', PM.cfg.every, 'Focos até a pausa longa')}
        </div>
        <label class="check-line"><input type="checkbox" data-pomo="auto" ${PM.cfg.auto ? 'checked' : ''}>Iniciar o próximo bloco automaticamente</label></div>` : ''}
      <div class="pomo-sum"><div><b>${minLabel(t.min)}</b><span>hoje, ${plural(t.n, 'foco', 'focos')}</span></div><div><b>${minLabel(sum)}</b><span>em 7 dias</span></div></div>
      <div class="rv-bars" role="img" aria-label="Minutos de foco por dia: ${days.map((x) => `${x.d.toLocaleDateString('pt-BR', { weekday: 'long' })} ${x.min}`).join(', ')}">${days.map((x) => `<div class="rv-day ${top && x.min === top ? 'best' : ''}" title="${plural(x.n, 'foco', 'focos')}"><b>${x.min || ''}</b><i style="height:${Math.max(4, Math.round((x.min / max) * 100))}%"></i><span>${x.d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span></div>`).join('')}</div>
      ${list.length ? `<ul class="pomo-tasks">${list.map(([id, m]) => { const k = getTask(id); return `<li>${pmark(getProject(k.project_id))}<button type="button" class="t-link" data-action="open-task" data-id="${id}">${esc(k.title)}</button><span>${minLabel(m)}</span></li>`; }).join('')}</ul>` : `<p class="pomo-note">${sum ? 'Escolha uma tarefa em foco para ver o tempo de cada uma aqui.' : 'Seus focos aparecem aqui, dia a dia.'}</p>`}
      ${pomoDB() ? '' : '<p class="pomo-note">Guardado só neste aparelho. Rode o migracao-v14.sql no Supabase para ver em todos.</p>'}
    </section>`;
}
// Tarefa em foco: busca, com as de hoje primeiro
function pomoPickList(q) {
  const today = ymd(new Date()), words = fold(q).split(/\s+/).filter(Boolean);
  const all = activeTasks().filter((t) => t.status !== 'done' && words.every((w) => fold(`${t.title} ${(getProject(t.project_id) || {}).name || ''}`).includes(w)))
    .sort((a, b) => b.priority - a.priority || String(b.updated_at).localeCompare(String(a.updated_at)));
  const isToday = (t) => t.status === 'doing' || (t.due_date && t.due_date <= today);
  const row = (t) => `<button type="button" data-action="pomo-pick" data-value="${t.id}">${pmark(getProject(t.project_id))}<span>${esc(t.title)}</span>${t.id === PM.taskId ? icon('check', 15) : ''}</button>`;
  const a = all.filter(isToday).slice(0, 8), b = all.filter((t) => !isToday(t)).slice(0, words.length ? 12 : 6);
  return `${a.length ? `<h3>Hoje</h3>${a.map(row).join('')}` : ''}${b.length ? `<h3>${a.length ? 'Outras' : 'Tarefas abertas'}</h3>${b.map(row).join('')}` : ''}` || '<p>Nenhuma tarefa encontrada.</p>';
}
function pomoPickHTML() {
  const t = PM.taskId && getTask(PM.taskId);
  return `<div class="pk"><span class="lbl" id="pk-lbl">Tarefa em foco</span>
      <div class="pk-cur"><button type="button" class="pk-btn" id="pomo-pick-btn" data-action="pomo-pick-open" aria-expanded="${!!S.pomoPick}" aria-labelledby="pk-lbl pomo-pick-btn">${t ? `${pmark(getProject(t.project_id))}<span>${esc(t.title)}</span>` : `${icon('search', 16)}<span>Escolher tarefa</span>`}</button>${t ? `<button type="button" class="icon-btn sm" data-action="pomo-pick" data-value="" aria-label="Tirar a tarefa do foco" title="Tirar a tarefa do foco">${icon('x', 15)}</button>` : ''}</div>
      ${S.pomoPick ? `<div class="pk-pop"><label class="search">${icon('search', 15)}<input id="pomo-q" placeholder="Buscar tarefa ou projeto" aria-label="Buscar tarefa ou projeto" autocomplete="off"></label><div class="pk-res" id="pomo-res">${pomoPickList('')}</div></div>` : ''}</div>`;
}
function pomodoroView() {
  const total = pomoTotal(), left = pomoLeft();
  const C = 2 * Math.PI * 104;
  const every = PM.cfg.every;
  const filled = PM.cycle % every || (PM.mode === 'long' ? every : 0);
  const label = PM.running ? 'Pausar' : left < total ? 'Continuar' : 'Iniciar';
  const num = (id, v, lbl) => `<div class="field"><label for="${id}">${lbl}</label><input class="input" type="number" id="${id}" data-pomo="${id.replace('pc-', '')}" min="1" max="180" value="${v}"></div>`;
  return `
      <div class="page-head"><div><h1>Pomodoro</h1><p class="sub">Blocos de foco com pausas curtas. O tempo de foco pode ser somado a uma tarefa.</p></div></div>
      <div class="pomo">
        <section class="card pomo-main"><span class="pomo-mark-box" aria-hidden="true">${sym('pomo-mark', `transform:rotate(${MARK.a.toFixed(1)}deg)`)}</span>
          <div class="segmented">${['focus', 'short', 'long'].map((m) => `<button type="button" class="${PM.mode === m ? 'on' : ''}" data-action="pomo-mode" data-value="${m}">${MODE_LABEL[m]}</button>`).join('')}</div>
          <div class="ring ${PM.mode === 'focus' ? '' : 'break'}">
            <svg viewBox="0 0 240 240" aria-hidden="true"><circle class="bg" cx="120" cy="120" r="104" fill="none" stroke-width="12"/><circle class="fg" id="pomo-fg" cx="120" cy="120" r="104" fill="none" stroke-width="12" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - left / total)).toFixed(2)}"/></svg>
            <div class="ring-in"><div class="ring-time" id="pomo-time" role="timer">${fmtDur(left)}</div><div class="ring-sub">${MODE_LABEL[PM.mode]}</div></div>
          </div>
          <div class="dots" title="Ciclo de ${every} focos">${Array.from({ length: every }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('')}</div>
          <div class="pomo-ctrl">
            <button class="round-btn" data-action="pomo-reset" aria-label="Reiniciar">${icon('reset', 18)}</button>
            <button class="btn primary big" data-action="pomo-toggle">${icon(PM.running ? 'pause' : 'play', 16)}${label}</button>
            <button class="round-btn" data-action="pomo-skip" aria-label="Pular">${icon('skip', 18)}</button>
            <button class="round-btn" data-action="pomo-full" aria-label="Tela cheia">${icon('expand', 18)}</button>
          </div>
          ${pomoPickHTML()}
        </section>
        ${pomoSide(num)}
      </div>`;
}

/* ---------- Aparência (tema e cor) ---------- */
const ACCENTS = [
  { id: 'default', name: 'Padrão' },
  { id: 'yellow', name: 'Amarelo', dark: '#ffd60a', light: '#f6df8a' },
  { id: 'green', name: 'Verde', dark: '#30d158', light: '#a6dbb9' },
  { id: 'blue', name: 'Azul', dark: '#0a84ff', light: '#a9cdfb' },
  { id: 'purple', name: 'Roxo', dark: '#bf5af2', light: '#d8c3f6' },
  { id: 'pink', name: 'Rosa', dark: '#ff4f79', light: '#f8bbcb' },
  { id: 'orange', name: 'Laranja', dark: '#ff9f0a', light: '#fbd1a2' }
];
// Temas prontos: c = [fundo, destaque] (só para a prévia). As cores reais ficam no styles.css.
const SKINS = [
  { id: 'ocean', name: 'Oceano', mode: 'dark', c: ['#06121c', '#38bdf8'] },
  { id: 'sunset', name: 'Pôr do sol', mode: 'dark', c: ['#140a12', '#ff7a59'] },
  { id: 'forest', name: 'Floresta', mode: 'dark', c: ['#07110c', '#4ade80'] },
  { id: 'graphite', name: 'Grafite', mode: 'dark', c: ['#121316', '#7dd3c0'] },
  { id: 'lavender', name: 'Lavanda', mode: 'light', c: ['#fbfaff', '#b9a4f5'] },
  { id: 'sand', name: 'Areia', mode: 'light', c: ['#fffdf8', '#e8b86a'] }
];
const hex2rgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((x) => x + x).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgb2hex = (a) => '#' + a.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mixc = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A.map((v, i) => v * (1 - t) + B[i] * t)); };
const lum = (h) => { const [r, g, b] = hex2rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const loadAccent = () => { try { return JSON.parse(localStorage.getItem('taskhub:accent') || 'null'); } catch (e) { return null; } };
const saveAccent = (v) => { try { if (v) localStorage.setItem('taskhub:accent', JSON.stringify(v)); else localStorage.removeItem('taskhub:accent'); } catch (e) {} prefsSoon(); };
function accentFor(cfg, theme) {
  if (!cfg) return null;
  if (cfg.custom) return cfg.custom;
  const a = ACCENTS.find((x) => x.id === cfg.id);
  return a && a[theme] ? a[theme] : null;
}
function applyAccent() {
  syncThemeColor();
  const root = document.documentElement;
  const theme = root.dataset.theme;
  const vars = ['--accent', '--accent-ink', '--accent-text', '--accent-soft'];
  const c = accentFor(loadAccent(), theme);
  if (!c) { vars.forEach((v) => root.style.removeProperty(v)); return; }
  const L = lum(c);
  const ink = L > 0.35 ? mixc(c, '#000000', 0.82) : '#ffffff';
  let text = c, soft;
  if (theme === 'dark') {
    if (L < 0.25) text = mixc(c, '#ffffff', 0.45);
    const [r, g, b] = hex2rgb(c);
    soft = `rgba(${r}, ${g}, ${b}, 0.14)`;
  } else {
    text = mixc(c, '#000000', 0.3);
    for (let i = 0; i < 10 && lum(text) > 0.18; i++) text = mixc(text, '#000000', 0.15);
    soft = mixc(c, '#ffffff', 0.78);
  }
  root.style.setProperty('--accent', c);
  root.style.setProperty('--accent-ink', ink);
  root.style.setProperty('--accent-text', text);
  root.style.setProperty('--accent-soft', soft);
}
// A barra do celular acompanha o fundo do tema e da skin escolhidos no app.
function syncThemeColor() {
  requestAnimationFrame(() => {
    const bg = getComputedStyle(document.body).backgroundColor;
    if (!bg) return;
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach((m, i) => { if (i) m.remove(); else { m.removeAttribute('media'); m.content = bg; } });
  });
}
const systemTheme = () => (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
function setTheme(mode) {
  try { if (mode === 'system') localStorage.removeItem('taskhub:theme'); else localStorage.setItem('taskhub:theme', mode); localStorage.removeItem('taskhub:skin'); } catch (e) {}
  prefsSoon();
  delete document.documentElement.dataset.skin;
  document.documentElement.dataset.theme = mode === 'system' ? systemTheme() : mode;
  applyAccent();
}
function setSkin(id) {
  const s = SKINS.find((x) => x.id === id);
  if (!s) return;
  try { localStorage.setItem('taskhub:theme', s.mode); localStorage.setItem('taskhub:skin', s.id); } catch (e) {}
  prefsSoon();
  document.documentElement.dataset.theme = s.mode;
  document.documentElement.dataset.skin = s.id;
  saveAccent(null);
  applyAccent();
}
/* Símbolo do Pomodoro: gira como um relógio, mais rápido com o tempo correndo */
const MARK = { a: 0, v: 0, t: 0, raf: 0 };
const motionOff = () => document.documentElement.dataset.motion === 'off' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function markStart() {
  if (MARK.raf || document.hidden || motionOff() || !document.querySelector('.pomo-mark')) return;
  MARK.t = 0;
  const step = (now) => {
    const el = document.querySelector('.pomo-mark');
    if (!el || document.hidden || motionOff()) { MARK.raf = 0; return; }
    const dt = MARK.t ? Math.min(0.1, (now - MARK.t) / 1000) : 0; MARK.t = now;
    const target = PM.running ? 9 : 1.6; // graus por segundo
    MARK.v += (target - MARK.v) * Math.min(1, dt * 1.6);
    const minute = Math.floor(Date.now() / 60000);
    if (PM.running && MARK.min !== undefined && minute !== MARK.min) MARK.kick = (MARK.kick || 0) + 6; // tique de ponteiro
    MARK.min = minute;
    let kick = 0;
    if (MARK.kick > 0) { kick = Math.min(MARK.kick, Math.max(0.15, MARK.kick * dt * 14)); MARK.kick -= kick; }
    MARK.a = (MARK.a + MARK.v * dt + kick) % 360;
    el.style.transform = `rotate(${MARK.a.toFixed(2)}deg)`;
    MARK.raf = requestAnimationFrame(step);
  };
  MARK.raf = requestAnimationFrame(step);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) markStart(); });

/* ---------- movimento (v50 a v53) ---------- */
const JUST = { card: null, ref: null, edge: null };
const justSet = (k, id) => { JUST[k] = id; setTimeout(() => { if (JUST[k] === id) JUST[k] = null; }, 700); };
// Pílula do item ativo da barra lateral: desliza da posição antiga para a nova
let pillY = null, pillKey = null;
function navPill() {
  const nav = document.querySelector('.sidebar nav');
  if (!nav) return;
  nav.querySelectorAll(':scope > .nav-pill').forEach((o) => o.remove());
  const act = nav.querySelector('.nav-item.active');
  const pill = document.createElement('i');
  pill.className = 'nav-pill'; pill.setAttribute('aria-hidden', 'true');
  nav.prepend(pill);
  if (!act) { pillY = null; pillKey = null; pill.style.opacity = '0'; return; }
  // posição pelo layout (offsetTop), que não sofre com transform das animações de entrada
  let y = 0, x = 0, el = act;
  while (el && el !== nav) { y += el.offsetTop; x += el.offsetLeft; el = el.offsetParent; }
  const key = act.getAttribute('href') || '';
  pill.style.left = x + 'px'; pill.style.width = act.offsetWidth + 'px'; pill.style.height = act.offsetHeight + 'px';
  const moved = pillKey !== null && key !== pillKey;
  pillKey = key;
  // A pílula nasce parada no lugar; só desliza quando o item ativo muda
  const slide = moved && pillY !== null && Math.abs(pillY - y) > 1 && !motionOff();
  pill.style.transition = 'none';
  pill.style.transform = `translateY(${slide ? pillY : y}px)`;
  void pill.offsetWidth;
  pill.style.transition = '';
  if (slide) pill.style.transform = `translateY(${y}px)`;
  pillY = y;
  nav.classList.add('has-pill');
}
// Números grandes contam do valor anterior até o novo
const COUNT = new Map();
let countHash = null;
function countUp() {
  const hash = (location.hash || '#/').split('/').slice(0, 3).join('/'), entered = hash !== countHash;
  countHash = hash;
  document.querySelectorAll('.view .stat b, .view .fin-card b, .view .fg-pct, .view .pp-top b, .view .pc-pct, .view .w-num b').forEach((el, i) => {
    if (el.children.length) return;
    const txt = el.textContent.trim(), m = txt.match(/^([-−]?)(R\$\s?)?([\d.]+(?:,\d+)?)(%?)$/);
    if (!m) return;
    const val = (m[1] ? -1 : 1) * Number(m[3].replace(/\./g, '').replace(',', '.'));
    const key = `${hash}|${el.className}|${i}`, prev = COUNT.has(key) ? COUNT.get(key) : entered ? 0 : val;
    COUNT.set(key, val);
    if (prev === val || motionOff() || !isFinite(val)) return;
    const fmt = (v) => (m[2] ? BRL.format(v) : `${Math.round(v)}${m[4]}`);
    if (m[2] && !entered) { rollText(el, fmt(prev)); return; } // valor em reais mudou na mesma tela: dígitos rolam
    const t0 = performance.now(), dur = 600;
    const step = (now) => {
      if (!el.isConnected) return;
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = k < 1 ? fmt(prev + (val - prev) * e) : txt;
      if (k < 1) requestAnimationFrame(step);
    };
    el.textContent = fmt(prev);
    requestAnimationFrame(step);
  });
}
// Logo dá uma volta completa (última tarefa do dia, meta batida)
function spinLogo() {
  symBurst();
  if (motionOff()) return;
  document.querySelectorAll('.logo-img').forEach((el) => { el.classList.remove('spin'); void el.offsetWidth; el.classList.add('spin'); });
}
// Fim de um bloco do Pomodoro: o fundo inteiro vira mancha por 3 s
function flashAura() {
  if (motionOff()) return;
  const f = document.createElement('div');
  f.className = 'aura-flash'; f.setAttribute('aria-hidden', 'true');
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 3200);
}
// Halos do fundo acompanham o mouse de leve no computador
if (window.matchMedia && matchMedia('(pointer: fine)').matches) {
  let mx = 0, my = 0, raf = 0;
  window.addEventListener('pointermove', (e) => {
    mx = e.clientX / window.innerWidth - 0.5; my = e.clientY / window.innerHeight - 0.5;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const a = document.querySelector('.bg-aura');
      if (a) a.style.transform = motionOff() ? '' : `translate3d(${(mx * 5).toFixed(2)}vw, ${(my * 5).toFixed(2)}vh, 0)`;
    });
  }, { passive: true });
}
const ACCENT2 = [['limao', 'Limão', '#c6ff3d'], ['magenta', 'Magenta', '#ff4fd8'], ['azul', 'Azul', '#4d7cff'], ['laranja', 'Laranja', '#ff8a3d']];
const setPref = (k, v) => { try { v ? localStorage.setItem('taskhub:' + k, v) : localStorage.removeItem('taskhub:' + k); } catch (e) {} if (v) document.documentElement.dataset[k] = v; else delete document.documentElement.dataset[k]; if (k === 'accent2') prefsSoon(); };

function appearanceDialog() {
  const theme = document.documentElement.dataset.theme;
  const skinId = document.documentElement.dataset.skin;
  const skin = SKINS.find((s) => s.id === skinId);
  let stored = null;
  try { stored = localStorage.getItem('taskhub:theme'); } catch (e) {}
  const cur = loadAccent();
  const isOn = (id) => (!cur && id === 'default') || (cur && !cur.custom && cur.id === id);
  const sw = (a) => {
    const color = a.id === 'default' ? (skin ? skin.c[1] : theme === 'dark' ? '#ffd60a' : '#a6dbb9') : a[theme];
    return `<button type="button" class="sw ${isOn(a.id) ? 'on' : ''}" style="background:${color}" data-action="set-accent" data-value="${a.id}" title="${a.name}" aria-label="${a.name}"></button>`;
  };
  const customOn = cur && cur.custom;
  blurIn(overlay); overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Aparência">
      <h2>Aparência</h2>
      <div class="field"><span class="lbl">Tema</span>
        <div class="segmented">${[['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Escuro']].map(([k, l]) => `<button type="button" class="${!skinId && (stored || 'system') === k ? 'on' : ''}" data-action="set-theme" data-value="${k}">${l}</button>`).join('')}</div></div>
      <div class="field"><span class="lbl">Temas</span>
        <div class="skins">${SKINS.map((s) => `<button type="button" class="skin ${skinId === s.id ? 'on' : ''}" data-action="set-skin" data-value="${s.id}" style="--s-bg:${s.c[0]};--s-ac:${s.c[1]}" aria-label="Tema ${s.name}"><i></i><span>${s.name}</span></button>`).join('')}</div></div>
      <div class="field"><span class="lbl">Densidade da lista</span>
        <div class="segmented">${[['comfortable', 'Confortável'], ['compact', 'Compacta']].map(([k, l]) => `<button type="button" class="${density() === k ? 'on' : ''}" data-action="set-density" data-value="${k}" aria-pressed="${density() === k}">${l}</button>`).join('')}</div></div>
      ${tabFields()}
      <div class="field"><span class="lbl">Cor de destaque</span>
        <div class="swatches">${ACCENTS.map(sw).join('')}
          <label class="sw custom ${customOn ? 'on' : ''}" title="Cor personalizada"><input type="color" id="accent-custom" value="${customOn ? cur.custom : '#0a84ff'}" aria-label="Cor personalizada"></label></div>
        <div class="sw-names">Padrão: a cor do tema.</div></div>
      <div class="field"><span class="lbl">Segundo acento</span>
        <div class="swatches">${ACCENT2.map(([k, n, c]) => `<button type="button" class="sw ${(document.documentElement.dataset.accent2 || 'limao') === k ? 'on' : ''}" style="background:${c}" data-action="set-accent2" data-value="${k}" title="${n}" aria-label="${n}"></button>`).join('')}</div>
        <div class="sw-names">Aparece em concluídos e nos dias mais produtivos.</div></div>
      <div class="field"><span class="lbl">Movimento</span>
        <div class="segmented">${[['on', 'Ligado'], ['off', 'Desligado']].map(([k, l]) => { const on = (document.documentElement.dataset.motion || 'on') === k; return `<button type="button" class="${on ? 'on' : ''}" data-action="set-motion" data-value="${k}" aria-pressed="${on}">${l}</button>`; }).join('')}</div></div>
      <div class="note">${Store.mode === 'cloud' ? (has14() ? 'Tema, cores, densidade e a organização da Visão geral valem em todos os seus aparelhos. O movimento é escolhido em cada um. ' : 'Para usar a mesma aparência em todos os aparelhos, rode o migracao-v14.sql no Supabase. ') : ''}${esc(APP_NAME)} ${VERSION}</div>
      <div class="acts"><button type="button" class="btn ghost" data-action="reset-appearance">Restaurar padrão</button><div class="r"><button type="button" class="btn primary" data-action="close-overlay">Pronto</button></div></div>
    </div></div>`;
}
