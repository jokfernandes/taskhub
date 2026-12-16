/* Taskhub: Aparência na nuvem. Tema, cores, densidade, ordem da lista, organização da Visão geral e durações do Pomodoro
   acompanham o usuário. O movimento e "ocultar valores" continuam por aparelho. */
'use strict';

const PREF_KEYS = ['theme', 'skin', 'accent', 'accent2', 'density', 'sort', 'home', 'homecfg'];
const PREF_AT = 'taskhub:prefs:at'; // quando este aparelho mudou ou recebeu a aparência pela última vez
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
function prefPack() {
  const o = {};
  PREF_KEYS.forEach((k) => { const v = lsGet('taskhub:' + k); if (v !== null) o[k] = v; });
  const d = PM_DEFAULT().cfg;
  if (JSON.stringify(PM.cfg) !== JSON.stringify(d)) o.pomo = { ...PM.cfg };
  return o;
}
let prefT = 0, prefMute = false;
function prefsSoon() {
  if (prefMute || Store.mode !== 'cloud') return;
  lsSet(PREF_AT, nowISO());
  clearTimeout(prefT);
  prefT = setTimeout(prefsPush, 800);
}
function prefsPush() {
  clearTimeout(prefT); prefT = 0;
  if (Store.mode !== 'cloud' || !S.user || S.stale || S.loading && !lastSync || !Store.has('prefs')) return;
  const old = S.prefs[0], data = prefPack();
  if (old && JSON.stringify(old.data) === JSON.stringify(data)) return;
  const row = { ...(old || {}), id: old ? old.id : detUUID(`prefs:${S.user.id}`), data, updated_at: lsGet(PREF_AT) || nowISO() };
  S.prefs = [row];
  persist('prefs', row);
}
window.addEventListener('pagehide', () => { if (prefT) prefsPush(); });
// Ao carregar: a versão mais nova vale. Aparelho que nunca mudou nada recebe a da nuvem.
function prefsPull() {
  if (Store.mode !== 'cloud' || !S.user || !Store.has('prefs')) return;
  const row = S.prefs[0], at = lsGet(PREF_AT) || '';
  if (!row) { if (Object.keys(prefPack()).length) { if (!at) lsSet(PREF_AT, nowISO()); prefsPush(); } return; }
  const t = Date.parse(row.updated_at) || 0, mine = Date.parse(at) || 0;
  if (mine > t) { prefsPush(); return; }
  if (mine === t || prefT) return;
  prefMute = true;
  try {
    const d = row.data || {};
    PREF_KEYS.forEach((k) => { try { if (typeof d[k] === 'string') localStorage.setItem('taskhub:' + k, d[k]); else localStorage.removeItem('taskhub:' + k); } catch (e) {} });
    lsSet(PREF_AT, row.updated_at);
    const root = document.documentElement;
    root.dataset.theme = d.theme === 'dark' || d.theme === 'light' ? d.theme : systemTheme();
    ['skin', 'accent2'].forEach((k) => { if (d[k]) root.dataset[k] = d[k]; else delete root.dataset[k]; });
    S.sort = SORTS[d.sort] ? d.sort : 'priority';
    PM.cfg = { ...PM_DEFAULT().cfg, ...(d.pomo || {}) };
    if (!PM.running && PM.remaining > pomoTotal()) PM.remaining = pomoTotal();
    savePomo();
    applyDensity(); applyAccent();
  } finally { prefMute = false; }
}
