/* Taskhub: Aparência na nuvem. Tema, cores, densidade, ordem da lista, organização da Visão geral e durações do Pomodoro
   acompanham o usuário. O movimento e "ocultar valores" continuam por aparelho. */
'use strict';

const PREF_KEYS = ['theme', 'skin', 'accent', 'accent2', 'density', 'sort', 'home', 'homecfg', 'tabs'];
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

/* ---------- atalhos da barra no celular ----------
   Início e Mais são fixos; os dois do meio a pessoa escolhe em Aparência. O que ficar de fora aparece em Mais. */
const TAB_OPTS = {
  projects: { label: 'Projetos', icon: 'folder', view: 'project' },
  calendar: { label: 'Calendário', icon: 'calendar', view: 'calendar', href: '#/calendario' },
  finance: { label: 'Finanças', icon: 'wallet', view: 'finance', href: '#/financas' },
  refs: { label: 'Referências', icon: 'link', view: 'refs', href: '#/referencias' },
  pomodoro: { label: 'Pomodoro', icon: 'timer', view: 'pomodoro', href: '#/pomodoro' },
  review: { label: 'Revisão', full: 'Revisão semanal', icon: 'listcheck', view: 'review', href: '#/revisao' }
};
const TAB_DEFAULT = ['projects', 'finance'];
function navTabs() {
  const v = (lsGet('taskhub:tabs') || '').split(',');
  return v.length === 2 && v[0] !== v[1] && v.every((k) => Object.prototype.hasOwnProperty.call(TAB_OPTS, k)) ? v : TAB_DEFAULT;
}
// Escolher o que já está no outro botão troca os dois de lugar.
function setNavTab(i, key) {
  const cur = [...navTabs()];
  if (cur[1 - i] === key) cur[1 - i] = cur[i];
  cur[i] = key;
  lsSet('taskhub:tabs', cur.join(','));
  prefsSoon();
}
const tabFields = () => `<div class="field only-narrow tab-pick"><span class="lbl">Atalhos da barra</span>
        <div class="split">${navTabs().map((cur, i) => `<select class="select" data-tab-slot="${i}" aria-label="${i ? 'Terceiro' : 'Segundo'} botão da barra">${Object.keys(TAB_OPTS).map((k) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${TAB_OPTS[k].full || TAB_OPTS[k].label}</option>`).join('')}</select>`).join('')}</div>
        <div class="sw-names">Os outros ficam em Mais.</div></div>`;
document.addEventListener('change', (e) => {
  const i = e.target.dataset && e.target.dataset.tabSlot;
  if (i === undefined) return;
  setNavTab(Number(i), e.target.value);
  render();
  document.querySelectorAll('[data-tab-slot]').forEach((s, n) => { s.value = navTabs()[n]; });
});
