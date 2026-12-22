/* Taskhub: Telas, skeleton, abas e render. */
'use strict';

/* ---------- HTML: telas ---------- */
const archivedNav = () => {
  const n = archivedTop().length;
  return n ? `<button type="button" class="nav-item" data-action="archived"><span class="nav-ico">${icon('archive')}</span><span class="grow">Arquivados</span><span class="count">${n}</span></button>` : '';
};
// Árvore de projetos do menu lateral (desktop) e da folha "Projetos" (celular).
function projNav(inSheet) {
  const v = S.route.view;
  const open = (id) => { const c = projCounts(id); return c.total - c.done; };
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
  if (sec) { sec.innerHTML = projSection(); navPill(); }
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
  const dark = document.documentElement.dataset.theme === 'dark';
  const cloud = Store.mode === 'cloud';
  const v = S.route.view;
  return `<aside class="sidebar ${S.sidebarOpen ? 'open' : ''}">
      <div class="brand-row"><a class="brand" href="#/">${sym('logo-img')}${esc(APP_NAME)}</a>
        <button class="icon-btn" data-action="theme" aria-label="${dark ? 'Tema claro' : 'Tema escuro'}">${icon(dark ? 'sun' : 'moon', 17)}</button></div>
      <nav>
        <button type="button" class="nav-item" data-action="search"><span class="nav-ico">${icon('search')}</span><span class="grow">Buscar</span><kbd class="kbd">${IS_MAC ? '⌘K' : 'Ctrl K'}</kbd></button>
        <a class="nav-item ${v === 'home' ? 'active' : ''}" href="#/"><span class="nav-ico">${icon('home')}</span><span class="grow">Visão geral</span></a>
        <a class="nav-item ${v === 'pomodoro' ? 'active' : ''}" href="#/pomodoro"><span class="nav-ico">${icon('timer')}</span><span class="grow">Pomodoro</span>${PM.running ? '<span class="count" aria-label="em andamento">●</span>' : ''}</a>
        <a class="nav-item ${v === 'calendar' ? 'active' : ''}" href="#/calendario"><span class="nav-ico">${icon('calendar')}</span><span class="grow">Calendário</span></a>
        <a class="nav-item ${v === 'finance' ? 'active' : ''}" href="#/financas"><span class="nav-ico">${icon('wallet')}</span><span class="grow">Finanças</span></a>
        <a class="nav-item ${v === 'refs' ? 'active' : ''}" href="#/referencias"><span class="nav-ico">${icon('link')}</span><span class="grow">Referências</span></a>
        <a class="nav-item ${v === 'review' ? 'active' : ''}" href="#/revisao"><span class="nav-ico">${icon('listcheck')}</span><span class="grow">Revisão semanal</span></a>
        <div class="proj-sec" id="proj-sec">${projSection()}</div>
        ${archivedNav()}
      </nav>
      <div class="side-foot">
        <button class="nav-item" data-action="appearance">${icon('palette')}<span>Aparência</span></button>
        <button class="nav-item" data-action="export">${icon('download')}<span>Exportar backup</span></button>
        <button class="nav-item" data-action="import">${icon('upload')}<span>Importar backup</span></button>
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
  const grp = (title, items) => (items.length ? `<div class="group"><div class="group-head">${title} <span class="n">${items.length}</span></div><div class="list">${items.map((t) => taskRow(t, 'today')).join('')}</div></div>` : '');
  const focus = focusTask(doing), others = doing.filter((t) => t !== focus);
  // Muitas em andamento: mostra as primeiras e o resto sob demanda, para Hoje não tomar a tela toda.
  const max = Math.max(2, 5 - late.length - due.length), cut = !S.todayAll && others.length > max + 1 ? max : others.length;
  const more = others.length > max + 1 ? `<button type="button" class="link-btn td-more" data-action="today-more" aria-expanded="${!!S.todayAll}">${S.todayAll ? 'Ver menos' : `Mais ${others.length - cut} em andamento`}</button>` : '';
  const lists = `${grp('Atrasadas', late)}${grp('Vencem hoje', due)}${grp(focus ? 'Também em andamento' : 'Em andamento', others.slice(0, cut)).replace(/(<span class="n">)\d+/, `$1${others.length}`)}${more}`;
  const empty = !focus && !lists;
  return `<section class="today" aria-label="Hoje">
      <h2 class="section-title">Hoje<span class="today-count" title="Tarefas concluídas hoje">${icon('check', 13)}${doneToday()} hoje</span></h2>
      ${empty ? '' : `<div class="td-grid ${focus ? '' : 'no-focus'} ${lists ? '' : 'solo'}">${focus ? `<div class="td-focus">${doingCard(focus)}</div>` : ''}${lists ? `<div class="td-lists">${lists}</div>` : ''}</div>`}
      ${empty ? (doneToday() ? `<div class="empty sm td-done">${sym('')}<h3>Tudo feito por hoje</h3><p>${plural(doneToday(), 'tarefa concluída', 'tarefas concluídas')}.</p></div>` : '<div class="empty sm"><p>Nada atrasado, vencendo hoje ou em andamento.</p></div>') : ''}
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
const HOME_BLOCKS = [['today', 'Hoje', 12], ['stats', 'Números', 12], ['projects', 'Projetos', 12], ['fin', 'Finanças', 6], ['water', 'Água', 6], ['heat', 'Contribuições', 12], ['deadlines', 'Próximos prazos', 6], ['activity', 'Atividade recente', 6]];
const SPAN_MIN = 3, SPAN_MAX = 12;
const homeCfg = () => { try { const v = JSON.parse(localStorage.getItem('taskhub:homecfg') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
const saveHomeCfg = (v) => { try { localStorage.setItem('taskhub:homecfg', JSON.stringify(v)); } catch (e) {} prefsSoon(); };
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
const saveHomeHidden = (v) => { try { localStorage.setItem('taskhub:home', JSON.stringify(v)); } catch (e) {} prefsSoon(); };
// Sobra no fim de uma linha da grade (bloco vazio ou escondido): o último bloco da linha estica e fecha o espaço.
function homeFill(keys) {
  const out = {}, custom = !!homeCfg().span;
  if (custom && !HOME_BLOCKS.some(([k]) => !keys.includes(k) && !homeHidden().includes(k))) return out;
  let sum = 0, last = null;
  const close = () => { if (last && sum < 12) out[last] = homeSpan(last) + 12 - sum; };
  keys.forEach((k) => { const n = homeSpan(k); if (sum + n > 12) { close(); sum = 0; } sum += n; last = k; });
  close();
  return out;
}
let HOME_LAST = null; // HTML de cada bloco no último desenho: só o que mudou é refeito (patchHome)
function homeView() {
  HOME_LAST = null;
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
  const doneDays = new Set(doneWeek.map((t) => ymd(new Date(t.completed_at))));
  const hm = heatmap();
  const off = homeHidden();
  const st = streak();
  const h = new Date().getHours();
  const greet = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const date = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const todayKey = ymd(new Date()); // atrasadas e de hoje já estão em Hoje
  const deadlines = open.filter((t) => t.due_date && t.due_date > todayKey).sort((a, b) => a.due_date.localeCompare(b.due_date) || b.priority - a.priority).slice(0, 16);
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
        <div class="stat streak"><div><b>${st}</b><span>${st === 1 ? 'dia seguido' : 'dias seguidos'}</span>${st === 0 ? '<small class="stat-hint">Conclua uma tarefa hoje para começar</small>' : ''}</div>
          <div class="wk" role="img" aria-label="${Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).filter((d) => doneDays.has(ymd(d))).length} dos últimos 7 dias com tarefa concluída">${Array.from({ length: 7 }, (_, i) => { const d = addDays(weekStart, i); return `<span class="${doneDays.has(ymd(d)) ? 'on' : ''}"><i></i>${WD[d.getDay()][0]}</span>`; }).join('')}</div></div>
      </div>`,
    water: () => waterCard(),
    heat: () => `<section class="card"><h2>Contribuições <small class="heat-sub">${heatSub(hm.total, hm.weeks)}</small></h2><div class="heat-wrap" data-weeks="${hm.weeks}">${hm.inner}</div>${hm.legend}${heatDayList()}</section>`,
    deadlines: () => `<section class="card"><h2>Próximos prazos</h2>
          ${deadlines.length
            ? `<div class="dl" data-fit="5">${deadlines.map((t) => { const d = dueInfo(t); const p = getProject(t.project_id); return `<div class="dl-item" data-action="open-task" data-id="${t.id}">${prioTag(t.priority)}<span class="t-title"><button type="button" class="t-link" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button></span><span class="due ${d.overdue ? 'overdue' : ''}">${icon('calendar', 13)}${d.label}</span>${p ? `<span title="${esc(p.name)}">${pmark(p)}</span>` : ''}</div>`; }).join('')}</div>`
            : '<div class="empty sm"><p>Nenhum prazo de amanhã em diante.</p></div>'}
        </section>`,
    activity: () => `<section class="card"><h2>Atividade recente</h2>${timeline(S.activity.filter((a) => !isArchived(getProject(a.project_id))).slice(0, 60), { showProject: true, max: 16, fit: 5 })}</section>`
  };
  const edit = !!S.homeEdit, names = Object.fromEntries(HOME_BLOCKS.map((x) => [x[0], x[1]])), order = homeOrder();
  const bodies = Object.fromEntries(order.map((k) => [k, off.includes(k) ? '' : blocks[k]()]));
  const fill = edit ? {} : homeFill(order.filter((k) => bodies[k]));
  const cell = (k, i) => {
    const hidden = off.includes(k), body = bodies[k], sp = homeSpan(k);
    const st = `style="--span:${sp};--h:${homeHeight(k)}px" data-span="${sp}"`;
    if (!edit) { const n = fill[k] || sp; return body ? `<div class="hb" data-k="${k}" style="--span:${n};--h:${homeHeight(k)}px" data-span="${n}">${body}</div>` : ''; }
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
  const cells = order.map(cell), note = edit ? '' : backupReminder();
  if (!edit) HOME_LAST = { keys: order.filter((k) => bodies[k]), cells: Object.fromEntries(order.map((k, i) => [k, cells[i]])), head: greet + date + note };
  return `
      <div class="page-head"><div><h1>${greet}</h1><p class="sub">${date}</p></div>
        <div class="ph-acts"><button type="button" class="btn ${edit ? 'primary' : ''}" data-action="home-edit" aria-pressed="${edit}" aria-label="${edit ? 'Concluir edição da visão geral' : 'Editar visão geral'}">${icon(edit ? 'check' : 'sliders', 16)}<span class="btn-lbl">${edit ? 'Concluir' : 'Editar'}</span></button>
          <button class="btn primary" data-action="focus-quick">${icon('plus', 16)}Nova tarefa</button></div></div>
      ${note}
      <div class="home-blocks ${edit ? 'is-editing' : ''}" id="home-blocks">${edit ? `<div class="home-edit-bar" role="region" aria-label="Edição da visão geral"><p id="hb-help"><span class="hb-help-long">Arraste pela alça para mover e puxe a borda direita ou de baixo para mudar o tamanho. Pelo teclado, na alça: setas movem e Shift com setas redimensiona.</span><span class="hb-help-short">Arraste pela alça ou use as setas e o olho.</span></p><div class="r"><button type="button" class="btn ghost" data-action="home-reset">Restaurar padrão</button><button type="button" class="btn primary" data-action="home-edit">Concluir</button></div></div>` : ''}${cells.join('')}</div>`;
}
function projCard(p) {
  const grp = isGroup(p), kids = grp ? kidsOf(p) : [];
  const sum = (grp ? kids : [p]).map((x) => projCounts(x.id)).reduce((a, b) => ({ total: a.total + b.total, done: a.done + b.done }), { total: 0, done: 0 });
  const done = sum.done, pct = sum.total ? Math.round((done / sum.total) * 100) : 0;
  return `<a class="proj-card ${grp ? 'is-group' : ''}" style="--pc:${pcolor(p)}" href="#/p/${p.id}">
      <div class="top">${pmark(p, 'lg')}<div style="min-width:0"><h3>${esc(p.name)}</h3>${p.description ? `<p>${esc(p.description)}</p>` : ''}</div><b class="pc-pct">${pct}%</b></div>
      ${grp && kids.length ? `<div class="kid-chips">${kids.slice(0, 4).map((k) => `<span>${pmark(k)}${esc(k.name)}</span>`).join('')}${kids.length > 4 ? `<span>+${kids.length - 4}</span>` : ''}</div>` : ''}
      <div class="progress pc-bar ${pct === 100 ? 'full' : ''}"><i style="width:${pct}%"></i></div>
      <small>${grp ? `${plural(kids.length, 'projeto', 'projetos')} · ` : ''}${plural(sum.total - done, 'aberta', 'abertas')} · ${plural(done, 'concluída', 'concluídas')}</small>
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
  return realTasks().filter((t) => t.project_id === p.id && !t.archived_at && (S.filters.priority === 'all' || String(t.priority) === String(S.filters.priority))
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
  const arch = realTasks().filter((t) => t.project_id === p.id && t.archived_at).sort((a, b) => b.archived_at.localeCompare(a.archived_at));
  if (arch.length && !S.filters.q.trim()) html += `<div class="group"><button class="group-head" data-action="toggle-arch" aria-expanded="${!!S.showArch}"><span class="chev ${S.showArch ? 'open' : ''}">${icon('chev', 15)}</span>Arquivadas <span class="n">${arch.length}</span></button>
      ${S.showArch ? `<ul class="arch-tasks">${arch.map((t) => `<li><button type="button" class="t-link" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button><button type="button" class="btn sm" data-action="task-restore" data-id="${t.id}" aria-label="Restaurar ${esc(t.title)}">Restaurar</button></li>`).join('')}</ul>` : ''}</div>`;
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
  const ts = realTasks().filter((t) => !t.archived_at && kids.some((k) => k.id === t.project_id));
  const done = ts.filter((t) => t.status === 'done').length;
  const doing = ts.filter((t) => t.status === 'doing').length;
  return `
      <div class="page-head proj-head">
        <div class="ph-main"><div style="min-width:0"><h1>${esc(g.name)}</h1>${g.description ? `<p class="sub">${esc(g.description)}</p>` : ''}</div></div>
        <button class="btn ghost only-wide" data-action="edit-project" data-id="${g.id}">${icon('edit', 16)}Editar</button>
        <div class="ph-acts only-narrow"><button type="button" class="icon-btn" data-action="edit-project" data-id="${g.id}" aria-label="Editar grupo">${icon('edit', 18)}</button></div>
      </div>
      ${progHTML(g, ts)}
      <div class="grp-top">
        <div class="stat hero"><b>${ts.length - done}</b><span>${ts.length - done === 1 ? 'tarefa aberta' : 'tarefas abertas'}</span></div>
        <p class="rv-line"><span class="${doing ? 'has' : ''}"><b>${doing}</b> em andamento</span><span class="has"><b>${kids.length}</b> ${kids.length === 1 ? 'projeto' : 'projetos'}</span><span class="${done ? 'has' : ''}"><b>${done}</b> ${done === 1 ? 'concluída' : 'concluídas'}</span></p>
      </div>
      <h2 class="section-title"><span>Projetos do grupo</span><button type="button" class="btn" data-action="new-project" data-parent="${g.id}">${icon('plus', 16)}Novo projeto</button></h2>
      ${kids.length ? `<div class="proj-grid">${kids.map(projCard).join('')}</div>` : '<div class="card empty sm"><p>Este grupo ainda não tem projetos. Crie o primeiro para começar.</p></div>'}`;
}
function labelFilter(ts) {
  const labels = [...new Set(ts.flatMap((t) => t.labels))].sort((a, b) => a.localeCompare(b));
  if (!labels.length) return '';
  return `<select class="select" data-filter="label" aria-label="Etiqueta"><option value="all">Todas as etiquetas</option>${labels.map((l) => `<option value="${esc(l)}" ${S.filters.label === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}
function progHTML(p, ts) {
  if (!ts.length) return '';
  const done = ts.filter((t) => t.status === 'done').length, pct = Math.round((done / ts.length) * 100);
  return `<div style="--pc:${pcolor(p)}" class="proj-prog ${pct === 100 ? 'full' : ''}" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso"><div class="pp-top"><b>${pct}%</b><span>${done} de ${ts.length} concluídas</span></div><div class="progress"><i style="width:${pct}%"></i></div></div>`;
}
function projectView(p) {
  const ts = realTasks().filter((t) => t.project_id === p.id && !t.archived_at);
  const tab = S.route.tab;
  const tabLink = (id, label, ic) => `<a href="#/p/${p.id}${id === 'list' ? '' : '/' + id}" class="${tab === id ? 'on' : ''}">${icon(ic, 15)}${label}</a>`;
  return `
      ${nested(p) ? `<a class="crumb" href="#/p/${parentOf(p).id}">${icon('chev', 13)}${pmark(parentOf(p))}${esc(parentOf(p).name)}</a>` : ''}
      <div class="page-head proj-head">
        <div class="ph-main"><div style="min-width:0"><h1>${esc(p.name)}</h1>${p.description ? `<p class="sub">${esc(p.description)}</p>` : ''}</div></div>
        <button class="btn ghost only-wide" data-action="edit-project" data-id="${p.id}">${icon('edit', 16)}Editar</button>
        <div class="ph-acts only-narrow"><button type="button" class="icon-btn" data-action="edit-project" data-id="${p.id}" aria-label="Editar projeto">${icon('edit', 18)}</button><button type="button" class="icon-btn" data-action="project-menu" data-id="${p.id}" aria-label="Mais ações do projeto">${icon('more', 20)}</button></div>
      </div>
      ${progHTML(p, ts)}
      ${tab !== 'activity' ? milestonesBlock(p) : ''}
      <div class="toolbar">
        <div class="segmented">${tabLink('list', 'Lista', 'list')}${tabLink('board', 'Quadro', 'board')}${tabLink('activity', 'Atividade', 'activity')}</div>
        ${tab !== 'activity' && ts.length ? `<button type="button" class="btn sel-btn ${S.sel ? 'on' : ''}" data-action="sel-toggle" aria-pressed="${!!S.sel}">${icon('listcheck', 15)}<span>${S.sel ? 'Cancelar seleção' : 'Selecionar'}</span></button>` : ''}
        ${tab !== 'activity' ? `<button type="button" class="btn filter-btn" data-action="toggle-filters" aria-label="Filtrar tarefas" aria-expanded="${S.filtersOpen}">${icon('sliders', 15)}<span class="btn-lbl">Filtrar</span>${filtersActive() ? '<i class="fdot" aria-label="filtros ativos"></i>' : ''}</button><div class="tools ${S.filtersOpen ? 'open' : ''}">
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
        <input id="quick" placeholder="Adicionar tarefa (ex.: Carrossel amanhã 14h !4 #social)" aria-label="Adicionar tarefa">
        <button type="button" class="btn ghost" data-action="new-recurring" data-id="${p.id}">${icon('repeat', 15)}Recorrente</button>
        <kbd>N</kbd></form><p class="qk-read" data-for="quick" data-empty="" aria-live="polite"></p>` : ''}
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
  const v = S.route.view, mid = navTabs();
  const cur = (on) => (on ? ' on" aria-current="page' : '');
  const item = (k) => { const o = TAB_OPTS[k], body = `${icon(o.icon, 22)}<span>${o.label}</span>`; return o.href ? `<a class="tab${cur(v === o.view)}" href="${o.href}">${body}</a>` : `<button class="tab${cur(v === o.view)}" data-action="tab-sheet" data-value="${k}">${body}</button>`; };
  return `<nav class="tabbar" aria-label="Navegação principal">
      <a class="tab${cur(v === 'home')}" href="#/">${icon('home', 22)}<span>Início</span></a>
      ${mid.map(item).join('')}
      <button class="tab${cur(v !== 'home' && !mid.some((k) => TAB_OPTS[k].view === v))}" data-action="tab-sheet" data-value="more">${icon('more', 22)}<span>Mais</span></button>
    </nav>`;
}
function sheet(kind) {
  const cloud = Store.mode === 'cloud';
  const body = kind === 'projects'
    ? `${topLive().length > 1 ? `<button type="button" class="nav-item" data-action="reorder-toggle" aria-pressed="${reorderMode}"><span class="nav-ico">${icon(reorderMode ? 'check' : 'updown')}</span><span class="grow">${reorderMode ? 'Concluir ordem' : 'Ordenar projetos'}</span></button>` : ''}
        ${projNav(true)}
        <button type="button" class="nav-item" data-action="new-project">${icon('plus')}<span class="grow">Novo projeto</span></button>
        ${archivedNav()}`
    : `${Object.keys(TAB_OPTS).filter((k) => !navTabs().includes(k)).map((k) => { const o = TAB_OPTS[k], t = `${icon(o.icon)}<span class="grow">${o.full || o.label}</span>`; return o.href ? `<a class="nav-item" href="${o.href}" data-action="close-overlay">${t}</a>` : `<button type="button" class="nav-item" data-action="tab-sheet" data-value="${k}">${t}</button>`; }).join('')}
        <button type="button" class="nav-item" data-action="appearance">${icon('palette')}<span class="grow">Aparência</span></button>
        <button type="button" class="nav-item" data-action="export">${icon('download')}<span class="grow">Exportar backup</span></button>
        <button type="button" class="nav-item" data-action="import">${icon('upload')}<span class="grow">Importar backup</span></button>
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
      ${S.route.tab !== 'activity' && realTasks().some((t) => t.project_id === p.id && !t.archived_at) ? `<button type="button" class="nav-item" data-action="sheet-select">${icon('listcheck')}<span class="grow">Selecionar tarefas</span></button>` : ''}
      <button type="button" class="nav-item" data-action="new-milestone" data-id="${p.id}">${icon('flag')}<span class="grow">Novo marco</span></button>
      <button type="button" class="nav-item" data-action="new-recurring" data-id="${p.id}">${icon('repeat')}<span class="grow">Nova tarefa recorrente</span></button>
    </div></div>`;
}

const quickDue = (cur) => `<div class="qd" role="group" aria-label="Prazo rápido">${[['0', 'Hoje'], ['1', 'Amanhã'], ['7', 'Em 1 semana']].map(([n, l]) => `<button type="button" class="qd-btn ${cur === ymd(addDays(new Date(), Number(n))) ? 'on' : ''}" data-action="quick-due" data-value="${n}">${l}</button>`).join('')}</div>`;
function fabBtn() {
  const v = S.route.view;
  const show = v === 'home' || v === 'calendar' || (v === 'project' && S.route.tab !== 'activity');
  return show && liveProjects().length ? `<button type="button" class="fab" data-action="new-task-sheet" aria-label="Nova tarefa">${icon('plus', 22)}</button>` : '';
}
function newTaskSheet(at = {}) {
  const live = liveProjects();
  if (!live.length) { projectDialog(null); return; }
  const rp = S.route.view === 'project' ? getProject(S.route.id) : null;
  const cur = rp && live.some((p) => p.id === rp.id) ? rp.id : rp && isGroup(rp) && kidsOf(rp)[0] ? kidsOf(rp)[0].id : live[0].id;
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay sheet-bg" data-action="close-overlay-bg"><div class="sheet" role="dialog" aria-label="Nova tarefa">
      <div class="sheet-title">Nova tarefa</div>
      <form data-form="sheet-add" autocomplete="off" ${at.time ? `data-time="${at.time}"` : ''}>
        <input class="input" id="sa-title" name="title" placeholder="O que precisa ser feito?" required maxlength="120" aria-label="Título">
        ${live.length > 1 ? `<select class="select" name="project" aria-label="Projeto">${live.map((p) => `<option value="${p.id}" ${p.id === cur ? 'selected' : ''}>${esc(pathName(p))}</option>`).join('')}</select>` : `<input type="hidden" name="project" value="${cur}">`}
        <div class="split">
          <label class="field-in"><span class="lbl">Prazo</span><input class="input" type="date" name="due" value="${at.due || ''}" aria-label="Prazo"></label>
          <label class="field-in"><span class="lbl">Prioridade</span><select class="select" name="priority" aria-label="Prioridade">${[1, 2, 3, 4, 5].map((k) => `<option value="${k}" ${k === 3 ? 'selected' : ''}>${PRIO[k]}</option>`).join('')}</select></label>
        </div>
        ${at.time ? `<small class="hint">${cap(parseYMD(at.due).toLocaleDateString('pt-BR', { weekday: 'long' }))}, às ${hourText(at.time)}</small>` : quickDue(at.due || '')}
        <small class="hint qk-read" data-for="sa-title" data-empty="Escreva no fim: amanhã, dia 20, 14h, toda segunda, !4, #etiqueta">Escreva no fim: amanhã, dia 20, 14h, toda segunda, !4, #etiqueta</small>
        <button class="btn primary block" type="submit">Criar tarefa</button>
        <button type="button" class="btn ghost block" data-action="sheet-recurring">${icon('repeat', 15)}Tornar recorrente</button>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('sa-title'); if (i) i.focus(); }, 60);
}

/* ---------- render ---------- */
// Faixas que rolam para o lado precisam receber foco para rolar pelo teclado.
function scrollFocus() { document.querySelectorAll('.fin-sum').forEach((el) => { if (el.scrollWidth > el.clientWidth + 1) el.tabIndex = 0; }); }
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
  if (S.route.view === 'calendar') { view = calendarView(); title = 'Calendário'; }
  if (S.route.view === 'review') { view = reviewView(); title = 'Revisão semanal'; }
  if (S.route.view === 'finance') { const fi = S.route.item && finItem(S.route.item); view = fi ? finDetail(fi) : financeView(); title = fi ? fi.name : 'Finanças'; }
  if (S.route.view === 'refs') { const rc = refCurrent(); view = refsView(); title = rc ? refName(rc) : 'Referências'; }
  if (S.route.view === 'home') view = homeView();
  baseTitle = title === APP_NAME ? APP_NAME : `${title} · ${APP_NAME}`;
  setDocTitle(baseTitle);
  const F = flipCapture();
  blurIn(app); app.innerHTML = `<div class="shell"><button type="button" class="skip-link" data-action="skip-main">Pular para o conteúdo</button>${sidebar()}<main class="main${S.route.view === 'refs' && refMode() === 'board' ? ' canvas' : ''}" id="main" tabindex="-1">
      <header class="topbar">${sym('logo-img')}<span class="tb-title">${esc(title)}</span><button type="button" class="icon-btn tb-search" data-action="search" aria-label="Buscar ou fazer algo">${icon('search', 19)}</button></header>
      <div class="view">${view}</div></main>${tabbar()}${fabBtn()}${islandHTML()}${bulkBar()}</div>`;

  document.body.classList.toggle('selecting', !!S.sel); // esconde a barra e o botão flutuante no celular
  fitHeat();
  fitLists();
  scrollFocus();
  markStart();
  navPill();
  countUp();
  segPills();
  flipPlay(F);
  markOpen();
  calAfterRender();
  mbWaveAfterRender();
  if (S.route.view === 'refs') mbAfterRender();
  if (keep) {
    const el = document.getElementById(keep.id);
    if (el) { el.focus(); el.value = keep.v; try { el.setSelectionRange(keep.s, keep.e); } catch (e) {} }
  }
}
/* ---------- redesenho parcial ---------- */
// Listas dos blocos (Próximos prazos, Atividade): 5 itens e, se o bloco ao lado for mais alto, quantos couberem.
function fitLists() {
  fitProjects();
  const lists = [...document.querySelectorAll('#home-blocks [data-fit]')];
  if (!lists.length) return;
  const units = lists.map((l) => {
    const kids = [...l.children], groups = []; // título do dia anda junto com o item seguinte
    kids.forEach((c) => { const g = groups[groups.length - 1]; if (g && g.every((x) => x.classList.contains('tl-day'))) g.push(c); else groups.push([c]); });
    kids.forEach((c) => { c.hidden = false; });
    return { l, groups, base: Number(l.dataset.fit) || 5 };
  });
  units.forEach((u) => { const bottoms = u.groups.map((g) => g[g.length - 1].getBoundingClientRect().bottom); u.h = bottoms.map((b, i) => b - (i ? bottoms[i - 1] : u.l.getBoundingClientRect().top)); });
  units.forEach((u) => u.groups.forEach((g, i) => g.forEach((c) => { c.hidden = i >= u.base; })));
  if (isMobile()) return;
  const room = units.map((u) => { const c = u.l.closest('.card'), r = c.getBoundingClientRect(); return r.bottom - parseFloat(getComputedStyle(c).paddingBottom) - u.l.getBoundingClientRect().top - u.h.slice(0, u.base).reduce((n, x) => n + x, 0); });
  units.forEach((u, k) => { let free = room[k]; for (let i = u.base; i < u.groups.length && u.h[i] <= free; i++) { free -= u.h[i]; u.groups[i].forEach((c) => { c.hidden = false; }); } });
}
// Projetos: escolhe o número de colunas que não deixa um cartão sozinho na última linha.
function fitProjects() {
  document.querySelectorAll('.proj-grid').forEach((g) => {
    const n = g.children.length, max = Math.max(1, Math.floor((g.clientWidth + 12) / 272));
    let c = Math.min(max, n || 1);
    while (c > 2 && n % c && n % c < c / 2) c--;
    g.style.setProperty('--cols', c);
  });
}
let fitT = 0;
window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fitLists, 120); });

// Guarda o foco de um botão que será refeito e devolve para o equivalente.
function keepingFocus(fn) {
  const a = document.activeElement, d = a && a.dataset, inApp = a && app.contains(a);
  const q = inApp && d && d.action ? `[data-action="${d.action}"]${d.id ? `[data-id="${d.id}"]` : ''}${d.value ? `[data-value="${CSS.escape(d.value)}"]` : ''}` : '';
  fn();
  if (q && !a.isConnected) { const n = app.querySelector(q); if (n) n.focus({ preventScroll: true }); }
}
function patchShell() {
  const sec = document.getElementById('proj-sec'), html = projSection();
  if (sec && !pdragId && sec._html !== html) { sec.innerHTML = html; sec._html = html; navPill(); }
  const isl = document.getElementById('island'), ih = islandHTML();
  if (isl) { if (ih) isl.outerHTML = ih; else isl.remove(); } else if (ih) document.querySelector('.shell').insertAdjacentHTML('beforeend', ih);
}
const fromHTML = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content; };
function patchHome() {
  const was = HOME_LAST, box = document.getElementById('home-blocks');
  homeView();
  const now = HOME_LAST;
  if (!was || !now || !box || was.head !== now.head || was.keys.join() !== now.keys.join()) return false;
  const changed = now.keys.filter((k) => was.cells[k] !== now.cells[k]);
  keepingFocus(() => changed.forEach((k) => { const el = box.querySelector(`:scope > .hb[data-k="${k}"]`); if (el) el.replaceWith(fromHTML(now.cells[k])); }));
  if (changed.includes('heat')) fitHeat();
  return true;
}
// Lista e quadro: se as tarefas e a ordem são as mesmas, troca só as linhas que mudaram.
function patchRows(el, html) {
  const sel = '.task, .card-t', next = fromHTML(`<div>${html}</div>`).firstChild;
  const a = [...el.querySelectorAll(sel)], b = [...next.querySelectorAll(sel)], key = (x) => x.dataset.id;
  const frame = (x) => [...x.querySelectorAll('.group-head, .col-head, .col-empty, .col-more')].map((n) => n.textContent).join('|');
  if (a.length !== b.length || a.some((x, i) => key(x) !== key(b[i])) || frame(el) !== frame(next)) { el.innerHTML = html; return; }
  a.forEach((x, i) => { if (x.outerHTML !== b[i].outerHTML) x.replaceWith(b[i]); });
}
function patchProject() {
  const p = getProject(S.route.id), area = document.getElementById('tasks-area');
  if (!p || isGroup(p) || isArchived(p) || S.route.tab === 'activity' || !area) return false;
  const ts = realTasks().filter((t) => t.project_id === p.id && !t.archived_at), prog = document.querySelector('.proj-prog'), ms = document.querySelector('.ms-box'), ph = progHTML(p, ts);
  if (!prog !== !ph || !ms) return false;
  keepingFocus(() => {
    if (prog) prog.replaceWith(fromHTML(ph));
    ms.replaceWith(fromHTML(milestonesBlock(p)));
    patchRows(area, tasksArea(p));
  });
  segPills(area);
  return true;
}
// Depois de mudar uma tarefa: refaz só os blocos afetados. Nas outras telas, desenha tudo.
function refresh() {
  if (S.loading || S.loadError || S.homeEdit) { render(); return; }
  const v = S.route.view, F = v === 'home' || v === 'project' ? flipCapture() : null;
  if (!(v === 'home' ? patchHome() : v === 'project' ? patchProject() : false)) { render(); return; }
  patchShell();
  fitLists();
  countUp();
  flipPlay(F);
  markOpen();
  selPaint();
}
function renderTasksArea() {
  const p = getProject(S.route.id);
  const el = document.getElementById('tasks-area');
  if (p && el) { blurIn(el); el.innerHTML = tasksArea(p); segPills(el); markOpen(); selPaint(); }
}
