/* Camada de dados: modo local (localStorage) ou nuvem (Supabase).
   Todos os objetos usam snake_case, igual às colunas do banco.
   Na nuvem, toda escrita entra antes numa fila guardada no aparelho: se a internet cair,
   nada se perde e a fila é enviada quando a conexão voltar. */
(function () {
  'use strict';
  const cfg = window.TASKHUB_CONFIG || {};
  const isCloud = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  const LS_KEY = 'taskhub:data:v1';
  const PAGE = 1000; // limite padrão de linhas por pedido no Supabase
  // Link de "Esqueci a senha": lido antes de criar o cliente, que limpa o endereço e avisa
  // PASSWORD_RECOVERY uma única vez, logo ao iniciar (antes do app ter tempo de ouvir).
  const hp = new URLSearchParams(location.hash.replace(/^#\/?/, '')), qp = new URLSearchParams(location.search);
  let recovery = false; // vira true quando o cliente confirma o link (PASSWORD_RECOVERY)
  const recoveryCbs = [];
  // Link vencido ou já usado: guarda o motivo e tira o erro do endereço para não virar rota
  const linkError = hp.get('error_code') || hp.get('error') || qp.get('error_code') || qp.get('error') || null;
  if (linkError) history.replaceState(null, '', location.pathname);
  const sb = isCloud
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      })
    : null;
  if (sb) sb.auth.onAuthStateChange((event, session) => {
    // sessão nova ou renovada: envia o que ficou esperando (fora do aviso, para não travar o cliente)
    if (session && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')) setTimeout(() => { if (expired) flush(); }, 0);
    if (event !== 'PASSWORD_RECOVERY') return;
    recovery = true;
    recoveryCbs.forEach((cb) => cb());
  });

  const empty = () => ({ projects: [], tasks: [], activity: [], water_log: [], milestones: [], finance_items: [], finance_payments: [], finance_lines: [], finance_receipts: [], finance_meal: [], ref_nodes: [], ref_edges: [], pomo_log: [], prefs: [], project_templates: [] });

  /* ---------- gaveta do aparelho (IndexedDB) ----------
     Fila de envio e cópia para abrir sem internet. O localStorage tem só uns 5 MB e, com imagens, estourava. */
  const idb = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      if (!window.indexedDB) { rej(new Error('sem IndexedDB')); return; }
      const rq = indexedDB.open('taskhub', 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore('kv'); };
      rq.onsuccess = () => { rq.result.onversionchange = () => { rq.result.close(); dbp = null; }; res(rq.result); };
      rq.onerror = () => rej(rq.error);
      rq.onblocked = () => rej(new Error('IndexedDB ocupado'));
    }).catch((e) => { dbp = null; throw e; }));
    const run = (mode, fn) => open().then((db) => new Promise((res, rej) => {
      const tx = db.transaction('kv', mode), rq = fn(tx.objectStore('kv'));
      tx.oncomplete = () => res(rq && rq.result);
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error || new Error('gravação cancelada'));
    }));
    return { get: (k) => run('readonly', (o) => o.get(k)), set: (k, v) => run('readwrite', (o) => o.put(v, k)), del: (k) => run('readwrite', (o) => o.delete(k)) };
  })();

  const local = {
    read() {
      try {
        return Object.assign(empty(), JSON.parse(localStorage.getItem(LS_KEY) || '{}'));
      } catch (e) {
        return empty();
      }
    },
    write(data) {
      localStorage.setItem(LS_KEY, JSON.stringify(data));
    }
  };

  // Remove a linha e o que depende dela (no banco isso é feito por ON DELETE CASCADE).
  function cascadeRemove(data, table, id) {
    data[table] = (data[table] || []).filter((r) => r.id !== id);
    if (table === 'projects') {
      data.projects.forEach((p) => { if (p.parent_id === id) p.parent_id = null; });
      data.tasks = data.tasks.filter((t) => t.project_id !== id);
      data.activity = data.activity.filter((a) => a.project_id !== id);
      data.milestones = data.milestones.filter((m) => m.project_id !== id);
    }
    if (table === 'finance_items') {
      data.finance_payments = data.finance_payments.filter((x) => x.item_id !== id);
      data.finance_lines = data.finance_lines.filter((x) => x.item_id !== id);
      data.finance_receipts = data.finance_receipts.filter((x) => x.item_id !== id);
      data.finance_meal = (data.finance_meal || []).filter((x) => x.item_id !== id);
    }
    if (table === 'finance_lines') data.finance_receipts = data.finance_receipts.filter((x) => x.line_id !== id);
    if (table === 'ref_nodes') {
      // apagar uma pasta leva o que está dentro (no banco: ON DELETE CASCADE) e solta a ligação das tarefas
      const nodes = data.ref_nodes || [], gone = new Set([id]);
      for (let grew = true; grew;) { grew = false; nodes.forEach((n) => { if (n.parent_id && gone.has(n.parent_id) && !gone.has(n.id)) { gone.add(n.id); grew = true; } }); }
      data.ref_nodes = nodes.filter((n) => !gone.has(n.id));
      data.ref_edges = (data.ref_edges || []).filter((x) => !gone.has(x.a) && !gone.has(x.b));
      data.tasks.forEach((t) => { if (Array.isArray(t.ref_ids) && t.ref_ids.some((x) => gone.has(x))) t.ref_ids = t.ref_ids.filter((x) => !gone.has(x)); });
    }
    if (table === 'milestones') data.tasks.forEach((t) => { if (t.milestone_id === id) t.milestone_id = null; });
  }
  function upsertInto(data, table, row) {
    const list = data[table] || (data[table] = []);
    const i = list.findIndex((r) => r.id === row.id);
    if (i >= 0) list[i] = row;
    else list.push(row);
  }

  function check(res) {
    if (res.error) throw res.error;
    return res.data;
  }
  // Lê a tabela inteira em páginas: sem isso, o Supabase corta em 1.000 linhas.
  async function all(table, order) {
    const out = [];
    for (let from = 0; ; from += PAGE) {
      let q = sb.from(table).select('*');
      if (order) q = q.order(order, { ascending: true });
      q = q.order('id', { ascending: true }).range(from, from + PAGE - 1);
      const rows = check(await q);
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  }
  // Tabelas novas não derrubam o app se faltar a migração. Queda de rede é outra coisa: aí vale a cópia do aparelho.
  const missing = new Set();
  const noTable = (e) => !!e && (['PGRST205', '42P01'].includes(e.code) || /could not find the table|relation .* does not exist/i.test(e.message || ''));
  const soft = (p, table) => p.then((r) => { if (table) missing.delete(table); return r; }, (e) => {
    if (noTable(e)) { if (table) missing.add(table); return []; }
    if (!navigator.onLine || /fetch|network|load failed|timed? ?out/i.test((e && e.message) || '')) throw e;
    return [];
  });

  /* ---------- fila de escrita (só na nuvem) ---------- */
  let qUser = null, queue = [], seq = 0, running = false, offline = false, expired = false, retryTimer = 0;
  const waiters = new Map();
  const settle = (x, v) => { const w = waiters.get(x.seq); if (w) { waiters.delete(x.seq); w.res(v); } };
  // Última versão de cada linha que o servidor confirmou: com ela, uma edição envia só os campos que mudaram
  // (assim dois aparelhos abertos não apagam a alteração um do outro em campos diferentes).
  const synced = new Map();
  const sKey = (table, id) => `${table}:${id}`;
  function rememberAll(data) {
    synced.clear();
    Object.keys(data).forEach((table) => { if (Array.isArray(data[table])) data[table].forEach((r) => { if (r && r.id) synced.set(sKey(table, r.id), JSON.stringify(r)); }); });
  }
  function diff(table, row) {
    const base = synced.get(sKey(table, row.id));
    if (!base) return null; // linha nova (ou desconhecida): vai inteira
    const old = JSON.parse(base), patch = {};
    Object.keys(row).forEach((k) => { if (JSON.stringify(row[k]) !== JSON.stringify(old[k])) patch[k] = row[k]; });
    return patch;
  }
  const syncCbs = [], errorCbs = [];
  const qKey = () => `taskhub:queue:${qUser || 'anon'}`;
  // Duas cópias: uma pequena no localStorage (imediata, se couber) e a completa no IndexedDB. Vale a mais nova.
  const LS_MAX = 400000;
  let stamp = 0, safe = true, writing = null, dirty = false;
  async function qRead(key) {
    let a = null, b = null;
    try { const v = JSON.parse(localStorage.getItem(key) || 'null'); a = Array.isArray(v) ? { stamp: 1, q: v } : v; } catch (e) {}
    try { b = await idb.get(key); } catch (e) {}
    const best = [a, b].filter((x) => x && Array.isArray(x.q)).sort((x, y) => y.stamp - x.stamp)[0];
    return best || { stamp: 0, q: [] };
  }
  function emit() {
    const st = { pending: queue.length, sending: running, offline, expired, safe };
    syncCbs.forEach((f) => { try { f(st); } catch (e) {} });
  }
  function qWrite() {
    const key = qKey(), pack = { stamp: (stamp = Math.max(Date.now(), stamp + 1)), q: queue.map(({ flight, ...e }) => e) };
    let quick = false;
    try {
      const txt = JSON.stringify(pack);
      if (txt.length <= LS_MAX) { localStorage.setItem(key, txt); quick = true; } else localStorage.removeItem(key);
    } catch (e) { try { localStorage.removeItem(key); } catch (x) {} }
    if (quick) safe = true;
    emit();
    dirty = true;
    if (writing) return;
    // Uma gravação por vez: alterações seguidas viram uma só, sempre com a fila mais recente.
    writing = (async () => {
      while (dirty) {
        dirty = false;
        const k = qKey(), p = { stamp, q: queue.map(({ flight, ...e }) => e) };
        let inLs = false;
        try { inLs = !!localStorage.getItem(k); } catch (e) {}
        try { await idb.set(k, p); safe = true; } catch (e) { console.error(e); safe = inLs || !p.q.length; }
      }
      writing = null;
      emit();
    })();
  }
  let qReady = Promise.resolve();
  function setQueueUser(id) {
    if (!sb || id === qUser) return qReady;
    qUser = id;
    queue = [];
    if (!id) { emit(); return (qReady = Promise.resolve()); }
    qReady = qRead(qKey()).then((r) => {
      if (qUser !== id) return;
      const keys = new Set(queue.map((e) => e.k)); // o que entrou durante a leitura é mais novo
      const old = r.q.filter((e) => !keys.has(e.k));
      stamp = Math.max(stamp, r.stamp);
      queue = [...old, ...queue];
      queue.forEach((e, i) => { if (i < old.length) e.seq = -(old.length - i); });
      emit();
      if (queue.length) pump();
    });
    return qReady;
  }
  const keyOf = (e) => (e.op === 'move' ? `move:${e.task}` : `${e.table}:${e.op === 'save' ? e.row.id : e.id}`);
  function enqueue(entries) {
    const list = [].concat(entries);
    list.forEach((e) => { e.seq = ++seq; e.k = keyOf(e); });
    // Uma alteração nova na mesma linha substitui a antiga que ainda não saiu, no mesmo lugar da fila:
    // se fosse para o fim, um projeto editado de novo sairia depois das tarefas dele e o banco as recusaria.
    list.forEach((e) => {
      const i = e.op === 'save' ? queue.findIndex((x) => x.k === e.k && x.op === 'save' && !x.flight) : -1;
      // quem esperava a versão substituída segue em frente: o conteúdo dela já está na nova
      queue.forEach((x) => { if (x.k === e.k && !x.flight) settle(x, { queued: true }); });
      if (i >= 0) queue[i] = e;
      else queue = [...queue.filter((x) => x.k !== e.k || x.flight), e];
    });
    qWrite();
    const done = Promise.all(list.map((e) => new Promise((res, rej) => waiters.set(e.seq, { res, rej }))));
    pump();
    return done;
  }
  const RETRY = [0, 408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524];
  const isNet = (res) => !navigator.onLine || RETRY.includes(res.status || 0) || /fetch|network|load failed|timed? ?out/i.test((res.error && res.error.message) || '');
  // Sessão vencida (ou perdida): a alteração espera o novo login, não é descartada.
  async function isAuth(res) {
    const e = res.error || {};
    if (res.status === 401 || /^PGRST30[1-3]$/.test(e.code || '') || /\bjwt\b/i.test(e.message || '')) return true;
    if (e.code !== '42501' && res.status !== 403) return false;
    try { const { data } = await sb.auth.getSession(); return !(data && data.session); } catch (x) { return true; }
  }
  // Linhas de que esta depende no banco (chaves estrangeiras). Se alguma ainda está na fila, ela sai antes.
  const REFS = ['project_id', 'parent_id', 'item_id', 'line_id', 'a', 'b'];
  const needs = (e) => (e.op === 'move' ? [e.project] : e.op === 'save' ? REFS.map((k) => e.row[k]).filter(Boolean) : []);
  function nextEntry() {
    let e = queue[0];
    for (const seen = new Set([e]); ;) {
      const ids = needs(e), dep = ids.length && queue.find((x) => x.op === 'save' && !seen.has(x) && ids.includes(x.row.id));
      if (!dep) return e;
      seen.add(dep); e = dep;
    }
  }
  const sig = (row) => Object.keys(row).sort().join(',');
  // Junta alterações seguidas da mesma tabela num pedido só (ex.: reordenar projetos).
  function takeBatch() {
    const first = nextEntry();
    const batch = [first];
    if (first.op !== 'save' || first.ignore) return batch;
    const s = sig(first.row), ids = new Set([first.row.id]);
    const waiting = new Set(queue.filter((x) => x.op === 'save').map((x) => x.row.id));
    for (let i = queue.indexOf(first) + 1; i < queue.length && batch.length < 200; i++) {
      const x = queue[i];
      if (needs(x).some((id) => waiting.has(id) && !ids.has(id))) break; // depende de algo que ainda não saiu
      if (x.op !== 'save' || x.ignore || x.table !== first.table || ids.has(x.row.id) || sig(x.row) !== s) break;
      ids.add(x.row.id);
      batch.push(x);
    }
    return batch;
  }
  async function send(batch) {
    const e = batch[0];
    let res;
    try {
      const patch = e.op === 'save' && !e.ignore && batch.length === 1 ? diff(e.table, e.row) : null;
      if (e.ignore) res = await sb.from(e.table).upsert(e.row, { onConflict: 'id', ignoreDuplicates: true });
      else if (patch && !Object.keys(patch).length) res = {}; // nada mudou de fato
      else if (patch) res = await sb.from(e.table).update(patch).eq('id', e.row.id);
      else if (e.op === 'save') res = await sb.from(e.table).upsert(batch.length > 1 ? batch.map((x) => x.row) : e.row);
      else if (e.op === 'remove') res = await sb.from(e.table).delete().eq('id', e.id);
      else res = await sb.from('activity').update({ project_id: e.project }).eq('task_id', e.task);
    } catch (err) {
      res = { error: err, status: 0 };
    }
    if (res.error) { const net = isNet(res); return { error: res.error, net, auth: !net && (await isAuth(res)) }; }
    batch.forEach((x) => {
      if (x.op === 'save') synced.set(sKey(x.table, x.row.id), JSON.stringify(x.row));
      else if (x.op === 'remove') synced.delete(sKey(x.table, x.id));
    });
    return {};
  }
  async function pump() {
    if (running || !sb) return;
    running = true;
    emit();
    let renewed = false;
    try {
      while (queue.length) {
        const batch = takeBatch();
        batch.forEach((x) => { x.flight = true; });
        const r = await send(batch);
        batch.forEach((x) => { x.flight = false; });
        if (r.auth && !renewed) {
          renewed = true; // tenta renovar a sessão uma vez e envia de novo
          try { const x = await sb.auth.refreshSession(); if (!x.error) continue; } catch (e) {}
        }
        if (r.net || r.auth) {
          // Sem conexão ou sem sessão: tudo fica na fila. Quem esperava segue em frente (a mudança já está guardada).
          offline = !!r.net;
          expired = !!r.auth;
          queue.forEach((x) => settle(x, { queued: true }));
          clearTimeout(retryTimer);
          retryTimer = setTimeout(flush, 30000);
          break;
        }
        offline = false;
        expired = false;
        queue = queue.filter((x) => !batch.includes(x));
        qWrite();
        let orphan = false;
        batch.forEach((x) => {
          const w = waiters.get(x.seq);
          waiters.delete(x.seq);
          if (!w) orphan = true;
          else if (r.error) w.rej(r.error);
          else w.res({});
        });
        if (r.error) {
          console.error(r.error);
          if (orphan) errorCbs.forEach((f) => { try { f(r.error); } catch (e) {} });
        }
      }
    } finally {
      running = false;
      if (offline || expired) queue.forEach((x) => settle(x, { queued: true }));
      emit();
    }
  }
  function flush() {
    clearTimeout(retryTimer);
    if (!sb || !queue.length) return Promise.resolve(0);
    offline = false;
    expired = false;
    return pump().then(() => queue.length);
  }
  function applyQueue(data) {
    queue.forEach((e) => {
      if (e.op === 'save') { if (!e.ignore || !(data[e.table] || []).some((r) => r.id === e.row.id)) upsertInto(data, e.table, e.row); }
      else if (e.op === 'remove') cascadeRemove(data, e.table, e.id);
      else data.activity.forEach((a) => { if (a.task_id === e.task) a.project_id = e.project; });
    });
    return data;
  }
  if (sb) {
    window.addEventListener('online', () => { flush(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && queue.length && !running) flush(); });
  }

  window.Store = {
    mode: isCloud ? 'cloud' : 'local',

    async getUser() {
      if (!sb) return { local: true };
      const { data } = await sb.auth.getSession();
      const user = (data.session && data.session.user) || null;
      await setQueueUser(user && user.id);
      return user;
    },
    onAuth(cb) {
      if (sb) sb.auth.onAuthStateChange((event, session) => {
        const user = (session && session.user) || null;
        setQueueUser(user && user.id).then(() => cb(event, user));
      });
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signUp(email, password) {
      const { data, error } = await sb.auth.signUp({ email, password });
      if (error) throw error;
      return data;
    },
    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      if (error) throw error;
    },
    async updatePassword(password) {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw error;
      recovery = false;
    },
    // chama cb se o app abriu pelo link de recuperação (agora ou quando o cliente avisar)
    onRecovery(cb) {
      if (!sb) return;
      recoveryCbs.push(cb);
      if (recovery) cb();
    },
    // motivo do erro quando o link do e-mail venceu ou já foi usado (ex.: otp_expired)
    linkError,
    async signOut() {
      const k = `taskhub:snap:${qUser || 'anon'}`;
      try { localStorage.removeItem(k); } catch (e) {} // a fila fica: volta a enviar no próximo login
      try { await idb.del(k); } catch (e) {}
      if (sb) await sb.auth.signOut();
    },

    // Fila de sincronização: { pending, sending, offline, expired }
    onSync(cb) { syncCbs.push(cb); },
    onSyncError(cb) { errorCbs.push(cb); },
    pending() { return queue.length; },
    // false quando a tabela ainda não existe no banco (falta rodar a migração)
    has(table) { return !missing.has(table); },
    flush,

    // Sem conexão, abre com a última cópia salva neste aparelho (marcada com _stale).
    async load() {
      if (!sb) return local.read();
      const snapKey = `taskhub:snap:${qUser || 'anon'}`;
      let data;
      try {
        data = await this.fetchAll();
        rememberAll(data);
        idb.set(snapKey, data)
          .then(() => { try { localStorage.removeItem(snapKey); } catch (e) {} }) // a cópia antiga só ocupava espaço
          .catch(() => { try { localStorage.setItem(snapKey, JSON.stringify(data)); } catch (e) { try { localStorage.removeItem(snapKey); } catch (x) {} } });
      } catch (err) {
        let snap = null;
        try { snap = (await idb.get(snapKey)) || null; } catch (e) {}
        if (!snap) try { snap = JSON.parse(localStorage.getItem(snapKey) || 'null'); } catch (e) {}
        if (!snap || !isNet({ error: err, status: err && err.status })) throw err;
        data = Object.assign(empty(), snap, { _stale: true });
        synced.clear(); // cópia pode estar velha: envia linhas inteiras até o próximo carregamento
      }
      // Alterações ainda na fila valem por cima do que veio do servidor.
      return applyQueue(data);
    },
    async fetchAll() {
      const [projects, tasks, activity, water_log, milestones, finance_items, finance_payments, finance_lines, finance_receipts, finance_meal, ref_nodes, ref_edges, pomo_log, prefs, project_templates] = await Promise.all([
        all('projects', 'created_at'),
        all('tasks', 'created_at'),
        sb.from('activity').select('*').order('created_at', { ascending: false }).limit(500).then(check),
        soft(sb.from('water_log').select('*').order('day', { ascending: false }).limit(60).then(check), 'water_log'),
        soft(all('milestones', 'created_at'), 'milestones'),
        soft(all('finance_items', 'created_at'), 'finance_items'),
        soft(all('finance_payments'), 'finance_payments'),
        soft(all('finance_lines', 'created_at'), 'finance_lines'),
        soft(all('finance_receipts', 'created_at'), 'finance_receipts'),
        soft(all('finance_meal', 'created_at'), 'finance_meal'),
        soft(all('ref_nodes', 'created_at'), 'ref_nodes'),
        soft(all('ref_edges', 'created_at'), 'ref_edges'),
        soft(sb.from('pomo_log').select('*').order('ended_at', { ascending: false }).limit(500).then(check), 'pomo_log'),
        soft(sb.from('prefs').select('*').limit(5).then(check), 'prefs'),
        soft(all('project_templates', 'created_at'), 'project_templates')
      ]);
      return { projects, tasks, activity, water_log, milestones, finance_items, finance_payments, finance_lines, finance_receipts, finance_meal, ref_nodes, ref_edges, pomo_log, prefs, project_templates };
    },

    async save(table, row) {
      if (!sb) {
        const data = local.read();
        upsertInto(data, table, row);
        local.write(data);
        return;
      }
      return enqueue({ op: 'save', table, row: JSON.parse(JSON.stringify(row)) });
    },

    // Várias linhas de uma vez (importar backup): grava e envia em lotes.
    async saveMany(table, rows) {
      if (!rows.length) return;
      if (!sb) {
        const data = local.read();
        rows.forEach((r) => upsertInto(data, table, r));
        local.write(data);
        return;
      }
      return enqueue(rows.map((row) => ({ op: 'save', table, row: JSON.parse(JSON.stringify(row)) })));
    },

    // Cria só se a linha ainda não existir (usado pelo que é gerado sozinho, como as recorrências).
    async create(table, row) {
      if (!sb) {
        const data = local.read();
        if (!(data[table] || []).some((r) => r.id === row.id)) { upsertInto(data, table, row); local.write(data); }
        return;
      }
      return enqueue({ op: 'save', ignore: true, table, row: JSON.parse(JSON.stringify(row)) });
    },

    async remove(table, id) {
      if (!sb) {
        const data = local.read();
        cascadeRemove(data, table, id);
        local.write(data);
        return;
      }
      return enqueue({ op: 'remove', table, id });
    },

    // Leva o histórico da tarefa junto quando ela muda de projeto.
    async moveHistory(taskId, projectId) {
      if (!sb) {
        const data = local.read();
        data.activity.forEach((a) => { if (a.task_id === taskId) a.project_id = projectId; });
        local.write(data);
        return;
      }
      return enqueue({ op: 'move', task: taskId, project: projectId });
    },

    // Histórico completo de uma tarefa ou projeto (na abertura vêm só as 500 atividades mais recentes).
    async history(col, id) {
      if (!sb) return [];
      return check(await sb.from('activity').select('*').eq(col, id).order('created_at', { ascending: false }).limit(1000));
    },

    // Backup: na nuvem, busca o histórico e a água inteiros (na tela só ficam os mais recentes).
    async exportAll(state) {
      if (!sb) return { json: this.exportJSON(state) };
      try {
        const [activity, water, pomo] = await Promise.all([all('activity', 'created_at'), all('water_log', 'day'), soft(all('pomo_log', 'ended_at'), 'pomo_log')]);
        const data = applyQueue(Object.assign(empty(), { activity, water_log: water, pomo_log: pomo }));
        const alive = new Set(state.projects.map((p) => p.id));
        return { json: this.exportJSON({ ...state, activity: data.activity.filter((a) => !a.project_id || alive.has(a.project_id)), water: data.water_log, pomo: data.pomo_log }) };
      } catch (e) {
        console.error(e);
        return { json: this.exportJSON(state), partial: true };
      }
    },

    exportJSON(state) {
      return JSON.stringify(
        {
          app: cfg.APP_NAME || 'Taskhub',
          exported_at: new Date().toISOString(),
          projects: state.projects,
          tasks: state.tasks,
          activity: state.activity,
          water_log: state.water,
          milestones: state.milestones,
          finance_items: state.finItems,
          finance_payments: state.finPays,
          finance_lines: state.finLines,
          finance_receipts: state.finRecs,
          finance_meal: state.finMeal,
          ref_nodes: state.refs,
          ref_edges: state.refEdges,
          pomo_log: state.pomo,
          project_templates: state.templates,
          prefs: state.prefs
        },
        null,
        2
      );
    }
  };
})();
