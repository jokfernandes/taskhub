// Cloudflare Pages Function: GET /api/thumb?url=...
// Lê a página do link e devolve { image, title } (og:image / twitter:image). Não baixa nem repassa a imagem.
// Só funciona quando o Pages está ligado ao GitHub (a pasta functions/ fica na raiz do repositório).

const MAX_HTML = 300 * 1024;

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export function parseMeta(html, base) {
  const meta = {};
  for (const tag of html.match(/<meta\s[^>]*>/gi) || []) {
    const key = (tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const val = (tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i) || []).slice(1).find((x) => x !== undefined);
    if (key && val && !meta[key.toLowerCase()]) meta[key.toLowerCase()] = decode(val.trim());
  }
  const titleTag = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
  const title = meta['og:title'] || meta['twitter:title'] || (titleTag ? decode(titleTag.trim()) : '');
  let image = meta['og:image:secure_url'] || meta['og:image'] || meta['og:image:url'] || meta['twitter:image'] || meta['twitter:image:src'] || '';
  try { image = image ? new URL(image, base).href : ''; } catch (e) { image = ''; }
  if (!/^https:\/\//i.test(image)) image = '';
  return { image, title: title.slice(0, 160) };
}

const json = (body, status = 200, cache = 'public, max-age=86400') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });

export function allowedTarget(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password || (u.port && u.port !== '80' && u.port !== '443')) return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || h.endsWith('.local') || h.endsWith('.internal') || h === 'localhost' || /^[\d.]+$/.test(h) || h.includes(':')) return null; // sem IPs nem nomes internos
  return u;
}

// GET /api/thumb?img=...: repassa a imagem de capa, só para o app ler as cores dela (muitos sites bloqueiam a leitura direta).
const MAX_IMG = 4 * 1024 * 1024;
async function passImage(raw) {
  const target = allowedTarget(raw);
  if (!target) return json({ error: 'invalid url' }, 400, 'no-store');
  try {
    const res = await fetch(target.href, { redirect: 'follow', signal: AbortSignal.timeout(6000), headers: { accept: 'image/*' } });
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!res.ok || !/^image\/(jpeg|png|webp|gif|avif)$/.test(type) || Number(res.headers.get('content-length') || 0) > MAX_IMG) return json({ error: 'not an image' }, 415, 'no-store');
    const body = await res.arrayBuffer();
    if (body.byteLength > MAX_IMG) return json({ error: 'too large' }, 413, 'no-store');
    return new Response(body, { headers: { 'content-type': type, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } });
  } catch (e) { return json({ error: 'unavailable' }, 502, 'no-store'); }
}

export async function onRequestGet({ request }) {
  // só o próprio app pode chamar (o navegador envia Sec-Fetch-Site: same-origin)
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return json({ error: 'forbidden' }, 403, 'no-store');
  const img = new URL(request.url).searchParams.get('img');
  if (img) return passImage(img);
  const target = allowedTarget(new URL(request.url).searchParams.get('url') || '');
  if (!target) return json({ error: 'invalid url' }, 400, 'no-store');
  try {
    const res = await fetch(target.href, {
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; TaskhubBot/1.0)', accept: 'text/html,application/xhtml+xml' }
    });
    if (!res.ok || !/html/i.test(res.headers.get('content-type') || '')) return json({ image: '', title: '' }, 200, 'public, max-age=600');
    const reader = res.body.getReader(), dec = new TextDecoder();
    let html = '', size = 0;
    while (size < MAX_HTML) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      html += dec.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
    try { await reader.cancel(); } catch (e) {}
    return json(parseMeta(html, res.url || target.href));
  } catch (e) {
    return json({ image: '', title: '' }, 200, 'public, max-age=300');
  }
}
