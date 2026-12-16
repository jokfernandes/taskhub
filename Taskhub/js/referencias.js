/* Taskhub: Referências e quadro livre. */
'use strict';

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
  waveFor = row.id;
  return row;
}
function refPreview(n) {
  const pv = document.getElementById('rf-preview'), f = pv && pv.closest('form');
  if (pv && f && f.dataset.id === n.id) { pv.innerHTML = refThumbHTML(n); palFill(n); }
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
/* Lista (padrão no celular) ou quadro: a escolha fica neste aparelho. */
const refMode = () => { try { const v = localStorage.getItem('taskhub:refmode'); if (v === 'list' || v === 'board') return v; } catch (e) {} return window.matchMedia && matchMedia('(max-width: 860px)').matches ? 'list' : 'board'; };
const refModeBtns = () => `<div class="segmented ref-mode" role="group" aria-label="Como ver">${[['list', 'Lista', 'list'], ['board', 'Quadro', 'board']].map(([k, l, ic]) => `<button type="button" class="${refMode() === k ? 'on' : ''}" data-action="ref-mode" data-value="${k}" aria-pressed="${refMode() === k}" aria-label="${l}">${icon(ic, 15)}<span>${l}</span></button>`).join('')}</div>`;
const refCrumbs = (path) => `<nav class="ref-crumbs" aria-label="Caminho"><a class="crumb" href="#/referencias">${icon('chev', 13)}Referências</a>${path.slice(0, -1).map((x) => `<a class="crumb" href="#/referencias/${x.id}">${icon('chev', 13)}${esc(refName(x))}</a>`).join('')}</nav>`;
function refRow(n) {
  const s = refShape(n), nm = esc(refName(n)), nt = refTasks(n.id).length, b = isRefBox(n);
  const sub = [b ? `${REF_KINDS[n.kind].label}, ${plural(refKids(n.id).length, 'item', 'itens')}` : refName(n) === refKindLabel(n) ? '' : esc(refKindLabel(n)), nt ? plural(nt, 'tarefa', 'tarefas') : ''].filter(Boolean).join(' · ');
  const body = `<span class="rl-th ${s}">${s === 'link' && !refImgOk(n.thumb) ? `<span class="mb-low" aria-hidden="true">${esc((hostOf(n.url)[0] || '·').toUpperCase())}</span>` : refThumbHTML(n)}</span><span class="rl-txt"><b>${nm}</b>${s !== 'text' && n.note ? `<small>${esc(n.note)}</small>` : ''}${sub ? `<small>${sub}</small>` : ''}</span>`;
  const main = b ? `<a class="rl-main" href="#/referencias/${n.id}">${body}</a>` : n.url ? `<a class="rl-main" href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener noreferrer">${body}</a>` : `<button type="button" class="rl-main" data-action="ref-edit" data-id="${n.id}">${body}</button>`;
  return `<li class="rl-row" data-flip="ref-${n.id}">${main}<button type="button" class="icon-btn" data-action="ref-edit" data-id="${n.id}" aria-label="Editar ${nm}" title="Editar">${icon('edit', 17)}</button></li>`;
}
function refsList() {
  const cur = refCurrent(), path = cur ? refPath(cur) : [], items = refKids(cur && cur.id);
  const boxes = items.filter(isRefBox).sort(byOrder), rest = items.filter((n) => !isRefBox(n)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const add = (attrs, ic, l) => `<button type="button" ${attrs}>${icon(ic, 17)}${l}</button>`;
  return `${cur ? refCrumbs(path) : ''}<div class="page-head ref-ph-l"><div class="mb-title"><h1>${cur ? esc(refName(cur)) : 'Referências'}</h1>${cur ? `<button type="button" class="icon-btn" data-action="ref-edit" data-id="${cur.id}" aria-label="Editar" title="Editar">${icon('edit', 17)}</button>` : ''}</div>${refModeBtns()}</div>
      <form class="rl-add" data-form="refadd"><input class="input" id="ref-url" placeholder="Cole um link" aria-label="Novo link" autocomplete="off" inputmode="url"><button type="submit" class="mb-go" aria-label="Adicionar link" title="Adicionar link">${icon('plus', 18)}</button></form>
      <div class="rl-new" role="group" aria-label="Adicionar">${add('data-action="ref-pick-file"', 'image', 'Imagem')}${add('data-action="ref-new" data-value="text"', 'edit', 'Texto')}${add('data-action="ref-new" data-value="folder"', 'folder', 'Pasta')}${add('data-action="ref-new" data-value="group"', 'layers', 'Grupo')}${add('data-action="ref-new" data-value="project"', 'board', 'Projeto')}</div>
      ${items.length ? `<ul class="rl">${[...boxes, ...rest].map(refRow).join('')}</ul>` : '<div class="empty"><p>Nenhuma referência aqui. Cole um link acima ou envie uma imagem.</p></div>'}`;
}
/* Paleta: 5 cores que mais representam a imagem, do escuro ao claro. */
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function palette5(px, count = 5) {
  const b = new Map();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const k = (px[i] >> 4 << 8) | (px[i + 1] >> 4 << 4) | px[i + 2] >> 4, v = b.get(k) || [0, 0, 0, 0];
    v[0] += px[i]; v[1] += px[i + 1]; v[2] += px[i + 2]; v[3]++; b.set(k, v);
  }
  const all = [...b.values()].sort((x, y) => y[3] - x[3]).slice(0, 400).map((v) => ({ c: [v[0] / v[3], v[1] / v[3], v[2] / v[3]], n: v[3] }));
  // distância no OKLab: perto do que o olho separa
  all.forEach((x) => {
    const [r, g, bl] = x.c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * bl), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * bl), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * bl);
    x.o = [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  });
  const dist = (p, q) => Math.hypot(p.o[0] - q.o[0], (p.o[1] - q.o[1]) * 2, (p.o[2] - q.o[2]) * 2), out = all.slice(0, 1);
  while (out.length < count) {
    let best = null, bs = 0;
    all.forEach((x) => { const d = Math.min(...out.map((y) => dist(x, y))), s = d < 0.04 ? 0 : d * Math.pow(x.n, 0.35); if (s > bs) { bs = s; best = x; } });
    if (!best) break;
    out.push(best);
  }
  return out.sort((x, y) => x.o[0] - y.o[0]).map((x) => hex(x.c));
}
const palCache = new Map();
function refPalette(n) {
  const src = refImgOk(n.thumb);
  if (!src) return Promise.resolve([]);
  if (palCache.has(src)) return Promise.resolve(palCache.get(src));
  const read = (u) => new Promise((ok, no) => {
    const im = new Image();
    im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer';
    im.onload = () => { try { const c = document.createElement('canvas'), k = Math.min(1, 96 / Math.max(im.width, im.height)); c.width = Math.max(1, im.width * k | 0); c.height = Math.max(1, im.height * k | 0); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height); ok(palette5(x.getImageData(0, 0, c.width, c.height).data)); } catch (e) { no(e); } };
    im.onerror = no; im.src = u;
  });
  // Muitos sites não deixam ler a imagem deles: nesse caso passa pela função do próprio app.
  return read(src).catch(() => (src.startsWith('https:') ? read('/api/thumb?img=' + encodeURIComponent(src)) : [])).catch(() => []).then((p) => { if (p.length) palCache.set(src, p); return p; });
}
const palHTML = (p) => (p.length ? p.map((c) => `<button type="button" class="pal-c" data-action="pal-copy" data-value="${c}" aria-label="Copiar ${c}" title="Copiar ${c}"><i style="background:${c}"></i><span>${c.slice(1).toUpperCase()}</span></button>`).join('') : '<p>Este site não permite ler as cores. Envie a imagem para ver a paleta.</p>');
function palFill(n) {
  const el = document.getElementById('rf-pal');
  if (!el || !n || !refImgOk(n.thumb)) { if (el) el.closest('.field').hidden = true; return; }
  el.closest('.field').hidden = false;
  refPalette(n).then((p) => { const x = document.getElementById('rf-pal'); if (x && x.dataset.id === n.id) x.innerHTML = palHTML(p); });
}
async function palCopy(c, el) {
  c = c.toUpperCase();
  try { await navigator.clipboard.writeText(c); } catch (e) { toast('Não foi possível copiar', 'error'); return; }
  const s = el.querySelector('span');
  if (s) { s.textContent = 'Copiado'; setTimeout(() => { if (s.isConnected) s.textContent = c.slice(1); }, 1200); }
  announce(`${c} copiado`);
}
function refSetMode(v) { lsSet('taskhub:refmode', v); mb.sel = null; mb.linkFrom = null; render(); const b = document.querySelector(`.ref-mode [data-value="${v}"]`); if (b) b.focus({ preventScroll: true }); }

/* Compartilhar do Android: o service worker guarda o que chegou e a tela cria a referência depois de entrar. */
async function shareIn() {
  if (!pendingShare || S.loading || S.loadError || (Store.mode === 'cloud' && !S.user)) return;
  pendingShare = false;
  try { history.replaceState(null, '', location.pathname + '#/referencias'); } catch (e) {}
  S.route = { view: 'refs', ref: null };
  render();
  let n = 0;
  try {
    const c = await caches.open('taskhub-share'), meta = await c.match('/share/meta');
    if (meta) {
      const d = await meta.json();
      const link = (`${d.url || ''} ${d.text || ''} ${d.title || ''}`.match(/https?:\/\/[^\s<>"]+/) || [])[0];
      for (let i = 0; i < d.files; i++) { const f = await c.match(`/share/${i}`); if (f) { const b = await f.blob(); await refImageFrom(new File([b], d.names[i] || 'Imagem', { type: b.type }), null); n++; } }
      if (link && !n) { if (refAddUrl(link)) { n++; const r0 = S.refs[S.refs.length - 1], tt = String(d.title || '').trim(); if (tt && !/^https?:/i.test(tt)) refSave(r0, { title: tt.slice(0, 120) }); } }
      else if (!link && !n && String(d.text || '').trim()) { const sp = mbSpot(MB_W.text); refNew('text', null, { note: String(d.text).trim().slice(0, 2000), x: sp.x, y: sp.y }); n++; }
    }
    await caches.delete('taskhub-share');
  } catch (e) { console.error(e); }
  render();
  toast(n ? 'Salvo em Referências' : 'Não chegou nada para salvar', n ? '' : 'error');
}

function mbItemHTML(n) {
  const s = refShape(n), nm = esc(refName(n)), nt = refTasks(n.id).length, src = refImgOk(n.thumb);
  let inner;
  if (s === 'text') inner = `<div class="mb-text">${esc(n.note || '')}</div>`;
  else if (s === 'image') inner = `<span class="mb-imgbox">${src ? `<img class="mb-img" src="${esc(src)}" alt="" draggable="false" decoding="async" referrerpolicy="no-referrer">` : `<span class="mb-imgph">${icon('image', 26)}</span>`}</span>`;
  else if (s === 'box') inner = `<span class="mb-box-ico">${icon(REF_KINDS[n.kind].ic, 20)}</span><span class="mb-cap"><b>${nm}</b><small>${REF_KINDS[n.kind].label} · ${plural(refKids(n.id).length, 'item', 'itens')}</small></span>`;
  else if (!src) inner = `<span class="mb-low" aria-hidden="true">${esc((hostOf(n.url)[0] || '·').toUpperCase())}</span><span class="mb-cap"><b>${nm}</b>${n.title && n.title !== hostOf(n.url) ? `<small>${esc(hostOf(n.url))}</small>` : ''}</span>`;
  else inner = `<span class="mb-th">${refThumbHTML(n)}</span><span class="mb-cap"><b>${nm}</b><small>${esc(hostOf(n.url))}</small></span>`;
  const on = mb.sel && mb.sel.t === 'i' && mb.sel.id === n.id;
  return `<div class="mb-item ${s}${s === 'link' && !src ? ' low' : ''}${JUST.ref === n.id ? ' new' : ''}${s === 'text' && n.title === 'h' ? ' h' : ''}${on ? ' sel' : ''}" data-id="${n.id}" style="left:${Math.round(n.x)}px;top:${Math.round(n.y)}px;width:${itemW(n)}px" tabindex="0" role="group" aria-label="${SHAPE_LABEL[s]}: ${nm}">${inner}${nt ? `<span class="mb-chip" title="${plural(nt, 'tarefa ligada', 'tarefas ligadas')}">${icon('check', 11)}${nt}</span>` : ''}<span class="mb-rs" aria-hidden="true"></span></div>`;
}
function refsView() {
  if (refMode() === 'list') return refsList();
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
        ${cur ? refCrumbs(path) : ''}
        <div class="mb-title"><h1>${cur ? esc(refName(cur)) : 'Referências'}</h1>${cur ? `<button type="button" class="mb-btn sq" data-action="ref-edit" data-id="${cur.id}" aria-label="Editar" title="Editar">${icon('edit', 15)}</button>` : ''}${refModeBtns()}</div>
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
  if (refImgOk(n.thumb)) b.push(btn('ref-pal', 'palette', 'Cores'));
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
  if (bar.dataset.pal && !(s && s.id === bar.dataset.pal)) { delete bar.dataset.pal; bar.dataset.k = ''; }
  if (!bar.dataset.pal && bar.dataset.k !== html) { bar.innerHTML = html; bar.dataset.k = html; }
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
  if (!mbEl() || !mb.view) return { x: null, y: null }; // na lista, o quadro escolhe o lugar ao abrir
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
          <div class="ref-th-btns"><button type="button" class="btn sm" data-action="ref-pick-file" data-id="${n.id}">Enviar imagem</button><button type="button" class="btn sm" data-action="ref-fetch-thumb" data-id="${n.id}">Buscar do link</button><button type="button" class="btn sm" data-action="ref-clear-thumb" data-id="${n.id}">Remover</button></div></div></div>
        <div class="field" hidden><span class="lbl">Cores da imagem</span><div class="pal" id="rf-pal" data-id="${n.id}"><p>Lendo as cores…</p></div></div>` : ''}
        <div class="field"><label for="rf-note">${txt ? 'Texto' : 'Nota'}</label><textarea class="textarea" id="rf-note" name="note" rows="${txt ? 5 : 3}" maxlength="${txt ? 2000 : 600}" ${txt ? 'required' : 'placeholder="Por que esta referência importa?"'}>${esc(n.note)}</textarea></div>
        ${txt ? refStyleField(n.title) : ''}
        <div class="field"><label for="rf-parent">Dentro de</label><select class="select" id="rf-parent" name="parent">${refTreeOptions(sub, n.parent_id || '')}</select></div>
        ${txt ? '' : refTasksBlock(n)}
        <div class="acts"><button type="button" class="btn danger ghost" data-action="ref-delete" data-id="${n.id}">Excluir</button><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
  if (link) palFill(n);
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
document.addEventListener('click', (e) => {
  const el = e.target.closest && e.target.closest('[data-action]');
  if (!el) return;
  if (el.dataset.action === 'ref-mode') refSetMode(el.dataset.value);
  else if (el.dataset.action === 'pal-copy') palCopy(el.dataset.value, el);
  else if (el.dataset.action === 'ref-pal' && mb.sel && mb.sel.t === 'i') {
    const n = getRef(mb.sel.id), bar = document.getElementById('mb-bar');
    if (n && bar) refPalette(n).then((p) => { if (mb.sel && mb.sel.id === n.id) { bar.dataset.pal = n.id; bar.innerHTML = `<div class="pal">${palHTML(p)}</div>`; mbBar(); } });
  }
});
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
  if (parts[0] === 'calendario') return { view: 'calendar' };
  if (parts[0] === 'revisao') return { view: 'review' };
  if (parts[0] === 'referencias') return { view: 'refs', ref: parts[1] || null };
  if (parts[0] === 'financas') return { view: 'finance', item: parts[1] === 'item' && parts[2] ? parts[2] : null };
  if (parts[0] === 'compartilhar') { pendingShare = true; return { view: 'refs', ref: null }; }
  if (parts[0] === 'nova') { pendingNew = true; return { view: 'home' }; }
  if (parts[0] === 'p' && parts[1]) return { view: 'project', id: parts[1], tab: ['board', 'activity'].includes(parts[2]) ? parts[2] : 'list' };
  return { view: 'home' };
}
window.addEventListener('hashchange', () => {
  const prev = S.route;
  S.route = parseRoute();
  S.sidebarOpen = false;
  S.homeEdit = false;
  S.sel = null; S.bulkPop = null;
  if (!(prev.view === 'project' && S.route.view === 'project' && prev.id === S.route.id)) {
    S.filters = { q: '', priority: 'all', label: 'all', ms: 'all', due: 'all' };
    S.boardDoneAll = false;
    S.filtersOpen = false;
  }
  if (pomoFull) { pomoFull = false; try { if (document.fullscreenElement) document.exitFullscreen(); } catch (err) {} }
  const sameScreen = prev.view === S.route.view && (prev.id || '') === (S.route.id || '') && (prev.ref || '') === (S.route.ref || '') && (prev.item || '') === (S.route.item || '');
  const swap = () => {
    closeOverlay();
    render();
    if (sameScreen) return; // só mudou a aba: sem efeito de entrada e sem voltar ao topo
    const vw = document.querySelector('.view');
    if (vw) vw.classList.add('enter');
    window.scrollTo(0, 0);
  };
  if (!sameScreen && document.startViewTransition && !motionOff() && !overlay.firstElementChild) {
    try {
      const a = projMorph(prev.view === 'project' ? prev.id : S.route.id);
      const vt = document.startViewTransition(() => { swap(); projMorph(prev.view === 'project' ? prev.id : S.route.id, true); });
      vt.finished.finally(() => { a(); projMorphOff(); });
    } catch (err) { swap(); }
  } else swap();
  openPending();
  if (S.route.view === 'project' && S.route.tab === 'activity') { const pid = S.route.id; loadHistory('project_id', pid).then((ok) => { if (ok && S.route.id === pid && !overlay.firstElementChild) render(); }); }
});
window.addEventListener('online', async () => {
  if (S.loadError) { retryLoad(); return; }
  if (S.stale && S.user) { await Store.flush(); await loadData(); if (!overlay.firstElementChild && !dragId) render(); }
});
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && pomoFull) { pomoFull = false; render(); } });
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) return;
  forgotAt = 0;
  tick();
  if (modalOpen() || dragId || (sideOpen() && typingNow())) return;
  if (S.loadError) { retryLoad(); return; }
  if (Store.mode === 'cloud' && S.user && Date.now() - lastSync > 15000) await loadData();
  runRecurrences();
  render();
  syncDrawer();
});
// Depois de recarregar: o painel ao lado acompanha (ou fecha, se a tarefa sumiu).
function syncDrawer() { if (!drawerId) return; if (getTask(drawerId)) refreshDrawer(); else closeOverlay(); }
// Só recarrega quando não há nada em curso (janela aberta, arrasto, "Desfazer" ou envio pendente).
const busy = () => !!(modalOpen() || (sideOpen() && (typingNow() || DPOP || S.timeEdit)) || S.sel || dragId || pendingUndo.size || Store.pending() || S.homeEdit || reorderMode);
let refreshing = false;
async function refreshData() {
  if (refreshing || document.hidden || busy() || Store.mode !== 'cloud' || !S.user) return;
  refreshing = true;
  try {
    await loadData(); // confere o servidor antes de gerar recorrências
    if (!modalOpen() && !dragId) { runRecurrences(); render(); syncDrawer(); }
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
