// Carrega os scripts do Taskhub no Node, sem navegador e sem dependências.
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const ROOT = new URL('../Taskhub/', import.meta.url);
export const ORDER = [...fs.readFileSync(new URL('index.html', ROOT), 'utf8').matchAll(/<script src="(js\/[\w-]+\.js)"/g)].map((m) => m[1]).filter((f) => !/tema|inicio/.test(f));

// Elemento falso: aceita qualquer leitura, escrita ou chamada.
function fake() {
  const base = function () {};
  return new Proxy(base, {
    get: (t, k) => {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === Symbol.iterator) return [][Symbol.iterator].bind([]);
      if (k === 'length') return 0;
      if (k === 'firstElementChild') return null;
      if (k === 'matches' && t.mq) return false;
      if (k === 'querySelector' || k === 'closest') return () => null;
      if (k === 'querySelectorAll') return () => [];
      if (k === 'then') return undefined;
      return k in t && k !== 'name' && k !== 'prototype' ? t[k] : fake();
    },
    set: (t, k, v) => { t[k] = v; return true; },
    apply: () => fake()
  });
}
export class FakeLS {
  constructor(max = 5e6) { this.m = new Map(); this.max = max; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) {
    v = String(v);
    let n = v.length; this.m.forEach((x, y) => { if (y !== k) n += x.length; });
    if (n > this.max) throw new Error('QuotaExceededError');
    this.m.set(k, v);
  }
  removeItem(k) { this.m.delete(k); }
}
// IndexedDB mínimo: uma gaveta chave → valor, assíncrona como a real.
export function fakeIDB(data = new Map(), broken = false) {
  const later = (f) => setTimeout(f, 0);
  const store = { get: (k) => ({ get result() { return structuredClone(data.get(k)); } }), put: (v, k) => { data.set(k, structuredClone(v)); return {}; }, delete: (k) => { data.delete(k); return {}; } };
  const db = { createObjectStore() {}, close() {}, transaction() { const tx = { objectStore: () => store, error: null }; later(() => tx.oncomplete && tx.oncomplete()); return tx; } };
  return { data, open() { const rq = { result: db, error: new Error('bloqueado') }; later(() => { if (broken) rq.onerror(); else { rq.onupgradeneeded(); rq.onsuccess(); } }); return rq; } };
}
const FKS = [['project_id', 'projects'], ['parent_id', 'projects'], ['parent_id', 'ref_nodes'], ['item_id', 'finance_items'], ['line_id', 'finance_lines'], ['a', 'ref_nodes'], ['b', 'ref_nodes']];
// Supabase em memória. state: off = sem internet, expired = sessão vencida, fk = confere chaves estrangeiras, lag = demora de cada resposta (ms).
export function fakeSupabase(DB, state = {}) {
  const from = (table) => {
    let op = 'select', row, eq, range, lim, opt;
    const q = {
      select: () => q, order: () => q, range: (a, b) => { range = [a, b]; return q; }, limit: (n) => { lim = n; return q; }, eq: (k, v) => { eq = [k, v]; return q; },
      upsert: (r, o) => { op = 'upsert'; row = r; opt = o; return q; }, update: (r) => { op = 'update'; row = r; return q; }, delete: () => { op = 'delete'; return q; },
      then: (ok, bad) => new Promise((done) => {
        const res = (v) => (state.lag ? setTimeout(() => done(v), state.lag) : done(v));
        if (state.off) return res({ error: { message: 'TypeError: Failed to fetch' }, status: 0 });
        if (!DB[table]) return res({ error: { code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache` }, status: 404 });
        if (state.expired) return res({ error: { code: 'PGRST303', message: 'JWT expired' }, status: 401 });
        // chaves estrangeiras como no banco: linha que aponta para um projeto, grupo ou item que não existe é recusada
        const bad23 = op === 'upsert' && [].concat(row).find((r) => FKS.some(([k, to]) => r[k] && (k !== 'parent_id' || to === table) && state.fk && !DB[to].some((x) => x.id === r[k]) && !(to === table && [].concat(row).some((x) => x.id === r[k]))));
        if (bad23) { (state.refused = state.refused || []).push(`${table}:${bad23.title || bad23.name || bad23.message}`); return res({ error: { code: '23503', message: 'violates foreign key constraint' }, status: 409 }); }
        state.calls = (state.calls || 0) + 1;
        let t = DB[table];
        if (op === 'select') { if (eq) t = t.filter((r) => r[eq[0]] === eq[1]); if (range) t = t.slice(range[0], range[1] + 1); if (lim) t = t.slice(0, lim); return res({ data: structuredClone(t), status: 200 }); }
        if (op === 'upsert') [].concat(row).forEach((r) => { const i = t.findIndex((x) => x.id === r.id); if (i < 0) t.push(structuredClone(r)); else if (!(opt && opt.ignoreDuplicates)) t[i] = { ...t[i], ...structuredClone(r) }; });
        if (op === 'update') t.forEach((r) => { if (r[eq[0]] === eq[1]) Object.assign(r, structuredClone(row)); });
        if (op === 'delete') DB[table] = t.filter((r) => r[eq[0]] !== eq[1]);
        return res({ status: 200 });
      }).then(ok, bad)
    };
    return q;
  };
  return { createClient: () => ({ from, auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), onAuthStateChange(f) { state.auth = f; }, refreshSession: async () => (state.expired ? { error: { message: 'Refresh Token Not Found' } } : { data: {} }), signOut: async () => {} } }) };
}
export const TABLES = ['projects', 'tasks', 'activity', 'water_log', 'milestones', 'finance_items', 'finance_payments', 'finance_lines', 'finance_receipts', 'finance_meal', 'ref_nodes', 'ref_edges', 'pomo_log', 'prefs', 'project_templates'];

export function load({ now, cloud, files = ORDER, ls = new FakeLS(), idb = fakeIDB(), state = {} } = {}) {
  const RealDate = Date;
  let offset = now ? new RealDate(now).getTime() - RealDate.now() : 0;
  class D extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + offset); } static now() { return RealDate.now() + offset; } }
  const doc = fake();
  doc.hidden = false;
  const ctx = {
    console, Date: D, Intl, Math, JSON, URL, URLSearchParams, TextEncoder, structuredClone, performance, crypto: webcrypto,
    setTimeout: (f, ms) => { const t = setTimeout(f, Math.min(ms || 0, 20)); if (t.unref && ms > 50) t.unref(); return t; }, clearTimeout, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, localStorage: ls, indexedDB: idb, document: doc, navigator: { onLine: true, platform: '', vibrate() {} }, location: { hash: '', origin: '', pathname: '/', protocol: 'file:', search: '' },
    addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 1440, innerHeight: 900, scrollTo() {}, getComputedStyle: () => ({}),
    MutationObserver: class { observe() {} }, ResizeObserver: class { observe() {} disconnect() {} }, history: { replaceState() {} }, fetch: async () => { throw new Error('sem rede'); }, FormData: class {}, Image: class {}, Blob: class {},
    TASKHUB_CONFIG: cloud ? { SUPABASE_URL: 'https://x.test', SUPABASE_ANON_KEY: 'k' } : {}
  };
  if (cloud) ctx.supabase = fakeSupabase(cloud, state);
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  ['store.js', ...files].forEach((f) => vm.runInContext(fs.readFileSync(new URL(f, ROOT), 'utf8'), ctx, { filename: f }));
  return { ctx, ls, idb, state, run: (code) => vm.runInContext(code, ctx), json: (code) => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, ctx)), wait: (ms = 40) => new Promise((r) => setTimeout(r, ms)), setNow: (v) => { offset = new RealDate(v).getTime() - RealDate.now(); } };
}
