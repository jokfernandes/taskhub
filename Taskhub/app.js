/* Taskhub: planner de tarefas estilo repositório. Sem build, sem framework. */
(function () {
  'use strict';

  const VERSION = 'v54'; // mesmo número do CACHE no sw.js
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
    projects: [], tasks: [], activity: [], milestones: [], refs: [], refEdges: [], water: [], finItems: [], finPays: [], finLines: [], finRecs: [], finMeal: [], finTab: 'month', finF: { q: '', type: 'all', status: 'all', sort: 'due' }, finMonth: (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })(), user: null, loading: true, loadError: false,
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
  const inArchive = (t) => isArchived(getProject(t.project_id));
  const activeTasks = () => realTasks().filter((t) => !inArchive(t));
  const canMove = (t) => liveProjects().some((p) => p.id !== t.project_id);
  const clStats = (t) => ({ done: t.checklist.filter((c) => c.done).length, total: t.checklist.length });

  /* ---------- persistência (otimista) ---------- */
  async function persist(table, row) {
    try { await Store.save(table, row); } catch (e) {
      console.error(e);
      toast('Não salvou. Confira a conexão e tente de novo.', 'error');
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
      show(`Sem conexão · ${plural(st.pending, 'alteração guardada', 'alterações guardadas')} neste aparelho`, 'off');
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
      lastSync = S.stale ? 0 : Date.now();
      S.loadError = false;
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
        if (getTask(x.t.id) === x.t && !activeTasks().some((o) => o.timer_started_at)) updateTask(x.t, { time_spent: x.time_spent, timer_started_at: x.timer_started_at });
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
    Object.assign(t, patch, { updated_at: nowISO() });
    persist('tasks', t);
  }
  function setStatus(t, status) {
    if (t.status === status) return;
    if (status !== 'doing' && t.timer_started_at) stopTimer(t, true);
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
    render();
  }

  // Muda a tarefa de projeto: número novo no destino, sem marco; o histórico dela vai junto.
  let moveQueue = Promise.resolve(); // grava na ordem, mesmo se "Desfazer" vier antes de a rede responder
  function moveToProject(t, projectId) {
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
    undoable(`Movida para ${to.name.length > 22 ? `${to.name.slice(0, 21).trim()}…` : to.name}`, () => {
      if (getTask(t.id) !== t || t.project_id !== to.id || !getProject(prev.project_id)) return;
      place({ ...prev, milestone_id: S.milestones.some((m) => m.id === prev.milestone_id) ? prev.milestone_id : null });
      render(); refreshDrawer();
    }, () => { if (getTask(t.id) === t && t.project_id === to.id) logActivity('moved', `${t.title} para ${to.name}`, to.id, t.id); });
  }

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
  const saveDensity = (v) => { try { localStorage.setItem('taskhub:density', v); } catch (e) {} };
  const applyDensity = () => { document.documentElement.dataset.density = density(); };

  function saveSort(v) { S.sort = v; try { localStorage.setItem('taskhub:sort', v); } catch (e) {} }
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

  /* ---------- HTML: peças ---------- */
  function taskRow(t, mode) {
    const due = dueInfo(t);
    return `<div class="task ${t.status === 'done' ? 'done' : ''} ${S.justDone === t.id ? 'just' : ''}" ${dragAttr()} data-card="${t.id}" data-action="open-task" data-id="${t.id}">
      <button class="check" data-action="toggle-task" data-id="${t.id}" aria-label="${t.status === 'done' ? 'Reabrir' : 'Concluir'} tarefa">${icon('check', 14)}</button>
      ${mode === 'proj' ? `<span title="${esc((getProject(t.project_id) || {}).name || '')}">${getProject(t.project_id) ? pmark(getProject(t.project_id)) : ''}</span>` : ''}
      <i class="pdot p${t.priority}" title="Prioridade ${t.priority} de 5" aria-hidden="true"></i>
      <span class="t-title"><button type="button" class="t-link" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button></span>
      <span class="t-meta">
        ${t.recur_source ? `<span class="cl-chip" title="Gerada por uma recorrência">${icon('repeat', 13)}</span>` : ''}
        ${mode === 'grouped' ? '' : `${t.status === 'doing' ? '<span class="pill doing">Em andamento</span>' : ''}${t.status === 'waiting' || t.status === 'approval' ? `<span class="pill wait">${STATUS[t.status]}</span>` : ''}`}
        ${clChip(t)}
        ${t.labels.map((l) => `<span class="label">${esc(l)}</span>`).join('')}
        ${t.priority >= 4 ? prioTag(t.priority) : ''}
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
      ${t.labels.length ? `<div class="row0">${t.labels.map((l) => `<span class="label">${esc(l)}</span>`).join('')}</div>` : ''}
      <div class="row1"><i class="pdot p${t.priority}" title="Prioridade ${t.priority} de 5" aria-hidden="true"></i><button type="button" class="name" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button></div>
      ${clStats(t).total ? `<div class="cl-progress"><i style="width:${Math.round((clStats(t).done / clStats(t).total) * 100)}%"></i></div>` : ''}
      <div class="row2">
        ${t.priority >= 4 ? prioTag(t.priority) : ''}
        ${due ? `<span class="due ${due.overdue ? 'overdue' : ''}">${icon('calendar', 13)}${due.label}</span>` : ''}
        ${clChip(t)}${timeChip(t)}
        <span class="card-acts">${playBtn(t, 'sm')}<button class="icon-btn sm" data-action="task-menu" data-id="${t.id}" aria-label="Mover ou opções">${icon('more', 16)}</button></span>
      </div>
    </div>`;
  }
  function doingCard(t) {
    const p = getProject(t.project_id);
    const cl = clStats(t);
    const run = !!t.timer_started_at;
    return `<div class="dcard ${run ? 'run' : ''}" data-action="open-task" data-id="${t.id}">
      <div class="d-top"><span>${p ? pmark(p) : ''}${esc(p ? p.name : '')}</span>${prioTag(t.priority)}</div>
      <div class="d-title"><button type="button" class="t-link" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button></div>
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
    let html = '<div class="tl">';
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
  function pomoComplete() {
    const was = PM.mode;
    if (was === 'focus') {
      const k = ymd(new Date());
      const day = PM.log[k] || { n: 0, min: 0 };
      day.n += 1; day.min += PM.cfg.focus;
      PM.log[k] = day;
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
  function pomodoroView() {
    const total = pomoTotal(), left = pomoLeft();
    const C = 2 * Math.PI * 104;
    const day = PM.log[ymd(new Date())] || { n: 0, min: 0 };
    const every = PM.cfg.every;
    const filled = PM.cycle % every || (PM.mode === 'long' ? every : 0);
    const open = activeTasks().filter((t) => t.status !== 'done').sort((a, b) => a.project_id.localeCompare(b.project_id) || a.number - b.number);
    const label = PM.running ? 'Pausar' : left < total ? 'Continuar' : 'Iniciar';
    const num = (id, v, lbl) => `<div class="field"><label for="${id}">${lbl}</label><input class="input" type="number" id="${id}" data-pomo="${id.replace('pc-', '')}" min="1" max="180" value="${v}"></div>`;
    return `
      <div class="page-head"><div><h1>Pomodoro</h1><p class="sub">Blocos de foco com pausas curtas. O tempo de foco pode ser somado a uma tarefa.</p></div></div>
      <div class="pomo">
        <section class="card pomo-main"><img class="pomo-mark" src="brand/symbol.png" alt="" aria-hidden="true" style="transform:rotate(${MARK.a.toFixed(1)}deg)">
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
          <div class="field"><label for="pomo-task">Tarefa em foco</label>
            <select class="select" id="pomo-task"><option value="">Nenhuma</option>
              ${open.map((t) => { const p = getProject(t.project_id); return `<option value="${t.id}" ${PM.taskId === t.id ? 'selected' : ''}>${esc(t.title)}</option>`; }).join('')}
            </select></div>
        </section>
        <section class="card">
          <h2>Hoje</h2>
          <div class="today-row"><b>${day.n}</b><span>${plural(day.n, 'sessão de foco', 'sessões de foco')} · ${day.min} min</span></div>
          <h2 style="margin-top:24px">Durações</h2>
          <div class="cfg">
            ${num('pc-focus', PM.cfg.focus, 'Foco (min)')}${num('pc-short', PM.cfg.short, 'Pausa curta (min)')}
            ${num('pc-long', PM.cfg.long, 'Pausa longa (min)')}${num('pc-every', PM.cfg.every, 'Focos até a pausa longa')}
          </div>
          <label class="check-line"><input type="checkbox" data-pomo="auto" ${PM.cfg.auto ? 'checked' : ''}>Iniciar o próximo bloco automaticamente</label>
        </section>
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
  const saveAccent = (v) => { try { if (v) localStorage.setItem('taskhub:accent', JSON.stringify(v)); else localStorage.removeItem('taskhub:accent'); } catch (e) {} };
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
    delete document.documentElement.dataset.skin;
    document.documentElement.dataset.theme = mode === 'system' ? systemTheme() : mode;
    applyAccent();
  }
  function setSkin(id) {
    const s = SKINS.find((x) => x.id === id);
    if (!s) return;
    try { localStorage.setItem('taskhub:theme', s.mode); localStorage.setItem('taskhub:skin', s.id); } catch (e) {}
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
    const hash = location.hash || '#/', entered = hash !== countHash;
    countHash = hash;
    document.querySelectorAll('.view .stat b, .view .fin-card b, .view .fg-pct, .view .proj-ring b, .view .w-num b').forEach((el, i) => {
      if (el.children.length) return;
      const txt = el.textContent.trim(), m = txt.match(/^([-−]?)(R\$\s?)?([\d.]+(?:,\d+)?)(%?)$/);
      if (!m) return;
      const val = (m[1] ? -1 : 1) * Number(m[3].replace(/\./g, '').replace(',', '.'));
      const key = `${hash}|${el.className}|${i}`, prev = COUNT.has(key) ? COUNT.get(key) : entered ? 0 : val;
      COUNT.set(key, val);
      if (prev === val || motionOff() || !isFinite(val)) return;
      const fmt = (v) => (m[2] ? BRL.format(v) : `${Math.round(v)}${m[4]}`);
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
  const setPref = (k, v) => { try { v ? localStorage.setItem('taskhub:' + k, v) : localStorage.removeItem('taskhub:' + k); } catch (e) {} if (v) document.documentElement.dataset[k] = v; else delete document.documentElement.dataset[k]; };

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
      <div class="field"><span class="lbl">Cor de destaque</span>
        <div class="swatches">${ACCENTS.map(sw).join('')}
          <label class="sw custom ${customOn ? 'on' : ''}" title="Cor personalizada"><input type="color" id="accent-custom" value="${customOn ? cur.custom : '#0a84ff'}" aria-label="Cor personalizada"></label></div>
        <div class="sw-names">Padrão: a cor do tema. A escolha vale só neste aparelho.</div></div>
      <div class="field"><span class="lbl">Segundo acento</span>
        <div class="swatches">${ACCENT2.map(([k, n, c]) => `<button type="button" class="sw ${(document.documentElement.dataset.accent2 || 'limao') === k ? 'on' : ''}" style="background:${c}" data-action="set-accent2" data-value="${k}" title="${n}" aria-label="${n}"></button>`).join('')}</div>
        <div class="sw-names">Aparece em concluídos e nos dias mais produtivos.</div></div>
      <div class="field"><span class="lbl">Movimento</span>
        <div class="segmented">${[['on', 'Ligado'], ['off', 'Desligado']].map(([k, l]) => { const on = (document.documentElement.dataset.motion || 'on') === k; return `<button type="button" class="${on ? 'on' : ''}" data-action="set-motion" data-value="${k}" aria-pressed="${on}">${l}</button>`; }).join('')}</div></div>
      <div class="note">${esc(APP_NAME)} ${VERSION}</div>
      <div class="acts"><button type="button" class="btn ghost" data-action="reset-appearance">Restaurar padrão</button><div class="r"><button type="button" class="btn primary" data-action="close-overlay">Pronto</button></div></div>
    </div></div>`;
  }

  /* ---------- HTML: telas ---------- */
  const archivedNav = () => {
    const n = archivedTop().length;
    return n ? `<button type="button" class="nav-item" data-action="archived"><span class="nav-ico">${icon('archive')}</span><span class="grow">Arquivados</span><span class="count">${n}</span></button>` : '';
  };
  // Árvore de projetos do menu lateral (desktop) e da folha "Projetos" (celular).
  function projNav(inSheet) {
    const v = S.route.view;
    const open = (id) => realTasks().filter((t) => t.project_id === id && t.status !== 'done').length;
    const cnt = (p) => (isGroup(p) ? kidsOf(p).reduce((n, k) => n + open(k.id), 0) : open(p.id)) || '';
    const drag = !inSheet && dragAttr();
    const act = inSheet ? ' data-action="close-overlay"' : '';
    const mv = (p, sibs, i) => `<span class="nav-move"><button type="button" class="icon-btn sm" data-action="proj-move" data-id="${p.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${esc(p.name)}">${icon('up', 15)}</button><button type="button" class="icon-btn sm" data-action="proj-move" data-id="${p.id}" data-dir="1" ${i === sibs.length - 1 ? 'disabled' : ''} aria-label="Descer ${esc(p.name)}">${icon('down', 15)}</button></span>`;
    const row = (p, sibs, i, child) => {
      const grp = isGroup(p);
      const folded = grp && !reorderMode && foldSet.has(p.id) && !(v === 'project' && kidsOf(p).some((k) => k.id === S.route.id));
      return `<div class="nav-row ${child ? 'child' : ''}" data-pid="${p.id}" ${drag ? `draggable="true" data-pdrag="${p.id}"` : ''}>
        ${reorderMode ? `<span class="nav-grip" aria-hidden="true">${icon('grip', 16)}</span>` : ''}<a class="nav-item ${v === 'project' && S.route.id === p.id ? 'active' : ''}" href="#/p/${p.id}" title="${esc(p.name)}"${act}>${pmark(p)}<span class="grow">${esc(p.name)}</span>${reorderMode ? '' : `<span class="count">${cnt(p)}</span>`}</a>
        ${reorderMode ? mv(p, sibs, i) : grp ? `<button type="button" class="icon-btn sm nav-fold ${folded ? '' : 'open'}" data-action="proj-fold" data-id="${p.id}" aria-expanded="${!folded}" aria-label="${folded ? 'Expandir' : 'Recolher'} ${esc(p.name)}">${icon('chev', 15)}</button>` : ''}
      </div>${grp && !folded ? kidsOf(p).map((k, j, arr) => row(k, arr, j, true)).join('') : ''}`;
    };
    const top = topLive();
    return top.length ? top.map((p, i) => row(p, top, i, false)).join('') : `<div class="nav-empty">${S.projects.length ? 'Nenhum projeto ativo.' : 'Nenhum projeto ainda.'}</div>`;
  }
  const projSection = () => `<div class="nav-title"><span>Projetos</span><span class="nt-acts">${topLive().length > 1 ? `<button type="button" class="icon-btn sm ${reorderMode ? 'on' : ''}" data-action="reorder-toggle" aria-pressed="${reorderMode}" aria-label="${reorderMode ? 'Concluir ordem dos projetos' : 'Ordenar projetos'}" title="${reorderMode ? 'Concluir ordem' : 'Ordenar projetos'}">${icon(reorderMode ? 'check' : 'updown', 16)}</button>` : ''}<button class="icon-btn sm" data-action="new-project" aria-label="Novo projeto">${icon('plus', 16)}</button></span></div>
        ${projNav(false)}`;
  // Atualiza só o que depende da ordem, sem refazer a tela (evita piscar e perder a rolagem do menu)
  function refreshProjectViews() {
    const sec = document.getElementById('proj-sec');
    if (sec) sec.innerHTML = projSection();
    const hp = document.querySelector('.proj-grid.home-proj');
    if (hp) hp.innerHTML = topLive().map(projCard).join('');
    const rp = S.route.view === 'project' ? getProject(S.route.id) : null;
    const gg = rp && isGroup(rp) ? document.querySelector('.view .proj-grid') : null;
    if (gg) gg.innerHTML = kidsOf(rp).map(projCard).join('');
  }
  function announce(msg) {
    let r = document.getElementById('sr-live');
    if (!r) { r = document.createElement('div'); r.id = 'sr-live'; r.className = 'sr-only'; r.setAttribute('role', 'status'); r.setAttribute('aria-live', 'polite'); document.body.appendChild(r); }
    r.textContent = '';
    setTimeout(() => { r.textContent = msg; }, 30);
  }
  function sidebar() {
    const openCount = (id) => realTasks().filter((t) => t.project_id === id && t.status !== 'done').length;
    const dark = document.documentElement.dataset.theme === 'dark';
    const cloud = Store.mode === 'cloud';
    const v = S.route.view;
    return `<aside class="sidebar ${S.sidebarOpen ? 'open' : ''}">
      <div class="brand-row"><a class="brand" href="#/"><img class="logo-img" src="brand/symbol.png" alt="" width="36" height="35">${esc(APP_NAME)}</a>
        <button class="icon-btn" data-action="theme" aria-label="${dark ? 'Tema claro' : 'Tema escuro'}">${icon(dark ? 'sun' : 'moon', 17)}</button></div>
      <nav>
        <button type="button" class="nav-item" data-action="search"><span class="nav-ico">${icon('search')}</span><span class="grow">Buscar</span><kbd class="kbd">${IS_MAC ? '⌘K' : 'Ctrl K'}</kbd></button>
        <a class="nav-item ${v === 'home' ? 'active' : ''}" href="#/"><span class="nav-ico">${icon('home')}</span><span class="grow">Visão geral</span></a>
        <a class="nav-item ${v === 'pomodoro' ? 'active' : ''}" href="#/pomodoro"><span class="nav-ico">${icon('timer')}</span><span class="grow">Pomodoro</span>${PM.running ? '<span class="count" aria-label="em andamento">●</span>' : ''}</a>
        <a class="nav-item ${v === 'finance' ? 'active' : ''}" href="#/financas"><span class="nav-ico">${icon('wallet')}</span><span class="grow">Finanças</span></a>
        <a class="nav-item ${v === 'refs' ? 'active' : ''}" href="#/referencias"><span class="nav-ico">${icon('link')}</span><span class="grow">Referências</span></a>
        <a class="nav-item ${v === 'review' ? 'active' : ''}" href="#/revisao"><span class="nav-ico">${icon('listcheck')}</span><span class="grow">Revisão semanal</span></a>
        <div class="proj-sec" id="proj-sec">${projSection()}</div>
        ${archivedNav()}
      </nav>
      <div class="side-foot">
        <button class="nav-item" data-action="appearance">${icon('palette')}<span>Aparência</span></button>
        <button class="nav-item" data-action="export">${icon('download')}<span>Exportar backup</span></button>
        <button class="nav-item" data-action="import">${icon('download')}<span>Importar backup</span></button>
        ${cloud ? `<button class="nav-item" data-action="signout">${icon('logout')}<span>Sair</span></button>` : ''}
        ${!cloud ? '<div class="side-note">Modo local: seus dados ficam só neste navegador. Conecte o Supabase para sincronizar.</div>' : ''}
      </div>
    </aside>
    <div class="side-backdrop ${S.sidebarOpen ? 'open' : ''}" data-action="close-sidebar"></div>`;
  }

  const doneToday = () => {
    const k = ymd(new Date());
    return realTasks().filter((t) => t.status === 'done' && t.completed_at && ymd(new Date(t.completed_at)) === k).length;
  };
  function todayBlock(all, doing) {
    const today = ymd(new Date());
    const rest = all.filter((t) => t.status !== 'done' && t.status !== 'doing' && t.due_date && t.due_date <= today);
    const late = rest.filter((t) => t.due_date < today).sort((a, b) => a.due_date.localeCompare(b.due_date) || b.priority - a.priority);
    const due = rest.filter((t) => t.due_date === today).sort((a, b) => b.priority - a.priority);
    const grp = (title, items) => (items.length ? `<div class="group"><div class="group-head">${title} <span class="n">${items.length}</span></div><div class="list">${items.map((t) => taskRow(t, 'proj')).join('')}</div></div>` : '');
    const empty = !doing.length && !late.length && !due.length;
    return `<section class="today" aria-label="Hoje">
      <h2 class="section-title">Hoje<span class="today-count" title="Tarefas concluídas hoje">${icon('check', 13)}${doneToday()} hoje</span></h2>
      ${doing.length ? `<div class="group-head">Em andamento <span class="n">${doing.length}</span></div><div class="doing-grid">${doing.map(doingCard).join('')}</div>` : ''}
      ${grp('Atrasadas', late)}${grp('Vencem hoje', due)}
      ${empty ? '<div class="empty sm"><p>Nada atrasado, vencendo hoje ou em andamento.</p></div>' : ''}
    </section>`;
  }
  // Visão geral: só contas a pagar que vencem de hoje até 7 dias (sem atrasadas e sem valores a receber)
  function finGlance() {
    const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), cur = monthKey(now), rows = [];
    const dateOf = (mo, day) => new Date(+mo.slice(0, 4), +mo.slice(5, 7) - 1, day);
    // Meses anteriores só entram se tiverem pagamento agendado.
    [-6, -5, -4, -3, -2, -1, 0, 1].map((n) => addMonths(cur, n)).forEach((mo) => finEntries(mo).forEach((e) => {
      const sch = finSched(e.pay);
      if (mo < cur && !sch) return;
      const d = sch ? parseYMD(sch) : dateOf(mo, e.day), diff = Math.round((d - t0) / 864e5);
      if (e.it.kind === 'receivable' || e.paid || diff < 0 || diff > 7 || !(e.amount > REC_TOL || e.unset)) return;
      rows.push({ e, d, label: diff === 0 ? 'Hoje' : diff === 1 ? 'Amanhã' : `Em ${diff} dias` });
    }));
    if (!rows.length) return '';
    rows.sort((a, b) => a.d - b.d);
    const out = rows.reduce((n, r) => n + r.e.amount, 0), shown = rows.slice(0, 6);
    return `<section class="card fin-glance" aria-label="Finanças">
      <div class="section-title"><span>Finanças</span><span class="glance-actions">${finEye()}<a class="link-btn" href="#/financas">Ver tudo</a></span></div>
      <p class="glance-cap">Vencem nos próximos 7 dias</p><div class="glance-sum"><span>A pagar <b>${money(out)}</b></span></div>
      ${shown.map((r) => { const k = FIN[r.e.it.kind]; return `<a class="glance-row" href="#/financas${r.e.it.kind === 'card' ? `/item/${r.e.it.id}` : ''}"><span class="fin-ico" style="--c:${k.col}">${icon(k.ico, 16)}</span><span class="fin-txt"><b>${esc(r.e.it.name)}</b><small>${r.label} · dia ${r.d.getDate()}</small></span><span class="fin-amt">${r.e.unset ? '<em>Informar valor</em>' : money(r.e.amount)}</span></a>`; }).join('')}
      ${rows.length > shown.length ? `<a class="glance-more" href="#/financas">Mais ${rows.length - shown.length}</a>` : ''}
    </section>`;
  }
  // Visão geral em grade de 12 colunas, editada na própria tela. Tudo salvo neste aparelho.
  // [chave, nome, colunas padrão]
  const HOME_BLOCKS = [['today', 'Hoje', 12], ['projects', 'Projetos', 12], ['fin', 'Finanças', 12], ['stats', 'Números', 12], ['water', 'Água', 12], ['heat', 'Contribuições', 12], ['deadlines', 'Próximos prazos', 6], ['activity', 'Atividade recente', 6]];
  const SPAN_MIN = 3, SPAN_MAX = 12;
  const homeCfg = () => { try { const v = JSON.parse(localStorage.getItem('taskhub:homecfg') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const saveHomeCfg = (v) => { try { localStorage.setItem('taskhub:homecfg', JSON.stringify(v)); } catch (e) {} };
  const homeOrder = () => { const o = (homeCfg().order || []).filter((k) => HOME_BLOCKS.some((b) => b[0] === k)); return [...o, ...HOME_BLOCKS.map((b) => b[0]).filter((k) => !o.includes(k))]; };
  const homeSpan = (k) => {
    const c = homeCfg(), n = Number((c.span || {})[k]);
    if (n >= SPAN_MIN && n <= SPAN_MAX) return Math.round(n);
    const z = (c.size || {})[k]; // formato da v27
    if (z === 'half') return 6;
    if (z === 'full') return 12;
    return HOME_BLOCKS.find((b) => b[0] === k)[2];
  };
  const homeHeight = (k) => { const n = Number((homeCfg().height || {})[k]); return n > 0 ? Math.round(n) : 0; };
  const homeHidden = () => { try { const v = JSON.parse(localStorage.getItem('taskhub:home') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const saveHomeHidden = (v) => { try { localStorage.setItem('taskhub:home', JSON.stringify(v)); } catch (e) {} };
  function homeView() {
    if (!S.projects.length) {
      return `<div class="empty">
        <div class="big">${icon('folder', 30)}</div>
        <h2>Crie seu primeiro projeto</h2>
        <p>Cada projeto funciona como um repositório: tem suas tarefas, um quadro e um histórico do que foi feito.</p>
        <div class="acts">
          <button class="btn primary" data-action="new-project">${icon('plus', 16)}Novo projeto</button>
          <button class="btn" data-action="seed">Criar projeto de exemplo</button>
        </div>
      </div>`;
    }
    const all = realTasks();
    const live = liveProjects();
    const open = activeTasks().filter((t) => t.status !== 'done');
    const doing = open.filter((t) => t.status === 'doing').sort((a, b) => (b.timer_started_at ? 1 : 0) - (a.timer_started_at ? 1 : 0) || a.position - b.position);
    const weekStart = startOfDay(new Date());
    weekStart.setDate(weekStart.getDate() - 6);
    const doneWeek = all.filter((t) => t.status === 'done' && t.completed_at && new Date(t.completed_at) >= weekStart);
    const hm = heatmap();
    const off = homeHidden();
    const st = streak();
    const h = new Date().getHours();
    const greet = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const date = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    const deadlines = open.filter((t) => t.due_date).sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 6);
    const blocks = {
      today: () => todayBlock(open, doing),
      projects: () => {
        const top = topLive();
        return `<section><h2 class="section-title">Projetos</h2>${top.length ? `<div class="proj-grid home-proj">${top.map(projCard).join('')}</div>`
          : `<div class="card empty sm home-proj"><p>Nenhum projeto ativo. Crie um novo ou restaure um arquivado.</p><div class="acts"><button type="button" class="btn primary" data-action="new-project">${icon('plus', 16)}Novo projeto</button><button type="button" class="btn" data-action="archived">${icon('archive', 16)}Ver arquivados</button></div></div>`}</section>`;
      },
      fin: () => finGlance(),
      stats: () => `<div class="stats">
        <div class="stat hero"><b>${open.length}</b><span>${open.length === 1 ? 'tarefa aberta' : 'tarefas abertas'}</span></div>
        <div class="stat"><b>${doing.length}</b><span>em andamento</span></div>
        <div class="stat"><b>${doneWeek.length}</b><span>concluídas em 7 dias</span></div>
        <div class="stat"><b>${st}</b><span>${st === 1 ? 'dia seguido' : 'dias seguidos'}</span>${st === 0 ? '<small class="stat-hint">Conclua uma tarefa hoje para começar</small>' : ''}</div>
      </div>`,
      water: () => waterCard(),
      heat: () => `<section class="card"><h2>Contribuições <small class="heat-sub">${heatSub(hm.total, hm.weeks)}</small></h2><div class="heat-wrap" data-weeks="${hm.weeks}">${hm.inner}</div>${hm.legend}${heatDayList()}</section>`,
      deadlines: () => `<section class="card"><h2>Próximos prazos</h2>
          ${deadlines.length
            ? `<div class="dl">${deadlines.map((t) => { const d = dueInfo(t); const p = getProject(t.project_id); return `<div class="dl-item" data-action="open-task" data-id="${t.id}">${prioTag(t.priority)}<span class="t-title"><button type="button" class="t-link" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button></span><span class="due ${d.overdue ? 'overdue' : ''}">${icon('calendar', 13)}${d.label}</span>${p ? `<span title="${esc(p.name)}">${pmark(p)}</span>` : ''}</div>`; }).join('')}</div>`
            : '<div class="empty sm"><p>Defina uma data em uma tarefa e ela aparece aqui.</p></div>'}
        </section>`,
      activity: () => `<section class="card"><h2>Atividade recente</h2>${timeline(S.activity.filter((a) => !isArchived(getProject(a.project_id))).slice(0, 60), { showProject: true, max: 8 })}</section>`
    };
    const edit = !!S.homeEdit, names = Object.fromEntries(HOME_BLOCKS.map((x) => [x[0], x[1]])), order = homeOrder();
    const cell = (k, i) => {
      const hidden = off.includes(k), body = hidden ? '' : blocks[k](), sp = homeSpan(k);
      const st = `style="--span:${sp};--h:${homeHeight(k)}px" data-span="${sp}"`;
      if (!edit) return body ? `<div class="hb" data-k="${k}" ${st}>${body}</div>` : '';
      const nm = names[k], ghost = hidden ? 'Escondido. Use o olho para mostrar.' : !body ? 'Sem conteúdo agora. Ele aparece aqui quando houver.' : '';
      return `<div class="hb editing ${hidden ? 'off' : ''}" data-k="${k}" ${st}>
        <div class="hb-bar">
          <button type="button" class="hb-grip" data-hb-grip aria-label="${nm}: mover e redimensionar" aria-describedby="hb-help" title="Arraste para mover">${icon('grip', 18)}</button>
          <span class="hb-name">${nm}</span><span class="hb-dim" aria-hidden="true"></span>
          <button type="button" class="icon-btn" data-action="home-nudge" data-value="${k}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${nm}" title="Subir">${icon('up', 18)}</button>
          <button type="button" class="icon-btn" data-action="home-nudge" data-value="${k}" data-dir="1" ${i === order.length - 1 ? 'disabled' : ''} aria-label="Descer ${nm}" title="Descer">${icon('down', 18)}</button>
          <button type="button" class="icon-btn" data-action="home-hide" data-value="${k}" aria-pressed="${hidden}" aria-label="${hidden ? 'Mostrar' : 'Esconder'} ${nm}" title="${hidden ? 'Mostrar' : 'Esconder'}">${icon(hidden ? 'eyeOff' : 'eye', 18)}</button>
        </div>
        <div class="hb-body" ${ghost ? '' : 'inert'}>${ghost ? `<p class="hb-ghost">${ghost}</p>` : body}</div>
        <span class="hb-rz hb-rz-x" data-hb-rz="x" aria-hidden="true"></span><span class="hb-rz hb-rz-y" data-hb-rz="y" aria-hidden="true"></span>
      </div>`;
    };
    return `
      <div class="page-head"><div><h1>${greet}</h1><p class="sub">${date}</p></div>
        <div class="ph-acts"><button type="button" class="btn ${edit ? 'primary' : ''}" data-action="home-edit" aria-pressed="${edit}" aria-label="${edit ? 'Concluir edição da visão geral' : 'Editar visão geral'}">${icon(edit ? 'check' : 'sliders', 16)}<span class="btn-lbl">${edit ? 'Concluir' : 'Editar'}</span></button>
          <button class="btn primary" data-action="focus-quick">${icon('plus', 16)}Nova tarefa</button></div></div>
      ${edit ? '' : backupReminder()}
      <div class="home-blocks ${edit ? 'is-editing' : ''}" id="home-blocks">${edit ? `<div class="home-edit-bar" role="region" aria-label="Edição da visão geral"><p id="hb-help"><span class="hb-help-long">Arraste pela alça para mover e puxe a borda direita ou de baixo para mudar o tamanho. Pelo teclado, na alça: setas movem e Shift com setas redimensiona.</span><span class="hb-help-short">Arraste pela alça ou use as setas e o olho.</span></p><div class="r"><button type="button" class="btn ghost" data-action="home-reset">Restaurar padrão</button><button type="button" class="btn primary" data-action="home-edit">Concluir</button></div></div>` : ''}${order.map(cell).join('')}</div>`;
  }
  function projCard(p) {
    const grp = isGroup(p), kids = grp ? kidsOf(p) : [];
    const ts = realTasks().filter((t) => (grp ? kids.some((k) => k.id === t.project_id) : t.project_id === p.id));
    const done = ts.filter((t) => t.status === 'done').length;
    const pct = ts.length ? Math.round((done / ts.length) * 100) : 0;
    return `<a class="proj-card ${colorOf(p) ? 'has-color' : ''} ${grp ? 'is-group' : ''}" ${colorOf(p) ? `style="--c:${colorOf(p)}"` : ''} href="#/p/${p.id}">
      <div class="top">${pmark(p, 'lg')}<div style="min-width:0"><h3>${esc(p.name)}</h3>${p.description ? `<p>${esc(p.description)}</p>` : ''}</div>${grp ? `<span class="grp-tag">${icon('folder', 12)}Grupo</span>` : ''}</div>
      ${grp && kids.length ? `<div class="kid-chips">${kids.slice(0, 4).map((k) => `<span>${pmark(k)}${esc(k.name)}</span>`).join('')}${kids.length > 4 ? `<span>+${kids.length - 4}</span>` : ''}</div>` : ''}
      <div class="progress-row" style="margin:0"><div class="progress"><i style="width:${pct}%"></i></div><small>${pct}%</small></div>
      <small>${grp ? `${plural(kids.length, 'projeto', 'projetos')} · ` : ''}${plural(ts.length - done, 'aberta', 'abertas')} · ${plural(done, 'concluída', 'concluídas')}</small>
    </a>`;
  }

  const matchQ = (t, q) => !q || t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q) || t.labels.some((l) => l.toLowerCase().includes(q));
  function matchDue(t, v) {
    if (v === 'all') return true;
    const d = dueInfo(t);
    if (v === 'none') return !d;
    if (!d) return false;
    return v === 'late' ? d.overdue : v === 'today' ? d.diff === 0 : d.diff >= 0 && d.diff <= 7;
  }
  function filteredTasks(p) {
    const q = S.filters.q.trim().toLowerCase();
    return realTasks().filter((t) => t.project_id === p.id && (S.filters.priority === 'all' || String(t.priority) === String(S.filters.priority))
      && (S.filters.label === 'all' || t.labels.includes(S.filters.label))
      && (S.filters.ms === 'all' || t.milestone_id === S.filters.ms || !S.milestones.some((m) => m.id === S.filters.ms))
      && matchDue(t, S.filters.due) && matchQ(t, q));
  }
  const filtersActive = () => !!(S.filters.q.trim() || ['priority', 'label', 'ms', 'due'].some((k) => S.filters[k] !== 'all') || S.sort !== 'priority');
  function updFilterDot() {
    const b = document.querySelector('.filter-btn');
    if (!b) return;
    const d = b.querySelector('.fdot');
    if (filtersActive() && !d) b.insertAdjacentHTML('beforeend', '<i class="fdot" aria-label="filtros ativos"></i>');
    else if (!filtersActive() && d) d.remove();
  }
  function listArea(p) {
    const ts = filteredTasks(p);
    const tpls = templates().filter((t) => t.project_id === p.id && matchQ(t, S.filters.q.trim().toLowerCase()));
    const sorter = taskSorter();
    const groups = ['doing', 'waiting', 'approval', 'todo', 'done'].map((s) => [s, s === 'done'
      ? ts.filter((t) => t.status === 'done').sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''))
      : ts.filter((t) => t.status === s).sort(sorter)]);
    const hasAny = S.tasks.some((t) => t.project_id === p.id);
    if (!hasAny) return `<div class="empty sm"><p>Este projeto ainda não tem tarefas. <span class="only-wide">Escreva a primeira no campo acima e pressione Enter.</span><span class="only-narrow">Toque no botão + para criar a primeira.</span></p></div>`;
    let html = groups.map(([status, items]) => {
      if (!items.length) return '';
      if (status === 'done') {
        return `<div class="group"><button class="group-head" data-action="toggle-done"><span class="chev ${S.showDone ? 'open' : ''}">${icon('chev', 15)}</span>Concluídas <span class="n">${items.length}</span></button>
          ${S.showDone ? `<div class="list" data-col="done">${items.map(taskRow).join('')}</div>` : ''}</div>`;
      }
      return `<div class="group"><div class="group-head">${STATUS[status]} <span class="n">${items.length}</span></div><div class="list" data-col="${status}">${items.map((t) => taskRow(t, 'grouped')).join('')}</div></div>`;
    }).join('');
    if (tpls.length) html += `<div class="group"><div class="group-head">${icon('repeat', 14)} Recorrentes <span class="n">${tpls.length}</span></div><div class="list">${tpls.map(tplRow).join('')}</div></div>`;
    return html || `<div class="empty sm"><p>Nenhuma tarefa encontrada com esses filtros.</p></div>`;
  }
  function boardArea(p) {
    const ts = filteredTasks(p);
    const cur = STATUS[S.boardTab] ? S.boardTab : 'todo';
    const tabs = `<div class="board-tabs" role="tablist" aria-label="Status">${Object.keys(STATUS).map((s) => `<button type="button" role="tab" aria-selected="${cur === s}" class="${cur === s ? 'on' : ''}" data-action="board-tab" data-value="${s}">${STATUS[s]}<span>${ts.filter((t) => t.status === s).length}</span></button>`).join('')}</div>`;
    return `${tabs}<div class="board">${Object.keys(STATUS).map((s) => {
      let items = ts.filter((t) => t.status === s).sort((a, b) => a.position - b.position);
      const total = items.length;
      if (s === 'done') {
        items.sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''));
        if (!S.boardDoneAll) items = items.slice(0, 10);
      }
      return `<div class="col ${cur === s ? 'on' : ''}" data-col="${s}"><div class="col-head">${STATUS[s]}<span>${total}</span></div>
        ${items.length ? items.map(taskCard).join('') : `<div class="col-empty">${dragAttr() && !(window.matchMedia && matchMedia('(max-width: 1180px)').matches) ? 'Arraste tarefas para cá' : 'Nenhuma tarefa'}</div>`}${s === 'done' && total > 10 ? `<button type="button" class="link-btn col-more" data-action="board-done-more" aria-expanded="${!!S.boardDoneAll}">${S.boardDoneAll ? 'Ver menos' : `Ver mais ${total - 10}`}</button>` : ''}</div>`;
    }).join('')}</div>`;
  }
  const activityArea = (p) => `<section class="card">${timeline(S.activity.filter((a) => a.project_id === p.id))}</section>`;
  const tasksArea = (p) => (S.route.tab === 'board' ? boardArea(p) : S.route.tab === 'activity' ? activityArea(p) : listArea(p));

  function groupView(g) {
    const kids = kidsOf(g);
    const ts = realTasks().filter((t) => kids.some((k) => k.id === t.project_id));
    const done = ts.filter((t) => t.status === 'done').length;
    const doing = ts.filter((t) => t.status === 'doing').length;
    const pct = ts.length ? Math.round((done / ts.length) * 100) : 0;
    return `
      <div class="page-head proj-head">
        <div class="ph-main"><div style="min-width:0"><h1>${esc(g.name)}</h1>${g.description ? `<p class="sub">${esc(g.description)}</p>` : ''}</div></div>
        <button class="btn ghost only-wide" data-action="edit-project" data-id="${g.id}">${icon('edit', 16)}Editar</button>
        <div class="ph-acts only-narrow"><button type="button" class="icon-btn" data-action="edit-project" data-id="${g.id}" aria-label="Editar grupo">${icon('edit', 18)}</button></div>
      </div>
      <div class="progress-row"><div class="progress"><i style="width:${pct}%"></i></div><span>${done} de ${ts.length} concluídas</span></div>
      <div class="stats grp-stats">
        <div class="stat hero"><b>${ts.length - done}</b><span>${ts.length - done === 1 ? 'tarefa aberta' : 'tarefas abertas'}</span></div>
        <div class="stat"><b>${doing}</b><span>em andamento</span></div>
        <div class="stat"><b>${kids.length}</b><span>${kids.length === 1 ? 'projeto' : 'projetos'}</span></div>
      </div>
      <h2 class="section-title"><span>Projetos do grupo</span><button type="button" class="btn" data-action="new-project" data-parent="${g.id}">${icon('plus', 16)}Novo projeto</button></h2>
      ${kids.length ? `<div class="proj-grid">${kids.map(projCard).join('')}</div>` : '<div class="card empty sm"><p>Este grupo ainda não tem projetos. Crie o primeiro para começar.</p></div>'}`;
  }
  function labelFilter(ts) {
    const labels = [...new Set(ts.flatMap((t) => t.labels))].sort((a, b) => a.localeCompare(b));
    if (!labels.length) return '';
    return `<select class="select" data-filter="label" aria-label="Etiqueta"><option value="all">Todas as etiquetas</option>${labels.map((l) => `<option value="${esc(l)}" ${S.filters.label === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  }
  function projectView(p) {
    const ts = realTasks().filter((t) => t.project_id === p.id);
    const done = ts.filter((t) => t.status === 'done').length;
    const pct = ts.length ? Math.round((done / ts.length) * 100) : 0;
    const tab = S.route.tab;
    const tabLink = (id, label, ic) => `<a href="#/p/${p.id}${id === 'list' ? '' : '/' + id}" class="${tab === id ? 'on' : ''}">${icon(ic, 15)}${label}</a>`;
    return `
      ${nested(p) ? `<a class="crumb" href="#/p/${parentOf(p).id}">${icon('chev', 13)}${pmark(parentOf(p))}${esc(parentOf(p).name)}</a>` : ''}
      <div class="page-head proj-head">
        <div class="ph-main"><div style="min-width:0"><h1>${esc(p.name)}</h1>${p.description ? `<p class="sub">${esc(p.description)}</p>` : ''}</div>${ts.length ? `<div class="proj-ring ${pct === 100 ? 'full' : ''}" style="--pc:${pcolor(p)}" role="img" aria-label="${pct}% concluído"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" class="pr-bg"/>${pct ? `<circle cx="22" cy="22" r="18" class="pr-fg" pathLength="100" stroke-dasharray="${pct} 100"/>` : ''}</svg><b>${pct}%</b></div>` : ''}</div>
        <button class="btn ghost only-wide" data-action="edit-project" data-id="${p.id}">${icon('edit', 16)}Editar</button>
        <div class="ph-acts only-narrow"><button type="button" class="icon-btn" data-action="edit-project" data-id="${p.id}" aria-label="Editar projeto">${icon('edit', 18)}</button><button type="button" class="icon-btn" data-action="project-menu" data-id="${p.id}" aria-label="Mais ações do projeto">${icon('more', 20)}</button></div>
      </div>
      <div class="progress-row"><div class="progress"><i style="width:${pct}%"></i></div><span>${done} de ${ts.length} concluídas</span></div>
      ${tab !== 'activity' ? milestonesBlock(p) : ''}
      <div class="toolbar">
        <div class="segmented">${tabLink('list', 'Lista', 'list')}${tabLink('board', 'Quadro', 'board')}${tabLink('activity', 'Atividade', 'activity')}</div>
        ${tab !== 'activity' ? `<button type="button" class="btn filter-btn" data-action="toggle-filters" aria-expanded="${S.filtersOpen}">${icon('sliders', 15)}Filtrar${filtersActive() ? '<i class="fdot" aria-label="filtros ativos"></i>' : ''}</button><div class="tools ${S.filtersOpen ? 'open' : ''}">
          <label class="search">${icon('search', 15)}<input id="search" data-filter="q" placeholder="Buscar tarefa" value="${esc(S.filters.q)}" aria-label="Buscar tarefas"></label>
          ${tab === 'list' ? `<select class="select" data-filter="sort" aria-label="Ordenar por">${Object.keys(SORTS).map((k) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>Ordenar: ${SORTS[k].toLowerCase()}</option>`).join('')}</select>` : ''}
          <select class="select" data-filter="priority" aria-label="Prioridade">
            <option value="all">Todas as prioridades</option>
            ${['5', '4', '3', '2', '1'].map((k) => `<option value="${k}" ${String(S.filters.priority) === k ? 'selected' : ''}>Prioridade: ${PRIO[k]}</option>`).join('')}
          </select>
          <select class="select" data-filter="due" aria-label="Prazo">${[['all', 'Qualquer prazo'], ['late', 'Atrasadas'], ['today', 'Vencem hoje'], ['week', 'Próximos 7 dias'], ['none', 'Sem prazo']].map(([k, l]) => `<option value="${k}" ${S.filters.due === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          ${labelFilter(ts)}</div>` : ''}
      </div>
      ${tab !== 'activity' ? `<form class="quick" data-form="quick-add" autocomplete="off">
        <span class="plus">${icon('plus', 18)}</span>
        <input id="quick" placeholder="Adicionar tarefa (ex.: Carrossel amanhã !4 #social)" aria-label="Adicionar tarefa">
        <button type="button" class="btn ghost" data-action="new-recurring" data-id="${p.id}">${icon('repeat', 15)}Recorrente</button>
        <kbd>N</kbd></form>` : ''}
      <div id="tasks-area">${tasksArea(p)}</div>`;
  }

  function errorView() {
    return `<div class="auth"><div class="auth-card" role="alert">
      <div class="logo">${icon('reset', 26)}</div>
      <h1>Seus dados não carregaram</h1>
      <p class="sub">${Store.mode === 'cloud' ? 'Confira a conexão e tente de novo.' : 'Tente de novo em instantes.'} Nada foi apagado.</p>
      <button type="button" class="btn primary block" data-action="retry-load" ${retrying ? 'disabled' : ''}>${retrying ? 'Carregando…' : 'Tentar de novo'}</button>
      ${Store.mode === 'cloud' ? '<button type="button" class="btn ghost block" data-action="signout">Sair</button>' : ''}
    </div></div>`;
  }

  function authView() {
    const mode = S.authMode; // signin, signup, reset (pedir link) ou newpass (voltou pelo link do e-mail)
    const sub = {
      signin: 'Entre para ver suas tarefas em qualquer dispositivo.',
      signup: 'Crie sua conta para sincronizar suas tarefas.',
      reset: 'Digite seu e-mail. Enviamos um link para criar uma nova senha.',
      newpass: 'Crie uma nova senha para sua conta.'
    }[mode];
    const btn = { signin: 'Entrar', signup: 'Criar conta', reset: 'Enviar link', newpass: 'Salvar nova senha' }[mode];
    const pass = (id, label, auto) => `<div class="field"><label for="${id}">${label}</label><div class="pass-wrap">
      <input class="input" id="${id}" type="password" name="password" minlength="6" autocomplete="${auto}" required>
      <button type="button" class="icon-btn sm pass-eye" data-action="pass-eye" aria-label="Mostrar senha" aria-pressed="false">${icon('eye', 18)}</button></div>
      ${auto === 'new-password' ? '<small class="hint">Mínimo de 6 caracteres.</small>' : ''}</div>`;
    return `<div class="auth"><div class="auth-card">
      <div class="logo">${icon('check', 26)}</div>
      <h1>${esc(APP_NAME)}</h1>
      <p class="sub">${sub}</p>
      <form data-form="auth" novalidate>
        ${mode !== 'newpass' ? '<div class="field"><label for="au-email">E-mail</label><input class="input" id="au-email" type="email" name="email" autocomplete="email" inputmode="email" required></div>' : ''}
        ${mode === 'signin' ? pass('au-pass', 'Senha', 'current-password') : mode === 'reset' ? '' : pass('au-pass', mode === 'newpass' ? 'Nova senha' : 'Senha', 'new-password')}
        ${mode === 'signin' ? '<div class="auth-forgot"><button type="button" class="link-btn" data-action="auth-mode" data-value="reset">Esqueci a senha</button></div>' : ''}
        ${S.authMsg ? `<div class="${S.authMsg.ok ? 'auth-ok' : 'auth-err'}" role="${S.authMsg.ok ? 'status' : 'alert'}">${esc(S.authMsg.text)}</div>` : ''}
        <button class="btn primary block" type="submit">${btn}</button>
      </form>
      ${mode === 'newpass' ? '' : `<div class="auth-switch">${mode === 'signup' ? 'Já tem conta?' : mode === 'reset' ? 'Lembrou a senha?' : 'Primeira vez aqui?'} <button data-action="auth-mode" data-value="${mode === 'signin' ? 'signup' : 'signin'}">${mode === 'signin' ? 'Criar conta' : 'Entrar'}</button></div>`}
    </div></div>`;
  }

  /* ---------- skeleton, abas e menus em folha ---------- */
  const skeleton = () => `<div class="shell"><aside class="sidebar sk-side" aria-hidden="true"><div class="sk sk-line" style="width:140px"></div><div class="sk sk-line"></div><div class="sk sk-line"></div><div class="sk sk-line"></div><div class="sk sk-line"></div></aside>
    <main class="main"><div class="view" role="status" aria-busy="true" aria-label="Carregando">
      <div class="sk sk-title"></div>
      <div class="stats">${'<div class="sk sk-stat"></div>'.repeat(4)}</div>
      <div class="proj-grid">${'<div class="sk sk-card"></div>'.repeat(3)}</div>
      <div class="sk-sec">${'<div class="sk sk-row"></div>'.repeat(4)}</div>
    </div></main></div>`;

  function tabbar() {
    const v = S.route.view;
    const cur = (on) => (on ? ' on" aria-current="page' : '');
    return `<nav class="tabbar" aria-label="Navegação principal">
      <a class="tab${cur(v === 'home')}" href="#/">${icon('home', 22)}<span>Início</span></a>
      <button class="tab${cur(v === 'project')}" data-action="tab-sheet" data-value="projects">${icon('folder', 22)}<span>Projetos</span></button>
      <a class="tab${cur(v === 'finance')}" href="#/financas">${icon('wallet', 22)}<span>Finanças</span></a>
      <button class="tab${cur(v === 'review' || v === 'pomodoro' || v === 'refs')}" data-action="tab-sheet" data-value="more">${icon('more', 22)}<span>Mais</span></button>
    </nav>`;
  }
  function sheet(kind) {
    const cloud = Store.mode === 'cloud';
    const openCount = (id) => realTasks().filter((t) => t.project_id === id && t.status !== 'done').length || '';
    const body = kind === 'projects'
      ? `${topLive().length > 1 ? `<button type="button" class="nav-item" data-action="reorder-toggle" aria-pressed="${reorderMode}"><span class="nav-ico">${icon(reorderMode ? 'check' : 'updown')}</span><span class="grow">${reorderMode ? 'Concluir ordem' : 'Ordenar projetos'}</span></button>` : ''}
        ${projNav(true)}
        <button type="button" class="nav-item" data-action="new-project">${icon('plus')}<span class="grow">Novo projeto</span></button>
        ${archivedNav()}`
      : `<a class="nav-item" href="#/referencias" data-action="close-overlay">${icon('link')}<span class="grow">Referências</span></a>
        <a class="nav-item" href="#/pomodoro" data-action="close-overlay">${icon('timer')}<span class="grow">Pomodoro</span></a>
        <a class="nav-item" href="#/revisao" data-action="close-overlay">${icon('listcheck')}<span class="grow">Revisão semanal</span></a>
        <button type="button" class="nav-item" data-action="appearance">${icon('palette')}<span class="grow">Aparência</span></button>
        <button type="button" class="nav-item" data-action="export">${icon('download')}<span class="grow">Exportar backup</span></button>
        <button type="button" class="nav-item" data-action="import">${icon('download')}<span class="grow">Importar backup</span></button>
        ${cloud ? `<button type="button" class="nav-item" data-action="signout">${icon('logout')}<span class="grow">Sair</span></button>` : ''}`;
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay sheet-bg" data-action="close-overlay-bg"><div class="sheet" role="dialog" aria-label="${kind === 'projects' ? 'Projetos' : 'Mais'}">${body}</div></div>`;
  }
  // Redesenha a folha "Projetos" sem repetir a animação de entrada e mantendo a rolagem.
  function refreshSheet() {
    const old = overlay.querySelector('.sheet'), top = old ? old.scrollTop : 0;
    sheet('projects');
    const sh = overlay.querySelector('.sheet'), bg = overlay.querySelector('.sheet-bg');
    if (bg) bg.classList.add('still');
    if (sh) { sh.classList.add('still'); sh.scrollTop = top; }
  }
  function taskSheet(id) {
    const t = getTask(id);
    if (!t) return;
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay sheet-bg" data-action="close-overlay-bg"><div class="sheet" role="dialog" aria-label="Opções da tarefa" data-task="${t.id}">
      <div class="sheet-title">${esc(t.title)}</div>
      <label class="nav-item"><span class="nav-ico">${icon('calendar')}</span><span class="grow">Prazo</span><input class="input" type="date" id="sheet-due" value="${esc(t.due_date || '')}" aria-label="Prazo"></label>
      <div class="sheet-sub">Mudar status para…</div>
      ${Object.keys(STATUS).filter((k) => k !== t.status).map((k) => `<button type="button" class="nav-item" data-action="move-to" data-id="${t.id}" data-value="${k}"><span class="grow">${STATUS[k]}</span></button>`).join('')}
      ${canMove(t) ? `<button type="button" class="nav-item" data-action="move-project-sheet" data-id="${t.id}">${icon('folder')}<span class="grow">Mover para outro projeto</span>${icon('chev', 15)}</button>` : ''}
      <button type="button" class="nav-item danger" data-action="sheet-delete" data-id="${t.id}">${icon('trash')}<span class="grow">Excluir</span></button>
    </div></div>`;
  }

  const projectChoices = (t) => liveProjects().filter((p) => p.id !== t.project_id)
    .map((p) => `<button type="button" class="nav-item" data-action="move-project" data-id="${t.id}" data-value="${p.id}">${pmark(p)}<span class="grow">${esc(pathName(p))}</span></button>`).join('');
  function moveSheet(id) {
    const t = getTask(id);
    if (!t) return;
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay sheet-bg" data-action="close-overlay-bg"><div class="sheet" role="dialog" aria-label="Mover para outro projeto">
      <div class="sheet-title">Mover para outro projeto</div>
      <div class="sheet-sub">A tarefa recebe um número novo e sai do marco.</div>
      ${projectChoices(t)}
    </div></div>`;
  }
  function projectSheet(id) {
    const p = getProject(id);
    if (!p) return;
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay sheet-bg" data-action="close-overlay-bg"><div class="sheet" role="dialog" aria-label="Ações do projeto">
      <div class="sheet-title">${esc(p.name)}</div>
      <button type="button" class="nav-item" data-action="new-milestone" data-id="${p.id}">${icon('plus')}<span class="grow">Novo marco</span></button>
      <button type="button" class="nav-item" data-action="new-recurring" data-id="${p.id}">${icon('repeat')}<span class="grow">Nova tarefa recorrente</span></button>
    </div></div>`;
  }

  function updFab() { const f = document.querySelector('.fab'); if (f) f.classList.toggle('min', window.scrollY > 120); }
  window.addEventListener('scroll', () => requestAnimationFrame(updFab), { passive: true });
  const quickDue = (cur) => `<div class="qd" role="group" aria-label="Prazo rápido">${[['0', 'Hoje'], ['1', 'Amanhã'], ['7', 'Em 1 semana']].map(([n, l]) => `<button type="button" class="qd-btn ${cur === ymd(addDays(new Date(), Number(n))) ? 'on' : ''}" data-action="quick-due" data-value="${n}">${l}</button>`).join('')}</div>`;
  function fabBtn() {
    const v = S.route.view;
    const show = v === 'home' || (v === 'project' && S.route.tab !== 'activity');
    return show && liveProjects().length ? `<button type="button" class="fab ${v === 'project' ? 'round' : ''}" data-action="new-task-sheet" aria-label="Nova tarefa">${icon('plus', 20)}<span>Nova tarefa</span></button>` : '';
  }
  function newTaskSheet() {
    const live = liveProjects();
    if (!live.length) { projectDialog(null); return; }
    const rp = S.route.view === 'project' ? getProject(S.route.id) : null;
    const cur = rp && live.some((p) => p.id === rp.id) ? rp.id : rp && isGroup(rp) && kidsOf(rp)[0] ? kidsOf(rp)[0].id : live[0].id;
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay sheet-bg" data-action="close-overlay-bg"><div class="sheet" role="dialog" aria-label="Nova tarefa">
      <div class="sheet-title">Nova tarefa</div>
      <form data-form="sheet-add" autocomplete="off">
        <input class="input" id="sa-title" name="title" placeholder="O que precisa ser feito?" required maxlength="120" aria-label="Título">
        ${live.length > 1 ? `<select class="select" name="project" aria-label="Projeto">${live.map((p) => `<option value="${p.id}" ${p.id === cur ? 'selected' : ''}>${esc(pathName(p))}</option>`).join('')}</select>` : `<input type="hidden" name="project" value="${cur}">`}
        <div class="split">
          <label class="field-in"><span class="lbl">Prazo</span><input class="input" type="date" name="due" aria-label="Prazo"></label>
          <label class="field-in"><span class="lbl">Prioridade</span><select class="select" name="priority" aria-label="Prioridade">${[1, 2, 3, 4, 5].map((k) => `<option value="${k}" ${k === 3 ? 'selected' : ''}>${PRIO[k]}</option>`).join('')}</select></label>
        </div>
        ${quickDue('')}
        <small class="hint">Atalhos no fim do título: hoje, sexta, 12/12, !1 a !5, #etiqueta.</small>
        <button class="btn primary block" type="submit">Criar tarefa</button>
        <button type="button" class="btn ghost block" data-action="sheet-recurring">${icon('repeat', 15)}Tornar recorrente</button>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('sa-title'); if (i) i.focus(); }, 60);
  }

  /* ---------- render ---------- */
  function setDocTitle(base) {
    if (PM.running) document.title = `${fmtDur(pomoLeft())} · ${MODE_LABEL[PM.mode]}`;
    else document.title = base || document.title;
  }
  let baseTitle = APP_NAME;
  function render() {
    const active = document.activeElement;
    const keep = active && active.id && ['INPUT', 'TEXTAREA'].includes(active.tagName) ? { id: active.id, v: active.value, s: active.selectionStart, e: active.selectionEnd } : null;

    if (S.loading) { app.innerHTML = skeleton(); return; }
    if (Store.mode === 'cloud' && (!S.user || S.recovery)) { app.innerHTML = authView(); return; }
    if (S.loadError) { blurIn(app); app.innerHTML = errorView(); return; }
    let view = '', title = APP_NAME;
    if (S.route.view === 'project') {
      const p = getProject(S.route.id);
      if (p && !isArchived(p)) { view = isGroup(p) ? groupView(p) : projectView(p); title = p.name; } else {
        S.route = { view: 'home' };
        try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (e) {}
      }
    }
    if (S.route.view === 'pomodoro') { view = pomoFull ? pomoFullView() : pomodoroView(); title = 'Pomodoro'; }
    if (S.route.view === 'review') { view = reviewView(); title = 'Revisão semanal'; }
    if (S.route.view === 'finance') { const fi = S.route.item && finItem(S.route.item); view = fi ? finDetail(fi) : financeView(); title = fi ? fi.name : 'Finanças'; }
    if (S.route.view === 'refs') { const rc = refCurrent(); view = refsView(); title = rc ? refName(rc) : 'Referências'; }
    if (S.route.view === 'home') view = homeView();
    baseTitle = title === APP_NAME ? APP_NAME : `${title} · ${APP_NAME}`;
    setDocTitle(baseTitle);
    blurIn(app); app.innerHTML = `<div class="shell"><button type="button" class="skip-link" data-action="skip-main">Pular para o conteúdo</button>${sidebar()}<main class="main${S.route.view === 'refs' ? ' canvas' : ''}" id="main" tabindex="-1">
      <header class="topbar"><img class="logo-img" src="brand/symbol.png" alt="" width="26" height="25"><span class="tb-title">${esc(title)}</span><button type="button" class="icon-btn tb-search" data-action="search" aria-label="Buscar em tarefas e finanças">${icon('search', 19)}</button></header>
      <div class="view">${view}</div></main>${tabbar()}${fabBtn()}</div>`;

    updFab();
    fitHeat();
    markStart();
    navPill();
    countUp();
    if (S.route.view === 'refs') mbAfterRender();
    if (keep) {
      const el = document.getElementById(keep.id);
      if (el) { el.focus(); el.value = keep.v; try { el.setSelectionRange(keep.s, keep.e); } catch (e) {} }
    }
  }
  function renderTasksArea() {
    const p = getProject(S.route.id);
    const el = document.getElementById('tasks-area');
    if (p && el) { blurIn(el); el.innerHTML = tasksArea(p); }
  }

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
    const arch = isArchived(p);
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
        <button type="button" class="btn" data-action="done-yesterday">Ontem</button></div></div>` : ''}
      ${!tpl && ms.length ? `<div class="field"><label for="d-ms">Marco</label><select class="select" id="d-ms"><option value="">Nenhum</option>${ms.map((m) => `<option value="${m.id}" ${t.milestone_id === m.id ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><span class="lbl">Etiquetas</span>
        <div class="chips chips-box">${t.labels.map((l) => `<span class="label">${esc(l)}<button type="button" data-action="remove-label" data-value="${esc(l)}" aria-label="Remover ${esc(l)}">${icon('x', 12)}</button></span>`).join('')}
        <input id="d-label" placeholder="${t.labels.length ? '' : 'Digite e pressione Enter'}" aria-label="Nova etiqueta"></div></div>`;
    const checklist = `${cl.total ? `<div class="cl-progress"><i style="width:${Math.round((cl.done / cl.total) * 100)}%"></i></div>` : ''}
      <div class="cl">${t.checklist.map((c) => `<div class="cl-item ${c.done ? 'done' : ''}" data-clid="${c.id}">${t.checklist.length > 1 ? `<button type="button" class="cl-grip" data-cl-grip aria-label="Mover etapa: ${esc(c.text)} (setas para cima e para baixo)" title="Arraste para mover">${icon('grip', 16)}</button>` : ''}<button type="button" class="check sm" data-action="cl-toggle" data-value="${c.id}" aria-label="${c.done ? 'Desmarcar' : 'Marcar'} etapa">${icon('check', 11)}</button><span>${esc(c.text)}</span><button type="button" class="icon-btn sm" data-action="cl-remove" data-value="${c.id}" aria-label="Remover etapa">${icon('x', 14)}</button></div>`).join('')}</div>
      <input class="input cl-add" id="d-check" placeholder="Adicionar etapa e Enter" aria-label="Nova etapa">`;
    const links = `${t.links.map((l) => `<div class="link-item"><a href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.title)}</a><button type="button" class="icon-btn sm" data-action="link-remove" data-value="${l.id}" aria-label="Remover link">${icon('x', 14)}</button></div>`).join('')}
      <div class="link-add"><input class="input" id="d-link-title" placeholder="Título (opcional)" aria-label="Título do link"><input class="input" id="d-link-url" placeholder="Cole o link e Enter" aria-label="Endereço do link"></div>`;
    return `<aside class="drawer" role="dialog" aria-label="${tpl ? 'Tarefa recorrente' : 'Tarefa'}">
      <div class="drawer-head"><span>${pmark(p)}${esc(p.name)} · ${tpl ? 'Recorrente' : 'Tarefa'}${arch ? ' · Arquivada' : ''}</span>
        <span><span class="d-menu-wrap"><button type="button" class="icon-btn" data-action="d-menu" aria-label="Mais ações" aria-expanded="false" aria-controls="d-menu">${icon('more', 20)}</button>
          <div class="d-menu" id="d-menu" hidden>
            <div data-pane="main">
              ${!tpl && !arch ? `<button type="button" class="nav-item" data-action="dup-task">${icon('copy', 17)}<span class="grow">Duplicar tarefa</span></button>
              <button type="button" class="nav-item" data-action="to-recurring">${icon('repeat', 17)}<span class="grow">Tornar recorrente</span></button>` : ''}
              ${canMove(t) ? `<button type="button" class="nav-item" data-action="d-menu-pane" data-value="move">${icon('folder', 17)}<span class="grow">Mover para outro projeto</span>${icon('chev', 15)}</button>` : ''}
              <button type="button" class="nav-item danger" data-action="delete-task">${icon('trash', 17)}<span class="grow">${tpl ? 'Excluir recorrência' : 'Excluir tarefa'}</span></button>
            </div>
            <div data-pane="move" hidden>
              <button type="button" class="nav-item" data-action="d-menu-pane" data-value="main">${icon('chevL', 17)}<span class="grow">Voltar</span></button>
              <div class="d-menu-cap">${tpl ? 'Mover recorrência para…' : 'Mover para… (número novo, sem marco)'}</div>
              ${projectChoices(t)}
            </div>
          </div></span><button type="button" class="icon-btn" data-action="close-overlay" aria-label="Fechar">${icon('x', 18)}</button></span></div>
      <div class="drawer-body">
        ${arch ? `<div class="arch-note">${icon('archive', 16)}<span>Este projeto está arquivado.</span><button type="button" class="btn" data-action="restore-project" data-id="${p.id}">Restaurar</button></div>` : ''}
        <input class="title-input" id="d-title" value="${esc(t.title)}" aria-label="Título">
        ${t.recur_source ? `<div class="note">${icon('repeat', 14)}Gerada automaticamente por uma tarefa recorrente</div>` : ''}
        <textarea class="textarea desc" id="d-desc" placeholder="Adicionar descrição" aria-label="Descrição">${esc(t.description)}</textarea>
        ${(() => {
          const due = !tpl && dueInfo(t);
          const chip = (k, ic, txt, cls = '') => `<button type="button" class="prop ${cls} ${DPOP === k ? 'on' : ''}" data-action="d-pop" data-value="${k}" aria-expanded="${DPOP === k}" aria-haspopup="true">${ic}${txt}</button>`;
          const pop = DPOP === 'status' && !tpl ? `<div class="dpop" role="menu">${Object.keys(STATUS).map((k) => `<button type="button" role="menuitemradio" aria-checked="${t.status === k}" class="${t.status === k ? 'on' : ''}" data-action="set-status" data-value="${k}"><i class="st-dot st-${k}"></i>${STATUS[k]}</button>`).join('')}</div>`
            : DPOP === 'prio' ? `<div class="dpop" role="menu">${[5, 4, 3, 2, 1].map((n) => `<button type="button" role="menuitemradio" aria-checked="${t.priority === n}" class="${t.priority === n ? 'on' : ''}" data-action="set-priority" data-value="${n}"><i class="pdot p${n}"></i>${n} · ${PRIO[n]}</button>`).join('')}</div>`
            : DPOP === 'due' && !tpl ? `<div class="dpop wide"><input class="input" type="date" id="d-due" value="${esc(t.due_date || '')}" aria-label="Prazo">${quickDue(t.due_date)}${t.due_date ? `<button type="button" class="btn gcal" data-action="add-gcal">${icon('calendar', 15)}Adicionar ao Google Agenda</button>` : ''}</div>` : '';
          return `<div class="props" role="group" aria-label="Propriedades">
            ${!tpl ? chip('status', `<i class="st-dot st-${t.status}"></i>`, STATUS[t.status]) : ''}
            ${chip('prio', `<i class="pdot p${t.priority}"></i>`, `P${t.priority} · ${PRIO[t.priority]}`)}
            ${!tpl ? chip('due', icon('calendar', 14), due ? due.label : 'Sem prazo', due && due.overdue ? 'late' : '') : ''}
          </div>${pop}`;
        })()}
        ${!tpl ? `<div class="timer-box ${run ? 'run' : ''}">
            <div class="big"><span data-elapsed="${t.id}">${fmtDur(elapsed(t))}</span><small>tempo registrado${elapsed(t) >= 1 ? ' · <button type="button" class="link-btn" data-action="reset-time">zerar</button>' : ''}</small></div>
            ${playBtn(t, 'lg') || ''}
          </div>` : ''}
        ${sec('details', 'Detalhes', '', details)}
        ${sec('checklist', 'Checklist', cl.total ? `${cl.done}/${cl.total}` : '', checklist)}
        ${sec('links', 'Links', t.links.length || '', links)}
        ${sec('refs', 'Referências', taskRefs(t).filter(getRef).length || '', refDrawerHTML(t))}
        ${sec('history', 'Histórico', hist.length || '', timeline(hist))}
      </div></aside>`;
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
  function openDrawer(id) {
    const t = getTask(id);
    if (!t) return;
    drawerId = id; DPOP = null;
    blurIn(overlay); overlay.innerHTML = `<div class="overlay" data-action="close-overlay-bg">${drawerHTML(t)}</div>`;
  }
  function refreshDrawer() {
    const t = drawerId && getTask(drawerId);
    const ov = overlay.firstElementChild;
    if (!t || !ov || !ov.querySelector('.drawer')) return;
    const body = ov.querySelector('.drawer-body');
    const top = body ? body.scrollTop : 0;
    blurIn(ov); ov.innerHTML = drawerHTML(t);
    ov.querySelector('.drawer').style.animation = 'none';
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
    const d = overlay.querySelector('[role="dialog"], [role="alertdialog"]');
    if (d && !d.hasAttribute('aria-modal')) {
      d.setAttribute('aria-modal', 'true');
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
  function closeOverlay() { blurIn(overlay); overlay.innerHTML = ''; drawerId = null; dlgRec = null; setTimeout(restoreFocus, 0); }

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
  function searchResults(query) {
    const r = searchData(query);
    if (!r) return '<p class="search-hint">Digite para buscar em todos os projetos e em Finanças.</p>';
    if (!r.tasks.length && !r.fin.length) return '<p class="search-hint">Nada encontrado. Tente outra palavra.</p>';
    const row = (kind, id, line, ico, title, sub, done) => `<li><button type="button" class="search-row ${done ? 'done' : ''}" data-action="search-open" data-kind="${kind}" data-id="${id}" data-line="${line}"><span class="search-ico">${ico}</span><span class="fin-txt"><b>${esc(title)}</b><small>${esc(sub)}</small></span></button></li>`;
    const group = (title, items, max, draw) => (items.length ? `<section><h3>${title} <small>${items.length}</small></h3><ul>${items.slice(0, max).map(draw).join('')}</ul>${items.length > max ? `<p class="search-hint">Mais ${items.length - max}. Digite mais para refinar.</p>` : ''}</section>` : '');
    return group('Tarefas', r.tasks, 20, (t) => { const p = getProject(t.project_id); return row('task', t.id, '', pmark(p), t.title, `${isArchived(p) ? 'Arquivada · ' : ''}${p.name} · ${t.recurrence ? 'Recorrente' : STATUS[t.status]}`, t.status === 'done'); })
      + group('Finanças', r.fin, 12, (f) => row('fin', f.id, f.line, icon(FIN[f.it.kind].ico, 16), f.title, f.sub));
  }
  function searchDialog() {
    blurIn(overlay); drawerId = null; dlgRec = null;
    overlay.innerHTML = `<div class="overlay center search-bg" data-action="close-overlay-bg"><div class="dialog search-dialog" role="dialog" aria-modal="true" aria-label="Busca geral">
      <div class="search-head"><label class="search">${icon('search', 17)}<input id="gs-q" type="search" placeholder="Buscar tarefa, conta ou pessoa" aria-label="Buscar em tarefas e finanças" autocomplete="off" enterkeyhint="search"></label>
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

  /* ---------- eventos ---------- */
  function addLabel(t, raw) {
    const v = raw.trim().replace(/,+$/, '').slice(0, 24);
    if (!v || t.labels.includes(v)) return;
    updateTask(t, { labels: [...t.labels, v] });
  }
  function afterTaskChange(id) {
    render();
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
    const el = e.target.closest('[data-action]');
    if (!el) return;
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
      case 'search-open': openFound(el.dataset.kind, id, el.dataset.line); break;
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
      case 'toggle-done': S.showDone = !S.showDone; renderTasksArea(); break;
      case 'toggle-task': toggleTask(id, el.closest('.task')); break;
      case 'toggle-timer': {
        const t = getTask(id);
        if (!t) break;
        if (t.timer_started_at) stopTimer(t); else startTimer(t);
        afterTaskChange(null);
        break;
      }
      case 'reset-time': {
        const t = getTask(drawerId);
        if (!t) break;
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
        if (t) { updateTask(t, { due_date: day }); render(); refreshDrawer(); }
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
      case 'new-task-sheet': newTaskSheet(); break;
      case 'open-task': openDrawer(id); break;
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
        if (t) { updateTask(t, { labels: t.labels.filter((l) => l !== el.dataset.value) }); afterTaskChange(t.id); }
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
      const { title: name, ...extra } = parseQuick(title);
      createTask(p.id, name, extra);
      input.value = '';
      render();
      document.getElementById('quick').focus();
      const msg = quickSummary({ ...extra });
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
      const q = parseQuick(title), due = q.due_date || String(f.get('due')) || null, priority = q.priority || Number(f.get('priority')) || 3;
      createTask(p.id, q.title, { priority, due_date: due, labels: q.labels });
      closeOverlay();
      render();
      toast(quickSummary(q) || 'Tarefa criada');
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
      if (tt) { updateTask(tt, { due_date: el.value || null }); closeOverlay(); render(); toast('Prazo atualizado'); }
      return;
    }
    if (ds.filter === 'sort') { S.sort = el.value; try { localStorage.setItem('taskhub:sort', S.sort); } catch (err) {} renderTasksArea(); updFilterDot(); return; }
    if (ds.filter === 'due' || ds.filter === 'label') { S.filters[ds.filter] = el.value; renderTasksArea(); updFilterDot(); return; }
    if (ds.filter === 'priority') { S.filters.priority = el.value; renderTasksArea(); updFilterDot(); return; }
    if (ds.pomo) {
      if (ds.pomo === 'auto') PM.cfg.auto = el.checked;
      else {
        PM.cfg[ds.pomo] = clamp(parseInt(el.value, 10) || PM_DEFAULT().cfg[ds.pomo], 1, 180);
        if (!PM.running && ds.pomo === PM.mode) PM.remaining = pomoTotal();
      }
      savePomo(); updatePomoLive(); return;
    }
    if (el.id === 'pomo-task') { PM.taskId = el.value || null; savePomo(); return; }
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
      if (v && v !== t.title) { updateTask(t, { title: v }); render(); } else el.value = t.title;
    } else if (el.id === 'd-due') {
      updateTask(t, { due_date: el.value || null }); render(); refreshDrawer();
    } else if (el.id === 'd-next') {
      if (el.value) { updateTask(t, { recur_next: el.value }); runRecurrences(); afterTaskChange(t.id); }
    } else if (el.id === 'd-ms') {
      updateTask(t, { milestone_id: el.value || null }); render();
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
    if (e.key === 'Tab' && overlay.firstElementChild) {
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
    if (e.key === 'Escape' && overlay.querySelector('#d-menu:not([hidden])')) { e.preventDefault(); setDrawerMenu(false, true); return; }
    if (e.key === 'Escape') {
      if (pomoFull) { setPomoFull(false); return; }
      if (overlay.firstElementChild) closeOverlay();
      else if (S.sidebarOpen) { S.sidebarOpen = false; render(); }
      return;
    }
    if (e.key === 'Enter' && e.target.id === 'd-label') {
      e.preventDefault();
      const t = getTask(drawerId);
      const raw = e.target.value;
      e.target.value = '';
      if (t) { addLabel(t, raw); refreshDrawer(); render(); const i = document.getElementById('d-label'); if (i) i.focus(); }
      return;
    }
    if (e.key === 'Enter' && e.target.id === 'd-link-url') { e.preventDefault(); addLink(); return; }
    if (e.key === 'Enter' && e.target.id === 'd-check') {
      e.preventDefault();
      const t = getTask(drawerId);
      const raw = e.target.value.trim();
      e.target.value = '';
      if (t && raw) {
        updateTask(t, { checklist: [...t.checklist, { id: uid(), text: raw.slice(0, 160), done: false }] });
        refreshDrawer(); render();
        const i = document.getElementById('d-check'); if (i) i.focus();
      }
      return;
    }
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-action="open-task"]') && e.target.tagName !== 'BUTTON') {
      openDrawer(e.target.dataset.id);
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || overlay.firstElementChild || S.loadError) return;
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
      if (t) { addLabel(t, raw); setTimeout(() => { refreshDrawer(); render(); }, 0); }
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
    hbSave(); hbButtons();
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
    if (!row || e.touches.length !== 1 || e.target.closest('button:not(.t-link), input, select, a')) { sw = null; return; }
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

  /* ---------- relógio (1 vez por segundo) ---------- */
  function tick() {
    if (PM.running && Date.now() >= PM.endsAt) { pomoComplete(); return; }
    if (document.hidden || (!PM.running && !S.tasks.some((t) => t.timer_started_at))) return;
    document.querySelectorAll('[data-elapsed]').forEach((el) => {
      const t = getTask(el.dataset.elapsed);
      if (t) el.textContent = fmtDur(elapsed(t));
    });
    if (PM.running && Date.now() >= PM.endsAt) { pomoComplete(); return; }
    if (PM.running) { updatePomoLive(); setDocTitle(baseTitle); }
  }
  setInterval(tick, 1000);

  /* ---------- finanças ---------- */
  const FIN = {
    saving: { label: 'Dinheiro guardado', plural: 'Guardado', ico: 'coin', col: 'var(--fin-4)' },
    account: { label: 'Conta bancária', plural: 'Contas bancárias', ico: 'wallet', col: 'var(--text-2)' },
    bill: { label: 'Conta a pagar', plural: 'Contas', ico: 'repeat', col: 'var(--fin-1)' },
    card: { label: 'Cartão', plural: 'Cartões', ico: 'card', col: 'var(--fin-2)' },
    debt: { label: 'Dívida', plural: 'Dívidas', ico: 'listcheck', col: 'var(--fin-3)' },
    receivable: { label: 'A receber', plural: 'A receber', ico: 'download', col: 'var(--fin-4)' },
    meal: { label: 'Vale alimentação/refeição', plural: 'VR/VA', ico: 'utensils', col: 'var(--fin-1)' }
  };
  const OUT_KINDS = ['bill', 'card', 'debt'];
  const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const money = (n) => (S.hideValues ? 'R$ ••••' : BRL.format(Number(n) || 0));
  const finEye = () => { const t = S.hideValues ? 'Mostrar valores' : 'Ocultar valores'; return `<button type="button" class="icon-btn fin-eye" data-action="fin-hide" aria-label="${t}" title="${t}">${icon(S.hideValues ? 'eyeOff' : 'eye', 18)}</button>`; };
  const moneyShort = (n) => (S.hideValues ? '••••' : n >= 1000 ? `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : String(Math.round(n)));
  function parseMoney(v) {
    let s = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.500 = mil e quinhentos
    const n = parseFloat(s);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }
  const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const monthIdx = (k) => { const [y, m] = k.split('-').map(Number); return y * 12 + (m - 1); };
  const addMonths = (k, n) => { const i = monthIdx(k) + n; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
  const monthLabel = (k, short) => {
    const [y, m] = k.split('-').map(Number);
    const n = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: short ? 'short' : 'long', year: short ? undefined : 'numeric' }).replace('.', '');
    return n;
  };
  const finItem = (id) => S.finItems.find((i) => i.id === id);
  const finPay = (id, m) => S.finPays.find((p) => p.item_id === id && p.month === m);

  // Ocorrência do item no mês (ou null): número da parcela e dia de vencimento.
  function finOcc(it, m) {
    if (it.kind === 'account' || it.kind === 'saving' || it.kind === 'meal' || !it.start_month) return null;
    const k = monthIdx(m) - monthIdx(it.start_month);
    if (k < 0 || (it.installments && k >= it.installments)) return null;
    const [y, mo] = m.split('-').map(Number);
    const last = new Date(y, mo, 0).getDate();
    return { n: k + 1, day: clamp(it.due_day || 1, 1, last) };
  }
  const REC_TOL = 0.005;
  const dmy = (d) => { const [y, m, dd] = String(d).split('-'); return `${dd}/${m}`; };
  const finLinesOf = (id) => S.finLines.filter((l) => l.item_id === id);
  function finLineOcc(l, m) {
    if (!l.start_month) return null;
    const k = monthIdx(m) - monthIdx(l.start_month);
    if (k < 0 || (l.installments && k >= l.installments)) return null;
    return { n: k + 1 };
  }
  const finRecvSum = (itemId, m, lineId) => S.finRecs.filter((r) => r.item_id === itemId && r.month === m && (lineId ? r.line_id === lineId : !r.line_id)).reduce((n, r) => n + (Number(r.amount) || 0), 0);
  const isShare = (l) => l.note === 'share' || l.note === 'sharepct';
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const finPersonSum = (itemId, m, l, name) => S.finRecs.filter((r) => r.item_id === itemId && r.line_id === l.id && r.month === m && (r.person || l.payer) === name).reduce((n, r) => n + (Number(r.amount) || 0), 0);
  // Divisão de uma compra: [{ n: nome, v: valor por parcela, pct: true se for % }]. Compras antigas com "payer" valem como 100% da pessoa.
  function finSplitsOf(l) {
    if (Array.isArray(l.splits) && l.splits.length) return l.splits;
    return !isShare(l) && (l.payer || '').trim() ? [{ n: l.payer.trim(), v: 100, pct: true }] : [];
  }
  // Cartão: lançamentos do mês. "share" (modelo antigo) = parte de uma pessoa na fatura (R$ fixo; "sharepct" = %).
  function finCardLines(it, m) {
    const pay = finPay(it.id, m), all = [];
    finLinesOf(it.id).forEach((l) => { const o = finLineOcc(l, m); if (o) all.push({ l, n: o.n }); });
    const buy = all.filter((x) => !isShare(x.l));
    const base = pay && pay.amount != null ? Number(pay.amount) : buy.length ? buy.reduce((n, x) => n + (Number(x.l.amount) || 0), 0) : Number(it.amount) || 0;
    return all.map((x) => {
      const l = x.l, share = isShare(l), pct = l.note === 'sharepct', v = Number(l.amount) || 0;
      const amount = pct ? Math.round(base * v) / 100 : v;
      const sps = share ? [{ n: l.payer, v: amount, pct: false }] : finSplitsOf(l);
      const splits = sps.map((sp) => {
        const a = share ? amount : sp.pct ? round2((amount * (Number(sp.v) || 0)) / 100) : round2(Number(sp.v) || 0);
        const raw = finPersonSum(it.id, m, l, sp.n);
        return { name: sp.n, amount: a, raw, got: Math.min(raw, a) };
      });
      const owed = splits.reduce((n, y) => n + y.amount, 0);
      return { ...x, share, pct, pctValue: v, amount, splits, owed, mine: share ? 0 : Math.max(0, round2(amount - owed)), other: splits.length > 0, got: splits.reduce((n, y) => n + y.got, 0) };
    });
  }
  // Quanto cada pessoa me deve no mês, somando todas as cobranças do cartão
  function finPeople(ls) {
    const map = new Map();
    ls.forEach((x) => x.splits.forEach((sp) => {
      const k = String(sp.name || '').trim().toLowerCase(), c = map.get(k) || { name: sp.name, total: 0, got: 0 };
      c.total += sp.amount; c.got += sp.got; map.set(k, c);
    }));
    return [...map.values()].map((c) => ({ ...c, total: round2(c.total), got: round2(c.got), rest: Math.max(0, round2(c.total - c.got)) }));
  }
  function finAddReceipt(itemId, lineId, person, month, amount, on) {
    const r = { id: uid(), item_id: itemId, line_id: lineId || null, person: person || null, month, amount: round2(amount), received_on: on || ymd(new Date()), created_at: nowISO() };
    S.finRecs.push(r);
    persist('finance_receipts', r);
  }
  function finPaySplit(itemId, lineId, person, month) {
    const it = finItem(itemId), x = it && finCardLines(it, month).find((y) => y.l.id === lineId), sp = x && x.splits.find((z) => z.name === person), rest = sp ? round2(sp.amount - sp.got) : 0;
    if (!it || rest <= REC_TOL) return;
    finAddReceipt(it.id, lineId, person, month, rest);
    render(); toast(`${person} pagou ${money(rest)}`);
  }
  function finPersonPaid(itemId, person, month) {
    const it = finItem(itemId);
    if (!it) return;
    let total = 0;
    finCardLines(it, month).forEach((x) => { const sp = x.splits.find((z) => z.name === person), rest = sp ? round2(sp.amount - sp.got) : 0; if (rest > REC_TOL) { finAddReceipt(it.id, x.l.id, person, month, rest); total += rest; } });
    if (total > 0) { render(); toast(`${person} pagou ${money(total)}`); }
  }
  const finExtrasOf = (id, m) => S.finLines.filter((l) => l.item_id === id && l.start_month === m);
  // A receber: valor do mês (base recorrente ou único + extras: bônus e meses em aberto) e o que já entrou.
  function finRecvMonth(it, m) {
    const pay = finPay(it.id, m), o = finOcc(it, m), extras = finExtrasOf(it.id, m);
    const base = o ? (pay && pay.amount != null ? Number(pay.amount) : Number(it.amount) || 0) : 0;
    const amount = round2(base + extras.reduce((n, l) => n + (Number(l.amount) || 0), 0));
    const raw = finRecvSum(it.id, m, null);
    const paid = amount > 0 && !!((pay && pay.paid) || raw >= amount - REC_TOL);
    return { m, base, extras, amount, raw, paid, got: paid ? amount : Math.min(raw, amount) };
  }
  function finRecvMonths(it, upTo) {
    const set = new Set();
    if (it.start_month) {
      const s0 = monthIdx(it.start_month), e0 = it.installments ? s0 + it.installments - 1 : Math.max(s0, monthIdx(upTo));
      for (let i = s0; i <= e0 && i - s0 < 120; i++) set.add(addMonths(it.start_month, i - s0));
    }
    finLinesOf(it.id).forEach((l) => { if (l.start_month) set.add(l.start_month); });
    return [...set].sort().map((m) => finRecvMonth(it, m)).filter((x) => x.amount > 0);
  }
  const finCarry = (it, m) => finRecvMonths(it, m).filter((x) => x.m < m).reduce((n, x) => n + Math.max(0, x.amount - x.got), 0);
  function finEntries(m) {
    const out = [], cur = monthKey(new Date());
    S.finItems.forEach((it) => {
      const pay = finPay(it.id, m), o = finOcc(it, m), none = { total: 0, got: 0, count: 0 };
      if (it.kind === 'receivable') {
        const r = finRecvMonth(it, m), carry = m <= cur ? finCarry(it, m) : 0;
        if (!o && !r.extras.length && !(m === cur && carry > 0)) return;
        out.push({ it, pay, n: o ? o.n : 0, day: o ? o.day : clamp(it.due_day || 1, 1, 28), lines: [], others: none, amount: r.amount, got: r.got, paid: r.paid, carry });
        return;
      }
      if (!o) return;
      const hasAmt = pay && pay.amount != null, ls = it.kind === 'card' ? finCardLines(it, m) : [];
      const buy = ls.filter((x) => !x.share), sp = ls.flatMap((x) => x.splits);
      out.push({
        it, pay, n: o.n, day: o.day, carry: 0, got: 0, lines: ls,
        amount: hasAmt ? Number(pay.amount) : buy.length ? buy.reduce((n, x) => n + x.amount, 0) : Number(it.amount) || 0,
        paid: !!(pay && pay.paid),
        others: { total: sp.reduce((n, y) => n + y.amount, 0), got: sp.reduce((n, y) => n + y.got, 0), count: sp.length },
        unset: it.kind === 'card' && !hasAmt && !buy.length && !(Number(it.amount) > 0)
      });
    });
    return out.sort((a, b) => a.day - b.day || a.it.name.localeCompare(b.it.name));
  }
  // Contas a pagar, cartões e dívidas não pagos aparecem no mês atual como atrasados.
  // Olha os últimos 6 meses e, depois disso, tudo desde o mês em que o item foi cadastrado.
  function finOverdue() {
    const cur = monthKey(new Date()), out = [];
    const since = (it) => (it.created_at ? monthKey(new Date(it.created_at)) : cur);
    const back = S.finItems.reduce((n, it) => (OUT_KINDS.includes(it.kind) ? Math.max(n, monthIdx(cur) - monthIdx(since(it))) : n), 6);
    for (let i = Math.min(back, 120); i >= 1; i--) {
      const mo = addMonths(cur, -i);
      finEntries(mo).forEach((e) => { if (e.it.kind === 'receivable' || e.paid || e.unset || !(e.amount > 0) || (i > 6 && mo < since(e.it))) return; out.push({ ...e, overdue: mo }); });
    }
    return out;
  }
  const finMonthList = (m) => (m === monthKey(new Date()) ? [...finOverdue(), ...finEntries(m)] : finEntries(m));
  function finTotals(es) {
    const T = { byKind: { bill: 0, card: 0, debt: 0 }, out: 0, paidOut: 0, inn: 0, gotIn: 0 };
    es.forEach((e) => {
      if (e.it.kind === 'receivable') { T.inn += e.amount + e.carry; T.gotIn += e.got; }
      else {
        T.byKind[e.it.kind] += e.amount; T.out += e.amount; if (e.paid) T.paidOut += e.amount;
        T.inn += e.others.total; T.gotIn += e.others.got;
      }
    });
    return T;
  }
  // Previsto no fim do mês: saldo atual + o que falta entrar − o que falta pagar, do mês atual até o mês escolhido.
  function finForecast(m, saldo) {
    const cur = monthKey(new Date());
    if (m < cur) return null;
    let v = saldo;
    for (let k = cur; k <= m; k = addMonths(k, 1)) { const T = finTotals(finMonthList(k)); v += (T.inn - T.gotIn) - (T.out - T.paidOut); }
    return round2(v);
  }
  // Datas do mês: paid_at guarda o dia em que paguei/recebi; sem "paid", é a data agendada.
  const finDateOf = (p) => (p && p.paid_at ? ymd(new Date(p.paid_at)) : '');
  const finSched = (p) => (p && !p.paid ? finDateOf(p) : '');
  const finDayISO = (d) => new Date(`${d}T12:00:00`).toISOString();
  const finDueYMD = (e, m) => finSched(e.pay) || `${e.overdue || m}-${String(e.day).padStart(2, '0')}`;
  function finSchedText(d) { return d === ymd(new Date()) ? 'Agendado para hoje' : `Agendado para ${dmy(d)}`; }
  function finStatus(e) {
    if (e.paid) return 'paid';
    const sch = finSched(e.pay);
    if (sch) return sch < ymd(new Date()) ? 'late' : 'open';
    if (e.overdue) return 'late';
    const cur = monthKey(new Date()), today = new Date().getDate();
    return S.finMonth < cur || (S.finMonth === cur && e.day < today) ? 'late' : 'open';
  }
  function finSaveLine(l) { const i = S.finLines.findIndex((x) => x.id === l.id); if (i >= 0) S.finLines[i] = l; else S.finLines.push(l); persist('finance_lines', l); }
  function finSave(it) { const i = S.finItems.findIndex((x) => x.id === it.id); if (i >= 0) S.finItems[i] = it; else S.finItems.push(it); persist('finance_items', it); }
  function finSetPay(it, m, patch) {
    let p = finPay(it.id, m);
    if (!p) { p = { id: detUUID(`fin:${it.id}:${m}`), item_id: it.id, month: m, amount: null, paid: false, paid_at: null }; S.finPays.push(p); }
    Object.assign(p, patch);
    persist('finance_payments', p);
  }
  // Some da tela na hora; só apaga no banco quando o aviso com "Desfazer" termina.
  function finRemove(text, table, id, drop) {
    const saved = Object.keys(drop).map((key) => [key, S[key].map((x, i) => [i, x]).filter(([, x]) => drop[key](x))]);
    Object.keys(drop).forEach((key) => { S[key] = S[key].filter((x) => !drop[key](x)); });
    undoable(text, () => {
      saved.forEach(([key, rows]) => rows.forEach(([i, x]) => { if (!S[key].some((y) => y.id === x.id)) S[key].splice(Math.min(i, S[key].length), 0, x); }));
      render();
    }, () => removeRow(table, id));
  }
  function finToggle(id, month) {
    const it = finItem(id), m = month || S.finMonth;
    if (!it) return;
    const p = finPay(id, m), paid = !(p && p.paid);
    if (it.kind === 'receivable' && !paid && finRecvMonth(it, m).paid) { toast('Recebido pelos lançamentos. Remova-os no detalhe para desfazer.'); return; }
    const sch = finSched(p);
    finSetPay(it, m, { paid, paid_at: paid ? (sch && sch <= ymd(new Date()) ? finDayISO(sch) : nowISO()) : null });
    if (paid && navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
    render();
  }

  function finChartMonth(T) {
    const segs = OUT_KINDS.filter((k) => T.byKind[k] > 0);
    if (!T.out) return '<div class="empty sm"><p>Sem gastos neste mês.</p></div>';
    return `<div class="fin-bar" role="img" aria-label="Gastos do mês por tipo: ${segs.map((k) => `${FIN[k].plural} ${money(T.byKind[k])}`).join(', ')}">${segs.map((k) => `<i style="flex:${T.byKind[k]};background:${FIN[k].col}" title="${FIN[k].plural}: ${money(T.byKind[k])}"></i>`).join('')}</div>
      <ul class="fin-legend">${OUT_KINDS.map((k) => `<li><span class="sw" style="background:${FIN[k].col}"></span><span class="grow">${FIN[k].plural}</span><b>${money(T.byKind[k])}</b><small>${T.out ? Math.round((T.byKind[k] / T.out) * 100) : 0}%</small></li>`).join('')}</ul>`;
  }
  function finChartYear() {
    const months = [0, 1, 2, 3, 4, 5].map((d) => addMonths(S.finMonth, d));
    const data = months.map((m) => { const T = finTotals(finEntries(m)); return { m, T }; });
    const max = Math.max(1, ...data.map((d) => Math.max(d.T.out, d.T.inn)));
    const W = 560, H = 200, top = 22, bot = 28, pl = 8, bw = 44, step = (W - pl * 2) / data.length;
    const y = (v) => top + (H - top - bot) * (1 - v / max);
    let g = '';
    data.forEach((d, i) => {
      const x = pl + step * i + (step - bw) / 2;
      let acc = 0;
      OUT_KINDS.forEach((k) => {
        const v = d.T.byKind[k];
        if (!v) return;
        const y1 = y(acc + v), y0 = y(acc);
        const h = Math.max(0, y0 - y1 - 2);
        if (h > 0) g += `<rect x="${x.toFixed(1)}" y="${(y1).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="4" fill="${FIN[k].col}"><title>${monthLabel(d.m, true)} · ${FIN[k].plural}: ${money(v)}</title></rect>`;
        acc += v;
      });
      if (d.T.inn) g += `<path d="M${(x - 6).toFixed(1)} ${y(d.T.inn).toFixed(1)}h${bw + 12}" stroke="var(--text)" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="1 5"><title>${monthLabel(d.m, true)} · A receber: ${money(d.T.inn)}</title></path>`;
      const sel = d.m === S.finMonth;
      g += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="fin-ax ${sel ? 'on' : ''}">${esc(monthLabel(d.m, true))}</text>`;
      if (d.T.out) {
        let ty = y(d.T.out) - 6;
        const yi = d.T.inn ? y(d.T.inn) : null; // se a linha "a receber" passa sobre o valor, ele sobe
        if (yi !== null && yi < y(d.T.out) + 3 && yi > ty - 18) ty = yi - 7;
        g += `<text x="${(x + bw / 2).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" class="fin-val ${sel ? 'on' : ''}">${moneyShort(d.T.out)}</text>`;
      }
    });
    const base = `<path d="M${pl} ${H - bot}H${W - pl}" class="fin-base"/>`;
    const sr = `<table class="sr-only"><caption>Gastos e valores a receber por mês</caption><tr><th>Mês</th><th>Gastos</th><th>A receber</th></tr>${data.map((d) => `<tr><td>${monthLabel(d.m)}</td><td>${money(d.T.out)}</td><td>${money(d.T.inn)}</td></tr>`).join('')}</table>`;
    const pct = (v) => ((v / max) * 100).toFixed(2);
    const list = `<div class="fin-year-list" aria-hidden="true">${data.map((d) => `<div class="fy-row ${d.m === S.finMonth ? 'on' : ''}"><span class="fy-month">${esc(monthLabel(d.m, true))}</span><span class="fy-track"><span class="fy-bar">${OUT_KINDS.map((k) => (d.T.byKind[k] ? `<i style="width:${pct(d.T.byKind[k])}%;background:${FIN[k].col}"></i>` : '')).join('')}</span>${d.T.inn ? `<u style="left:${pct(d.T.inn)}%"></u>` : ''}</span><span class="fy-val">${money(d.T.out)}</span></div>`).join('')}</div>`;
    return `<div class="fin-year"><svg class="fin-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gastos por mês, de ${monthLabel(data[0].m)} a ${monthLabel(data[5].m)}">${base}${g}</svg>${list}</div>${sr}
      <ul class="fin-legend inline">${OUT_KINDS.map((k) => `<li><span class="sw" style="background:${FIN[k].col}"></span>${FIN[k].plural}</li>`).join('')}<li><span class="tick"></span>A receber</li></ul>`;
  }

  function finRow(e) {
    const { it } = e, k = FIN[it.kind], isIn = it.kind === 'receivable', open = isIn || it.kind === 'card';
    const st = finStatus(e), cur = monthKey(new Date()), today = new Date().getDate();
    const on = e.paid ? finDateOf(e.pay) : '', sch = finSched(e.pay);
    const status = e.paid ? `${isIn ? 'Recebido' : 'Pago'}${on ? ` em ${dmy(on)}` : ''}` : sch ? `${finSchedText(sch)}${st === 'late' ? ' (atrasado)' : ''}` : st === 'late' ? (e.overdue ? `Venceu em ${monthLabel(e.overdue).split(' de ')[0]}` : 'Atrasado') : (S.finMonth === cur && e.day === today ? 'Vence hoje' : '');
    const meta = [e.overdue ? `venceu dia ${e.day}` : `dia ${e.day}`, it.kind === 'debt' && it.installments ? `parcela ${e.n}/${it.installments}` : '', isIn && it.installments > 1 && e.n ? `parcela ${e.n}/${it.installments}` : '',
      it.kind === 'card' && e.lines.filter((x) => !x.share).length ? plural(e.lines.filter((x) => !x.share).length, 'compra', 'compras') : '',
      it.kind === 'card' && e.others.count ? (e.others.total - e.others.got > REC_TOL ? `${money(e.others.total - e.others.got)} a receber de outras pessoas` : 'outras pessoas já pagaram') : '',
      isIn && !e.paid && e.got > 0 ? `recebido ${money(e.got)}` : '', isIn && e.carry > 0 ? `+${money(e.carry)} anteriores` : '', status].filter(Boolean);
    const inner = `<span class="fin-ico" style="--c:${k.col}">${icon(k.ico, 16)}</span>
        <span class="fin-txt"><b>${esc(it.name)}</b><small class="${st === 'late' ? 'late' : ''}">${esc(k.label)} · ${meta.join(' · ')}</small></span>
        <span class="fin-amt ${isIn ? 'in' : ''}">${e.unset ? '<em>Informar valor</em>' : `${isIn ? '+' : ''}${money(e.amount)}`}</span>${open ? `<span class="fin-go">${icon('chev', 15)}</span>` : ''}`;
    return `<div class="fin-row ${e.paid ? 'paid' : ''}">
      <button type="button" class="fin-chk" data-action="fin-toggle" data-id="${it.id}" data-month="${e.overdue || ''}" aria-pressed="${e.paid}" aria-label="${isIn ? 'Marcar como recebido' : 'Marcar como pago'}: ${esc(it.name)}">${e.paid ? icon('check', 16) : ''}</button>
      ${e.overdue ? (it.kind === 'card' ? `<button type="button" class="fin-main" data-action="fin-open-month" data-id="${it.id}" data-month="${e.overdue}">${inner}</button>` : `<div class="fin-main">${inner}</div>`) : open ? `<a class="fin-main" href="#/financas/item/${it.id}" aria-label="Abrir ${esc(it.name)}">${inner}</a>` : `<button type="button" class="fin-main" data-action="fin-pay" data-id="${it.id}">${inner}</button>`}
      <button type="button" class="icon-btn fin-date" data-action="fin-date" data-id="${it.id}" data-month="${e.overdue || ''}" aria-label="${isIn ? 'Data do recebimento' : 'Data do pagamento'}: ${esc(it.name)}" title="Alterar data ou agendar">${icon('calendar', 16)}</button></div>`;
  }
  const FIN_TYPES = [['all', 'Todos'], ['bill', 'Contas'], ['card', 'Cartões'], ['debt', 'Dívidas'], ['receivable', 'A receber']];
  function finApply(es) {
    const F = S.finF, q = F.q.trim().toLowerCase();
    const r = es.filter((e) => {
      if (F.type !== 'all' && e.it.kind !== F.type) return false;
      if (q && !e.it.name.toLowerCase().includes(q) && !e.lines.some((x) => x.l.name.toLowerCase().includes(q) || (x.l.payer || '').toLowerCase().includes(q))) return false;
      const st = finStatus(e);
      return F.status === 'all' || (F.status === 'pending' ? st !== 'paid' : st === F.status);
    });
    const by = { due: (a, b) => (a.overdue ? 0 : 1) - (b.overdue ? 0 : 1) || finDueYMD(a, S.finMonth).localeCompare(finDueYMD(b, S.finMonth)), name: (a, b) => a.it.name.localeCompare(b.it.name), amount: (a, b) => b.amount - a.amount };
    return r.sort((a, b) => (by[F.sort] || by.due)(a, b) || a.it.name.localeCompare(b.it.name));
  }
  const finFiltered = () => S.finF.q.trim() || S.finF.type !== 'all' || S.finF.status !== 'all';
  const lateOpen = new Set();
  // Conta com 2 ou mais meses atrasados vira uma linha só, que abre ao tocar.
  function finRows(list) {
    const count = {};
    list.forEach((e) => { if (e.overdue) count[e.it.id] = (count[e.it.id] || 0) + 1; });
    const done = new Set();
    return list.map((e) => {
      const id = e.it.id;
      if (!e.overdue || count[id] < 2) return finRow(e);
      if (done.has(id)) return '';
      done.add(id);
      const mine = list.filter((x) => x.overdue && x.it.id === id), open = lateOpen.has(id);
      return `<div class="fin-group"><button type="button" class="fin-row fin-group-head" data-action="late-fold" data-value="${id}" aria-expanded="${open}"><span class="chev ${open ? 'open' : ''}">${icon('chev', 15)}</span><span class="fin-txt"><b>${esc(e.it.name)}</b><small class="late">${mine.length} meses atrasados</small></span><span class="fin-amt">${money(mine.reduce((n, x) => n + x.amount, 0))}</span></button>
        ${open ? `<div class="fin-group-body">${mine.map(finRow).join('')}</div>` : ''}</div>`;
    }).join('');
  }
  function finListHtml(es) {
    const r = finApply(es);
    if (!r.length) return es.length && finFiltered()
      ? '<div class="card empty sm"><p>Nada encontrado com esses filtros.</p><button type="button" class="link-btn" data-action="fin-clear">Limpar filtros</button></div>'
      : '<div class="card empty sm"><p>Nada neste mês. Use "Adicionar" para cadastrar contas, cartões, dívidas ou valores a receber.</p></div>';
    return `<div class="fin-count" aria-live="polite">${finFiltered() ? `${r.length} de ${es.length}` : plural(r.length, 'item', 'itens')}</div><div class="fin-list">${finRows(r)}</div>`;
  }
  const finMonthNav = () => `<div class="fin-month"><button type="button" class="icon-btn" data-action="fin-month" data-value="-1" aria-label="Mês anterior">${icon('chevL', 18)}</button><span class="fin-mlabel" aria-live="polite">${esc(monthLabel(S.finMonth))}</span><button type="button" class="icon-btn" data-action="fin-month" data-value="1" aria-label="Próximo mês">${icon('chev', 18)}</button></div>`;
  const finCard = (cls, label, val, sub) => `<div class="fin-card ${cls}" role="listitem"><span>${label}</span><b>${val}</b><small>${sub}</small></div>`;
  const finBar = (pct, label) => `<div class="fin-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(label)}"><i style="width:${pct}%"></i></div>`;
  const finPct = (a, b) => (b > 0 ? clamp(Math.round((a / b) * 100), 0, 100) : 0);

  function finToolbar() {
    const F = S.finF;
    const opt = (list, cur) => list.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('');
    return `<div class="fin-tools">
      <label class="search">${icon('search', 15)}<input id="fin-q" data-fin="q" placeholder="Buscar conta ou pessoa" value="${esc(F.q)}" aria-label="Buscar nas contas do mês" autocomplete="off"></label>
      <div class="fin-chips" role="group" aria-label="Tipo">${FIN_TYPES.map(([v, l]) => `<button type="button" class="fin-chip ${F.type === v ? 'on' : ''}" data-action="fin-type" data-value="${v}" aria-pressed="${F.type === v}">${l}</button>`).join('')}</div>
      <div class="fin-sel"><select class="select" data-fin="status" aria-label="Situação">${opt([['all', 'Toda situação'], ['pending', 'Pendentes'], ['late', 'Atrasadas'], ['paid', 'Pagas ou recebidas']], F.status)}</select>
      <select class="select" data-fin="sort" aria-label="Ordenar por">${opt([['due', 'Por vencimento'], ['name', 'Por nome'], ['amount', 'Por valor']], F.sort)}</select></div>
    </div>`;
  }
  // Medidor em arco: quanto do mês já foi pago
  function finGauge(pct, sub) {
    const p = Math.max(0, Math.min(100, pct)), a = Math.PI * (1 - p / 100), x = 100 + 80 * Math.cos(a), y = 100 - 80 * Math.sin(a);
    return `<div class="fin-gauge" role="img" aria-label="${p}% das contas do mês pagas"><svg viewBox="0 0 200 112" aria-hidden="true"><defs><linearGradient id="fg-grad" gradientUnits="userSpaceOnUse" x1="20" y1="0" x2="180" y2="0"><stop offset="0" stop-color="var(--accent)"/><stop offset="1" stop-color="var(--accent2)"/></linearGradient></defs>
      <path d="M20 100A80 80 0 0 1 180 100" class="fg-track"/>${p > 0 ? `<path d="M20 100A80 80 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}" class="fg-fill" pathLength="100"/>` : ''}</svg>
      <b class="fg-pct">${p}%</b></div><p class="fg-sub">${sub}</p>`;
  }
  function finTabs() {
    return `<div class="segmented fin-tabs" role="tablist" aria-label="Seções de finanças">${[['month', 'Mês'], ['cards', 'Cartões'], ['recv', 'A receber'], ['savings', 'Reservas']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${S.finTab === k}" class="${S.finTab === k ? 'on' : ''}" data-action="fin-tab" data-value="${k}">${l}</button>`).join('')}</div>`;
  }
  // VR/VA: saldo próprio, separado de contas, guardado e a receber. Saldo = base + créditos − gastos.
  const finMealMoves = (id) => round2(S.finMeal.filter((x) => x.item_id === id).reduce((n, x) => n + x.amount, 0));
  const finMealBalance = (it) => round2((Number(it.amount) || 0) + finMealMoves(it.id));
  const finMealSpent = (m) => round2(-S.finMeal.filter((x) => x.amount < 0 && String(x.day).slice(0, 7) === m).reduce((n, x) => n + x.amount, 0));
  function finMealTile(it) {
    const bal = finMealBalance(it), cm = monthKey(new Date());
    const spent = round2(-S.finMeal.filter((x) => x.item_id === it.id && x.amount < 0 && String(x.day).slice(0, 7) === cm).reduce((n, x) => n + x.amount, 0));
    const mv = S.finMeal.filter((x) => x.item_id === it.id).sort((a, b) => String(b.day).localeCompare(String(a.day)) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, 5);
    return `<div class="fin-tile fin-meal">
      <div class="fin-tile-h"><span class="fin-ico" style="--c:${FIN.meal.col}">${icon('utensils', 16)}</span><span class="fin-txt"><b>${esc(it.name)}</b><small>Gasto neste mês: ${money(spent)}</small></span><span class="fin-amt ${bal < 0 ? '' : 'in'}">${money(bal)}</span><button type="button" class="icon-btn sm" data-action="fin-edit" data-id="${it.id}" aria-label="Editar ${esc(it.name)}">${icon('edit', 15)}</button></div>
      <div class="fin-meal-btns"><button type="button" class="btn sm primary" data-action="fin-meal-new" data-id="${it.id}" data-value="credit">Entrou crédito</button><button type="button" class="btn sm" data-action="fin-meal-new" data-id="${it.id}" data-value="spend">Gastei</button></div>
      ${mv.length ? `<ul class="fin-recs">${mv.map((x) => `<li><span>${x.amount > 0 ? 'Crédito' : 'Gasto'} em ${dmy(x.day)}${x.note ? ` · ${esc(x.note)}` : ''}</span><b>${x.amount > 0 ? '+' : '−'} ${money(Math.abs(x.amount))}</b><button type="button" class="icon-btn sm" data-action="fin-meal-del" data-id="${x.id}" aria-label="Remover lançamento de ${money(Math.abs(x.amount))}">${icon('x', 14)}</button></li>`).join('')}</ul>` : ''}
    </div>`;
  }
  function finMealDialog(itemId, type) {
    const it = finItem(itemId);
    if (!it) return;
    const spend = type === 'spend';
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${spend ? 'Gasto' : 'Crédito'} no ${esc(it.name)}">
      <h2>${spend ? 'Gastei' : 'Entrou crédito'}: ${esc(it.name)}</h2>
      <form data-form="finmeal" data-item="${it.id}" data-type="${spend ? 'spend' : 'credit'}">
        <div class="split">
          <div class="field"><label for="fm-amt">Valor (R$)</label><input class="input" id="fm-amt" name="amount" inputmode="decimal" placeholder="0,00" required></div>
          <div class="field"><label for="fm-day">Data</label><input class="input" id="fm-day" name="day" type="date" value="${ymd(new Date())}" required></div>
        </div>
        <div class="field"><label for="fm-note">Observação (opcional)</label><input class="input" id="fm-note" name="note" placeholder="${spend ? 'Ex.: mercado, almoço' : 'Ex.: crédito do mês'}" maxlength="60"></div>
        <div class="note">${spend ? 'Abate do saldo do vale.' : 'Soma ao saldo do vale. Não conta como dinheiro recebido.'}</div>
        <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('fm-amt'); if (i) i.focus(); }, 30);
  }
  function finMealSubmit(form) {
    const f = new FormData(form), it = finItem(form.dataset.item), a = parseMoney(f.get('amount')), day = String(f.get('day') || ymd(new Date()));
    if (!it) return;
    if (!(a > 0)) { toast('Informe um valor válido', 'error'); return; }
    const row = { id: uid(), item_id: it.id, day, amount: form.dataset.type === 'spend' ? -a : a, note: String(f.get('note') || '').trim(), created_at: nowISO() };
    S.finMeal.push(row);
    persist('finance_meal', row);
    closeOverlay(); render();
    toast(row.amount < 0 ? 'Gasto registrado' : 'Crédito registrado');
  }
  function finAcctList(list, ico, col, sub, cls) {
    return list.length ? `<div class="fin-accts">${list.map((a) => `<button type="button" class="fin-acct" data-action="fin-edit" data-id="${a.id}"><span class="fin-ico" style="--c:${col}">${icon(ico, 16)}</span><span class="fin-txt"><b>${esc(a.name)}</b><small>${sub}</small></span><span class="fin-amt ${cls}">${money(a.amount)}</span></button>`).join('')}</div>` : '';
  }
  function finCardTile(e) {
    const { it } = e, o = e.others, mine = e.amount - o.total, nb = e.lines.filter((x) => !x.share).length;
    return `<a class="fin-tile" href="#/financas/item/${it.id}">
      <div class="fin-tile-h"><span class="fin-ico" style="--c:${FIN.card.col}">${icon('card', 16)}</span><span class="fin-txt"><b>${esc(it.name)}</b><small>Vence dia ${e.day}${nb ? ` · ${plural(nb, 'compra', 'compras')}` : ''}${e.paid ? ' · Paga' : ''}</small></span><span class="fin-amt">${e.unset ? '<em>Informar valor</em>' : money(e.amount)}</span><span class="fin-go">${icon('chev', 15)}</span></div>
      ${o.count ? `<div class="fin-tile-b"><span>Minha parte<b>${money(mine)}</b></span><span>Outras pessoas<b>${money(o.total)}</b></span><span>Já recebi<b>${money(o.got)}</b></span></div>${finBar(finPct(o.got, o.total), `Recebido de outras pessoas em ${it.name}`)}` : ''}
    </a>`;
  }
  const finRecvKind = (it) => (it.installments === 1 ? 'Só uma vez' : it.installments ? `${it.installments} meses` : 'Todo mês');
  function finRecvStats(it) {
    const cur = monthKey(new Date()), ms = finRecvMonths(it, cur), due = ms.filter((x) => x.m <= cur);
    return {
      ms, total: ms.reduce((n, x) => n + x.amount, 0), got: ms.reduce((n, x) => n + x.got, 0),
      open: due.reduce((n, x) => n + Math.max(0, x.amount - x.got), 0), done: ms.filter((x) => x.paid).length, count: ms.length
    };
  }
  function finRecvTile(it) {
    const st = finRecvStats(it);
    return `<a class="fin-tile" href="#/financas/item/${it.id}">
      <div class="fin-tile-h"><span class="fin-ico" style="--c:${FIN.receivable.col}">${icon('download', 16)}</span><span class="fin-txt"><b>${esc(it.name)}</b><small>${finRecvKind(it)}${it.start_month ? ` · desde ${esc(monthLabel(it.start_month, true))}` : ''}</small></span><span class="fin-amt ${st.open > 0 ? '' : 'in'}">${st.open > 0 ? money(st.open) : 'Em dia'}</span><span class="fin-go">${icon('chev', 15)}</span></div>
      <div class="fin-tile-b"><span>Falta receber<b>${money(st.open)}</b></span><span>Já recebi<b>${money(st.got)}</b></span><span>Previsto<b>${money(st.total)}</b></span></div>${finBar(finPct(st.got, st.total), `Recebido de ${it.name}`)}
    </a>`;
  }

  function financeView() {
    const m = S.finMonth, tab = S.finTab, es = tab === 'month' ? finMonthList(m) : finEntries(m), T = finTotals(es.filter((e) => !e.overdue));
    const late = es.reduce((n, e) => (e.overdue ? n + e.amount : n), 0); // atrasado aparece à parte, sem inflar o mês
    const accts = S.finItems.filter((i) => i.kind === 'account'), saldo = accts.reduce((n, i) => n + (Number(i.amount) || 0), 0);
    const savs = S.finItems.filter((i) => i.kind === 'saving'), saved = savs.reduce((n, i) => n + (Number(i.amount) || 0), 0);
    const meals = S.finItems.filter((i) => i.kind === 'meal'), mealTotal = meals.reduce((n, i) => n + finMealBalance(i), 0);
    const toPay = T.out - T.paidOut, toGet = T.inn - T.gotIn, pct = finPct(T.paidOut, T.out);
    let body = '';
    if (tab === 'month' && !S.finItems.length) {
      body = `<div class="empty fin-empty">
        <div class="big">${icon('wallet', 30)}</div>
        <h2>Comece pelas contas do mês</h2>
        <p>Cadastre o que você paga todo mês e o saldo das suas contas. O resumo, os gráficos e a previsão do fim do mês aparecem aqui.</p>
        <div class="acts"><button type="button" class="btn primary" data-action="fin-new" data-value="bill">${icon('plus', 16)}Adicionar conta a pagar</button><button type="button" class="btn" data-action="fin-new" data-value="account">Cadastrar conta bancária</button></div>
      </div>`;
    } else if (tab === 'month') {
      const fc = finForecast(m, saldo), curKey = monthKey(new Date());
      body = `<div class="fin-sum" role="list">
        ${finCard('hero', 'A pagar no mês', money(toPay), `${pct}% pago de ${money(T.out)}${late > 0 ? `<em class="fin-late">+ ${money(late)} atrasado</em>` : ''}`)}
        ${finCard('', 'A receber', money(toGet), `de ${money(T.inn)} no mês`)}
        ${finCard('', 'Saldo em contas', money(saldo), plural(accts.length, 'conta', 'contas'))}
        ${finCard('', 'Guardado', money(saved), savs.length ? plural(savs.length, 'reserva', 'reservas') : 'Nada cadastrado')}
        ${meals.length ? finCard('', 'VR/VA', money(mealTotal), `gasto no mês: ${money(finMealSpent(m))}`) : ''}
        ${finCard('', 'Previsto no fim do mês', fc === null ? '—' : money(fc), fc === null ? 'só do mês atual em diante' : m === curKey ? 'saldo + a receber − a pagar' : `acumulado desde ${monthLabel(curKey).split(' de ')[0]}`)}
      </div>
      <div class="fin-gauges">
        <section class="card fin-gauge-card"><h2>${icon('check', 16)}Pago no mês</h2>${finGauge(pct, `${money(T.paidOut)} de ${money(T.out)}`)}</section>
        <section class="card"><h2>${icon('wallet', 16)}Gastos do mês <small>${money(T.out)}</small></h2>${finChartMonth(T)}</section>
        <section class="card fin-open"><h2>${icon('calendar', 16)}Próximos meses<button type="button" class="icon-btn sm fin-arrow" data-action="fin-tab" data-value="plan" aria-label="Abrir planejamento mês a mês" title="Planejamento mês a mês">${icon('expand', 15)}</button></h2>${finChartYear()}<button type="button" class="fin-open-hit" data-action="fin-tab" data-value="plan" tabindex="-1" aria-hidden="true"></button></section>
      </div>
      <div class="section-title"><span>Contas do mês</span><button type="button" class="btn primary sm" data-action="fin-new-sheet">${icon('plus', 16)}Adicionar</button></div>
      ${finToolbar()}<div id="fin-list-box">${finListHtml(es)}</div>`;
    } else if (tab === 'plan') {
      body = finPlanner();
    } else if (tab === 'cards') {
      const cs = es.filter((e) => e.it.kind === 'card'), tot = cs.reduce((n, e) => n + e.amount, 0), oth = cs.reduce((n, e) => n + e.others.total, 0), got = cs.reduce((n, e) => n + e.others.got, 0);
      body = `<div class="fin-sum" role="list">${finCard('hero', 'Faturas do mês', money(tot), plural(cs.length, 'cartão', 'cartões'))}${finCard('', 'Minha parte', money(tot - oth), 'sem contas de outras pessoas')}${finCard('', 'De outras pessoas', money(oth), `já recebi ${money(got)}`)}</div>
      <div class="section-title"><span>Cartões</span><button type="button" class="btn primary sm" data-action="fin-new" data-value="card">${icon('plus', 16)}Novo cartão</button></div>
      ${cs.length ? `<div class="fin-tiles">${cs.map(finCardTile).join('')}</div>` : '<div class="card empty sm"><p>Nenhum cartão com fatura neste mês. Cadastre um cartão para detalhar os lançamentos.</p></div>'}`;
    } else if (tab === 'recv') {
      const rs = S.finItems.filter((i) => i.kind === 'receivable'), stt = rs.map(finRecvStats), open = stt.reduce((n, x) => n + x.open, 0), got = stt.reduce((n, x) => n + x.got, 0);
      body = `<div class="fin-sum" role="list">${finCard('hero', 'Em aberto', money(open), 'parcelas vencidas e não recebidas')}${finCard('', 'Já recebido', money(got), plural(rs.length, 'item', 'itens'))}</div>
      <div class="section-title"><span>Valores a receber</span><button type="button" class="btn primary sm" data-action="fin-new" data-value="receivable">${icon('plus', 16)}Novo</button></div>
      ${rs.length ? `<div class="fin-tiles">${rs.map(finRecvTile).join('')}</div>` : '<div class="card empty sm"><p>Nada a receber cadastrado. Use "Novo" para registrar pensão, clientes ou empréstimos.</p></div>'}`;
    } else {
      body = `<div class="fin-sum" role="list">${finCard('hero', 'Saldo em contas', money(saldo), plural(accts.length, 'conta', 'contas'))}${finCard('', 'Guardado', money(saved), plural(savs.length, 'reserva', 'reservas'))}${meals.length ? finCard('', 'VR/VA', money(mealTotal), plural(meals.length, 'vale', 'vales')) : ''}</div>
      <div class="section-title"><span>Contas bancárias</span><button type="button" class="btn sm" data-action="fin-new" data-value="account">${icon('plus', 16)}Adicionar</button></div>
      ${finAcctList(accts, 'wallet', 'var(--text-2)', 'Saldo', '') || '<div class="card empty sm"><p>Cadastre suas contas para ver o saldo previsto.</p></div>'}
      <div class="section-title"><span>Dinheiro guardado</span><button type="button" class="btn sm" data-action="fin-new" data-value="saving">${icon('plus', 16)}Adicionar</button></div>
      ${finAcctList(savs, 'coin', 'var(--fin-4)', 'Guardado', 'in') || '<div class="card empty sm"><p>Registre aqui o que você já guardou: reserva, investimentos, cofrinho.</p></div>'}
      <div class="section-title"><span>Vale alimentação e refeição</span><button type="button" class="btn sm" data-action="fin-new" data-value="meal">${icon('plus', 16)}Adicionar</button></div>
      ${meals.length ? `<div class="fin-tiles">${meals.map(finMealTile).join('')}</div>` : '<div class="card empty sm"><p>Cadastre seu VR ou VA para controlar o saldo da alimentação, separado das suas contas e do que você recebe.</p></div>'}`;
    }
    return `<div class="page-head"><div><h1>Finanças</h1><p class="sub">Contas, cartões, dívidas e o que você tem a receber.</p></div><div class="fin-head-tools">${tab === 'month' || tab === 'cards' || tab === 'plan' ? finMonthNav() : ''}${finEye()}</div></div>
      ${finTabs()}${body}`;
  }
  // Planejamento: tabela mês a mês com entradas, contas, cartões, dívidas e saldo
  function finPlanner() {
    const months = Array.from({ length: 12 }, (_, i) => addMonths(S.finMonth, i));
    const cols = months.map((m) => { const es = finEntries(m).filter((e) => !e.overdue); return { m, es, T: finTotals(es) }; });
    const items = [], seen = new Set();
    cols.forEach((c) => c.es.forEach((e) => { if (!seen.has(e.it.id)) { seen.add(e.it.id); items.push(e.it); } }));
    const val = (c, id) => c.es.filter((e) => e.it.id === id).reduce((n, e) => n + e.amount + (e.carry || 0), 0);
    const cell = (v, cls = '') => `<td class="${cls}${v ? '' : ' zero'}">${v ? money(v) : '—'}</td>`;
    const group = (kinds, title) => {
      const list = items.filter((it) => kinds.includes(it.kind)).sort((a, b) => (a.due_day || 0) - (b.due_day || 0));
      if (!list.length) return '';
      return `<tr class="pl-group"><th scope="rowgroup" colspan="${cols.length + 1}">${title}</th></tr>${list.map((it) => `<tr><th scope="row"><span class="fin-ico" style="--c:${FIN[it.kind].col}">${icon(FIN[it.kind].ico, 13)}</span>${esc(it.name)}</th>${cols.map((c) => cell(val(c, it.id))).join('')}</tr>`).join('')}`;
    };
    let acc = S.finItems.filter((i) => i.kind === 'account').reduce((n, i) => n + (Number(i.amount) || 0), 0);
    const accRow = cols.map((c) => { acc += c.T.inn - c.T.out; return acc; });
    return `<div class="pl-head"><button type="button" class="btn sm" data-action="fin-tab" data-value="month">${icon('chevL', 15)}Voltar ao mês</button><p class="sub">12 meses a partir de ${esc(monthLabel(S.finMonth))}. Toque em um mês para abri-lo.</p></div>
      <div class="pl-wrap" tabindex="0" role="region" aria-label="Planejamento mês a mês"><table class="pl">
        <thead><tr><th scope="col">Item</th>${cols.map((c) => `<th scope="col"><button type="button" class="pl-m" data-action="fin-open-plan" data-month="${c.m}">${esc(monthLabel(c.m, true))}</button></th>`).join('')}</tr></thead>
        <tbody>
          ${group(['receivable'], 'Entradas')}
          ${group(['bill'], 'Contas')}
          ${group(['card'], 'Cartões')}
          ${group(['debt'], 'Dívidas')}
        </tbody>
        <tfoot>
          <tr><th scope="row">Entradas</th>${cols.map((c) => cell(c.T.inn, 'in')).join('')}</tr>
          <tr><th scope="row">Saídas</th>${cols.map((c) => cell(c.T.out)).join('')}</tr>
          <tr class="pl-res"><th scope="row">Resultado do mês</th>${cols.map((c) => { const v = c.T.inn - c.T.out; return `<td class="${v < 0 ? 'neg' : 'pos'}">${money(v)}</td>`; }).join('')}</tr>
          <tr class="pl-acc"><th scope="row">Saldo previsto</th>${accRow.map((v) => `<td class="${v < 0 ? 'neg' : ''}">${money(v)}</td>`).join('')}</tr>
        </tfoot>
      </table></div>`;
  }

  /* ---------- detalhe de cartão / a receber (rota #/financas/item/:id) ---------- */
  function finBack(it) {
    return `<div class="fin-bar-top"><a class="fin-back" href="#/financas">${icon('chevL', 16)}Finanças</a><span class="fin-head-tools">${finEye()}<button type="button" class="btn sm" data-action="fin-edit" data-id="${it.id}">${icon('edit', 15)}Editar cadastro</button></span></div>`;
  }
  function finRecList(list) {
    if (!list.length) return '';
    return `<ul class="fin-recs">${list.sort((a, b) => String(a.received_on).localeCompare(String(b.received_on))).map((r) => `<li><span>Recebi em ${r.received_on ? dmy(r.received_on) : 'data não informada'}</span><b>${money(r.amount)}</b><button type="button" class="icon-btn sm" data-action="fin-rec-date" data-id="${r.id}" aria-label="Alterar a data do recebimento de ${money(r.amount)}" title="Alterar data">${icon('calendar', 14)}</button><button type="button" class="icon-btn sm" data-action="fin-rec-del" data-id="${r.id}" aria-label="Remover recebimento de ${money(r.amount)}">${icon('x', 14)}</button></li>`).join('')}</ul>`;
  }
  // Uma pessoa dentro de uma compra: valor calculado, status e botão "Pagou"
  function finPersonRow(it, x, sp, m) {
    const rest = round2(sp.amount - sp.got), done = rest <= REC_TOL, l = x.l, nm = esc(sp.name);
    const recs = S.finRecs.filter((r) => r.line_id === l.id && r.month === m && (r.person || l.payer) === sp.name);
    const d = `data-id="${it.id}" data-line="${l.id}" data-person="${nm}" data-month="${m}"`;
    return `<div class="fin-person ${done ? 'paid' : ''}">
      <span class="fin-ico fin-av" style="--c:var(--fin-3)">${esc(String(sp.name || '?').trim().charAt(0).toUpperCase())}</span>
      <div class="fin-person-main"><div class="fin-person-h"><b>${nm}</b><span class="fin-amt">${money(sp.amount)}</span></div>
        <small>${done ? 'Pagou a parte dela' : sp.got > 0 ? `Pagou ${money(sp.got)} · falta ${money(rest)}` : 'Ainda não pagou'}</small>${finRecList(recs)}</div>
      ${done ? '<span class="fin-pill ok">Pagou</span>' : `<div class="fin-person-btns"><button type="button" class="btn sm primary" data-action="fin-pay-split" ${d}>Marcar como pago</button><button type="button" class="btn sm ghost" data-action="fin-rec-new" ${d}>Pagou parte</button></div>`}
    </div>`;
  }
  // Linha de uma compra do cartão (pode ser dividida com várias pessoas)
  function finLineRow(x, it, m) {
    const l = x.l, nTxt = l.installments ? `parcela ${x.n}/${l.installments}` : 'todo mês';
    return `<div class="fin-line">
      <button type="button" class="fin-main" data-action="fin-line-edit" data-id="${l.id}" aria-label="Editar ${esc(l.name)}">
        <span class="fin-txt"><b>${esc(l.name)}</b><small>${nTxt}${x.other ? ` · dividida com ${plural(x.splits.length, 'pessoa', 'pessoas')}` : ''}</small></span>
        <span class="fin-amt">${money(x.amount)}</span></button>
      ${x.other ? `<div class="fin-split-view"><div class="fin-mine"><span>Você paga</span><b>${money(x.mine)}</b></div>${x.splits.map((sp) => finPersonRow(it, x, sp, m)).join('')}</div>`
        : `<div class="fin-line-s"><button type="button" class="link-btn" data-action="fin-line-edit" data-id="${l.id}">Dividir com alguém</button></div>`}
    </div>`;
  }
  // Modelo antigo: parte fixa de uma pessoa na fatura inteira
  function finShareRow(x, it, m) {
    const l = x.l;
    return `<div class="fin-line"><button type="button" class="fin-main" data-action="fin-line-edit" data-id="${l.id}" aria-label="Editar a parte de ${esc(l.payer)}">
      <span class="fin-txt"><b>${esc(l.payer)}</b><small>${x.pct ? `${x.pctValue}% da fatura` : 'valor fixo por mês'}</small></span><span class="fin-amt">${money(x.amount)}</span></button>
      <div class="fin-split-view">${finPersonRow(it, x, x.splits[0], m)}</div></div>`;
  }
  function finDetailCard(it) {
    const m = S.finMonth, e = finEntries(m).find((x) => x.it.id === it.id);
    const outs = finLinesOf(it.id).filter((l) => !finLineOcc(l, m));
    const total = e ? e.amount : 0, o = e ? e.others : { total: 0, got: 0, count: 0 }, ls = e ? e.lines : [];
    const shares = ls.filter((x) => x.share), buy = ls.filter((x) => !x.share), people = finPeople(ls);
    const manual = e && e.pay && e.pay.amount != null && buy.length;
    return `${finBack(it)}
      <div class="page-head"><div><h1>${esc(it.name)}</h1><p class="sub">Cartão · vence dia ${it.due_day || 1}</p></div>${finMonthNav()}</div>
      <div class="fin-sum" role="list">
        ${finCard('hero', 'Fatura do mês', e && e.unset ? 'A informar' : money(total), e ? (e.paid ? `Fatura paga${finDateOf(e.pay) ? ` em ${dmy(finDateOf(e.pay))}` : ''}` : finSched(e.pay) ? finSchedText(finSched(e.pay)) : 'Ainda não paguei') : 'Sem fatura neste mês')}
        ${finCard('', 'Minha parte', money(total - o.total), 'o que sai do meu bolso')}
        ${finCard('', 'Outras pessoas', money(o.total), o.count ? `recebi ${money(o.got)} · falta ${money(Math.max(0, o.total - o.got))}` : 'ninguém divide comigo')}
      </div>
      ${e ? `<div class="fin-actions"><button type="button" class="btn ${e.paid ? '' : 'primary'} sm" data-action="fin-toggle" data-id="${it.id}" aria-pressed="${e.paid}">${e.paid ? 'Desmarcar fatura paga' : 'Marcar fatura como paga'}</button><button type="button" class="btn sm" data-action="fin-date" data-id="${it.id}">${icon('calendar', 15)}${e.paid ? 'Alterar data' : finSched(e.pay) ? 'Alterar agendamento' : 'Agendar'}</button><button type="button" class="btn sm" data-action="fin-pay" data-id="${it.id}">${buy.length ? 'Ajustar valor da fatura' : 'Informar valor da fatura'}</button>${manual ? `<button type="button" class="btn sm ghost" data-action="fin-pay-clear" data-id="${it.id}">Usar a soma das compras</button>` : ''}</div>` : ''}
      ${people.length ? `<div class="section-title"><span>Quem me deve este mês</span></div><div class="fin-owe">${people.map((pp) => `<div class="fin-owe-row"><span class="fin-ico fin-av" style="--c:var(--fin-3)">${esc(String(pp.name || '?').trim().charAt(0).toUpperCase())}</span><div class="fin-person-main"><div class="fin-person-h"><b>${esc(pp.name)}</b><span class="fin-amt">${money(pp.total)}</span></div><small>${pp.rest <= REC_TOL ? 'Pagou tudo' : pp.got > REC_TOL ? `Pagou ${money(pp.got)} · falta ${money(pp.rest)}` : `Falta receber ${money(pp.rest)}`}</small>${finBar(finPct(pp.got, pp.total), `Recebido de ${pp.name}`)}</div>${pp.rest <= REC_TOL ? '<span class="fin-pill ok">Pagou</span>' : `<button type="button" class="btn sm primary" data-action="fin-person-paid" data-id="${it.id}" data-person="${esc(pp.name)}" data-month="${m}">Marcar como pago</button>`}</div>`).join('')}</div>` : ''}
      <div class="section-title"><span>Compras e parcelas</span><button type="button" class="btn primary sm" data-action="fin-line-new" data-id="${it.id}">${icon('plus', 16)}Compra</button></div>
      ${buy.length ? `<div class="fin-lines">${buy.map((x) => finLineRow(x, it, m)).join('')}</div>` : '<div class="card empty sm"><p>Sem compras neste mês. Adicione cada compra ou parcelamento (ex.: Renner R$ 100) e divida com quem paga junto: você escolhe quanto cada pessoa paga. Ou informe só o valor da fatura.</p></div>'}
      ${shares.length ? `<details class="fin-fold"><summary>Partes da fatura (modelo antigo)<span>${shares.length}</span></summary><div class="fin-lines">${shares.map((x) => finShareRow(x, it, m)).join('')}</div></details>` : ''}
      ${outs.length ? `<div class="section-title"><span>Fora deste mês</span></div><div class="fin-lines">${outs.map((l) => { const f = monthIdx(l.start_month) > monthIdx(m); return `<button type="button" class="fin-main fin-off" data-action="fin-line-edit" data-id="${l.id}"><span class="fin-txt"><b>${esc(isShare(l) ? `Parte de ${l.payer}` : l.name)}</b><small>${f ? `Começa em ${esc(monthLabel(l.start_month))}` : `Encerrado em ${esc(monthLabel(addMonths(l.start_month, (l.installments || 1) - 1)))}`}</small></span><span class="fin-amt">${l.note === 'sharepct' ? `${l.amount}%` : money(l.amount)}</span></button>`; }).join('')}</div>` : ''}`;
  }
  function finRecvMonthCard(it, x, cur) {
    const pay = finPay(it.id, x.m), sch = x.paid ? '' : finSched(pay), on = x.paid && pay && pay.paid ? finDateOf(pay) : '';
    const rest = Math.max(0, x.amount - x.got), late = !x.paid && (sch ? sch < ymd(new Date()) : x.m < cur), future = x.m > cur;
    const tag = x.paid ? 'Recebido' : late ? 'Atrasado' : sch ? 'Agendado' : x.got > 0 ? 'Recebi parte' : future ? 'A vencer' : 'Neste mês';
    const cls = x.paid ? 'ok' : late ? 'late' : x.got > 0 || sch ? 'part' : '';
    const dateBtn = x.paid && !(pay && pay.paid) ? '' : `<button type="button" class="btn sm ghost" data-action="fin-date" data-id="${it.id}" data-month="${x.m}">${icon('calendar', 15)}${x.paid ? 'Alterar data' : sch ? 'Alterar agendamento' : 'Agendar'}</button>`;
    const subs = [];
    if (x.base > 0) subs.push(`<div class="fin-sub"><span>${it.installments === 1 ? 'Valor combinado' : 'Valor do mês'}</span><b>${money(x.base)}</b><button type="button" class="icon-btn sm" data-action="fin-pay" data-id="${it.id}" data-month="${x.m}" aria-label="Alterar o valor de ${esc(monthLabel(x.m))}">${icon('edit', 14)}</button></div>`);
    x.extras.forEach((l) => subs.push(`<div class="fin-sub"><span>${l.note === 'bonus' ? 'Bônus' : 'Valor em aberto'}${l.name && l.name !== 'Bônus' && l.name !== 'Mês em aberto' ? ` · ${esc(l.name)}` : ''}</span><b>${money(l.amount)}</b><button type="button" class="icon-btn sm" data-action="fin-line-edit" data-id="${l.id}" aria-label="Editar ${esc(l.name)}">${icon('edit', 14)}</button></div>`));
    return `<div class="fin-line ${x.paid ? 'paid' : ''} ${x.m === cur ? 'now' : ''}">
      <div class="fin-line-h"><span class="fin-txt"><b>${esc(monthLabel(x.m))}</b><small>${x.paid ? (on ? `Recebido em ${dmy(on)}` : 'Recebido por completo') : `Recebi ${money(x.got)} · falta ${money(rest)}${sch ? ` · ${finSchedText(sch).toLowerCase()}` : ''}`}</small></span><span class="fin-pill ${cls}">${tag}</span><span class="fin-amt in">${money(x.amount)}</span></div>
      <div class="fin-subs">${subs.join('')}</div>
      <div class="fin-line-b">${finBar(finPct(x.got, x.amount), `Recebido em ${monthLabel(x.m)}`)}
        ${x.paid && !dateBtn ? '' : `<div class="fin-line-s">${dateBtn || '<span></span>'}${x.paid ? '' : `<button type="button" class="btn sm" data-action="fin-rec-new" data-id="${it.id}" data-month="${x.m}">Recebi deste mês</button>`}</div>`}
        ${finRecList(S.finRecs.filter((r) => r.item_id === it.id && !r.line_id && r.month === x.m))}</div>
    </div>`;
  }
  function finDetailRecv(it) {
    const st = finRecvStats(it), cur = monthKey(new Date());
    const open = st.ms.filter((x) => x.m <= cur && !x.paid), fut = st.ms.filter((x) => x.m > cur && !x.paid), done = st.ms.filter((x) => x.paid);
    const fold = (title, list) => (list.length ? `<details class="fin-fold"><summary>${title}<span>${list.length}</span></summary><div class="fin-lines">${list.map((x) => finRecvMonthCard(it, x, cur)).join('')}</div></details>` : '');
    return `${finBack(it)}
      <div class="page-head"><div><h1>${esc(it.name)}</h1><p class="sub">${finRecvKind(it)} · ${money(it.amount)}${it.installments === 1 ? '' : ' por mês'}${it.start_month ? ` · desde ${esc(monthLabel(it.start_month))}` : ''}</p></div></div>
      <div class="fin-sum" role="list">
        ${finCard('hero', 'Falta receber', money(st.open), st.open > 0 ? 'vencido e ainda não recebido' : 'tudo em dia')}
        ${finCard('', 'Já recebi', money(st.got), `de ${money(st.total)} previstos`)}
      </div>${finBar(finPct(st.got, st.total), `Recebido de ${it.name}`)}
      <div class="fin-actions">
        <button type="button" class="btn primary" data-action="fin-rec-new" data-id="${it.id}">Recebi um valor</button>
        <button type="button" class="btn" data-action="fin-extra-new" data-id="${it.id}" data-value="month">${icon('plus', 16)}Mês em aberto</button>
        <button type="button" class="btn" data-action="fin-extra-new" data-id="${it.id}" data-value="bonus">${icon('plus', 16)}Bônus</button>
      </div>
      <div class="section-title"><span>Em aberto</span></div>
      ${open.length ? `<div class="fin-lines">${open.map((x) => finRecvMonthCard(it, x, cur)).join('')}</div>` : '<div class="card empty sm"><p>Nada em aberto. Se vier um valor extra ou um mês atrasado, use "Bônus" ou "Mês em aberto".</p></div>'}
      ${fold('Próximos meses', fut)}${fold('Já recebidos', done)}`;
  }
  const finDetail = (it) => (it.kind === 'card' ? finDetailCard(it) : it.kind === 'receivable' ? finDetailRecv(it) : financeView());

  /* ---------- diálogos ---------- */
  function finRecvDialog(it) {
    const once = !!(it && it.installments === 1);
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${it ? 'Editar' : 'Novo'} valor a receber">
      <h2>${it ? 'Editar' : 'Novo'} valor a receber</h2>
      <form data-form="finrecv" data-id="${it ? it.id : ''}">
        <div class="field"><label for="fn-name">De quem ou o quê</label><input class="input" id="fn-name" name="name" value="${esc(it ? it.name : '')}" placeholder="Ex.: Pensão, Cliente Duo" required maxlength="60"></div>
        <div class="field"><span class="lbl">Como você recebe?</span>
          <div class="fin-choice" role="radiogroup" aria-label="Como você recebe?">
            <label class="fin-opt"><input type="radio" name="mode" value="monthly" ${once ? '' : 'checked'}><span><b>Todo mês</b><small>Se repete, como pensão ou mensalidade</small></span></label>
            <label class="fin-opt"><input type="radio" name="mode" value="once" ${once ? 'checked' : ''}><span><b>Só uma vez</b><small>Um valor único</small></span></label>
          </div></div>
        <div class="split">
          <div class="field"><label for="fn-amt">Valor (R$)</label><input class="input" id="fn-amt" name="amount" inputmode="decimal" value="${it && it.amount ? String(it.amount).replace('.', ',') : ''}" placeholder="0,00" required></div>
          <div class="field"><label for="fn-start">Do mês de</label><input class="input" id="fn-start" name="start_month" type="month" value="${esc(it && it.start_month ? it.start_month : monthKey(new Date()))}" required></div>
        </div>
        <div class="note" id="fn-amt-hint" style="margin-top:-6px">${once ? 'Valor total que você tem a receber.' : 'Valor de cada mês.'}</div>
        <div class="split">
          <div class="field"><label for="fn-day">Dia que costuma cair</label><input class="input" id="fn-day" name="due_day" type="number" min="1" max="31" value="${it && it.due_day ? it.due_day : 10}" required></div>
          <div class="field" id="fn-inst-wrap" ${once ? 'hidden' : ''}><label for="fn-inst">Por quantos meses?</label><input class="input" id="fn-inst" name="installments" type="number" min="2" max="600" value="${it && it.installments > 1 ? it.installments : ''}" placeholder="Sem fim"></div>
        </div>
        <div class="note">Depois de salvar, abra o item para registrar o que já recebeu (mesmo aos poucos), adicionar bônus ou meses em aberto.</div>
        <div class="acts">${it ? `<div class="r"><button type="button" class="btn ghost" data-action="fin-end" data-id="${it.id}">Encerrar neste mês</button><button type="button" class="btn danger ghost" data-action="fin-delete" data-id="${it.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${it ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('fn-name'); if (i) i.focus(); }, 30);
  }
  function finRecvSubmit(form) {
    const f = new FormData(form), old = finItem(form.dataset.id), name = String(f.get('name')).trim(), amount = parseMoney(f.get('amount'));
    if (!name) return;
    if (amount == null || amount <= 0) { toast('Informe um valor válido', 'error'); return; }
    const inst = parseInt(f.get('installments'), 10);
    const row = {
      ...(old || { id: uid(), created_at: nowISO(), note: '' }),
      kind: 'receivable', name, amount,
      due_day: clamp(parseInt(f.get('due_day'), 10) || 10, 1, 31),
      start_month: String(f.get('start_month') || monthKey(new Date())),
      installments: f.get('mode') === 'once' ? 1 : inst > 1 ? clamp(inst, 2, 600) : null
    };
    finSave(row);
    closeOverlay();
    if (!old) { S.finTab = 'recv'; location.hash = `#/financas/item/${row.id}`; } else render();
    toast(old ? 'Alterações salvas' : 'Adicionado. Agora registre o que já recebeu');
  }
  function finExtraDialog(itemId, kind, l) {
    const it = finItem(itemId);
    if (!it) return;
    const k = l ? (l.note === 'bonus' ? 'bonus' : 'month') : kind, bonus = k === 'bonus';
    const mdef = l ? l.start_month : bonus ? monthKey(new Date()) : addMonths(monthKey(new Date()), -1);
    const dflt = bonus ? 'Bônus' : 'Mês em aberto', nm = l && l.name !== dflt ? l.name : '';
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${bonus ? 'Bônus' : 'Mês em aberto'}">
      <h2>${l ? 'Editar' : 'Adicionar'}: ${bonus ? 'bônus' : 'mês em aberto'}</h2>
      <form data-form="finextra" data-item="${it.id}" data-id="${l ? l.id : ''}" data-note="${k}">
        <div class="split">
          <div class="field"><label for="fx-month">${bonus ? 'Veio em qual mês?' : 'De qual mês é?'}</label><input class="input" id="fx-month" name="month" type="month" value="${esc(mdef)}" required></div>
          <div class="field"><label for="fx-amt">Valor (R$)</label><input class="input" id="fx-amt" name="amount" inputmode="decimal" value="${l && l.amount ? String(l.amount).replace('.', ',') : ''}" placeholder="0,00" required></div>
        </div>
        <div class="field"><label for="fx-name">Descrição (opcional)</label><input class="input" id="fx-name" name="name" value="${esc(nm)}" placeholder="${bonus ? 'Ex.: 13º, hora extra' : 'Ex.: parte que faltou'}" maxlength="60"></div>
        <div class="note">${bonus ? 'Valor extra além do combinado. Soma ao que falta receber.' : 'Um valor que ficou em aberto de outro mês. Soma ao que falta receber.'}</div>
        <div class="acts">${l ? `<div class="r"><button type="button" class="btn danger ghost" data-action="fin-line-delete" data-id="${l.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${l ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('fx-amt'); if (i) i.focus(); }, 30);
  }
  function finExtraSubmit(form) {
    const f = new FormData(form), it = finItem(form.dataset.item), old = S.finLines.find((x) => x.id === form.dataset.id), note = form.dataset.note === 'bonus' ? 'bonus' : 'month';
    const amount = parseMoney(f.get('amount'));
    if (!it) return;
    if (amount == null || amount <= 0) { toast('Informe um valor válido', 'error'); return; }
    finSaveLine({
      ...(old || { id: uid(), item_id: it.id, created_at: nowISO(), payer: '' }),
      name: String(f.get('name') || '').trim() || (note === 'bonus' ? 'Bônus' : 'Mês em aberto'), amount, note,
      start_month: String(f.get('month') || monthKey(new Date())), installments: 1
    });
    closeOverlay(); render(); toast(old ? 'Alterações salvas' : 'Adicionado');
  }
  function finShareDialog(itemId, l) {
    const it = finItem(itemId);
    if (!it) return;
    const people = [...new Set(S.finLines.map((x) => (x.payer || '').trim()).filter(Boolean))], pct = !!(l && l.note === 'sharepct');
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${l ? 'Editar parte' : 'Nova pessoa'}">
      <h2>${l ? 'Editar parte de ' + esc(l.payer) : 'Quem paga comigo'}</h2>
      <form data-form="finshare" data-item="${it.id}" data-id="${l ? l.id : ''}">
        <div class="field"><label for="fs-name">Nome da pessoa</label><input class="input" id="fs-name" name="payer" list="fs-people" value="${esc(l ? l.payer : '')}" placeholder="Ex.: Ana" required maxlength="40" autocomplete="off"><datalist id="fs-people">${people.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>
        <div class="field"><label for="fs-amt">Quanto ela paga por mês</label>
          <div class="fin-amt-row"><input class="input" id="fs-amt" name="amount" inputmode="decimal" value="${l && l.amount ? String(l.amount).replace('.', ',') : ''}" placeholder="0,00" required>
            <select class="select" name="unit" aria-label="Tipo de valor"><option value="brl" ${pct ? '' : 'selected'}>R$</option><option value="pct" ${pct ? 'selected' : ''}>% da fatura</option></select></div></div>
        <div class="split">
          <div class="field"><label for="fs-start">A partir de</label><input class="input" id="fs-start" name="start_month" type="month" value="${esc(l && l.start_month ? l.start_month : S.finMonth)}" required></div>
          <div class="field"><label for="fs-inst">Por quantos meses?</label><input class="input" id="fs-inst" name="installments" type="number" min="1" max="600" value="${l && l.installments ? l.installments : ''}" placeholder="Sem fim"></div>
        </div>
        <div class="note">Mudar o valor vale para todos os meses. Para mudar só daqui para frente, encerre esta parte e crie outra.</div>
        <div class="acts">${l ? `<div class="r"><button type="button" class="btn ghost" data-action="fin-line-end" data-id="${l.id}">Encerrar neste mês</button><button type="button" class="btn danger ghost" data-action="fin-line-delete" data-id="${l.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${l ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('fs-name'); if (i) i.focus(); }, 30);
  }
  function finShareSubmit(form) {
    const f = new FormData(form), it = finItem(form.dataset.item), old = S.finLines.find((x) => x.id === form.dataset.id);
    const payer = String(f.get('payer')).trim(), amount = parseMoney(f.get('amount')), pct = f.get('unit') === 'pct', inst = parseInt(f.get('installments'), 10);
    if (!it || !payer) return;
    if (amount == null || amount <= 0 || (pct && amount > 100)) { toast(pct ? 'Informe uma porcentagem entre 1 e 100' : 'Informe um valor válido', 'error'); return; }
    finSaveLine({
      ...(old || { id: uid(), item_id: it.id, created_at: nowISO() }),
      name: `Parte de ${payer}`, payer, amount, note: pct ? 'sharepct' : 'share',
      start_month: String(f.get('start_month') || S.finMonth), installments: inst > 0 ? clamp(inst, 1, 600) : null
    });
    closeOverlay(); render(); toast(old ? 'Alterações salvas' : 'Adicionado');
  }
  const finSplitRow = (sp) => `<div class="fin-split-row"><input class="input" name="sp_name" list="fl-payers" value="${esc(sp ? sp.n : '')}" placeholder="Nome" aria-label="Nome da pessoa" autocomplete="off" maxlength="40"><input class="input" name="sp_val" inputmode="decimal" value="${sp && sp.v ? String(sp.v).replace('.', ',') : ''}" placeholder="0,00" aria-label="Quanto ela paga por parcela"><select class="select" name="sp_unit" aria-label="Tipo de valor"><option value="brl" ${sp && sp.pct ? '' : 'selected'}>R$</option><option value="pct" ${sp && sp.pct ? 'selected' : ''}>%</option></select><button type="button" class="icon-btn" data-action="fin-split-del" aria-label="Remover pessoa">${icon('x', 16)}</button></div>`;
  function finSplitPreview() {
    const f = document.querySelector('[data-form="finline"]'), out = document.getElementById('fl-mine');
    if (!f || !out) return;
    const a = parseMoney(f.querySelector('#fl-amt').value) || 0, rows = [...f.querySelectorAll('.fin-split-row')];
    let sum = 0;
    rows.forEach((r) => { const v = parseMoney(r.querySelector('[name=sp_val]').value) || 0; sum += r.querySelector('[name=sp_unit]').value === 'pct' ? (a * v) / 100 : v; });
    sum = round2(sum);
    const bad = sum > a + REC_TOL;
    out.className = 'fin-mine-prev' + (bad ? ' err' : '');
    out.textContent = !rows.length ? '' : bad ? `A soma das pessoas (${money(sum)}) passa do valor da parcela.` : `Você fica com ${money(a - sum)} · outras pessoas ${money(sum)} por parcela.`;
  }
  function finLineDialog(itemId, l) {
    const it = finItem(itemId);
    if (!it) return;
    const people = [...new Set([...S.finLines.map((x) => (x.payer || '').trim()), ...S.finLines.flatMap((x) => (x.splits || []).map((sp) => sp.n))].filter(Boolean))];
    const sps = l ? finSplitsOf(l) : [];
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${l ? 'Editar compra' : 'Nova compra'}">
      <h2>${l ? 'Editar compra' : 'Nova compra no cartão'}</h2>
      <form data-form="finline" data-item="${it.id}" data-id="${l ? l.id : ''}">
        <div class="field"><label for="fl-name">Descrição</label><input class="input" id="fl-name" name="name" value="${esc(l ? l.name : '')}" placeholder="Ex.: Renner em 3x" required maxlength="80"></div>
        <div class="split">
          <div class="field"><label for="fl-amt">Valor da parcela (R$)</label><input class="input" id="fl-amt" name="amount" inputmode="decimal" value="${l && l.amount ? String(l.amount).replace('.', ',') : ''}" placeholder="0,00" required></div>
          <div class="field"><label for="fl-inst">Parcelas</label><input class="input" id="fl-inst" name="installments" type="number" min="1" max="600" value="${l && l.installments ? l.installments : ''}" placeholder="Todo mês"></div>
        </div>
        <div class="field"><label for="fl-start">Começa em</label><input class="input" id="fl-start" name="start_month" type="month" value="${esc(l && l.start_month ? l.start_month : S.finMonth)}" required></div>
        <fieldset class="fin-splits"><legend>Dividir com outras pessoas (opcional)</legend>
          <div id="fl-splits">${sps.map(finSplitRow).join('')}</div>
          <datalist id="fl-payers">${people.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
          <div><button type="button" class="btn sm" data-action="fin-split-add">${icon('plus', 16)}Adicionar pessoa</button></div>
          <div class="fin-mine-prev" id="fl-mine" aria-live="polite"></div>
        </fieldset>
        <div class="note">Valor por parcela, em R$ ou %. O que sobra fica com você. Parcelas vazias = todo mês, sem data final.</div>
        <div class="acts">${l ? `<div class="r"><button type="button" class="btn ghost" data-action="fin-line-end" data-id="${l.id}">Encerrar neste mês</button><button type="button" class="btn danger ghost" data-action="fin-line-delete" data-id="${l.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${l ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
    finSplitPreview();
    setTimeout(() => { const i = document.getElementById('fl-name'); if (i) i.focus(); }, 30);
  }
  function finLineSubmit(form) {
    const f = new FormData(form), it = finItem(form.dataset.item), old = S.finLines.find((x) => x.id === form.dataset.id);
    const name = String(f.get('name')).trim(), amount = parseMoney(f.get('amount')), inst = parseInt(f.get('installments'), 10);
    if (!it || !name) return;
    if (amount == null || amount <= 0) { toast('Informe um valor válido', 'error'); return; }
    const names = f.getAll('sp_name'), vals = f.getAll('sp_val'), units = f.getAll('sp_unit'), splits = [];
    for (let i = 0; i < names.length; i++) {
      const n = String(names[i]).trim(), v = parseMoney(vals[i]), pct = units[i] === 'pct';
      if (!n && (v == null || v <= 0)) continue;
      if (!n) { toast('Informe o nome da pessoa', 'error'); return; }
      if (v == null || v <= 0 || (pct && v > 100)) { toast(pct ? `Informe uma porcentagem de 1 a 100 para ${n}` : `Informe quanto ${n} paga`, 'error'); return; }
      splits.push({ n, v, pct });
    }
    const sum = splits.reduce((t, sp) => t + (sp.pct ? (amount * sp.v) / 100 : sp.v), 0);
    if (sum > amount + REC_TOL) { toast('A soma das pessoas passa do valor da parcela', 'error'); return; }
    if (old && (old.payer || '').trim()) S.finRecs.filter((r) => r.line_id === old.id && !r.person).forEach((r) => { r.person = old.payer.trim(); persist('finance_receipts', r); });
    finSaveLine({
      ...(old || { id: uid(), item_id: it.id, created_at: nowISO(), note: '' }),
      name, amount, payer: '', splits,
      start_month: String(f.get('start_month') || S.finMonth), installments: inst > 0 ? clamp(inst, 1, 600) : null
    });
    closeOverlay(); render(); toast(old ? 'Alterações salvas' : 'Adicionado');
  }
  // Recebimento: de uma pessoa do cartão (line + person) ou de um "a receber" (sem mês = abate do mais antigo)
  function finRecDialog(itemId, month, lineId, person) {
    const it = finItem(itemId);
    if (!it) return;
    const l = lineId ? S.finLines.find((x) => x.id === lineId) : null;
    let rest, ctx, title, who = person || '';
    if (l) {
      const x = finCardLines(it, month).find((y) => y.l.id === l.id), sp = x && (x.splits.find((z) => z.name === who) || x.splits[0]);
      who = sp ? sp.name : who; rest = sp ? Math.max(0, sp.amount - sp.got) : 0; ctx = `${l.name} · ${monthLabel(month)}`; title = `Recebi de ${esc(who)}`;
    } else {
      const ms = finRecvMonths(it, monthKey(new Date())).filter((x) => !month || x.m === month);
      rest = ms.reduce((n, x) => n + Math.max(0, x.amount - x.got), 0);
      ctx = month ? monthLabel(month) : 'abate do mês mais antigo para o mais novo'; title = month ? `Recebi de ${esc(monthLabel(month))}` : 'Recebi um valor';
    }
    rest = round2(rest);
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${title}">
      <h2>${title}</h2>
      <form data-form="finrec" data-item="${it.id}" data-line="${l ? l.id : ''}" data-month="${month || ''}" data-person="${esc(who)}">
        <div class="note" style="margin:0 0 12px">${esc(l ? ctx : `${it.name} · ${ctx}`)}</div>
        <div class="split">
          <div class="field"><label for="fr-amt">Quanto recebi (R$)</label><input class="input" id="fr-amt" name="amount" inputmode="decimal" value="${month || l ? (rest ? String(rest).replace('.', ',') : '') : ''}" placeholder="0,00" required></div>
          <div class="field"><label for="fr-date">Em que dia</label><input class="input" id="fr-date" name="received_on" type="date" value="${ymd(new Date())}" required></div>
        </div>
        ${rest ? `<div class="note">Falta receber ${money(rest)}. <button type="button" class="link-btn" data-action="fin-fill" data-value="${String(rest).replace('.', ',')}">Receber tudo</button></div>` : ''}
        <div class="note">Pode ser só uma parte. O restante continua em aberto.</div>
        <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Registrar</button></div></div>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('fr-amt'); if (i) { i.focus(); i.select(); } }, 30);
  }
  function finRecSubmit(form) {
    const f = new FormData(form), it = finItem(form.dataset.item), v = parseMoney(f.get('amount')), line = form.dataset.line || null, month = form.dataset.month || '', person = form.dataset.person || null;
    if (!it || v == null || v <= 0) { toast('Informe um valor válido', 'error'); return; }
    const on = String(f.get('received_on') || ymd(new Date()));
    if (line) {
      const x = finCardLines(it, month).find((y) => y.l.id === line), sp = x && x.splits.find((z) => z.name === person), open = sp ? sp.amount - sp.got : 0;
      if (v > open + REC_TOL) { toast(`O valor passa do que falta (${money(open)})`, 'error'); return; }
      finAddReceipt(it.id, line, person, month, v, on);
    } else {
      const ms = finRecvMonths(it, monthKey(new Date())).filter((x) => x.amount - x.got > REC_TOL && (!month || x.m === month));
      const open = ms.reduce((n, x) => n + x.amount - x.got, 0);
      if (v > open + REC_TOL) { toast(`O valor passa do que falta (${money(open)}). Se veio a mais, adicione um bônus.`, 'error'); return; }
      let left = v;
      for (const x of ms) { if (left <= REC_TOL) break; const take = Math.min(left, x.amount - x.got); finAddReceipt(it.id, null, null, x.m, take, on); left -= take; }
    }
    closeOverlay(); render(); toast('Recebimento registrado');
  }

  // Data de um mês: já paguei/recebi (hoje ou antes) ou agendar
  function finDateDialog(id, month) {
    const it = finItem(id);
    if (!it) return;
    const m = month || S.finMonth, pay = finPay(id, m), isIn = it.kind === 'receivable', today = ymd(new Date());
    if (isIn && !(pay && pay.paid) && finRecvMonth(it, m).paid) {
      const recs = S.finRecs.filter((r) => r.item_id === id && !r.line_id && r.month === m);
      if (recs.length === 1) { finRecDateDialog(recs[0].id); return; }
      S.finMonth = m; location.hash = `#/financas/item/${id}`; toast('Altere a data em cada recebimento, em "Já recebidos"'); return;
    }
    const e = finEntries(m).find((x) => x.it.id === id), paid = !!(pay && pay.paid), cur = finDateOf(pay);
    const due = `${m}-${String(e ? e.day : clamp(it.due_day || 1, 1, 28)).padStart(2, '0')}`;
    const done = paid || (!cur && due <= today), val = cur || (done ? today : due);
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Data de ${esc(it.name)}">
      <h2>${esc(it.name)}</h2>
      <form data-form="findate" data-id="${it.id}" data-month="${m}">
        <div class="note" style="margin:0 0 12px">${esc(monthLabel(m))}</div>
        <div class="field"><span class="lbl">Situação</span>
          <div class="fin-choice" role="radiogroup" aria-label="Situação">
            <label class="fin-opt"><input type="radio" name="state" value="done" ${done ? 'checked' : ''}><span><b>${isIn ? 'Já recebi' : 'Já paguei'}</b><small>Informe o dia certo</small></span></label>
            <label class="fin-opt"><input type="radio" name="state" value="sched" ${done ? '' : 'checked'}><span><b>Agendar</b><small>${isIn ? 'Dia em que vou receber' : 'Dia em que vou pagar'}</small></span></label>
          </div></div>
        <div class="field"><label for="fd-date">Data</label><input class="input" id="fd-date" name="date" type="date" value="${val}" required></div>
        <div class="note">Vale só para este mês.</div>
        <div class="acts">${cur ? `<button type="button" class="btn ghost" data-action="fin-date-clear" data-id="${it.id}" data-month="${m}">${paid ? (isIn ? 'Desmarcar recebido' : 'Desmarcar pago') : 'Remover agendamento'}</button>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('fd-date'); if (i) i.focus(); }, 30);
  }
  function finDateSubmit(form) {
    const f = new FormData(form), it = finItem(form.dataset.id), d = String(f.get('date') || ''), paid = f.get('state') === 'done';
    if (!it || !d) return;
    if (paid && d > ymd(new Date())) { toast('Essa data ainda não chegou. Escolha "Agendar"', 'error'); return; }
    finSetPay(it, form.dataset.month, { paid, paid_at: finDayISO(d) });
    closeOverlay(); render(); toast(paid ? 'Data salva' : `${finSchedText(d)}`);
  }
  function finRecDateDialog(recId) {
    const r = S.finRecs.find((x) => x.id === recId), it = r && finItem(r.item_id);
    if (!it) return;
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Data do recebimento">
      <h2>Data do recebimento</h2>
      <form data-form="finrecdate" data-id="${r.id}">
        <div class="note" style="margin:0 0 12px">${esc(r.person ? `${r.person} · ${it.name}` : it.name)} · ${money(r.amount)}</div>
        <div class="field"><label for="frd-date">Em que dia recebi</label><input class="input" id="frd-date" name="received_on" type="date" value="${esc(r.received_on || ymd(new Date()))}" max="${ymd(new Date())}" required></div>
        <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('frd-date'); if (i) i.focus(); }, 30);
  }
  function finRecDateSubmit(form) {
    const r = S.finRecs.find((x) => x.id === form.dataset.id), on = String(new FormData(form).get('received_on') || '');
    if (!r || !on) return;
    r.received_on = on;
    persist('finance_receipts', r);
    closeOverlay(); render(); toast('Data salva');
  }

  function finKindSheet() {
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay sheet-bg" data-action="close-overlay-bg"><div class="sheet" role="dialog" aria-label="O que adicionar">
      <div class="sheet-title">O que adicionar?</div>
      ${['bill', 'card', 'debt', 'receivable', 'account', 'saving', 'meal'].map((k) => `<button type="button" class="nav-item" data-action="fin-new" data-value="${k}"><span class="nav-ico">${icon(FIN[k].ico)}</span><span class="grow">${FIN[k].label}</span></button>`).join('')}</div></div>`;
  }
  function finDialog(kind, it) {
    const k = it ? it.kind : kind, acc = k === 'account' || k === 'saving' || k === 'meal';
    if (k === 'receivable') { finRecvDialog(it); return; }
    const dueLbl = k === 'receivable' ? 'Dia do recebimento' : 'Dia do vencimento';
    const hint = { bill: 'Valor fixo que se repete todo mês.', card: 'Valor habitual é opcional. Depois de criar, abra o cartão para detalhar os lançamentos (compras parceladas, contas de outras pessoas).', debt: 'Informe o valor da parcela e quantas parcelas faltam desde o mês inicial.', receivable: 'Valor de cada parcela. Depois de criar, abra o item para registrar o que já recebeu, mesmo em partes. Para valor único, use 1 mês.', account: 'O saldo é atualizado por você, quando quiser.', saving: 'Informe quanto já está guardado. Atualize o valor quando guardar mais ou retirar.', meal: 'Informe o saldo atual do vale. Depois use “Entrou crédito” e “Gastei” para atualizar. Não conta como dinheiro recebido nem entra no saldo das contas.' }[k];
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${it ? 'Editar' : 'Novo'}: ${FIN[k].label}">
      <h2>${it ? 'Editar' : 'Novo'}: ${FIN[k].label.toLowerCase()}</h2>
      <form data-form="finance" data-id="${it ? it.id : ''}" data-kind="${k}">
        <div class="field"><label for="fn-name">Nome</label><input class="input" id="fn-name" name="name" value="${esc(it ? it.name : '')}" placeholder="${{ bill: 'Ex.: Internet', card: 'Ex.: Nubank', debt: 'Ex.: Financiamento', receivable: 'Ex.: Cliente Duo', account: 'Ex.: Conta corrente', saving: 'Ex.: Reserva de emergência', meal: 'Ex.: Alelo, Sodexo, VR' }[k]}" required maxlength="60"></div>
        <div class="split">
          <div class="field"><label for="fn-amt">${k === 'saving' ? 'Valor guardado (R$)' : k === 'meal' ? 'Saldo atual (R$)' : acc ? 'Saldo (R$)' : k === 'card' ? 'Valor habitual (R$)' : k === 'debt' || k === 'receivable' ? 'Valor da parcela (R$)' : 'Valor (R$)'}</label><input class="input" id="fn-amt" name="amount" inputmode="decimal" value="${(() => { const sh = it ? (k === 'meal' ? finMealBalance(it) : it.amount) : 0; return sh ? String(sh).replace('.', ',') : ''; })()}" placeholder="0,00" ${k === 'card' || acc ? '' : 'required'}></div>
          ${acc ? '' : `<div class="field"><label for="fn-day">${dueLbl}</label><input class="input" id="fn-day" name="due_day" type="number" min="1" max="31" value="${it && it.due_day ? it.due_day : new Date().getDate()}" required></div>`}
        </div>
        ${acc ? '' : `<div class="split">
          <div class="field"><label for="fn-start">Começa em</label><input class="input" id="fn-start" name="start_month" type="month" value="${esc(it && it.start_month ? it.start_month : S.finMonth)}" required></div>
          <div class="field"><label for="fn-inst">${k === 'debt' || k === 'receivable' ? 'Parcelas' : 'Repete por (meses)'}</label><input class="input" id="fn-inst" name="installments" type="number" min="1" max="600" value="${it && it.installments ? it.installments : (k === 'debt' ? 12 : '')}" placeholder="Sem fim" ${k === 'debt' ? 'required' : ''}></div>
        </div>`}
        <div class="note">${hint}</div>
        <div class="acts">${it ? `<div class="r">${acc ? '' : '<button type="button" class="btn ghost" data-action="fin-end" data-id="' + it.id + '">Encerrar neste mês</button>'}<button type="button" class="btn danger ghost" data-action="fin-delete" data-id="${it.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${it ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('fn-name'); if (i) i.focus(); }, 30);
  }
  function finPayDialog(id, month) {
    const it = finItem(id);
    if (!it) return;
    if (month) S.finMonth = month;
    if (it.kind === 'account' || it.kind === 'saving' || it.kind === 'meal') { finDialog(null, it); return; }
    const m = S.finMonth, e = finEntries(m).find((x) => x.it.id === id);
    if (!e) return;
    blurIn(overlay);
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Valor de ${esc(monthLabel(m))}">
      <h2>${esc(it.name)}</h2>
      <form data-form="finpay" data-id="${it.id}">
        <div class="field"><label for="fp-amt">Valor de ${esc(monthLabel(m))} (R$)</label><input class="input" id="fp-amt" name="amount" inputmode="decimal" value="${e.unset ? '' : String(e.amount).replace('.', ',')}" placeholder="0,00" required></div>
        <div class="note">Vale só para este mês. Para mudar o valor de todos os meses, edite o cadastro.</div>
        <div class="acts"><button type="button" class="btn ghost" data-action="fin-edit" data-id="${it.id}">Editar cadastro</button>
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
    setTimeout(() => { const i = document.getElementById('fp-amt'); if (i) { i.focus(); i.select(); } }, 30);
  }
  function finSubmit(form) {
    const f = new FormData(form), k = form.dataset.kind, old = finItem(form.dataset.id);
    const name = String(f.get('name')).trim();
    if (!name) return;
    const amount = parseMoney(f.get('amount'));
    if (amount == null && k !== 'card' && k !== 'account' && k !== 'saving' && k !== 'meal') { toast('Informe um valor válido', 'error'); return; }
    const inst = parseInt(f.get('installments'), 10), noSched = k === 'account' || k === 'saving' || k === 'meal';
    const row = {
      ...(old || { id: uid(), created_at: nowISO(), note: '' }),
      kind: k, name, amount: k === 'meal' && old ? round2((amount || 0) - finMealMoves(old.id)) : amount || 0, // VR/VA: o que você digita é o saldo de hoje; guardamos a base sem os lançamentos
      due_day: noSched ? null : clamp(parseInt(f.get('due_day'), 10) || 1, 1, 31),
      start_month: noSched ? null : String(f.get('start_month') || S.finMonth),
      installments: noSched || !(inst > 0) ? null : clamp(inst, 1, 600)
    };
    finSave(row);
    closeOverlay();
    render();
    toast(old ? 'Alterações salvas' : 'Adicionado');
  }

  /* ---------- rotas e sincronização ---------- */
  function openPending() {
    if (!pendingNew || S.loading || S.loadError || (Store.mode === 'cloud' && !S.user)) return;
    pendingNew = false;
    try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (err) {}
    S.route = { view: 'home' };
    newTaskSheet();
  }
  /* ---------- Referências (v41): pastas, grupos, projetos e links; podem ser ligados a tarefas ---------- */
  const REF_KINDS = { folder: { label: 'Pasta', ic: 'folder' }, group: { label: 'Grupo', ic: 'layers' }, project: { label: 'Projeto', ic: 'board' } };
  const isRefBox = (n) => !!(n && REF_KINDS[n.kind]);
  const getRef = (id) => S.refs.find((n) => n.id === id);
  const refKids = (id) => S.refs.filter((n) => (n.parent_id || null) === (id || null));
  const refBoxes = (id) => refKids(id).filter(isRefBox).sort(byOrder);
  const refCurrent = () => { const n = S.route.ref && getRef(S.route.ref); return isRefBox(n) ? n : null; };
  const taskRefs = (t) => (Array.isArray(t.ref_ids) ? t.ref_ids : []);
  const refTasks = (id) => realTasks().filter((t) => taskRefs(t).includes(id));
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const refImgOk = (s) => (/^(https:\/\/|data:image\/(jpeg|png|webp|gif);base64,)/i.test(s || '') ? s : '');
  function refDesc(id) {
    const out = new Set([id]);
    for (let grew = true; grew;) { grew = false; S.refs.forEach((n) => { if (n.parent_id && out.has(n.parent_id) && !out.has(n.id)) { out.add(n.id); grew = true; } }); }
    return out;
  }
  function refPath(n) {
    const out = [];
    for (let c = n, i = 0; c && i < 30; c = getRef(c.parent_id), i++) out.unshift(c);
    return out;
  }
  const refPathText = (n) => refPath(n).map((x) => x.title || hostOf(x.url) || 'Sem título').join(' / ');
  const refName = (n) => (n.kind === 'text' ? String(n.note || '').split('\n')[0].slice(0, 40) || 'Texto' : n.title || hostOf(n.url) || 'Sem título');
  const refRefresh = () => { if (S.route.view === 'refs' && !overlay.firstElementChild && !mb.g) render(); };
  // Miniatura sem servidor: YouTube e endereços de imagem
  function refQuickThumb(url) {
    let u; try { u = new URL(url); } catch (e) { return ''; }
    const h = u.hostname.replace(/^www\./, '');
    let id = '';
    if (h === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (/(^|\.)youtube\.com$/.test(h)) id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/) || [])[1] || '';
    if (/^[\w-]{6,15}$/.test(id)) return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    if (/\.(png|jpe?g|gif|webp|avif)$/i.test(u.pathname)) return u.href;
    return '';
  }
  function refNew(kind, parent, fields) {
    const row = { id: uid(), parent_id: parent || null, kind, title: '', url: '', note: '', thumb: '', position: Date.now(), x: null, y: null, w: null, created_at: nowISO(), updated_at: nowISO(), ...fields };
    S.refs.push(row);
    persist('ref_nodes', row);
    justSet('ref', row.id);
    return row;
  }
  function refPreview(n) {
    const pv = document.getElementById('rf-preview'), f = pv && pv.closest('form');
    if (pv && f && f.dataset.id === n.id) pv.innerHTML = refThumbHTML(n);
  }
  function refSave(n, patch) { Object.assign(n, patch, { updated_at: nowISO() }); persist('ref_nodes', n); }
  // Página do link: busca a imagem de capa pela função /api/thumb (só existe no Cloudflare Pages ligado ao GitHub)
  async function refAutoThumb(n) {
    if (!n.url || n.thumb) return false;
    const q = refQuickThumb(n.url);
    if (q) { refSave(n, { thumb: q }); refPreview(n); refRefresh(); return true; }
    try {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
      const res = await fetch('/api/thumb?url=' + encodeURIComponent(n.url), { signal: ctl.signal, headers: { Accept: 'application/json' } });
      clearTimeout(tm);
      if (!res.ok || !/json/.test(res.headers.get('content-type') || '')) return false;
      const d = await res.json();
      if (!getRef(n.id)) return false;
      const patch = {};
      if (!n.thumb && /^https:\/\//i.test(d.image || '') && d.image.length < 1000) patch.thumb = d.image;
      if (d.title && (!n.title || n.title === hostOf(n.url))) patch.title = String(d.title).slice(0, 120);
      if (Object.keys(patch).length) { refSave(n, patch); refPreview(n); refRefresh(); }
      return !!patch.thumb;
    } catch (e) { return false; /* sem função ou site bloqueou: segue sem miniatura */ }
  }
  function refAddUrl(raw, pos) {
    raw = String(raw || '').trim();
    if (!raw) return false;
    if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
    let u; try { u = new URL(raw); } catch (e) { u = null; }
    if (!u || !u.hostname.includes('.')) { toast('Link inválido', 'error'); return false; }
    const cur = refCurrent();
    const sp = mbSpot(MB_W.link, pos);
    const n = refNew('link', cur && cur.id, { title: hostOf(u.href), url: u.href, thumb: refQuickThumb(u.href), x: sp.x, y: sp.y });
    refAutoThumb(n);
    return true;
  }
  // Imagem enviada, colada ou arrastada: reduz no aparelho e guarda dentro da própria referência
  function refShrink(file) {
    return new Promise((resolve) => {
      if (!/^image\//.test(file.type)) { resolve(''); return; }
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, 560 / Math.max(img.width, img.height, 1));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        let q = 0.78, out = c.toDataURL('image/jpeg', q);
        while (out.length > 90000 && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(''); };
      img.src = url;
    });
  }
  async function refImageFrom(file, targetId, pos) {
    const data = await refShrink(file);
    if (!data) { toast('Não foi possível usar esta imagem', 'error'); return; }
    const n = targetId && getRef(targetId);
    if (n) {
      refSave(n, { thumb: data });
      refPreview(n); refRefresh();
    } else {
      const cur = refCurrent();
      const sp = mbSpot(MB_W.image, pos);
      refNew('link', cur && cur.id, { title: (file.name || 'Imagem').replace(/\.[^.]+$/, '').slice(0, 80), thumb: data, x: sp.x, y: sp.y });
      refRefresh();
      toast('Imagem adicionada');
    }
  }
  function refPickFile(targetId) {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*'; i.multiple = !targetId;
    i.onchange = () => { [...(i.files || [])].forEach((f) => refImageFrom(f, targetId)); };
    i.click();
  }
  const refThumbHTML = (n) => {
    const src = refImgOk(n.thumb);
    return `<span class="ref-ph">${icon(isRefBox(n) ? REF_KINDS[n.kind].ic : n.kind === 'text' ? 'edit' : n.url ? 'link' : 'image', 22)}</span>${src ? `<img class="ref-img" src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}`;
  };
  /* ---------- Quadro livre (moodboard) ---------- */
  const MB_W = { link: 240, image: 240, text: 220, box: 220 };
  const SHAPE_LABEL = { link: 'Link', image: 'Imagem', text: 'Texto', box: 'Pasta' };
  const mb = { key: null, view: null, sel: null, linkFrom: null, g: null, ptrs: new Map(), kt: 0, vt: 0, raf: 0 };
  const mbViews = (() => { try { return JSON.parse(localStorage.getItem('taskhub:mbview') || '{}') || {}; } catch (e) { return {}; } })();
  const mbEl = () => document.getElementById('mb');
  const mbWorld = () => document.getElementById('mb-world');
  const mbItemEl = (id) => { const w = mbWorld(); return w && w.querySelector(`.mb-item[data-id="${id}"]`); };
  const refShape = (n) => (isRefBox(n) ? 'box' : n.kind === 'text' ? 'text' : !n.url && n.thumb ? 'image' : 'link');
  const itemW = (n) => n.w || MB_W[refShape(n)];
  const refKindLabel = (n) => (isRefBox(n) ? REF_KINDS[n.kind].label : n.kind === 'text' ? 'Texto' : n.url ? hostOf(n.url) : 'Imagem');
  // Itens sem posição (criados na v41 ou movidos de pasta) ganham um lugar em grade abaixo do que já existe
  function mbPlaceNew(boardId) {
    const items = refKids(boardId), un = items.filter((n) => n.x == null || n.y == null);
    if (!un.length) return;
    const placed = items.filter((n) => n.x != null && n.y != null);
    const top = placed.length ? Math.max(...placed.map((n) => n.y)) + 280 : 40;
    un.sort(byOrder).forEach((n, i) => refSave(n, { x: 40 + (i % 4) * 270, y: top + Math.floor(i / 4) * 250 }));
  }
  function mbItemHTML(n) {
    const s = refShape(n), nm = esc(refName(n)), nt = refTasks(n.id).length, src = refImgOk(n.thumb);
    let inner;
    if (s === 'text') inner = `<div class="mb-text">${esc(n.note || '')}</div>`;
    else if (s === 'image') inner = `<span class="mb-imgbox">${src ? `<img class="mb-img" src="${esc(src)}" alt="" draggable="false" decoding="async" referrerpolicy="no-referrer">` : `<span class="mb-imgph">${icon('image', 26)}</span>`}</span>`;
    else if (s === 'box') inner = `<span class="mb-box-ico">${icon(REF_KINDS[n.kind].ic, 20)}</span><span class="mb-cap"><b>${nm}</b><small>${REF_KINDS[n.kind].label} · ${plural(refKids(n.id).length, 'item', 'itens')}</small></span>`;
    else inner = `<span class="mb-th">${refThumbHTML(n)}</span><span class="mb-cap"><b>${nm}</b><small>${esc(hostOf(n.url))}</small></span>`;
    const on = mb.sel && mb.sel.t === 'i' && mb.sel.id === n.id;
    return `<div class="mb-item ${s}${JUST.ref === n.id ? ' new' : ''}${s === 'text' && n.title === 'h' ? ' h' : ''}${on ? ' sel' : ''}" data-id="${n.id}" style="left:${Math.round(n.x)}px;top:${Math.round(n.y)}px;width:${itemW(n)}px" tabindex="0" role="group" aria-label="${SHAPE_LABEL[s]}: ${nm}">${inner}${nt ? `<span class="mb-chip" title="${plural(nt, 'tarefa ligada', 'tarefas ligadas')}">${icon('check', 11)}${nt}</span>` : ''}<span class="mb-rs" aria-hidden="true"></span></div>`;
  }
  function refsView() {
    const cur = refCurrent(), path = cur ? refPath(cur) : [], bid = cur ? cur.id : null;
    mbPlaceNew(bid);
    const items = refKids(bid).sort(byOrder);
    const tool = (attrs, ic, label) => `<button type="button" class="mb-tool" ${attrs} aria-label="${label}" title="${label}">${icon(ic, 18)}<span>${label}</span></button>`;
    return `<div class="mb-stage">
      <div class="mb" id="mb" role="application" aria-label="Quadro. Arraste itens e o fundo. Ctrl e roda ampliam. Setas movem o item selecionado.">
        <div class="mb-world" id="mb-world"><svg class="mb-edges" id="mb-edges" width="1" height="1" aria-hidden="true"></svg>${items.map(mbItemHTML).join('')}</div>
        ${items.length ? '' : '<div class="mb-empty"><p><b>Quadro vazio</b></p><p>Cole um link ou imagem, ou crie um texto. Depois arraste tudo para onde quiser.</p></div>'}
        <div class="mb-bar" id="mb-bar" hidden></div>
        <div class="mb-hint" id="mb-hint" hidden>Escolha o item de destino<button type="button" class="mb-btn" data-action="mb-link-cancel">Cancelar</button></div>
        <div class="mb-zoom"><button type="button" class="mb-btn sq" data-action="mb-zoom-out" aria-label="Diminuir zoom" title="Diminuir zoom">−</button><span id="mb-zl" aria-live="off">100%</span><button type="button" class="mb-btn sq" data-action="mb-zoom-in" aria-label="Aumentar zoom" title="Aumentar zoom">+</button><button type="button" class="mb-btn sq" data-action="mb-fit" aria-label="Ajustar tudo na tela" title="Ajustar tudo na tela">${icon('expand', 16)}</button></div>
      </div>
      <header class="mb-head">
        ${cur ? `<nav class="ref-crumbs" aria-label="Caminho"><a class="crumb" href="#/referencias">${icon('chev', 13)}Referências</a>${path.slice(0, -1).map((x) => `<a class="crumb" href="#/referencias/${x.id}">${icon('chev', 13)}${esc(refName(x))}</a>`).join('')}</nav>` : ''}
        <div class="mb-title"><h1>${cur ? esc(refName(cur)) : 'Referências'}</h1>${cur ? `<button type="button" class="mb-btn sq" data-action="ref-edit" data-id="${cur.id}" aria-label="Editar" title="Editar">${icon('edit', 15)}</button>` : ''}</div>
      </header>
      <div class="mb-dock" role="toolbar" aria-label="Adicionar ao quadro">
        <form class="mb-add" data-form="refadd"><input class="input" id="ref-url" placeholder="Cole um link" aria-label="Novo link" autocomplete="off" inputmode="url"><button type="submit" class="mb-go" aria-label="Adicionar link" title="Adicionar link">${icon('plus', 18)}</button></form>
        <i class="mb-sep" aria-hidden="true"></i>
        ${tool('data-action="ref-new" data-value="text"', 'edit', 'Texto')}${tool('data-action="ref-pick-file"', 'image', 'Imagem')}${tool('data-action="ref-new" data-value="folder"', 'folder', 'Pasta')}${tool('data-action="ref-new" data-value="group"', 'layers', 'Grupo')}${tool('data-action="ref-new" data-value="project"', 'board', 'Projeto')}
      </div>
    </div>`;
  }
  // linhas curvas entre itens
  function mbCurve(a, b) {
    const ax = a.x + a.w / 2, ay = a.y + a.h / 2, dx = b.x + b.w / 2 - ax, dy = b.y + b.h / 2 - ay;
    let x1, y1, x2, y2, c1x, c1y, c2x, c2y;
    if (Math.abs(dx) * 0.7 >= Math.abs(dy)) {
      const s = dx >= 0 ? 1 : -1;
      x1 = s > 0 ? a.x + a.w : a.x; y1 = ay; x2 = s > 0 ? b.x : b.x + b.w; y2 = b.y + b.h / 2;
      const k = Math.max(50, Math.abs(x2 - x1) / 2);
      c1x = x1 + k * s; c1y = y1; c2x = x2 - k * s; c2y = y2;
    } else {
      const s = dy >= 0 ? 1 : -1;
      x1 = ax; y1 = s > 0 ? a.y + a.h : a.y; x2 = b.x + b.w / 2; y2 = s > 0 ? b.y : b.y + b.h;
      const k = Math.max(50, Math.abs(y2 - y1) / 2);
      c1x = x1; c1y = y1 + k * s; c2x = x2; c2y = y2 - k * s;
    }
    const f = (v) => Math.round(v * 10) / 10;
    return { x1: f(x1), y1: f(y1), x2: f(x2), y2: f(y2), d: `M${f(x1)} ${f(y1)} C${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(x2)} ${f(y2)}` };
  }
  function mbDrawEdges() {
    const svg = document.getElementById('mb-edges');
    if (!svg) return;
    const rect = (id) => { const e = mbItemEl(id); return e ? { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight } : null; };
    svg.innerHTML = S.refEdges.map((ed) => {
      const a = rect(ed.a), b = rect(ed.b);
      if (!a || !b) return '';
      const c = mbCurve(a, b), on = mb.sel && mb.sel.t === 'e' && mb.sel.id === ed.id;
      return `<g class="mb-edge${on ? ' on' : ''}${JUST.edge === ed.id ? ' new' : ''}" data-eid="${ed.id}"><path class="mb-edge-line" d="${c.d}"${JUST.edge === ed.id ? ' pathLength="1"' : ''}/><path class="mb-edge-hit" d="${c.d}"/><circle cx="${c.x1}" cy="${c.y1}" r="4"/><circle cx="${c.x2}" cy="${c.y2}" r="4"/></g>`;
    }).join('');
  }
  const mbEdgesSoon = () => { if (!mb.raf) mb.raf = requestAnimationFrame(() => { mb.raf = 0; mbDrawEdges(); }); };
  function mbBarItem(n) {
    const s = refShape(n), b = [];
    const btn = (act, ic, label, extra) => `<button type="button" class="mb-btn${extra || ''}" data-action="${act}" aria-label="${label}" title="${label}">${icon(ic, 15)}<span>${label}</span></button>`;
    if (s === 'box') b.push(btn('mb-enter', 'folder', 'Abrir'));
    else if (n.url) b.push(`<a class="mb-btn" href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener noreferrer" aria-label="Abrir link" title="Abrir link">${icon('link', 15)}<span>Abrir</span></a>`);
    b.push(`<button type="button" class="mb-btn" data-action="ref-edit" data-id="${n.id}" aria-label="Editar" title="Editar">${icon('edit', 15)}<span>Editar</span></button>`);
    b.push(btn('mb-link', 'activity', 'Ligar'));
    b.push(`<button type="button" class="mb-btn danger" data-action="mb-del" aria-label="Excluir" title="Excluir">${icon('trash', 15)}<span>Excluir</span></button>`);
    return b.join('');
  }
  // barra flutuante sobre o item (ou a linha) selecionado
  function mbBar() {
    const bar = document.getElementById('mb-bar'), el = mbEl(), w = mbWorld();
    if (!bar || !el || !w) return;
    const s = mb.sel;
    let target = null, html = '';
    if (s && s.t === 'i') { const n = getRef(s.id); target = n && mbItemEl(s.id); if (target) html = mbBarItem(n); }
    else if (s && s.t === 'e') { target = w.querySelector(`.mb-edge[data-eid="${s.id}"] .mb-edge-line`); if (target) html = `<button type="button" class="mb-btn danger" data-action="mb-edge-del" aria-label="Excluir linha" title="Excluir linha">${icon('trash', 15)}<span>Excluir linha</span></button>`; }
    if (!target || mb.linkFrom) { bar.hidden = true; return; }
    if (bar.dataset.k !== html) { bar.innerHTML = html; bar.dataset.k = html; }
    bar.hidden = false;
    const r = target.getBoundingClientRect(), b = el.getBoundingClientRect(), bw = bar.offsetWidth, bh = bar.offsetHeight;
    let top = r.top - b.top - bh - 10;
    if (top < 6) top = Math.min(b.height - bh - 6, r.bottom - b.top + 10);
    bar.style.left = Math.max(6, Math.min(b.width - bw - 6, r.left - b.left + r.width / 2 - bw / 2)) + 'px';
    bar.style.top = Math.max(6, top) + 'px';
  }
  function mbSelect(sel) {
    mb.sel = sel;
    const w = mbWorld();
    if (w) {
      w.querySelectorAll('.mb-item.sel').forEach((e) => e.classList.remove('sel'));
      w.querySelectorAll('.mb-edge.on').forEach((e) => e.classList.remove('on'));
      if (sel && sel.t === 'i') { const e = mbItemEl(sel.id); if (e) e.classList.add('sel'); }
      if (sel && sel.t === 'e') { const e = w.querySelector(`.mb-edge[data-eid="${sel.id}"]`); if (e) e.classList.add('on'); }
    }
    mbBar();
  }
  function mbHint() {
    const h = document.getElementById('mb-hint'), el = mbEl();
    if (h) h.hidden = !mb.linkFrom;
    if (el) el.classList.toggle('linking', !!mb.linkFrom);
    mbBar();
  }
  function mbApply(save) {
    const el = mbEl(), w = mbWorld(), v = mb.view;
    if (!el || !w || !v) return;
    w.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
    el.style.setProperty('--px', v.x + 'px'); el.style.setProperty('--py', v.y + 'px'); el.style.setProperty('--z', v.z);
    const l = document.getElementById('mb-zl'); if (l) l.textContent = Math.round(v.z * 100) + '%';
    mbBar();
    if (save) {
      mbViews[mb.key] = { x: Math.round(v.x), y: Math.round(v.y), z: Math.round(v.z * 100) / 100 };
      clearTimeout(mb.vt); mb.vt = setTimeout(() => { try { localStorage.setItem('taskhub:mbview', JSON.stringify(mbViews)); } catch (e) {} }, 400);
    }
  }
  function mbZoomAt(cx, cy, z) {
    const v = mb.view; if (!v) return;
    z = Math.min(2.5, Math.max(0.2, z));
    const k = z / v.z;
    v.x = cx - (cx - v.x) * k; v.y = cy - (cy - v.y) * k; v.z = z;
    mbApply(true);
  }
  function mbFit() {
    const el = mbEl(), items = [...document.querySelectorAll('#mb-world .mb-item')];
    if (!el) return;
    if (!items.length) { mb.view = { x: 0, y: 0, z: 1 }; mbApply(true); return; }
    let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
    items.forEach((i) => { x1 = Math.min(x1, i.offsetLeft); y1 = Math.min(y1, i.offsetTop); x2 = Math.max(x2, i.offsetLeft + i.offsetWidth); y2 = Math.max(y2, i.offsetTop + i.offsetHeight); });
    const W = el.clientWidth, H = el.clientHeight, z = Math.min(1, Math.max(0.2, Math.min((W - 80) / (x2 - x1), (H - 80) / (y2 - y1))));
    mb.view = { z, x: (W - (x2 - x1) * z) / 2 - x1 * z, y: (H - (y2 - y1) * z) / 2 - y1 * z };
    mbApply(true);
  }
  const mbToWorld = (cx, cy) => { const r = mbEl().getBoundingClientRect(), v = mb.view; return { x: (cx - r.left - v.x) / v.z, y: (cy - r.top - v.y) / v.z }; };
  // Onde nasce um item novo: no centro da tela, no primeiro lugar livre; ao soltar um arquivo, no ponto solto
  function mbSpot(w, at) {
    if (!mbEl() || !mb.view) return { x: 120, y: 120 };
    const r = mbEl().getBoundingClientRect();
    if (at) { const p = mbToWorld(at.x, at.y); return { x: Math.round(p.x - w / 2), y: Math.round(p.y - 60) }; }
    const c = mbToWorld(r.left + r.width / 2, r.top + r.height / 2), bid = refCurrent() ? refCurrent().id : null;
    const used = refKids(bid).filter((n) => n.x != null).map((n) => { const e = mbItemEl(n.id); return { x: n.x, y: n.y, w: itemW(n), h: e ? e.offsetHeight : 200 }; });
    const cand = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) cand.push([i, j]);
    cand.sort((a, b) => Math.hypot(a[0], a[1] * 1.3) - Math.hypot(b[0], b[1] * 1.3));
    for (const [i, j] of cand) {
      const x = Math.round(c.x - w / 2 + i * 270), y = Math.round(c.y - 100 + j * 230);
      if (!used.some((u) => x < u.x + u.w + 16 && x + w + 16 > u.x && y < u.y + u.h + 16 && y + 216 > u.y)) return { x, y };
    }
    return { x: Math.round(c.x - w / 2), y: Math.round(c.y - 100) };
  }
  function mbEdgeDel(id) {
    S.refEdges = S.refEdges.filter((x) => x.id !== id);
    removeRow('ref_edges', id);
    if (mb.sel && mb.sel.id === id) mb.sel = null;
    mbDrawEdges(); mbBar();
  }
  function mbLinkTo(id) {
    const from = mb.linkFrom;
    mb.linkFrom = null; mbHint();
    if (!from || from === id) return;
    const ex = S.refEdges.find((x) => (x.a === from && x.b === id) || (x.a === id && x.b === from));
    if (ex) { mbEdgeDel(ex.id); toast('Linha removida'); return; }
    const row = { id: uid(), a: from, b: id, created_at: nowISO() };
    justSet('edge', row.id);
    S.refEdges.push(row);
    persist('ref_edges', row);
    mbDrawEdges(); mbSelect({ t: 'e', id: row.id });
  }
  function mbAfterRender() {
    const el = mbEl(); if (!el) return;
    const key = refCurrent() ? refCurrent().id : 'root';
    if (mb.key !== key) { mb.key = key; mb.sel = null; mb.linkFrom = null; mb.view = mbViews[key] || null; }
    el.addEventListener('scroll', () => { el.scrollLeft = 0; el.scrollTop = 0; });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!mb.view) return;
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) mbZoomAt(e.clientX - r.left, e.clientY - r.top, mb.view.z * Math.exp(-e.deltaY * 0.01));
      else { mb.view.x -= e.deltaX; mb.view.y -= e.deltaY; mbApply(true); }
    }, { passive: false });
    if (mb.sel && mb.sel.t === 'i' && !getRef(mb.sel.id)) mb.sel = null;
    mbDrawEdges();
    if (!mb.view) mbFit(); else mbApply();
    mbHint();
    mbSelect(mb.sel);
  }
  // ---- gestos: arrastar item, redimensionar, mover o fundo, pinça ----
  function mbPinch() {
    const [a, b] = [...mb.ptrs.values()], g = mb.g;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d = Math.hypot(a.x - b.x, a.y - b.y) || 1, r = mbEl().getBoundingClientRect(), v = mb.view;
    const z = Math.min(2.5, Math.max(0.2, g.z0 * d / g.d0)), k = z / v.z, cx = mid.x - r.left, cy = mid.y - r.top;
    v.x = cx - (cx - v.x) * k + (mid.x - g.last.x); v.y = cy - (cy - v.y) * k + (mid.y - g.last.y); v.z = z;
    g.last = mid;
    mbApply();
  }
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest && e.target.closest('#mb');
    if (!el || !mb.view || e.target.closest('.mb-bar, .mb-zoom, .mb-hint')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    mb.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (mb.ptrs.size === 2) {
      if (mb.g && mb.g.id) { const it = mbItemEl(mb.g.id); if (it) it.classList.remove('dragging'); }
      const [a, b] = [...mb.ptrs.values()];
      mb.g = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: mb.view.z, last: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      return;
    }
    if (mb.ptrs.size > 2) return;
    mb.g = null;
    const it = e.target.closest('.mb-item'), rs = e.target.closest('.mb-rs'), eg = e.target.closest('.mb-edge-hit');
    if (mb.linkFrom && it) { e.preventDefault(); mb.ptrs.delete(e.pointerId); mbLinkTo(it.dataset.id); return; }
    if (mb.linkFrom) { mb.linkFrom = null; mbHint(); }
    if (eg) { mb.ptrs.delete(e.pointerId); mbSelect({ t: 'e', id: eg.parentNode.dataset.eid }); return; }
    const base = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
    if (it) {
      const n = getRef(it.dataset.id); if (!n) return;
      e.preventDefault();
      try { it.focus({ preventScroll: true }); } catch (x) {}
      mbSelect({ t: 'i', id: n.id });
      mb.g = rs ? { ...base, type: 'resize', id: n.id, w0: it.offsetWidth } : { ...base, type: 'drag', id: n.id, x0: n.x, y0: n.y };
    } else {
      e.preventDefault();
      mb.g = { ...base, type: 'pan', vx: mb.view.x, vy: mb.view.y };
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (mb.ptrs.has(e.pointerId)) mb.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = mb.g;
    if (!g || !mb.view) return;
    if (g.type === 'pinch') { if (mb.ptrs.size >= 2) mbPinch(); return; }
    if (e.pointerId !== g.pid) return;
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy, z = mb.view.z;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    if (!g.moved && g.id) { const it = mbItemEl(g.id); if (it) it.classList.add('dragging'); }
    g.moved = true;
    if (g.type === 'pan') { mb.view.x = g.vx + dx; mb.view.y = g.vy + dy; mbApply(); return; }
    const n = getRef(g.id), it = mbItemEl(g.id);
    if (!n || !it) return;
    if (g.type === 'drag') { n.x = g.x0 + dx / z; n.y = g.y0 + dy / z; it.style.left = n.x + 'px'; it.style.top = n.y + 'px'; }
    else { n.w = Math.min(900, Math.max(120, g.w0 + dx / z)); it.style.width = n.w + 'px'; }
    mbEdgesSoon(); mbBar();
  });
  const mbEnd = (e) => {
    mb.ptrs.delete(e.pointerId);
    const g = mb.g;
    if (!g) return;
    if (g.type === 'pinch') { if (mb.ptrs.size < 2) { mb.g = null; mbApply(true); } return; }
    if (e.pointerId !== g.pid) return;
    mb.g = null;
    if (g.type === 'pan') { if (g.moved) mbApply(true); else mbSelect(null); return; }
    const n = getRef(g.id), it = mbItemEl(g.id);
    if (it) it.classList.remove('dragging');
    if (!n || !g.moved) return;
    if (it && it.parentNode) it.parentNode.appendChild(it); // vem para a frente
    refSave(n, { x: Math.round(n.x), y: Math.round(n.y), w: n.w ? Math.round(n.w) : null, position: Date.now() });
    mbEdgesSoon();
  };
  window.addEventListener('pointerup', mbEnd);
  window.addEventListener('pointercancel', mbEnd);
  document.addEventListener('dblclick', (e) => {
    const it = e.target.closest && e.target.closest('#mb .mb-item');
    const n = it && getRef(it.dataset.id);
    if (!n) return;
    if (isRefBox(n)) location.hash = `#/referencias/${n.id}`; else refDialog(n);
  });
  document.addEventListener('focusin', (e) => {
    const it = e.target.closest && e.target.closest('#mb .mb-item');
    if (it && !(mb.sel && mb.sel.id === it.dataset.id)) mbSelect({ t: 'i', id: it.dataset.id });
  });
  document.addEventListener('keydown', (e) => {
    if (S.route.view !== 'refs' || overlay.firstElementChild) return;
    if (e.key === 'Escape') { if (mb.linkFrom) { mb.linkFrom = null; mbHint(); } else if (mb.sel) mbSelect(null); return; }
    if (e.target.closest && e.target.closest('input, textarea, select, button, a')) return;
    const s = mb.sel;
    if (!s) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (s.t === 'e') mbEdgeDel(s.id); else refDelete(s.id); return; }
    if (s.t !== 'i') return;
    const n = getRef(s.id), it = mbItemEl(s.id);
    if (!n || !it) return;
    if (e.key === 'Enter') { e.preventDefault(); refDialog(n); return; }
    const st = e.shiftKey ? 50 : 10, d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (!d) return;
    e.preventDefault();
    n.x += d[0]; n.y += d[1];
    it.style.left = n.x + 'px'; it.style.top = n.y + 'px';
    mbEdgesSoon(); mbBar();
    clearTimeout(mb.kt);
    mb.kt = setTimeout(() => { const m = getRef(s.id); if (m) refSave(m, { x: Math.round(m.x), y: Math.round(m.y) }); }, 500);
  });
  document.addEventListener('load', (e) => { if (e.target.classList && (e.target.classList.contains('mb-img') || e.target.classList.contains('ref-img'))) mbEdgesSoon(); }, true);

  function refTreeOptions(exclude, sel) {
    const out = [`<option value="">Raiz (Referências)</option>`];
    const walk = (id, depth) => refBoxes(id).forEach((n) => {
      if (exclude && exclude.has(n.id)) return;
      out.push(`<option value="${n.id}" ${sel === n.id ? 'selected' : ''}>${'  '.repeat(depth)}${esc(refName(n))}</option>`);
      walk(n.id, depth + 1);
    });
    walk(null, 0);
    return out.join('');
  }
  function refTasksBlock(n) {
    const ts = refTasks(n.id);
    return `<div class="field" id="rf-tasks"><span class="lbl">Tarefas ligadas${ts.length ? `<small>${ts.length}</small>` : ''}</span>
      ${ts.map((t) => { const p = getProject(t.project_id); return `<div class="link-item"><button type="button" class="ref-open" data-action="ref-open-task" data-value="${t.id}">${esc(t.title)}</button>${p ? `<small class="ref-sub">${esc(p.name)}</small>` : ''}<button type="button" class="icon-btn sm" data-action="ref-detach-task" data-id="${n.id}" data-value="${t.id}" aria-label="Desligar a tarefa ${esc(t.title)}">${icon('x', 14)}</button></div>`; }).join('')}
      <input class="input" id="rf-tq" data-ref="${n.id}" placeholder="Buscar tarefa para ligar" aria-label="Buscar tarefa para ligar" autocomplete="off">
      <div class="ref-res" id="rf-tres"></div></div>`;
  }
  function refTaskResults(q, refId) {
    q = q.trim().toLowerCase();
    const linked = new Set(refTasks(refId).map((t) => t.id));
    const list = activeTasks().filter((t) => !linked.has(t.id) && (!q || `${t.title} ${(getProject(t.project_id) || {}).name || ''}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.updated_at.localeCompare(a.updated_at)).slice(0, 8);
    return list.map((t) => `<button type="button" class="ref-res-row" data-action="ref-attach-task" data-id="${refId}" data-value="${t.id}"><span>${esc(t.title)}</span><small>${esc((getProject(t.project_id) || {}).name || '')}</small></button>`).join('') || '<p class="ref-none">Nenhuma tarefa encontrada.</p>';
  }
  const refStyleField = (cur) => `<div class="field"><label for="rf-style">Estilo</label><select class="select" id="rf-style" name="style"><option value="" ${cur !== 'h' ? 'selected' : ''}>Texto</option><option value="h" ${cur === 'h' ? 'selected' : ''}>Título grande</option></select></div>`;
  function refDialog(n, kind, parent) {
    const isNew = !n, k = isNew ? kind : n.kind, box = !!REF_KINDS[k], txt = k === 'text', link = !box && !txt;
    blurIn(overlay);
    if (isNew) {
      const ttl = txt ? 'Novo texto' : k === 'folder' ? 'Nova pasta' : k === 'group' ? 'Novo grupo' : 'Novo projeto';
      overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${ttl}"><h2>${ttl}</h2>
        <form data-form="refnew" data-kind="${k}" data-parent="${parent || ''}">
          ${txt ? `<div class="field"><label for="rf-note">Texto</label><textarea class="textarea" id="rf-note" name="note" rows="4" maxlength="2000" required></textarea></div>${refStyleField('')}` : '<div class="field"><label for="rf-title">Nome</label><input class="input" id="rf-title" name="title" maxlength="120" required autocomplete="off"></div>'}
          <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Criar</button></div></div>
        </form></div></div>`;
      setTimeout(() => { const i = document.getElementById(txt ? 'rf-note' : 'rf-title'); if (i) i.focus(); }, 30);
      return;
    }
    const sub = refDesc(n.id), what = box ? REF_KINDS[k].label.toLowerCase() : txt ? 'texto' : 'referência';
    overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog ref-dlg" role="dialog" aria-label="Editar ${what}"><h2>Editar ${what}</h2>
      <form data-form="ref" data-id="${n.id}">
        ${txt ? '' : `<div class="field"><label for="rf-title">Título</label><input class="input" id="rf-title" name="title" maxlength="120" value="${esc(n.title)}" ${box ? 'required' : ''} autocomplete="off"></div>`}
        ${link ? `<div class="field"><label for="rf-url">Link</label><input class="input" id="rf-url" name="url" inputmode="url" placeholder="https://" value="${esc(n.url)}" autocomplete="off"></div>
        <div class="field"><span class="lbl">Miniatura</span><div class="ref-th-edit"><span class="ref-th" id="rf-preview">${refThumbHTML(n)}</span>
          <div class="ref-th-btns"><button type="button" class="btn sm" data-action="ref-pick-file" data-id="${n.id}">Enviar imagem</button><button type="button" class="btn sm" data-action="ref-fetch-thumb" data-id="${n.id}">Buscar do link</button><button type="button" class="btn sm" data-action="ref-clear-thumb" data-id="${n.id}">Remover</button></div></div></div>` : ''}
        <div class="field"><label for="rf-note">${txt ? 'Texto' : 'Nota'}</label><textarea class="textarea" id="rf-note" name="note" rows="${txt ? 5 : 3}" maxlength="${txt ? 2000 : 600}" ${txt ? 'required' : 'placeholder="Por que esta referência importa?"'}>${esc(n.note)}</textarea></div>
        ${txt ? refStyleField(n.title) : ''}
        <div class="field"><label for="rf-parent">Dentro de</label><select class="select" id="rf-parent" name="parent">${refTreeOptions(sub, n.parent_id || '')}</select></div>
        ${txt ? '' : refTasksBlock(n)}
        <div class="acts"><button type="button" class="btn danger ghost" data-action="ref-delete" data-id="${n.id}">Excluir</button><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
  }
  function refSubmit(form) {
    const f = new FormData(form), n = getRef(form.dataset.id);
    if (!n) return;
    const txt = n.kind === 'text', patch = {};
    if (txt) {
      patch.note = String(f.get('note') || '').trim().slice(0, 2000);
      if (!patch.note) { toast('Escreva o texto', 'error'); return; }
      patch.title = f.get('style') === 'h' ? 'h' : '';
    } else {
      const title = String(f.get('title') || '').trim().slice(0, 120);
      patch.title = title; patch.note = String(f.get('note') || '').trim().slice(0, 600);
      if (isRefBox(n) && !title) { toast('Dê um nome', 'error'); return; }
      if (!isRefBox(n)) {
        let raw = String(f.get('url') || '').trim();
        if (raw && !/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
        if (raw) { try { raw = new URL(raw).href; } catch (e) { toast('Link inválido', 'error'); return; } }
        patch.url = raw;
        if (!title) patch.title = hostOf(raw);
      }
    }
    const parent = String(f.get('parent') || '') || null;
    if (parent !== (n.parent_id || null) && !(parent && refDesc(n.id).has(parent))) {
      // vai para outro quadro: ganha novo lugar lá e perde as linhas daqui
      patch.parent_id = parent; patch.x = null; patch.y = null;
      S.refEdges.filter((x) => x.a === n.id || x.b === n.id).forEach((x) => removeRow('ref_edges', x.id));
      S.refEdges = S.refEdges.filter((x) => x.a !== n.id && x.b !== n.id);
    }
    refSave(n, patch);
    if (patch.url && !n.thumb) refAutoThumb(n);
    closeOverlay(); render();
  }
  function refNewSubmit(form) {
    const f = new FormData(form), kind = form.dataset.kind, parent = form.dataset.parent || null;
    if (kind === 'text') {
      const note = String(f.get('note') || '').trim().slice(0, 2000);
      if (!note) { toast('Escreva o texto', 'error'); return; }
      const sp = mbSpot(MB_W.text);
      const n = refNew('text', parent, { note, title: f.get('style') === 'h' ? 'h' : '', x: sp.x, y: sp.y });
      mb.sel = { t: 'i', id: n.id };
    } else {
      const title = String(f.get('title') || '').trim().slice(0, 120);
      if (!title) { toast('Dê um nome', 'error'); return; }
      const sp = mbSpot(MB_W.box);
      refNew(kind, parent, { title, x: sp.x, y: sp.y });
    }
    closeOverlay(); render();
  }
  function refDelete(id) {
    const n = getRef(id);
    if (!n) return;
    const gone = refDesc(id), rows = S.refs.filter((x) => gone.has(x.id));
    const eds = S.refEdges.filter((x) => gone.has(x.a) || gone.has(x.b));
    const aff = S.tasks.filter((t) => taskRefs(t).some((x) => gone.has(x))).map((t) => [t, t.ref_ids]);
    S.refs = S.refs.filter((x) => !gone.has(x.id));
    S.refEdges = S.refEdges.filter((x) => !eds.includes(x));
    aff.forEach(([t]) => { t.ref_ids = t.ref_ids.filter((x) => !gone.has(x)); });
    mb.sel = null;
    closeOverlay();
    if (S.route.view === 'refs' && S.route.ref && gone.has(S.route.ref)) location.hash = n.parent_id ? `#/referencias/${n.parent_id}` : '#/referencias';
    else render();
    undoable(`${REF_KINDS[n.kind] ? REF_KINDS[n.kind].label : n.kind === 'text' ? 'Texto' : 'Referência'} excluído${rows.length > 1 ? ` (${plural(rows.length, 'item', 'itens')})` : ''}`, () => {
      S.refs.push(...rows); S.refEdges.push(...eds);
      aff.forEach(([t, old]) => { t.ref_ids = old; });
      render();
    }, () => { removeRow('ref_nodes', id); aff.forEach(([t]) => persist('tasks', t)); });
  }
  // Ligação referência ↔ tarefa (fica na tarefa: ref_ids)
  function refAfterLink(focusId) {
    if (drawerId) refreshDrawer();
    const box = document.getElementById('rf-tasks'), n = box && getRef(document.getElementById('rf-tq').dataset.ref);
    if (box && n) { box.outerHTML = refTasksBlock(n); }
    render();
    const i = document.getElementById(focusId); if (i) i.focus();
  }
  function refAttach(refId, taskId) {
    const t = getTask(taskId);
    if (!t || !getRef(refId) || taskRefs(t).includes(refId)) return;
    updateTask(t, { ref_ids: [...taskRefs(t), refId] });
  }
  function refDetach(refId, taskId) {
    const t = getTask(taskId);
    if (t) updateTask(t, { ref_ids: taskRefs(t).filter((x) => x !== refId) });
  }
  function refOpenEl(n) {
    const name = esc(refName(n));
    if (isRefBox(n)) return `<a class="ref-open" href="#/referencias/${n.id}" data-action="close-overlay">${name}<small>${REF_KINDS[n.kind].label}</small></a>`;
    if (n.url) return `<a class="ref-open" href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener noreferrer">${name}<small>${esc(hostOf(n.url))}</small></a>`;
    return `<a class="ref-open" href="#/referencias${n.parent_id ? '/' + n.parent_id : ''}" data-action="close-overlay">${name}<small>${n.kind === 'text' ? 'Texto' : 'Imagem'}</small></a>`;
  }
  function refDrawerHTML(t) {
    const list = taskRefs(t).map(getRef).filter(Boolean);
    return `${list.map((n) => `<div class="link-item ref-li"><span class="ref-th xs">${refThumbHTML(n)}</span>${refOpenEl(n)}<button type="button" class="icon-btn sm" data-action="ref-detach" data-value="${n.id}" aria-label="Desligar ${esc(refName(n))}">${icon('x', 14)}</button></div>`).join('')}
      <input class="input ref-pick" id="d-ref-q" placeholder="${S.refs.length ? 'Buscar referência para ligar' : 'Nenhuma referência criada ainda'}" aria-label="Buscar referência para ligar" autocomplete="off" ${S.refs.length ? '' : 'disabled'}>
      <div class="ref-res" id="d-ref-res"></div>
      <a class="link-btn" href="#/referencias" data-action="close-overlay">Abrir referências</a>`;
  }
  function refPickResults(q, t) {
    q = q.trim().toLowerCase();
    const have = new Set(taskRefs(t));
    const list = S.refs.filter((n) => !have.has(n.id) && (!q || [n.title, n.url, n.note, refPathText(n)].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 8);
    return list.map((n) => `<button type="button" class="ref-res-row" data-action="ref-attach" data-value="${n.id}"><span class="ref-th xs">${refThumbHTML(n)}</span><span class="grow">${esc(refName(n))}</span><small>${esc(refKindLabel(n))}</small></button>`).join('') || '<p class="ref-none">Nenhuma referência encontrada.</p>';
  }
  // Imagem que não carrega some e deixa só o ícone
  document.addEventListener('error', (e) => {
    const c = e.target && e.target.classList;
    if (!c) return;
    if (c.contains('ref-img')) e.target.remove();
    else if (c.contains('mb-img')) { const p = e.target.parentNode; e.target.remove(); if (p) p.innerHTML = `<span class="mb-imgph">${icon('image', 26)}</span>`; mbEdgesSoon(); }
  }, true);
  document.addEventListener('paste', (e) => {
    if (S.route.view !== 'refs' || overlay.firstElementChild) return;
    const imgs = [...((e.clipboardData && e.clipboardData.files) || [])].filter((f) => /^image\//.test(f.type));
    if (imgs.length) { e.preventDefault(); imgs.forEach((f) => refImageFrom(f, null)); return; }
    if (e.target.closest && e.target.closest('input, textarea')) return;
    const txt = ((e.clipboardData && e.clipboardData.getData('text')) || '').trim();
    if (/^https?:\/\/\S+$/i.test(txt)) { e.preventDefault(); if (refAddUrl(txt)) refRefresh(); }
  });
  document.addEventListener('dragover', (e) => { if (S.route.view === 'refs' && !overlay.firstElementChild && e.dataTransfer && [...e.dataTransfer.types].some((x) => x === 'Files' || x === 'text/uri-list')) e.preventDefault(); });
  document.addEventListener('drop', (e) => {
    if (S.route.view !== 'refs' || overlay.firstElementChild || !e.dataTransfer) return;
    const imgs = [...e.dataTransfer.files].filter((f) => /^image\//.test(f.type));
    const uri = (e.dataTransfer.getData('text/uri-list') || '').split('\n').find((x) => /^https?:\/\//i.test(x));
    if (!imgs.length && !uri) return;
    e.preventDefault();
    const at = e.target.closest && e.target.closest('#mb') && mb.view ? { x: e.clientX, y: e.clientY } : null;
    if (imgs.length) imgs.forEach((f, i) => refImageFrom(f, null, at && { x: at.x + i * 24, y: at.y + i * 24 }));
    else if (refAddUrl(uri, at)) refRefresh();
  });

  function parseRoute() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    if (parts[0] === 'pomodoro') return { view: 'pomodoro' };
    if (parts[0] === 'revisao') return { view: 'review' };
    if (parts[0] === 'referencias') return { view: 'refs', ref: parts[1] || null };
    if (parts[0] === 'financas') return { view: 'finance', item: parts[1] === 'item' && parts[2] ? parts[2] : null };
    if (parts[0] === 'nova') { pendingNew = true; return { view: 'home' }; }
    if (parts[0] === 'p' && parts[1]) return { view: 'project', id: parts[1], tab: ['board', 'activity'].includes(parts[2]) ? parts[2] : 'list' };
    return { view: 'home' };
  }
  window.addEventListener('hashchange', () => {
    const prev = S.route;
    S.route = parseRoute();
    S.sidebarOpen = false;
    S.homeEdit = false;
    if (!(prev.view === 'project' && S.route.view === 'project' && prev.id === S.route.id)) {
      S.filters = { q: '', priority: 'all', label: 'all', ms: 'all', due: 'all' };
      S.boardDoneAll = false;
      S.filtersOpen = false;
    }
    if (pomoFull) { pomoFull = false; try { if (document.fullscreenElement) document.exitFullscreen(); } catch (err) {} }
    const swap = () => {
      closeOverlay();
      render();
      const vw = document.querySelector('.view');
      if (vw) vw.classList.add('enter');
      window.scrollTo(0, 0);
    };
    if (document.startViewTransition && !motionOff() && !overlay.firstElementChild) { try { document.startViewTransition(swap); } catch (err) { swap(); } } else swap();
    openPending();
  });
  window.addEventListener('online', async () => {
    if (S.loadError) { retryLoad(); return; }
    if (S.stale && S.user) { await Store.flush(); await loadData(); if (!overlay.firstElementChild && !dragId) render(); }
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && pomoFull) { pomoFull = false; render(); } });
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    tick();
    if (overlay.firstElementChild || dragId) return;
    if (S.loadError) { retryLoad(); return; }
    if (Store.mode === 'cloud' && S.user && Date.now() - lastSync > 15000) await loadData();
    runRecurrences();
    render();
  });
  // Só recarrega quando não há nada em curso (janela aberta, arrasto, "Desfazer" ou envio pendente).
  const busy = () => !!(overlay.firstElementChild || dragId || pendingUndo.size || Store.pending() || S.homeEdit || reorderMode);
  let refreshing = false;
  async function refreshData() {
    if (refreshing || document.hidden || busy() || Store.mode !== 'cloud' || !S.user) return;
    refreshing = true;
    try {
      await loadData(); // confere o servidor antes de gerar recorrências
      if (!overlay.firstElementChild && !dragId) { runRecurrences(); render(); }
    } finally { refreshing = false; }
  }
  // Alternar entre janelas não muda a visibilidade: atualiza também ao focar.
  window.addEventListener('focus', () => { if (Date.now() - lastSync > 15000) refreshData(); });
  setInterval(() => {
    if (Store.mode === 'cloud') refreshData();
    else if (!document.hidden && !busy() && runRecurrences()) render();
  }, 10 * 60 * 1000);
  window.matchMedia && matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (ev) => {
    let stored = null;
    try { stored = localStorage.getItem('taskhub:theme'); } catch (err) {}
    if (!stored) { document.documentElement.dataset.theme = ev.matches ? 'dark' : 'light'; applyAccent(); render(); }
  });

  /* ---------- início ---------- */
  async function boot() {
    applyDensity();
    applyAccent();
    render();
    S.route = parseRoute();
    S.user = await Store.getUser();
    if (Store.mode === 'cloud') {
      // Voltou pelo link de "Esqueci a senha": pede a nova senha antes de abrir o app.
      Store.onRecovery(() => { S.recovery = true; S.authMode = 'newpass'; S.authMsg = null; render(); });
      if (/type=recovery/.test(location.hash)) { S.recovery = true; S.authMode = 'newpass'; }
      Store.onAuth(async (event, user) => {
        const was = S.user;
        S.user = user;
        if (user && !was) { await loadData(); runRecurrences(); S.loading = false; render(); openPending(); }
        if (!user) { normalize({}); lastSync = 0; S.loadError = false; S.loading = false; render(); }
      });
    }
    if (S.user) { await loadData(); runRecurrences(); }
    S.loading = false;
    render();
    openPending();
  }
  boot();

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    const hadWorker = !!navigator.serviceWorker.controller; // na primeira visita não há o que avisar
    let warned = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker && !warned) { warned = true; updateToast(); } });
    navigator.serviceWorker.register('sw.js').then((reg) => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  }
})();
