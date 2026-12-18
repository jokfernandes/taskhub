// Service worker: a página vem da rede (com reserva no cache); os demais arquivos abrem do cache
// na hora e são atualizados em segundo plano. Subir CACHE a cada versão publicada.
const CACHE = 'taskhub-v74';
const ASSETS = ['./', './index.html', './styles.css', './js/tema.js', './js/core.js', './js/dados.js', './js/pecas.js', './js/pomodoro.js', './js/preferencias.js', './js/telas.js', './js/tarefa.js', './js/eventos.js', './js/selecao.js', './js/revisao.js', './js/rapida.js', './js/calendario.js', './js/planejamento.js', './js/visao-geral.js', './js/financas.js', './js/dialogos.js', './js/referencias.js', './js/movimento.js', './js/inicio.js', './store.js', './config.js', './vendor/supabase.js', './manifest.webmanifest', './icon.svg', './brand/symbol.png', './fonts/inter.woff2', './fonts/manjari-Thin.woff2', './fonts/manjari-Regular.woff2', './fonts/manjari-Bold.woff2'];

self.addEventListener('install', (e) => {
  // cache: 'reload' evita pegar arquivo velho do cache HTTP do navegador.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== 'taskhub-share').map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

const keep = (req, res) => {
  if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
};
// Rede com prazo: com sinal ruim, cai para o cache em 3 s em vez de ficar esperando.
function netFirst(req) {
  return new Promise((resolve) => {
    let done = false;
    const fallback = () => caches.match(req).then((m) => m || caches.match('./index.html')).then((m) => { if (!done && m) { done = true; resolve(m); } return m; });
    const timer = setTimeout(fallback, 3000);
    fetch(req)
      .then((res) => { clearTimeout(timer); keep(req, res); if (!done) { done = true; resolve(res); } })
      .catch(() => { clearTimeout(timer); fallback().then((m) => { if (!done) { done = true; resolve(m || Response.error()); } }); });
  });
}
function cacheFirst(req) {
  return caches.match(req).then((hit) => {
    const net = fetch(req).then((res) => keep(req, res)).catch(() => hit);
    return hit || net;
  });
}

// Menu Compartilhar do Android: guarda o que chegou e abre Referências.
async function share(req) {
  try {
    const f = await req.formData(), c = await caches.open('taskhub-share'), files = f.getAll('images').filter((x) => x && x.size).slice(0, 10);
    await Promise.all(files.map((x, i) => c.put(`/share/${i}`, new Response(x, { headers: { 'content-type': x.type } }))));
    await c.put('/share/meta', new Response(JSON.stringify({ title: f.get('title') || '', text: f.get('text') || '', url: f.get('url') || '', files: files.length, names: files.map((x) => x.name || '') })));
  } catch (err) {}
  return Response.redirect('./#/compartilhar', 303);
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'POST' && new URL(req.url).origin === location.origin && new URL(req.url).pathname.endsWith('/compartilhar')) { e.respondWith(share(req)); return; }
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin || new URL(req.url).pathname.startsWith('/api/')) return;
  e.respondWith(req.mode === 'navigate' ? netFirst(req) : fromAuthLink(e).then((fresh) => (fresh ? netFirst(req) : cacheFirst(req))));
});
// Página aberta pelo link do e-mail (recuperar senha ou link vencido): busca os arquivos da rede,
// para o código novo rodar já na primeira abertura, sem pegar a versão antiga do cache.
async function fromAuthLink(e) {
  try {
    const c = e.clientId && (await self.clients.get(e.clientId));
    return !!(c && /[#&?](type=recovery|error_code=|access_token=)/.test(c.url));
  } catch (err) { return false; }
}

// Tocar no aviso do Pomodoro traz o app para a frente.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('./'))));
});
