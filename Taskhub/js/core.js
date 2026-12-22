/* Taskhub: planner de tarefas estilo repositório. Sem build, sem framework.
   O app é dividido em scripts comuns, carregados em ordem pelo index.html, que compartilham o mesmo escopo.
   Utilidades, estado, persistência, desfazer e ações de domínio. */
'use strict';

const VERSION = 'v75'; // mesmo número do CACHE no sw.js
const CFG = window.TASKHUB_CONFIG || {};
const APP_NAME = CFG.APP_NAME || 'Taskhub';

/* ---------- utilidades ---------- */
const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
// UUID determinístico: dois aparelhos que gerarem a mesma ocorrência produzem o mesmo id (sem duplicar).
function detUUID(str) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  const hex = [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0].map((n) => n.toString(16).padStart(8, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${'89ab'[parseInt(hex[16], 16) & 3]}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
const nowISO = () => new Date().toISOString();
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseYMD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const DAY_MS = 864e5;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function fmtDur(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

const icons = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  download: '<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14"/>',
  upload: '<path d="M12 15.5V4.5M7.5 9 12 4.5 16.5 9M5 20h14"/>',
  logout: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="2.6"/>',
  repeat: '<path d="M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.5h5"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z"/><path d="M7.5 11h.01M10 7.5h.01M14.5 7.5h.01"/>',
  skip: '<path d="M5 5.5v13l9-6.5zM19 5v14"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/>',
  listcheck: '<path d="M9 6h12M9 12h12M9 18h12M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>',
  droplet: '<path d="M12 3.5c3.2 4 6 6.8 6 10.2a6 6 0 0 1-12 0c0-3.4 2.8-6.2 6-10.2z"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  wallet: '<path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h11a2 2 0 0 1 2 2v1.5M3.5 7.5V17a2.5 2.5 0 0 0 2.5 2.5h12a2 2 0 0 0 2-2v-8a1 1 0 0 0-1-1H6a2.5 2.5 0 0 1-2.5-1z"/><path d="M16 14h.01" stroke-width="3"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h3"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.6-.7-1.5-1-2.5-1-1.4 0-2.5.7-2.5 1.8 0 2.3 5 1.1 5 3.4 0 1.1-1.1 1.8-2.5 1.8-1.1 0-2-.4-2.6-1.1M12 6.5v1.7M12 15.8v1.7"/>',
  chevL: '<path d="m15 6-6 6 6 6"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M4 4l16 16M9.9 5.8a9.8 9.8 0 0 1 2.1-.3c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.7 3.4M6.4 7.4A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9.5 9.5 0 0 0 3.6-.7M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  archive: '<path d="M4 4h16v4H4zM5 8v12h14V8M10 12h4"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  utensils: '<path d="M7 3v7M5 3v5a2 2 0 0 0 4 0V3M7 10v11M17 3c-2 1.5-3 4-3 7 0 1.6 1 2.5 3 2.5V21"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  grip: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></g>',
  flag: '<path d="M6 21V4M6 5h11l-2.5 4L17 13H6"/>',
  updown: '<path d="M8 20V5M8 5 4.5 8.5M8 5l3.5 3.5M16 4v15M16 19l-3.5-3.5M16 19l3.5-3.5"/>'
};
const icon = (n, s = 18) =>
  `<svg class="ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]}</svg>`;

const STATUS = { todo: 'A fazer', doing: 'Em andamento', waiting: 'Aguardando', approval: 'Em aprovação', done: 'Concluída' };
const SORTS = { priority: 'Prioridade', due: 'Prazo', created: 'Criação', manual: 'Manual' };
const COLORS = ['#ff453a', '#ff9f0a', '#ffd60a', '#30d158', '#40c8e0', '#0a84ff', '#bf5af2', '#ff4f79'];
const COLOR_NAMES = ['Vermelho', 'Laranja', 'Amarelo', 'Verde', 'Turquesa', 'Azul', 'Roxo', 'Rosa'];
// Prioridade de 1 (baixa) a 5 (alta). Valores antigos (low/medium/high) são convertidos.
const normPrio = (v) => clamp(Math.round(typeof v === 'number' ? v : ({ low: 1, medium: 3, high: 5 }[v] || parseInt(v, 10) || 3)), 1, 5);
const PRIO = { 1: 'Muito baixa', 2: 'Baixa', 3: 'Média', 4: 'Alta', 5: 'Muito alta' };
const prioTag = (p) => `<span class="prio p${p}" title="Prioridade ${p} de 5">${PRIO[p]}</span>`;
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
const lastGrapheme = (s) => {
  s = String(s || '').trim();
  const a = window.Intl && Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment) : Array.from(s);
  return a.length ? a[a.length - 1] : '';
};
const EMOJIS = ['📁', '🎨', '💼', '🚀', '📚', '🏠', '💡', '🎯', '✍️', '🛠️', '📈', '🎬'];
const ACT = {
  project: { verb: 'criou o projeto', icon: 'folder' },
  created: { verb: 'criou', icon: 'plus' },
  todo: { verb: 'devolveu para A fazer', icon: 'list' },
  doing: { verb: 'iniciou', icon: 'flame' },
  done: { verb: 'concluiu', icon: 'check' },
  waiting: { verb: 'colocou em espera', icon: 'timer' },
  approval: { verb: 'enviou para aprovação', icon: 'listcheck' },
  deleted: { verb: 'excluiu', icon: 'trash' },
  play: { verb: 'retomou', icon: 'play' },
  pause: { verb: 'pausou', icon: 'pause' },
  recurring: { verb: 'criou a recorrência', icon: 'repeat' },
  recurred: { verb: 'gerou', icon: 'repeat' },
  moved: { verb: 'moveu', icon: 'folder' },
  archived: { verb: 'arquivou o projeto', icon: 'archive' },
  restored: { verb: 'restaurou o projeto', icon: 'archive' }
};

/* ---------- estado ---------- */
const S = {
  projects: [], tasks: [], activity: [], milestones: [], refs: [], refEdges: [], pomo: [], templates: [], prefs: [], water: [], finItems: [], finPays: [], finLines: [], finRecs: [], finMeal: [], finTab: 'month', finF: { q: '', type: 'all', status: 'all', sort: 'due' }, finMonth: (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })(), user: null, loading: true, loadError: false,
  hideValues: (() => { try { return localStorage.getItem('taskhub:hidevalues') === '1'; } catch (e) { return false; } })(),
  heatDay: null, justDone: null, waterEdit: false, filtersOpen: false, boardTab: 'todo',
  sort: (() => { try { const v = localStorage.getItem('taskhub:sort'); return SORTS[v] ? v : 'priority'; } catch (e) { return 'priority'; } })(),
  route: { view: 'home' },
  filters: { q: '', priority: 'all', label: 'all', ms: 'all', due: 'all' },
  showDone: false, sidebarOpen: false, authMode: 'signin', authMsg: null
};
const app = document.getElementById('app');
const overlay = document.getElementById('overlay');
let drawerId = null, DPOP = null; // DPOP: menu de propriedade aberto no painel
let dragId = null, pdragId = null;
let lastSync = 0;
let pendingShare = false; // conteúdo vindo do menu Compartilhar do Android
let pendingNew = false; // atalho do ícone: abre a folha "Nova tarefa"
let dlgRec = null; // recorrência em edição no diálogo "Nova recorrente"

// Tira o foco de dentro do container antes de trocar o HTML: evita erro de blur aninhado.
function blurIn(el) {
  const a = document.activeElement;
  if (a && a !== document.body && el.contains(a)) { try { a.blur(); } catch (e) {} }
}
const getProject = (id) => S.projects.find((p) => p.id === id);
const getTask = (id) => S.tasks.find((t) => t.id === id);
const realTasks = () => S.tasks.filter((t) => !t.recurrence);
const templates = () => S.tasks.filter((t) => t.recurrence);
// Projeto arquivado sai das telas do dia a dia; o histórico de concluídas continua contando.
const isArchived = (p) => !!(p && p.archived_at);
// Grupos só reúnem projetos (sem tarefas próprias). Só um nível: projeto dentro de grupo.
const isGroup = (p) => !!(p && p.is_group);
const byOrder = (a, b) => (a.position || 0) - (b.position || 0) || (a.created_at || '').localeCompare(b.created_at || '');
const parentOf = (p) => (p && p.parent_id ? getProject(p.parent_id) : null);
const nested = (p) => { const g = parentOf(p); return !!(g && !isArchived(g)); };
const topLive = () => S.projects.filter((p) => !isArchived(p) && !nested(p)).sort(byOrder);
const kidsOf = (g) => S.projects.filter((p) => p.parent_id === g.id && !isArchived(p)).sort(byOrder);
const treeLive = () => topLive().flatMap((p) => (isGroup(p) ? [p, ...kidsOf(p)] : [p]));
const liveProjects = () => treeLive().filter((p) => !isGroup(p));
const liveGroups = () => topLive().filter(isGroup);
const pathName = (p) => { const g = parentOf(p); return g ? `${g.name} / ${p.name}` : p.name; };
let reorderMode = false;
const foldSet = (() => { try { const v = JSON.parse(localStorage.getItem('taskhub:fold') || '[]'); return new Set(Array.isArray(v) ? v : []); } catch (e) { return new Set(); } })();
const saveFold = () => { try { localStorage.setItem('taskhub:fold', JSON.stringify([...foldSet])); } catch (e) {} };
const archivedProjects = () => S.projects.filter(isArchived).sort((a, b) => b.archived_at.localeCompare(a.archived_at));
const archivedTop = () => archivedProjects().filter((p) => { const g = parentOf(p); return !(g && isArchived(g) && g.archived_at === p.archived_at); });
const inArchive = (t) => !!t.archived_at || isArchived(getProject(t.project_id)); // a tarefa pode ser arquivada sozinha
const activeTasks = () => realTasks().filter((t) => !inArchive(t));
// Contagem por projeto numa passada só (a barra lateral e os cartões pedem isso várias vezes por desenho).
let _pc = null;
function projCounts(id) {
  if (!_pc) {
    _pc = new Map();
    S.tasks.forEach((t) => { if (t.recurrence || t.archived_at) return; const c = _pc.get(t.project_id) || { total: 0, done: 0 }; c.total++; if (t.status === 'done') c.done++; _pc.set(t.project_id, c); });
    Promise.resolve().then(() => { _pc = null; }); // vale só para o desenho em curso
  }
  return _pc.get(id) || { total: 0, done: 0 };
}
// Recursos da migracao-v14.sql: sem ela o app segue funcionando, só sem essas partes.
const has14 = () => Store.mode === 'local' || Store.has('prefs');
const need14 = () => { if (has14()) return true; toast('Para usar isto, rode o migracao-v14.sql no Supabase.', 'error'); return false; };
const canMove = (t) => liveProjects().some((p) => p.id !== t.project_id);
const clStats = (t) => ({ done: t.checklist.filter((c) => c.done).length, total: t.checklist.length });

/* ---------- persistência (otimista) ---------- */
async function persist(table, row) {
  try { await Store.save(table, row); } catch (e) {
    console.error(e);
    toast(Store.mode === 'local' ? 'Sem espaço neste navegador. Exporte um backup e apague imagens antigas.' : 'Não salvou. Confira a conexão e tente de novo.', 'error');
  }
}
async function createRow(table, row) {
  try { await Store.create(table, row); } catch (e) {
    console.error(e);
    toast('Não salvou. Confira a conexão e tente de novo.', 'error');
  }
}
async function removeRow(table, id) {
  try { await Store.remove(table, id); } catch (e) {
    console.error(e);
    toast('Não foi possível excluir. Verifique sua conexão.', 'error');
  }
}
// Aviso discreto de sincronização: só aparece sem conexão ou quando o envio demora.
let syncEl = null, syncShowT = 0, syncHideT = 0, syncWasOff = false;
function syncStatus(st) {
  if (!syncEl) {
    syncEl = document.createElement('div');
    syncEl.className = 'toast sync';
    syncEl.setAttribute('role', 'status');
    syncEl.hidden = true;
    document.getElementById('toasts').prepend(syncEl);
  }
  clearTimeout(syncShowT);
  const show = (text, cls) => { clearTimeout(syncHideT); syncEl.textContent = text; syncEl.className = `toast sync ${cls || ''}`; syncEl.hidden = false; };
  if (st.pending && st.offline) {
    syncWasOff = true;
    if (st.safe === false) show(`Sem conexão e sem espaço · ${plural(st.pending, 'alteração ainda não guardada', 'alterações ainda não guardadas')}. Não feche o app.`, 'off');
    else show(`Sem conexão · ${plural(st.pending, 'alteração guardada', 'alterações guardadas')} neste aparelho`, 'off');
  } else if (st.pending && st.expired) {
    syncWasOff = true;
    show(`Sua sessão venceu · ${plural(st.pending, 'alteração guardada', 'alterações guardadas')} neste aparelho. Entre de novo para enviar.`, 'off');
  } else if (st.pending) {
    if (syncWasOff) show('Enviando alterações…');
    else if (syncEl.hidden) syncShowT = setTimeout(() => show('Salvando…'), 1500);
  } else if (!syncEl.hidden && !syncEl.classList.contains('ok')) {
    if (syncWasOff) { show('Tudo salvo', 'ok'); syncHideT = setTimeout(() => { syncEl.hidden = true; }, 2000); }
    else syncEl.hidden = true;
    syncWasOff = false;
  }
}
if (Store.onSync) {
  Store.onSync(syncStatus);
  Store.onSyncError(() => toast('Uma alteração feita sem conexão não pôde ser salva.', 'error'));
}
function normalize(data) {
  S.projects = data.projects || [];
  S.milestones = data.milestones || [];
  S.water = data.water_log || [];
  S.finItems = (data.finance_items || []).map((i) => ({ ...i, amount: Number(i.amount) || 0 }));
  S.finPays = data.finance_payments || [];
  S.finLines = (data.finance_lines || []).map((l) => ({ ...l, amount: Number(l.amount) || 0, splits: Array.isArray(l.splits) ? l.splits : [] }));
  S.finRecs = (data.finance_receipts || []).map((r) => ({ ...r, amount: Number(r.amount) || 0 }));
  S.finMeal = (data.finance_meal || []).map((r) => ({ ...r, amount: Number(r.amount) || 0 }));
  S.refs = data.ref_nodes || [];
  S.refEdges = data.ref_edges || [];
  S.pomo = data.pomo_log || [];
  S.templates = data.project_templates || [];
  S.prefs = data.prefs || [];
  S.tasks = (data.tasks || []).map((t) => ({
    labels: [], checklist: [], time_spent: 0, timer_started_at: null, recurrence: null, recur_next: null, recur_source: null,
    ...t,
    labels: t.labels || [], checklist: t.checklist || [], time_spent: t.time_spent || 0, priority: normPrio(t.priority), links: t.links || [], milestone_id: t.milestone_id || null
  }));
  S.activity = (data.activity || []).sort((a, b) => b.created_at.localeCompare(a.created_at));
}
async function loadData() {
  try {
    const data = await Store.load();
    normalize(data);
    if (data._stale && !S.stale) toast('Sem conexão. Mostrando a última cópia salva neste aparelho.');
    S.stale = !!data._stale;
    histDone.clear();
    lastSync = S.stale ? 0 : Date.now();
    S.loadError = false;
    if (!S.stale && (Store.mode === 'local' || S.user)) { prefsPull(); pomoMigrate(); }
  } catch (e) {
    console.error(e);
    if (lastSync) toast('Não foi possível atualizar seus dados.', 'error');
    else S.loadError = true; // sem nada carregado: tela de erro, nunca o estado vazio
  }
}
let retrying = false;
async function retryLoad() {
  if (retrying) return;
  retrying = true;
  render();
  await loadData();
  retrying = false;
  if (!S.loadError) runRecurrences();
  render();
  openPending();
}

// Histórico antigo: busca no servidor só quando a tarefa ou a Atividade do projeto é aberta.
const histDone = new Set();
async function loadHistory(col, id) {
  if (Store.mode !== 'cloud' || S.stale || histDone.has(id) || S.activity.length < 500) return false;
  histDone.add(id);
  try {
    const have = new Set(S.activity.map((a) => a.id)), rows = (await Store.history(col, id)).filter((a) => !have.has(a.id));
    if (!rows.length) return false;
    S.activity.push(...rows);
    S.activity.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return true;
  } catch (e) { histDone.delete(id); return false; }
}

/* ---------- desfazer ---------- */
const pendingUndo = new Set();
function undoable(text, undo, commit) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `${esc(text)} · <button type="button" class="toast-undo">Desfazer</button>`;
  const entry = { done: false, timer: 0 };
  entry.finish = (doUndo) => {
    if (entry.done) return;
    entry.done = true;
    clearTimeout(entry.timer);
    pendingUndo.delete(entry);
    el.remove();
    if (doUndo) undo(); else commit();
  };
  const arm = () => { clearTimeout(entry.timer); entry.timer = setTimeout(() => entry.finish(false), 6000); };
  const hold = () => clearTimeout(entry.timer);
  arm();
  ['mouseenter', 'focusin'].forEach((ev) => el.addEventListener(ev, hold));
  ['mouseleave', 'focusout'].forEach((ev) => el.addEventListener(ev, arm));
  el.querySelector('button').addEventListener('click', () => entry.finish(true));
  pendingUndo.add(entry);
  box.appendChild(el);
  return entry;
}
// Ao sair da aba, confirma as exclusões pendentes (senão o item voltaria no próximo carregamento).
const flushUndo = () => [...pendingUndo].forEach((e) => e.finish(false));
document.addEventListener('visibilitychange', () => { if (document.hidden) flushUndo(); });
window.addEventListener('pagehide', flushUndo);

/* ---------- ações de domínio ---------- */
function logActivity(type, message, projectId, taskId) {
  const a = { id: uid(), project_id: projectId, task_id: taskId || null, type, message, created_at: nowISO() };
  S.activity.unshift(a);
  persist('activity', a);
}
const taskMsg = (t) => t.title;
function createProject({ name, description, emoji, color, parent_id, is_group }) {
  const par = parent_id && !is_group ? getProject(parent_id) : null;
  const pos = (par ? kidsOf(par) : topLive()).reduce((m, x) => Math.max(m, x.position || 0), 0) + 1;
  const p = { id: uid(), name, description: description || '', emoji: emoji || '📁', color: color || '', task_counter: 0, created_at: nowISO(), position: pos, is_group: !!is_group, parent_id: par ? par.id : null };
  S.projects.push(p);
  persist('projects', p).then(() => logActivity('project', p.name, p.id, null));
  return p;
}
function updateProject(p, patch) { Object.assign(p, patch); persist('projects', p); }
const sibsOf = (p) => (nested(p) ? kidsOf(parentOf(p)) : topLive());
const resequence = (list) => list.forEach((x, i) => { if (x.position !== i + 1) updateProject(x, { position: i + 1 }); });
function moveProject(id, dir) {
  const p = getProject(id);
  if (!p) return;
  const sibs = sibsOf(p), i = sibs.findIndex((x) => x.id === p.id), j = i + dir;
  if (i < 0 || j < 0 || j >= sibs.length) return;
  [sibs[i], sibs[j]] = [sibs[j], sibs[i]];
  resequence(sibs);
}
// zone: before | after | into (soltar sobre um grupo coloca o projeto dentro dele)
function dropProject(srcId, tgtId, zone) {
  const src = getProject(srcId);
  let tgt = getProject(tgtId);
  if (!src || !tgt || src === tgt) return;
  if (zone === 'into' && isGroup(tgt) && !isGroup(src)) {
    if (src.parent_id === tgt.id) return;
    updateProject(src, { parent_id: tgt.id, position: kidsOf(tgt).reduce((m, x) => Math.max(m, x.position || 0), 0) + 1 });
    return;
  }
  if (isGroup(src) && nested(tgt)) tgt = parentOf(tgt);
  const par = nested(tgt) ? parentOf(tgt) : null;
  const sibs = (par ? kidsOf(par) : topLive()).filter((x) => x.id !== src.id);
  sibs.splice(sibs.indexOf(tgt) + (zone === 'after' ? 1 : 0), 0, src);
  if ((src.parent_id || null) !== (par ? par.id : null)) updateProject(src, { parent_id: par ? par.id : null });
  resequence(sibs);
}
let archQueue = Promise.resolve(); // grava na ordem, mesmo se "Desfazer" vier antes de a rede responder
const saveArchive = (p) => (archQueue = archQueue.then(() => Store.save('projects', p)));
// Recorrências voltam do dia de hoje em diante, sem gerar o que venceu enquanto estavam paradas.
function skipMissed(tpl) {
  if (tpl.recurrence.paused || !tpl.recur_next) return;
  const today = ymd(new Date()), until = tpl.recurrence.until || null;
  let next = tpl.recur_next, guard = 0;
  while (next < today && guard++ < 5000) next = nextOcc(tpl.recurrence, next);
  if (until && next > until) next = null;
  if (next !== tpl.recur_next) updateTask(tpl, { recur_next: next });
}
function archiveProject(p, ts, quiet, withKids) {
  if (isArchived(p)) return () => {};
  const paused = realTasks().filter((t) => t.project_id === p.id && t.timer_started_at)
    .map((t) => ({ t, time_spent: t.time_spent, timer_started_at: t.timer_started_at }));
  const focus = PM.taskId, focused = focus && getTask(focus);
  p.archived_at = ts || nowISO();
  paused.forEach((x) => stopTimer(x.t, true));
  if (focused && focused.project_id === p.id) { PM.taskId = null; savePomo(); }
  let failed = false, note = null;
  const resume = () => {
    paused.forEach((x) => {
      if (getTask(x.t.id) === x.t) updateTask(x.t, { time_spent: x.time_spent, timer_started_at: x.timer_started_at });
    });
    if (focused && focused.project_id === p.id && !PM.taskId) { PM.taskId = focus; savePomo(); }
  };
  saveArchive(p).catch((e) => {
    console.error(e);
    archQueue = Promise.resolve();
    failed = true;
    if (note) note.finish(false); // tira o "Desfazer": não há o que desfazer
    delete p.archived_at; // sem a coluna no banco, o campo não pode ir nas próximas gravações
    resume(); render();
    toast(/archived_at/.test((e && e.message) || '') ? 'Rode o migracao-v8.sql no Supabase para arquivar.' : 'Não foi possível arquivar. Confira a conexão.', 'error');
  });
  note = quiet ? null : undoable('Projeto arquivado', () => {
    if (failed || getProject(p.id) !== p || !isArchived(p)) return;
    const at = p.archived_at;
    p.archived_at = null;
    (withKids || []).forEach((x) => { if (x.k.archived_at === at) { x.k.archived_at = null; saveArchive(x.k).catch(saveFailed); x.resume(); } });
    saveArchive(p).catch(saveFailed);
    resume(); render();
  }, () => {
    if (failed || getProject(p.id) !== p || !isArchived(p)) return;
    paused.forEach((x) => logActivity('pause', taskMsg(x.t), p.id, x.t.id));
    logActivity('archived', p.name, p.id, null);
  });
  return resume;
}
function saveFailed(e) {
  console.error(e);
  archQueue = Promise.resolve();
  toast('Não salvou. Confira a conexão e tente de novo.', 'error');
}
function restoreProject(p, quiet) {
  if (!isArchived(p)) return;
  const at = p.archived_at;
  if (isGroup(p)) S.projects.filter((k) => k.parent_id === p.id && k.archived_at === at).forEach((k) => restoreProject(k, true));
  templates().filter((t) => t.project_id === p.id).forEach(skipMissed);
  p.archived_at = null;
  saveArchive(p).then(() => { if (!quiet) logActivity('restored', p.name, p.id, null); }).catch(saveFailed);
  runRecurrences();
  if (!quiet) toast(isGroup(p) ? 'Grupo restaurado' : 'Projeto restaurado');
}
function deleteProject(p) {
  const snap = {
    tasks: S.tasks.filter((t) => t.project_id === p.id),
    activity: S.activity.filter((a) => a.project_id === p.id),
    milestones: S.milestones.filter((m) => m.project_id === p.id)
  };
  const kids = isGroup(p) ? S.projects.filter((k) => k.parent_id === p.id) : [];
  kids.forEach((k) => { k.parent_id = null; });
  S.projects = S.projects.filter((x) => x.id !== p.id);
  S.tasks = S.tasks.filter((t) => t.project_id !== p.id);
  S.activity = S.activity.filter((a) => a.project_id !== p.id);
  S.milestones = S.milestones.filter((m) => m.project_id !== p.id);
  undoable(isGroup(p) ? 'Grupo excluído' : 'Projeto excluído', () => {
    kids.forEach((k) => { k.parent_id = p.id; });
    S.projects.push(p);
    S.projects.sort((a, b) => a.created_at.localeCompare(b.created_at));
    S.tasks.push(...snap.tasks);
    S.activity.push(...snap.activity);
    S.activity.sort((a, b) => b.created_at.localeCompare(a.created_at));
    S.milestones.push(...snap.milestones);
    render();
  }, () => removeRow('projects', p.id));
}
function baseTask(projectId, number, title, extra) {
  return {
    id: uid(), project_id: projectId, number, title, description: '', status: 'todo', priority: 3,
    labels: [], checklist: [], due_date: null, position: Date.now(), created_at: nowISO(), updated_at: nowISO(),
    completed_at: null, time_spent: 0, timer_started_at: null, recurrence: null, recur_next: null, recur_source: null,
    links: [], milestone_id: null,
    ...(extra || {})
  };
}
function createTask(projectId, title, extra) {
  const p = getProject(projectId);
  p.task_counter = (p.task_counter || 0) + 1;
  const t = baseTask(projectId, p.task_counter, title, extra);
  S.tasks.push(t);
  persist('projects', p).then(() => persist('tasks', t)).then(() => logActivity('created', taskMsg(t), projectId, t.id));
  return t;
}
function updateTask(t, patch) {
  if (patch.due_date === null && t.due_time) patch = { ...patch, due_time: null }; // sem dia, o horário não faz sentido
  Object.assign(t, patch, { updated_at: nowISO() });
  persist('tasks', t);
}
function setStatus(t, status) {
  if (t.status === status) return;
  if (status !== 'doing' && t.timer_started_at) stopTimer(t, true);
  if (status === 'done') dayWin(inToday(t)); // por qualquer caminho: lista, painel, quadro, revisão, lote
  updateTask(t, { status, completed_at: status === 'done' ? nowISO() : null });
  logActivity(status, taskMsg(t), t.project_id, t.id);
}
// Ajusta o dia de conclusão e acompanha o histórico (heatmap, sequência e atividade usam essa data).
function setDoneDate(t, iso) {
  updateTask(t, { completed_at: iso });
  const a = S.activity.find((x) => x.task_id === t.id && x.type === 'done');
  if (a) {
    a.created_at = iso;
    persist('activity', a);
    S.activity.sort((x, y) => y.created_at.localeCompare(x.created_at));
  }
}
// Arquivar tira a tarefa das telas sem apagar nem contar como concluída.
function archiveTask(t, on) {
  if (!need14()) return false;
  if (on && t.timer_started_at) stopTimer(t, true);
  updateTask(t, { archived_at: on ? nowISO() : null });
  return true;
}
function deleteTask(t) {
  S.tasks = S.tasks.filter((x) => x.id !== t.id);
  undoable(t.recurrence ? 'Recorrência excluída' : 'Tarefa excluída', () => {
    if (getProject(t.project_id)) { S.tasks.push(t); render(); }
  }, () => {
    logActivity('deleted', t.recurrence ? t.title : taskMsg(t), t.project_id, null);
    removeRow('tasks', t.id);
  });
}
function moveTask(id, status, beforeId) {
  const t = getTask(id);
  if (!t) return;
  const col = realTasks().filter((x) => x.project_id === t.project_id && x.status === status && x.id !== id).sort((a, b) => a.position - b.position);
  let pos;
  if (beforeId) {
    const i = col.findIndex((x) => x.id === beforeId);
    const next = col[i], prev = col[i - 1];
    pos = next ? (prev ? (prev.position + next.position) / 2 : next.position - 1000) : Date.now();
  } else {
    pos = col.length ? col[col.length - 1].position + 1000 : Date.now();
  }
  setStatus(t, status);
  updateTask(t, { position: pos });
  refresh();
}

// Muda a tarefa de projeto: número novo no destino, sem marco; o histórico dela vai junto.
let moveQueue = Promise.resolve(); // grava na ordem, mesmo se "Desfazer" vier antes de a rede responder
function moveToProject(t, projectId, quiet) {
  const to = getProject(projectId);
  if (!to || to.id === t.project_id) return;
  const prev = { project_id: t.project_id, number: t.number, milestone_id: t.milestone_id, position: t.position };
  if (t.recurrence && inArchive(t) && !isArchived(to)) skipMissed(t);
  if (!t.recurrence) to.task_counter = (to.task_counter || 0) + 1;
  const place = (patch, projectSaved) => {
    Object.assign(t, patch, { updated_at: nowISO() });
    S.activity.forEach((a) => { if (a.task_id === t.id) a.project_id = t.project_id; });
    const id = t.id, pid = t.project_id;
    moveQueue = moveQueue.then(() => projectSaved)
      .then(() => persist('tasks', t))
      .then(() => Store.moveHistory(id, pid))
      .catch((e) => { console.error(e); toast('Não salvou o histórico. Confira a conexão.', 'error'); });
  };
  place({ project_id: to.id, number: t.recurrence ? t.number : to.task_counter, milestone_id: null, position: Date.now() }, t.recurrence ? null : persist('projects', to));
  if (quiet) {
    logActivity('moved', `${t.title} para ${to.name}`, to.id, t.id);
    return () => { if (getTask(t.id) === t && t.project_id === to.id && getProject(prev.project_id)) place(prev); };
  }
  undoable(`Movida para ${to.name.length > 22 ? `${to.name.slice(0, 21).trim()}…` : to.name}`, () => {
    if (getTask(t.id) !== t || t.project_id !== to.id || !getProject(prev.project_id)) return;
    place({ ...prev, milestone_id: S.milestones.some((m) => m.id === prev.milestone_id) ? prev.milestone_id : null });
    render(); refreshDrawer();
  }, () => { if (getTask(t.id) === t && t.project_id === to.id) logActivity('moved', `${t.title} para ${to.name}`, to.id, t.id); });
}
