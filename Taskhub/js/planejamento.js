/* Taskhub: Finanças, próximos meses. Resumo, tabela mês a mês (no celular, um mês por vez) e o que termina no período. */
'use strict';

S.planN = (() => { try { const n = Number(localStorage.getItem('taskhub:fin:meses')); return [3, 6, 12].includes(n) ? n : 0; } catch (e) { return 0; } })(); // 0 = automático
S.planFold = (() => { try { return JSON.parse(localStorage.getItem('taskhub:fin:grupos')) || []; } catch (e) { return []; } })();
const planMonths = () => S.planN || (window.matchMedia && matchMedia('(max-width: 1180px)').matches ? 6 : 12);
const monthName = (m) => monthLabel(m).split(' de ')[0];
// Sem "R$" e sem centavos, para caber; o valor exato aparece ao clicar.
const planNum = (v) => { if (S.hideValues) return '••••'; const n = Math.round(v); return `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('pt-BR')}`; };

const PLAN_GROUPS = [['in', 'Entradas', ['receivable']], ['bill', 'Contas', ['bill']], ['card', 'Cartões', ['card']], ['debt', 'Dívidas', ['debt']]];
function planData(from, n) {
  const cur = monthKey(new Date()), saldo = S.finItems.filter((i) => i.kind === 'account').reduce((t, i) => t + (Number(i.amount) || 0), 0);
  // Saldo previsto: parte do saldo de hoje e só soma o que ainda falta receber e pagar, mês a mês, sem pular nenhum.
  const bal = {}, last = addMonths(from, n - 1);
  let acc = saldo;
  for (let m = cur; m <= last; m = addMonths(m, 1)) { const T = finTotals(finMonthList(m)); acc += (T.inn - T.gotIn) - (T.out - T.paidOut); bal[m] = round2(acc); }
  const cols = Array.from({ length: n }, (_, i) => {
    const m = addMonths(from, i), all = finMonthList(m), T = finTotals(all);
    return { m, es: all.filter((e) => !e.overdue), late: round2(all.reduce((t, e) => t + (e.overdue ? e.amount : 0), 0)), others: round2(all.reduce((t, e) => t + e.others.total, 0)), othersGot: round2(all.reduce((t, e) => t + e.others.got, 0)), inn: round2(T.inn), out: round2(T.out), res: round2(T.inn - T.out), bal: m in bal ? bal[m] : null };
  });
  const groups = PLAN_GROUPS.map(([k, title, kinds]) => {
    const items = S.finItems.filter((it) => kinds.includes(it.kind) && cols.some((c) => c.es.some((e) => e.it.id === it.id))).sort((x, y) => (x.due_day || 0) - (y.due_day || 0) || x.name.localeCompare(y.name));
    const rows = items.map((it) => ({ it, cells: cols.map((c) => { const e = c.es.find((x) => x.it.id === it.id); return e ? { e, v: round2(e.amount + e.carry), paid: e.paid, end: planEnds(it, c.m, e).length > 0 } : null; }) }));
    if (k === 'in' && cols.some((c) => c.others > 0)) rows.push({ name: 'De outras pessoas', cells: cols.map((c) => (c.others > 0 ? { v: c.others, paid: c.others - c.othersGot <= REC_TOL } : null)) });
    return { k, title, rows };
  }).filter((g) => g.rows.length);
  if (cols.some((c) => c.late > 0)) groups.push({ k: 'late', title: 'Atrasadas', rows: [{ name: 'De meses anteriores', cells: cols.map((c) => (c.late > 0 ? { v: c.late, late: true } : null)) }] });
  groups.forEach((g) => { g.sum = cols.map((_, i) => round2(g.rows.reduce((t, r) => t + (r.cells[i] ? r.cells[i].v : 0), 0))); });
  const ends = [];
  cols.forEach((c) => c.es.forEach((e) => planEnds(e.it, c.m, e).forEach((x) => ends.push({ ...x, m: c.m, it: e.it }))));
  return { cols, groups, ends, saldo };
}
// Últimas parcelas do mês: da própria conta ou das compras do cartão (só a minha parte).
function planEnds(it, m, e) {
  if (it.kind === 'card') return e.lines.filter((x) => !x.share && x.l.installments > 1 && x.n === x.l.installments && x.mine > 0).map((x) => ({ name: x.l.name, v: x.mine, inn: false }));
  return it.installments > 1 && e.n === it.installments ? [{ name: it.name, v: e.amount, inn: it.kind === 'receivable' }] : [];
}
function planFacts(D) {
  const res = round2(D.cols.reduce((t, c) => t + c.res, 0)), known = D.cols.filter((c) => c.bal !== null), low = known.reduce((a, c) => (!a || c.bal < a.bal ? c : a), null), red = known.filter((c) => c.bal < 0);
  const n = D.cols.length, end = known[known.length - 1];
  return `<dl class="plan-facts">
      <div><dt>${res < 0 ? 'Falta' : 'Sobra'} em ${n} meses</dt><dd class="${res < 0 ? 'neg' : ''}">${money(Math.abs(res))}</dd></div>
      ${end ? `<div><dt>Saldo no fim de ${monthName(end.m)}</dt><dd class="${end.bal < 0 ? 'neg' : ''}">${money(end.bal)}</dd></div>` : ''}
      ${low ? `<div><dt>${red.length ? 'Fica no vermelho em' : 'Menor saldo'}</dt><dd class="${red.length ? 'neg' : ''}">${red.length ? `${red.slice(0, 3).map((c) => monthLabel(c.m, true)).join(', ')}${red.length > 3 ? ` e mais ${red.length - 3}` : ''}` : `${money(low.bal)} <small>em ${monthName(low.m)}</small>`}</dd></div>` : ''}</dl>`;
}
function planEndsHTML(D) {
  if (!D.ends.length) return '';
  const row = (x) => `<li><span class="fin-ico" style="--c:${FIN[x.it.kind].col}">${icon(FIN[x.it.kind].ico, 14)}</span><button type="button" class="t-link" data-action="plan-cell" data-id="${x.it.id}" data-month="${x.m}">${esc(x.name)}</button><span>${x.inn ? 'última entrada' : 'última parcela'} em ${monthName(x.m)}${x.m.slice(0, 4) !== String(new Date().getFullYear()) ? ` de ${x.m.slice(0, 4)}` : ''}</span><b>${x.inn ? 'deixam de entrar' : 'sobram'} ${money(x.v)} por mês</b></li>`;
  return `<section class="plan-ends"><h2 class="section-title">O que termina no período</h2><ul>${D.ends.map(row).join('')}</ul></section>`;
}
const planRange = () => `<div class="segmented plan-range" role="group" aria-label="Período">${[3, 6, 12].map((n) => `<button type="button" class="${planMonths() === n ? 'on' : ''}" data-action="plan-range" data-value="${n}" aria-pressed="${planMonths() === n}">${n} meses</button>`).join('')}</div>`;
function finPlanner() {
  const D = planData(S.finMonth, planMonths()), mob = calMob();
  const head = `<div class="pl-head"><button type="button" class="btn sm" data-action="fin-tab" data-value="month">${icon('chevL', 15)}Voltar ao mês</button>${planRange()}</div>`;
  if (!D.groups.length) return `${head}<div class="empty"><p>Nenhuma conta ou entrada neste período.</p></div>`;
  return head + (mob ? planMobile(D) : planFacts(D) + planTable(D)) + planEndsHTML(D);
}
function planTable(D) {
  const cur = monthKey(new Date()), sum = (a) => round2(a.reduce((t, v) => t + v, 0));
  const cls = (c, i) => `${c.m === cur ? 'cur ' : ''}${i && c.m.endsWith('-01') ? 'year ' : ''}`;
  const td = (c, i, v, x = '') => `<td class="${cls(c, i)}${x}">${v === null ? '–' : planNum(v)}</td>`;
  const line = (title, get, x, tot) => `<tr class="${x}"><th scope="row">${title}</th>${D.cols.map((c, i) => { const v = get(c); return td(c, i, v, v < 0 ? 'neg' : ''); }).join('')}<td class="tot ${tot < 0 ? 'neg' : ''}">${tot === null ? '' : planNum(tot)}</td></tr>`;
  const cell = (r, x, i) => {
    const c = D.cols[i];
    if (!x) return `<td class="${cls(c, i)}zero">–</td>`;
    const inner = `${x.paid ? icon('check', 11) : ''}${planNum(x.v)}`, k = `${cls(c, i)}${x.paid ? 'paid ' : ''}${x.end ? 'end ' : ''}${x.late ? 'neg' : ''}`;
    if (!r.it) return `<td class="${k}">${inner}</td>`;
    const say = `${r.it.name}, ${monthLabel(c.m)}: ${money(x.v)}${x.paid ? (r.it.kind === 'receivable' ? ', recebido' : ', pago') : ''}${x.end ? ', última parcela' : ''}`;
    return `<td class="${k}"><button type="button" class="pl-v" data-action="plan-cell" data-id="${r.it.id}" data-month="${c.m}" aria-label="${esc(say)}" title="${money(x.v)}${x.end ? ' (última parcela)' : ''}" tabindex="-1">${inner}</button></td>`;
  };
  const group = (g) => {
    const open = !S.planFold.includes(g.k);
    return `<tbody><tr class="pl-group"><th scope="row"><button type="button" data-action="plan-fold" data-value="${g.k}" aria-expanded="${open}"><span class="chev ${open ? 'open' : ''}">${icon('chev', 14)}</span>${g.title}</button></th>${D.cols.map((c, i) => td(c, i, g.sum[i] || null, g.sum[i] ? '' : 'zero')).join('')}<td class="tot">${planNum(sum(g.sum))}</td></tr>
        ${open ? g.rows.map((r) => `<tr><th scope="row" title="${esc(r.it ? r.it.name : r.name)}">${r.it ? `<span class="fin-ico" style="--c:${FIN[r.it.kind].col}">${icon(FIN[r.it.kind].ico, 13)}</span>` : ''}${esc(r.it ? r.it.name : r.name)}</th>${r.cells.map((x, i) => cell(r, x, i)).join('')}<td class="tot">${planNum(sum(r.cells.map((x) => (x ? x.v : 0))))}</td></tr>`).join('') : ''}</tbody>`;
  };
  return `<div class="pl-wrap" tabindex="0" role="region" aria-label="Próximos meses, mês a mês"><table class="pl">
        <thead><tr><th scope="col">Valores em R$</th>${D.cols.map((c, i) => `<th scope="col" class="${cls(c, i)}"><button type="button" class="pl-m" data-action="fin-open-plan" data-month="${c.m}" aria-label="Abrir ${monthLabel(c.m)}" title="Abrir ${monthLabel(c.m)}">${esc(monthLabel(c.m, true))}<small>${!i || c.m.endsWith('-01') ? c.m.slice(0, 4) : '&nbsp;'}</small></button></th>`).join('')}<th scope="col" class="tot">Total</th></tr></thead>
        <tbody class="pl-top">
          ${line('Entra', (c) => c.inn, '', sum(D.cols.map((c) => c.inn)))}
          ${line('Sai', (c) => c.out, '', sum(D.cols.map((c) => c.out)))}
          ${line('Resultado', (c) => c.res, 'pl-res', sum(D.cols.map((c) => c.res)))}
          ${line('Saldo previsto', (c) => c.bal, 'pl-acc', null)}
        </tbody>${D.groups.map(group).join('')}</table></div>
      <p class="pl-note">O saldo previsto parte do saldo de hoje nas contas e soma só o que ainda falta receber e pagar. Valores sem centavos; clique em um deles para ver o exato.${D.ends.length ? ' <i class="end-dot" aria-hidden="true"></i> Última parcela.' : ''}</p>`;
}
// Celular: o mês escolhido inteiro e, embaixo, a lista dos meses para trocar.
function planMobile(D) {
  const c = D.cols[0], cur = monthKey(new Date());
  const row = (r) => { const x = r.cells[0]; if (!x) return ''; const note = [x.paid ? (r.it && r.it.kind !== 'receivable' ? 'Pago' : 'Recebido') : '', x.end ? 'Última parcela' : ''].filter(Boolean).join(', '), body = `${r.it ? `<span class="fin-ico" style="--c:${FIN[r.it.kind].col}">${icon(FIN[r.it.kind].ico, 15)}</span>` : '<span class="fin-ico"></span>'}<span class="fin-txt"><b>${esc(r.it ? r.it.name : r.name)}</b>${note ? `<small>${note}</small>` : ''}</span><span class="pm-v ${x.late ? 'neg' : ''}">${money(x.v)}</span>`; return r.it ? `<button type="button" class="pm-row ${x.paid ? 'paid' : ''}" data-action="plan-cell" data-id="${r.it.id}" data-month="${c.m}">${body}</button>` : `<div class="pm-row ${x.paid ? 'paid' : ''}">${body}</div>`; };
  return `<section class="pm-now"><p>Saldo previsto no fim de ${monthName(c.m)}</p><strong class="${c.bal < 0 ? 'neg' : ''}">${c.bal === null ? 'Mês encerrado' : money(c.bal)}</strong>
        <dl><div><dt>Entra</dt><dd>${money(c.inn)}</dd></div><div><dt>Sai</dt><dd>${money(c.out)}</dd></div><div><dt>${c.res < 0 ? 'Falta' : 'Sobra'}</dt><dd class="${c.res < 0 ? 'neg' : ''}">${money(Math.abs(c.res))}</dd></div></dl></section>
      ${D.groups.filter((g) => g.sum[0]).map((g) => { const open = !S.planFold.includes(g.k); return `<section class="pm-group"><button type="button" class="pm-head" data-action="plan-fold" data-value="${g.k}" aria-expanded="${open}"><span class="chev ${open ? 'open' : ''}">${icon('chev', 15)}</span>${g.title}<b>${money(g.sum[0])}</b></button>${open ? g.rows.map(row).join('') : ''}</section>`; }).join('')}
      <section class="pm-list"><h2 class="section-title">${D.cols.length} meses</h2><div class="pm-th" aria-hidden="true"><span>Mês</span><span>Resultado</span><span>Saldo</span></div>
        ${D.cols.map((x, i) => `<button type="button" class="${i ? '' : 'on'}" data-action="plan-month" data-month="${x.m}" ${i ? '' : 'aria-current="true"'} aria-label="${monthLabel(x.m)}: resultado ${money(x.res)}${x.bal === null ? '' : `, saldo ${money(x.bal)}`}"><span>${cap(monthName(x.m))}${x.m === cur ? ' <small>atual</small>' : x.m.endsWith('-01') ? ` <small>${x.m.slice(0, 4)}</small>` : ''}</span><span class="${x.res < 0 ? 'neg' : ''}">${planNum(x.res)}</span><span class="${x.bal < 0 ? 'neg' : ''}">${x.bal === null ? '–' : planNum(x.bal)}</span></button>`).join('')}</section>`;
}
/* Um valor da tabela: detalhes, pagar e ajustar só aquele mês. */
function planCell(id, m) {
  const it = finItem(id), e = it && finEntries(m).find((x) => x.it.id === id);
  if (!e) return;
  const inn = it.kind === 'receivable', r = inn ? finRecvMonth(it, m) : null, base = inn ? r.base : e.amount, own = e.pay && e.pay.amount != null, on = e.paid ? finDateOf(e.pay) : '';
  const facts = [`${inn ? 'Previsto para' : 'Vence'} dia ${e.day}`, it.installments > 1 && e.n ? `parcela ${e.n} de ${it.installments}` : '', e.paid ? `${inn ? 'recebido' : 'pago'}${on ? ` em ${dmy(on)}` : ''}` : e.got > 0 ? `recebido ${money(e.got)}` : '', e.carry > 0 ? `${money(e.carry)} de meses anteriores` : ''].filter(Boolean).join(', ');
  const buy = e.lines.filter((x) => !x.share), ends = planEnds(it, m, e);
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${esc(it.name)}, ${esc(monthLabel(m))}">
      <h2>${esc(it.name)}</h2><p class="pc-sub">${cap(monthLabel(m))}. ${facts}.</p>
      ${ends.map((x) => `<p class="pc-end">${it.kind === 'card' ? `Última parcela de ${esc(x.name)}. ` : inn ? 'Última entrada. ' : 'Última parcela. '}${inn ? 'Deixam de entrar' : 'Sobram'} ${money(x.v)} por mês.</p>`).join('')}
      ${buy.length ? `<ul class="pc-lines">${buy.map((x) => `<li><span>${esc(x.l.name)}${x.l.installments > 1 ? ` <small>${x.n}/${x.l.installments}</small>` : ''}</span><b>${money(x.amount)}</b></li>`).join('')}${e.others.total > 0 ? `<li class="oth"><span>Parte de outras pessoas</span><b>${money(e.others.total)}</b></li>` : ''}</ul>` : ''}
      <form data-form="plan-cell" data-id="${id}" data-month="${m}">
        ${inn && !base ? '' : `<div class="field"><label for="pc-amt">Valor de ${esc(monthLabel(m))} (R$)</label><input class="input" id="pc-amt" name="amount" inputmode="decimal" value="${S.hideValues || e.unset ? '' : String(base).replace('.', ',')}" placeholder="${S.hideValues ? 'Valor oculto' : '0,00'}"><small class="hint">Vale só para este mês.${buy.length ? ' Substitui a soma das compras.' : ''}</small></div>`}
        ${own ? `<button type="button" class="link-btn pc-reset" data-action="plan-reset" data-id="${id}" data-month="${m}">Voltar ao valor ${buy.length ? 'das compras' : 'do cadastro'}</button>` : ''}
        <div class="acts"><button type="button" class="btn" data-action="plan-paid" data-id="${id}" data-month="${m}">${e.paid ? `Desmarcar ${inn ? 'recebido' : 'pago'}` : `Marcar como ${inn ? 'recebido' : 'pago'}`}</button><div class="r"><button type="button" class="btn ghost" data-action="close-overlay">Fechar</button>${inn && !base ? '' : '<button class="btn primary" type="submit">Salvar valor</button>'}</div></div>
      </form></div></div>`;
}
const planBack = (id, m) => { const b = [...document.querySelectorAll('[data-action="plan-cell"]')].find((x) => x.dataset.id === id && x.dataset.month === m); if (b) b.focus({ preventScroll: true }); };
function planSetAmount(id, m, v, text) {
  const it = finItem(id), p = it && finPay(id, m), old = p && p.amount != null ? p.amount : null;
  if (!it) return;
  finSetPay(it, m, { amount: v });
  closeOverlay(); render(); planBack(id, m);
  undoable(text, () => { finSetPay(it, m, { amount: old }); render(); }, () => {});
}
document.addEventListener('submit', (e) => {
  const form = e.target;
  if (!form.dataset || form.dataset.form !== 'plan-cell') return;
  e.preventDefault();
  const v = parseMoney(new FormData(form).get('amount'));
  if (v == null || v < 0) { toast('Informe um valor válido', 'error'); return; }
  planSetAmount(form.dataset.id, form.dataset.month, v, `${finItem(form.dataset.id).name}: ${money(v)} em ${monthName(form.dataset.month)}`);
});
document.addEventListener('click', (e) => {
  const el = e.target.closest && e.target.closest('[data-action]');
  if (!el) return;
  const v = el.dataset.value, id = el.dataset.id, m = el.dataset.month, again = (s) => { const b = document.querySelector(s); if (b) b.focus({ preventScroll: true }); };
  switch (el.dataset.action) {
    case 'plan-range': S.planN = Number(v); lsSet('taskhub:fin:meses', v); render(); again(`[data-action="plan-range"][data-value="${v}"]`); break;
    case 'plan-fold': { S.planFold = S.planFold.includes(v) ? S.planFold.filter((x) => x !== v) : [...S.planFold, v]; lsSet('taskhub:fin:grupos', JSON.stringify(S.planFold)); const w = document.querySelector('.pl-wrap'), x = w ? w.scrollLeft : 0; render(); const n = document.querySelector('.pl-wrap'); if (n) n.scrollLeft = x; again(`[data-action="plan-fold"][data-value="${v}"]`); break; }
    case 'plan-month': S.finMonth = m; render(); window.scrollTo(0, 0); announce(monthLabel(m)); break;
    case 'plan-cell': planCell(id, m); break;
    case 'plan-paid': closeOverlay(); finToggle(id, m); planBack(id, m); break;
    case 'plan-reset': planSetAmount(id, m, null, 'Valor do mês removido'); break;
  }
});
// Teclado: a tabela é uma parada só do Tab; as setas andam pelos valores.
document.addEventListener('keydown', (e) => {
  const at = e.target.closest && (e.target.classList.contains('pl-wrap') || e.target.closest('.pl-v')) && e.target;
  if (!at || !/^Arrow/.test(e.key) || e.ctrlKey || e.altKey || e.metaKey) return;
  const all = [...document.querySelectorAll('.pl .pl-v')];
  if (!all.length) return;
  let to = null;
  if (at.classList.contains('pl-wrap')) to = all[0];
  else {
    const td = at.closest('td'), rows = [...td.closest('table').rows], dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    for (let r = rows.indexOf(td.parentElement) + dy, c = td.cellIndex + dx; rows[r] && rows[r].cells[c] && !to; r += dy, c += dx) to = rows[r].cells[c].querySelector('.pl-v');
  }
  e.preventDefault();
  if (to) { to.focus(); to.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
});
if (window.matchMedia) ['(max-width: 860px)', '(max-width: 1180px)'].forEach((q) => matchMedia(q).addEventListener('change', () => { if (S.route.view === 'finance' && S.finTab === 'plan' && !S.loading) render(); }));
