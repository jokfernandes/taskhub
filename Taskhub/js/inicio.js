/* Taskhub: Início do app. */
'use strict';

/* ---------- início ---------- */
async function boot() {
  introOnce();
  applyDensity();
  applyAccent();
  render();
  S.route = parseRoute();
  S.user = await Store.getUser();
  if (Store.mode === 'cloud') {
    // Voltou pelo link de "Esqueci a senha": pede a nova senha antes de abrir o app.
    Store.onRecovery(() => { S.recovery = true; S.authMode = 'newpass'; S.authMsg = null; render(); });
    // link vencido ou já usado: volta para o pedido de um link novo, com o aviso
    if (Store.linkError && !S.recovery) {
      const text = 'Este link expirou ou já foi usado. Peça um novo abaixo.';
      if (S.user) toast(text); else { S.authMode = 'reset'; S.authMsg = { ok: false, text }; }
    }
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
