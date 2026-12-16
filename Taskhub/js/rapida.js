/* Taskhub: Adição rápida em português, colar lista e modelos de projeto. */
'use strict';

/* ---------- "Carrossel depois de amanhã 14h !4 #social" ---------- */
const WEEKDAYS = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const wdOf = (w) => { const k = w.replace(/-feira$/, '').replace(/s$/, ''); return Object.prototype.hasOwnProperty.call(WEEKDAYS, k) ? WEEKDAYS[k] : null; };
const NUM_PT = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15 };
const ptNum = (s) => (/^\d{1,3}$/.test(s) ? +s : NUM_PT[s] || 0);
const WD_RE = '(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)s?(?:-feira)?';
// Cada regra lê o fim do texto, sem acento e em minúsculas, e devolve o que entendeu (ou null). As mais longas vêm primeiro.
const QUICK_RULES = [
  [new RegExp(`(?:toda|todas as|todo|todos os) (${WD_RE}(?:(?:,| e|, e)? ${WD_RE})*)$`), (m) => { const days = [...new Set(m[1].split(/[\s,]+/).map(wdOf).filter((x) => x !== null))].sort(); return days.length ? { rec: { freq: 'weekly', days } } : null; }],
  [/(?:todo dia util|todos os dias uteis|dias uteis)$/, () => ({ rec: { freq: 'weekdays' } })],
  [/(?:todo|todos os) dias? (\d{1,2})$/, (m) => (+m[1] >= 1 && +m[1] <= 31 ? { rec: { freq: 'monthly', day: +m[1] } } : null)],
  [/(?:todo dia|todos os dias|diariamente)$/, () => ({ rec: { freq: 'daily' } })],
  [/a cada (\w+) (dias?|semanas?)$/, (m) => { const n = ptNum(m[1]) * (m[2][0] === 's' ? 7 : 1); return n >= 1 && n <= 365 ? { rec: { freq: 'daily', interval: n } } : null; }],
  [/(?:toda semana|semanalmente)$/, (m, t0) => ({ rec: { freq: 'weekly', days: [t0.getDay()] } })],
  [/(?:todo mes|mensalmente)$/, (m, t0) => ({ rec: { freq: 'monthly', day: t0.getDate() } })],
  [/depois de amanha$/, (m, t0) => ({ due: addDays(t0, 2) })],
  [/(?:daqui a|em) (\w+) (dias?|semanas?|mes(?:es)?)$/, (m, t0) => {
    const n = ptNum(m[1]);
    if (!n) return null;
    if (m[2][0] !== 'm') return { due: addDays(t0, n * (m[2][0] === 's' ? 7 : 1)) };
    const d = new Date(t0.getFullYear(), t0.getMonth() + n, 1);
    d.setDate(Math.min(t0.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return { due: d };
  }],
  [/(?:semana que vem|proxima semana)$/, (m, t0) => ({ due: addDays(t0, ((8 - t0.getDay()) % 7) || 7) })],
  [new RegExp(`(?:proxim[ao] (${WD_RE})|(${WD_RE}) que vem)$`), (m, t0) => ({ due: addDays(t0, ((wdOf(m[1] || m[2]) - t0.getDay() + 6) % 7) + 1) })],
  [/(?:(?:no )?dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?$/, (m, t0) => {
    const y = m[3] ? +m[3] + (m[3].length === 2 ? 2000 : 0) : t0.getFullYear(), d = new Date(y, m[2] - 1, +m[1]);
    if (d.getMonth() !== m[2] - 1 || d.getDate() !== +m[1]) return null;
    if (!m[3] && d < t0) d.setFullYear(y + 1);
    return { due: d };
  }],
  [/(?:no )?dia (\d{1,2})$/, (m, t0) => {
    const n = +m[1];
    if (n < 1 || n > 31) return null;
    for (let i = 0; i < 4; i++) { const d = new Date(t0.getFullYear(), t0.getMonth() + i, n); if (d.getDate() === n && d >= t0) return { due: d }; }
    return null;
  }],
  [/(?:as|a partir das) (\d{1,2})(?:h|:)?(\d{2})?h?$/, (m) => quickHour(m[1], m[2], true)],
  [/(\d{1,2})(?:h(\d{2})?|:(\d{2})h?)$/, (m) => quickHour(m[1], m[2] || m[3], !!m[3])],
  [/hoje$/, (m, t0) => ({ due: t0 })],
  [/amanha$/, (m, t0) => ({ due: addDays(t0, 1) })],
  [new RegExp(`(${WD_RE})$`), (m, t0) => (/s$/.test(m[1]) ? null : { due: addDays(t0, ((wdOf(m[1]) - t0.getDay() + 6) % 7) + 1) })]
];
// "2h" solto costuma ser duração: sem "às", só vale de 6h a 23h.
function quickHour(h, m, sure) {
  h = +h; m = +(m || 0);
  return h > 23 || m > 59 || (!sure && h < 6) ? null : { time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` };
}
// Só lê atalhos no fim do texto, para não mexer em palavras que fazem parte do título.
function parseQuick(raw) {
  let text = String(raw).trim().replace(/\s+/g, ' ');
  const out = { labels: [] }, now = new Date(), t0 = startOfDay(now);
  for (let guard = 0; guard < 30 && text.includes(' '); guard++) {
    const last = text.slice(text.lastIndexOf(' ') + 1);
    if (/^![1-5]$/.test(last) && !out.priority) { out.priority = Number(last[1]); text = text.slice(0, -last.length).trim(); continue; }
    if (/^#\p{L}[\p{L}\p{N}_-]*$/u.test(last)) { const l = last.slice(1, 25); if (!out.labels.includes(l)) out.labels.unshift(l); text = text.slice(0, -last.length).trim(); continue; }
    // sem acento e com o mesmo número de letras, para cortar no lugar certo
    const low = [...text].map((ch) => fold(ch)[0] || ch).join('');
    if (low.length !== text.length) break;
    let hit = null;
    for (const [re, fn] of QUICK_RULES) {
      const m = re.exec(low);
      if (!m || !m.index || low[m.index - 1] !== ' ') continue;
      const v = fn(m, t0);
      if (!v || (v.due && (out.due_date || out.rec)) || (v.rec && (out.rec || out.due_date)) || (v.time && out.due_time)) continue;
      const prev = low.slice(0, m.index).trim().split(' ').pop();
      if (['a', 'da', 'de', 'do', 'na', 'no', 'para', 'pra'].includes(prev) && !/^(para|pra)$/.test(prev)) continue; // "Pauta de segunda" é título
      hit = { v, at: m.index, prev };
      break;
    }
    if (!hit) break;
    if (hit.v.due) out.due_date = ymd(hit.v.due);
    if (hit.v.time) out.due_time = hit.v.time;
    if (hit.v.rec) out.rec = { interval: 1, days: [], day: null, paused: false, ...hit.v.rec };
    text = text.slice(0, hit.at).trim();
    if (/^(para|pra)$/.test(hit.prev) && text.includes(' ')) text = text.slice(0, text.lastIndexOf(' ')); // "Enviar para amanhã" → "Enviar"
    text = text.replace(/[,;–-]$/, '').trim();
  }
  if (out.due_time && !out.due_date && !out.rec) out.due_date = ymd(out.due_time > `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` ? t0 : addDays(t0, 1));
  out.title = text;
  return out;
}
const quickParts = (q) => [q.rec ? describeRec(q.rec).toLowerCase() : '', q.due_date ? `prazo ${shortDate(q.due_date)}` : '', q.due_time ? hourText(q.due_time) : '', q.priority ? `prioridade ${PRIO[q.priority].toLowerCase()}` : '', ...q.labels.map((l) => `#${l}`)].filter(Boolean);
// Cria a tarefa (ou a recorrência) e devolve o texto do aviso.
function quickCreate(pid, q, extra) {
  const time = q.due_time && has14() ? { due_time: q.due_time } : {}, said = quickParts(has14() ? q : { ...q, due_time: null });
  if (q.rec) {
    const t0 = startOfDay(new Date());
    let start = t0;
    if (q.rec.freq === 'monthly') { const on = (i) => new Date(t0.getFullYear(), t0.getMonth() + i, Math.min(q.rec.day, new Date(t0.getFullYear(), t0.getMonth() + i + 1, 0).getDate())); start = on(0) >= t0 ? on(0) : on(1); }
    createTemplate(pid, { title: q.title, priority: q.priority || 3, rec: q.rec, start: ymd(start), extra: { labels: q.labels, ...time, ...(extra || {}) } });
    runRecurrences();
    return `Recorrência criada: ${said.join(', ')}`;
  }
  createTask(pid, q.title, { priority: q.priority || 3, due_date: q.due_date || null, labels: q.labels, ...time, ...(extra || {}) });
  return said.length ? `Tarefa criada: ${said.join(', ')}` : '';
}
// Mostra o que foi entendido enquanto a pessoa escreve.
function quickRead(i) {
  const el = i && document.querySelector(`.qk-read[data-for="${i.id}"]`);
  if (!el) return;
  const p = i.value.trim() ? quickParts(parseQuick(i.value)) : [];
  el.textContent = p.length ? cap(p.join(', ')) : el.dataset.empty;
  el.classList.toggle('on', p.length > 0);
}
document.addEventListener('input', (e) => { if (e.target.id === 'quick' || e.target.id === 'sa-title') quickRead(e.target); });

/* ---------- colar uma lista ---------- */
const listLines = (s) => String(s).split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map((x) => { const done = /^(?:[-*•]\s*)?\[[xX]\]/.test(x); return { done, text: x.replace(/^(?:[-*•–·]\s+|\d{1,3}[.)]\s+)?(?:\[[ xX]?\]\s*)?/, '').trim() }; }).filter((x) => x.text).slice(0, 100);
function pasteDialog(lines, pid, title) {
  const n = lines.length;
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Colar lista"><h2>${n} linhas coladas</h2>
      <form data-form="paste-list" data-pid="${pid}">
        <div class="field"><label for="pl-text">Uma tarefa por linha</label><textarea class="textarea" id="pl-text" name="text" rows="${Math.min(10, n + 1)}">${esc(lines.map((x) => x.text).join('\n'))}</textarea></div>
        <div class="field"><label for="pl-title">Ou tudo em uma tarefa só, com o nome</label><input class="input" id="pl-title" name="title" maxlength="120" value="${esc(title || '')}" placeholder="Ex.: Preparar campanha" autocomplete="off"></div>
        <div class="acts"><button type="submit" class="btn" name="how" value="steps">Criar uma com etapas</button><div class="r"><button type="button" class="btn ghost" data-action="close-overlay">Cancelar</button><button type="submit" class="btn primary" name="how" value="tasks">Criar ${n} tarefas</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const b = overlay.querySelector('.btn.primary'); if (b) b.focus(); }, 30);
}
document.addEventListener('input', (e) => { if (e.target.id === 'pl-text') { const n = listLines(e.target.value).length, b = overlay.querySelector('[name="how"][value="tasks"]'); b.textContent = `Criar ${plural(n, 'tarefa', 'tarefas')}`; b.disabled = !n; } });
document.addEventListener('paste', (e) => {
  const id = e.target.id;
  if (!['quick', 'sa-title', 'd-check'].includes(id)) return;
  const lines = listLines((e.clipboardData && e.clipboardData.getData('text')) || '');
  if (lines.length < 2) return;
  e.preventDefault();
  if (id === 'd-check') {
    const t = getTask(drawerId);
    if (!t) return;
    const was = t.checklist;
    updateTask(t, { checklist: [...was, ...lines.map((x) => ({ id: uid(), text: x.text, done: x.done }))] });
    afterTaskChange(t.id);
    const i = document.getElementById('d-check'); if (i) i.focus();
    undoable(`${lines.length} etapas adicionadas`, () => { if (getTask(t.id) === t) { updateTask(t, { checklist: was }); afterTaskChange(t.id); } }, () => {});
    return;
  }
  const form = e.target.closest('form'), pid = id === 'quick' ? S.route.id : form.elements.project.value;
  pasteDialog(lines, pid, e.target.value.trim());
});
function bulkAdd(p, items) {
  const made = [];
  items.forEach((q, i) => { const n = S.tasks.length; quickCreate(p.id, parseQuick(q.text), { position: Date.now() + i, ...(q.steps && q.steps.length ? { checklist: q.steps.map((s) => ({ id: uid(), text: s, done: false })) } : {}) }); made.push(...S.tasks.slice(n)); });
  return made;
}
document.addEventListener('submit', (e) => {
  const form = e.target, kind = form.dataset && form.dataset.form;
  if (kind === 'paste-list') {
    const f = new FormData(form), p = getProject(form.dataset.pid), lines = listLines(f.get('text')), how = e.submitter ? e.submitter.value : 'tasks';
    if (!p || !lines.length) return;
    if (how === 'steps') {
      const title = String(f.get('title')).trim();
      if (!title) { toast('Dê um nome para a tarefa', 'error'); document.getElementById('pl-title').focus(); return; }
      quickCreate(p.id, parseQuick(title), { checklist: lines.map((x) => ({ id: uid(), text: x.text, done: false })) });
      closeOverlay(); render(); toast(`Tarefa criada com ${plural(lines.length, 'etapa', 'etapas')}`);
    } else {
      const made = bulkAdd(p, lines);
      closeOverlay(); render();
      undoable(plural(made.length, 'tarefa criada', 'tarefas criadas'), () => { const ids = new Set(made.map((t) => t.id)); S.tasks = S.tasks.filter((t) => !ids.has(t.id)); ids.forEach((id) => removeRow('tasks', id)); render(); }, () => {});
    }
  } else if (kind === 'model') modelSubmit(form);
});

/* ---------- modelos de projeto: texto simples, uma tarefa por linha e "- " para etapas ---------- */
function modelTasks(text) {
  const out = [];
  String(text || '').split(/\r?\n/).forEach((raw) => {
    const x = raw.trim();
    if (!x) return;
    const m = /^[-*•]\s*(.+)$/.exec(x);
    if (m && out.length) out[out.length - 1].steps.push(m[1].slice(0, 200)); else out.push({ text: (m ? m[1] : x).slice(0, 160), steps: [] });
  });
  return out.slice(0, 200);
}
function recQuick(r) {
  if (r.freq === 'weekdays') return 'dias úteis';
  if (r.freq === 'monthly') return `todo dia ${r.day || 1}`;
  const names = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  if (r.freq === 'weekly') return r.days && r.days.length ? `toda ${r.days.map((d) => names[d]).join(' e ')}` : 'toda semana';
  return (r.interval || 1) === 1 ? 'todo dia' : `a cada ${r.interval} dias`;
}
function modelFrom(p) {
  const line = (t) => [t.title, t.recurrence ? recQuick(t.recurrence) : '', t.priority !== 3 ? `!${t.priority}` : '', ...t.labels.filter((l) => /^\p{L}[\p{L}\p{N}_-]*$/u.test(l)).map((l) => `#${l}`)].filter(Boolean).join(' ') + t.checklist.map((c) => `\n- ${c.text}`).join('');
  const ts = S.tasks.filter((t) => t.project_id === p.id && !t.archived_at && !t.recur_source).sort((a, b) => (a.position || 0) - (b.position || 0));
  return { name: p.name, data: { text: ts.map(line).join('\n'), description: p.description || '', color: colorOf(p) || '' } };
}
function modelApply(p, id) {
  const m = S.templates.find((x) => x.id === id);
  if (!m) return;
  const made = bulkAdd(p, modelTasks(m.data.text));
  toast(`Projeto criado com ${plural(made.length, 'tarefa', 'tarefas')}`);
}
function modelsDialog() {
  if (!need14()) return;
  const list = [...S.templates].sort((a, b) => a.name.localeCompare(b.name));
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Modelos de projeto"><h2>Modelos de projeto</h2>
      ${list.length ? `<ul class="arch-list">${list.map((m) => `<li><span class="fin-txt"><b>${esc(m.name)}</b><small>${plural(modelTasks(m.data.text).length, 'tarefa', 'tarefas')}</small></span>
        <button type="button" class="btn" data-action="model-use" data-id="${m.id}" aria-label="Usar ${esc(m.name)}">Usar</button>
        <button type="button" class="icon-btn" data-action="model-edit" data-id="${m.id}" aria-label="Editar ${esc(m.name)}">${icon('edit', 17)}</button>
        <button type="button" class="icon-btn" data-action="model-del" data-id="${m.id}" aria-label="Excluir ${esc(m.name)}">${icon('trash', 17)}</button></li>`).join('')}</ul>` : '<p class="dlg-text">Guarde a lista de tarefas que se repete em todo trabalho e comece o próximo projeto com ela pronta.</p>'}
      <div class="acts"><button type="button" class="btn" data-action="model-edit">${icon('plus', 15)}Novo modelo</button><div class="r"><button type="button" class="btn ${list.length ? '' : 'ghost'}" data-action="close-overlay">Fechar</button></div></div></div></div>`;
}
function modelDialog(m) {
  if (!need14()) return;
  m = m || { id: '', name: '', data: { text: '' } };
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${m.id ? 'Editar modelo' : 'Novo modelo'}"><h2>${m.id ? 'Editar modelo' : 'Novo modelo'}</h2>
      <form data-form="model" data-id="${m.id}" data-color="${esc(m.data.color || '')}">
        <div class="field"><label for="md-name">Nome</label><input class="input" id="md-name" name="name" maxlength="60" required value="${esc(m.name)}" placeholder="Ex.: Campanha de redes" autocomplete="off"></div>
        <div class="field"><label for="md-text">Tarefas</label><textarea class="textarea" id="md-text" name="text" rows="10" required placeholder="Briefing com o cliente em 2 dias !4&#10;Key visual em 5 dias #criação&#10;- Rascunhos&#10;- Versão final">${esc(m.data.text)}</textarea><small class="hint">Uma tarefa por linha. Comece com “- ” para virar etapa. Prazos como “em 3 dias” contam a partir do dia em que o projeto é criado.</small></div>
        <input type="hidden" name="description" value="${esc(m.data.description || '')}">
        <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="models">Voltar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('md-name'); if (i) i.focus(); }, 30);
}
function modelSubmit(form) {
  const f = new FormData(form), name = String(f.get('name')).trim(), text = String(f.get('text')).trim();
  if (!name || !modelTasks(text).length) { toast('Escreva o nome e pelo menos uma tarefa', 'error'); return; }
  const old = S.templates.find((x) => x.id === form.dataset.id);
  const row = { ...(old || { id: uid(), created_at: nowISO() }), name, data: { text, description: String(f.get('description') || ''), color: form.dataset.color || '' }, updated_at: nowISO() };
  if (old) Object.assign(old, row); else S.templates.push(row);
  persist('project_templates', row);
  modelsDialog();
  toast('Modelo salvo');
}
document.addEventListener('click', (e) => {
  const el = e.target.closest && e.target.closest('[data-action]');
  if (!el) return;
  const m = S.templates.find((x) => x.id === el.dataset.id);
  switch (el.dataset.action) {
    case 'models': modelsDialog(); break;
    case 'model-use': projectDialog(null, { model: el.dataset.id }); if (m && m.data.color) { const b = overlay.querySelector(`[data-action="pick-color"][data-value="${m.data.color}"]`); if (b) b.click(); } break;
    case 'model-edit': modelDialog(m); break;
    case 'model-del': if (m) { S.templates = S.templates.filter((x) => x !== m); modelsDialog(); undoable('Modelo excluído', () => { S.templates.push(m); }, () => removeRow('project_templates', m.id)); } break;
    case 'model-save': { const p = getProject(el.dataset.id); if (!p || !need14()) break; const d = modelFrom(p); if (!d.data.text) { toast('Este projeto ainda não tem tarefas', 'error'); break; } modelDialog({ id: '', ...d }); break; }
  }
});
