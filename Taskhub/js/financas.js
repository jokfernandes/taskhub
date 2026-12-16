/* Taskhub: Finanças. */
'use strict';

/* ---------- finanças ---------- */
const FIN = {
  saving: { label: 'Dinheiro guardado', plural: 'Guardado', ico: 'coin', col: 'var(--fin-4)' },
  account: { label: 'Conta bancária', plural: 'Contas bancárias', ico: 'wallet', col: 'var(--text-2)' },
  bill: { label: 'Conta a pagar', plural: 'Contas', ico: 'repeat', col: 'var(--fin-1)' },
  card: { label: 'Cartão', plural: 'Cartões', ico: 'card', col: 'var(--fin-2)' },
  debt: { label: 'Dívida', plural: 'Dívidas', ico: 'listcheck', col: 'var(--fin-3)' },
  receivable: { label: 'A receber', plural: 'A receber', ico: 'download', col: 'var(--fin-4)' },
  meal: { label: 'Vale alimentação/refeição', plural: 'VR/VA', ico: 'utensils', col: 'var(--fin-1)' }
};
const OUT_KINDS = ['bill', 'card', 'debt'];
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = (n) => (S.hideValues ? 'R$ ••••' : BRL.format(Number(n) || 0));
const finEye = () => { const t = S.hideValues ? 'Mostrar valores' : 'Ocultar valores'; return `<button type="button" class="icon-btn fin-eye" data-action="fin-hide" aria-label="${t}" title="${t}">${icon(S.hideValues ? 'eyeOff' : 'eye', 18)}</button>`; };
const moneyShort = (n) => (S.hideValues ? '••••' : n >= 1000 ? `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : String(Math.round(n)));
function parseMoney(v) {
  let s = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.500 = mil e quinhentos
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const monthIdx = (k) => { const [y, m] = k.split('-').map(Number); return y * 12 + (m - 1); };
const addMonths = (k, n) => { const i = monthIdx(k) + n; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
const monthLabel = (k, short) => {
  const [y, m] = k.split('-').map(Number);
  const n = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: short ? 'short' : 'long', year: short ? undefined : 'numeric' }).replace('.', '');
  return n;
};
const finItem = (id) => S.finItems.find((i) => i.id === id);
const finPay = (id, m) => S.finPays.find((p) => p.item_id === id && p.month === m);

// Ocorrência do item no mês (ou null): número da parcela e dia de vencimento.
function finOcc(it, m) {
  if (it.kind === 'account' || it.kind === 'saving' || it.kind === 'meal' || !it.start_month) return null;
  const k = monthIdx(m) - monthIdx(it.start_month);
  if (k < 0 || (it.installments && k >= it.installments)) return null;
  const [y, mo] = m.split('-').map(Number);
  const last = new Date(y, mo, 0).getDate();
  return { n: k + 1, day: clamp(it.due_day || 1, 1, last) };
}
const REC_TOL = 0.005;
const dmy = (d) => { const [y, m, dd] = String(d).split('-'); return `${dd}/${m}`; };
const finLinesOf = (id) => S.finLines.filter((l) => l.item_id === id);
function finLineOcc(l, m) {
  if (!l.start_month) return null;
  const k = monthIdx(m) - monthIdx(l.start_month);
  if (k < 0 || (l.installments && k >= l.installments)) return null;
  return { n: k + 1 };
}
const finRecvSum = (itemId, m, lineId) => S.finRecs.filter((r) => r.item_id === itemId && r.month === m && (lineId ? r.line_id === lineId : !r.line_id)).reduce((n, r) => n + (Number(r.amount) || 0), 0);
const isShare = (l) => l.note === 'share' || l.note === 'sharepct';
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const finPersonSum = (itemId, m, l, name) => S.finRecs.filter((r) => r.item_id === itemId && r.line_id === l.id && r.month === m && (r.person || l.payer) === name).reduce((n, r) => n + (Number(r.amount) || 0), 0);
// Divisão de uma compra: [{ n: nome, v: valor por parcela, pct: true se for % }]. Compras antigas com "payer" valem como 100% da pessoa.
function finSplitsOf(l) {
  if (Array.isArray(l.splits) && l.splits.length) return l.splits;
  return !isShare(l) && (l.payer || '').trim() ? [{ n: l.payer.trim(), v: 100, pct: true }] : [];
}
// Cartão: lançamentos do mês. "share" (modelo antigo) = parte de uma pessoa na fatura (R$ fixo; "sharepct" = %).
function finCardLines(it, m) {
  const pay = finPay(it.id, m), all = [];
  finLinesOf(it.id).forEach((l) => { const o = finLineOcc(l, m); if (o) all.push({ l, n: o.n }); });
  const buy = all.filter((x) => !isShare(x.l));
  const base = pay && pay.amount != null ? Number(pay.amount) : buy.length ? buy.reduce((n, x) => n + (Number(x.l.amount) || 0), 0) : Number(it.amount) || 0;
  return all.map((x) => {
    const l = x.l, share = isShare(l), pct = l.note === 'sharepct', v = Number(l.amount) || 0;
    const amount = pct ? Math.round(base * v) / 100 : v;
    const sps = share ? [{ n: l.payer, v: amount, pct: false }] : finSplitsOf(l);
    const splits = sps.map((sp) => {
      const a = share ? amount : sp.pct ? round2((amount * (Number(sp.v) || 0)) / 100) : round2(Number(sp.v) || 0);
      const raw = finPersonSum(it.id, m, l, sp.n);
      return { name: sp.n, amount: a, raw, got: Math.min(raw, a) };
    });
    const owed = splits.reduce((n, y) => n + y.amount, 0);
    return { ...x, share, pct, pctValue: v, amount, splits, owed, mine: share ? 0 : Math.max(0, round2(amount - owed)), other: splits.length > 0, got: splits.reduce((n, y) => n + y.got, 0) };
  });
}
// Quanto cada pessoa me deve no mês, somando todas as cobranças do cartão
function finPeople(ls) {
  const map = new Map();
  ls.forEach((x) => x.splits.forEach((sp) => {
    const k = String(sp.name || '').trim().toLowerCase(), c = map.get(k) || { name: sp.name, total: 0, got: 0 };
    c.total += sp.amount; c.got += sp.got; map.set(k, c);
  }));
  return [...map.values()].map((c) => ({ ...c, total: round2(c.total), got: round2(c.got), rest: Math.max(0, round2(c.total - c.got)) }));
}
function finAddReceipt(itemId, lineId, person, month, amount, on) {
  const r = { id: uid(), item_id: itemId, line_id: lineId || null, person: person || null, month, amount: round2(amount), received_on: on || ymd(new Date()), created_at: nowISO() };
  S.finRecs.push(r);
  persist('finance_receipts', r);
}
function finPaySplit(itemId, lineId, person, month) {
  const it = finItem(itemId), x = it && finCardLines(it, month).find((y) => y.l.id === lineId), sp = x && x.splits.find((z) => z.name === person), rest = sp ? round2(sp.amount - sp.got) : 0;
  if (!it || rest <= REC_TOL) return;
  finAddReceipt(it.id, lineId, person, month, rest);
  render(); toast(`${person} pagou ${money(rest)}`);
}
function finPersonPaid(itemId, person, month) {
  const it = finItem(itemId);
  if (!it) return;
  let total = 0;
  finCardLines(it, month).forEach((x) => { const sp = x.splits.find((z) => z.name === person), rest = sp ? round2(sp.amount - sp.got) : 0; if (rest > REC_TOL) { finAddReceipt(it.id, x.l.id, person, month, rest); total += rest; } });
  if (total > 0) { render(); toast(`${person} pagou ${money(total)}`); }
}
const finExtrasOf = (id, m) => S.finLines.filter((l) => l.item_id === id && l.start_month === m);
// A receber: valor do mês (base recorrente ou único + extras: bônus e meses em aberto) e o que já entrou.
function finRecvMonth(it, m) {
  const pay = finPay(it.id, m), o = finOcc(it, m), extras = finExtrasOf(it.id, m);
  const base = o ? (pay && pay.amount != null ? Number(pay.amount) : Number(it.amount) || 0) : 0;
  const amount = round2(base + extras.reduce((n, l) => n + (Number(l.amount) || 0), 0));
  const raw = finRecvSum(it.id, m, null);
  const paid = amount > 0 && !!((pay && pay.paid) || raw >= amount - REC_TOL);
  return { m, base, extras, amount, raw, paid, got: paid ? amount : Math.min(raw, amount) };
}
function finRecvMonths(it, upTo) {
  const set = new Set();
  if (it.start_month) {
    const s0 = monthIdx(it.start_month), e0 = it.installments ? s0 + it.installments - 1 : Math.max(s0, monthIdx(upTo));
    for (let i = s0; i <= e0 && i - s0 < 120; i++) set.add(addMonths(it.start_month, i - s0));
  }
  finLinesOf(it.id).forEach((l) => { if (l.start_month) set.add(l.start_month); });
  return [...set].sort().map((m) => finRecvMonth(it, m)).filter((x) => x.amount > 0);
}
const finCarry = (it, m) => finRecvMonths(it, m).filter((x) => x.m < m).reduce((n, x) => n + Math.max(0, x.amount - x.got), 0);
function finEntries(m) {
  const out = [], cur = monthKey(new Date());
  S.finItems.forEach((it) => {
    const pay = finPay(it.id, m), o = finOcc(it, m), none = { total: 0, got: 0, count: 0 };
    if (it.kind === 'receivable') {
      const r = finRecvMonth(it, m), carry = m <= cur ? finCarry(it, m) : 0;
      if (!o && !r.extras.length && !(m === cur && carry > 0)) return;
      out.push({ it, pay, n: o ? o.n : 0, day: o ? o.day : clamp(it.due_day || 1, 1, 28), lines: [], others: none, amount: r.amount, got: r.got, paid: r.paid, carry });
      return;
    }
    if (!o) return;
    const hasAmt = pay && pay.amount != null, ls = it.kind === 'card' ? finCardLines(it, m) : [];
    const buy = ls.filter((x) => !x.share), sp = ls.flatMap((x) => x.splits);
    out.push({
      it, pay, n: o.n, day: o.day, carry: 0, got: 0, lines: ls,
      amount: hasAmt ? Number(pay.amount) : buy.length ? buy.reduce((n, x) => n + x.amount, 0) : Number(it.amount) || 0,
      paid: !!(pay && pay.paid),
      others: { total: sp.reduce((n, y) => n + y.amount, 0), got: sp.reduce((n, y) => n + y.got, 0), count: sp.length },
      unset: it.kind === 'card' && !hasAmt && !buy.length && !(Number(it.amount) > 0)
    });
  });
  return out.sort((a, b) => a.day - b.day || a.it.name.localeCompare(b.it.name));
}
// Contas a pagar, cartões e dívidas não pagos aparecem no mês atual como atrasados.
// Olha os últimos 6 meses e, depois disso, tudo desde o mês em que o item foi cadastrado.
function finOverdue() {
  const cur = monthKey(new Date()), out = [];
  const since = (it) => (it.created_at ? monthKey(new Date(it.created_at)) : cur);
  const back = S.finItems.reduce((n, it) => (OUT_KINDS.includes(it.kind) ? Math.max(n, monthIdx(cur) - monthIdx(since(it))) : n), 6);
  for (let i = Math.min(back, 120); i >= 1; i--) {
    const mo = addMonths(cur, -i);
    finEntries(mo).forEach((e) => { if (e.it.kind === 'receivable' || e.paid || e.unset || !(e.amount > 0) || (i > 6 && mo < since(e.it))) return; out.push({ ...e, overdue: mo }); });
  }
  return out;
}
const finMonthList = (m) => (m === monthKey(new Date()) ? [...finOverdue(), ...finEntries(m)] : finEntries(m));
function finTotals(es) {
  const T = { byKind: { bill: 0, card: 0, debt: 0 }, out: 0, paidOut: 0, inn: 0, gotIn: 0 };
  es.forEach((e) => {
    if (e.it.kind === 'receivable') { T.inn += e.amount + e.carry; T.gotIn += e.got; }
    else {
      T.byKind[e.it.kind] += e.amount; T.out += e.amount; if (e.paid) T.paidOut += e.amount;
      T.inn += e.others.total; T.gotIn += e.others.got;
    }
  });
  return T;
}
// Previsto no fim do mês: saldo atual + o que falta entrar − o que falta pagar, do mês atual até o mês escolhido.
function finForecast(m, saldo) {
  const cur = monthKey(new Date());
  if (m < cur) return null;
  let v = saldo;
  for (let k = cur; k <= m; k = addMonths(k, 1)) { const T = finTotals(finMonthList(k)); v += (T.inn - T.gotIn) - (T.out - T.paidOut); }
  return round2(v);
}
// Datas do mês: paid_at guarda o dia em que paguei/recebi; sem "paid", é a data agendada.
const finDateOf = (p) => (p && p.paid_at ? ymd(new Date(p.paid_at)) : '');
const finSched = (p) => (p && !p.paid ? finDateOf(p) : '');
const finDayISO = (d) => new Date(`${d}T12:00:00`).toISOString();
const finDueYMD = (e, m) => finSched(e.pay) || `${e.overdue || m}-${String(e.day).padStart(2, '0')}`;
function finSchedText(d) { return d === ymd(new Date()) ? 'Agendado para hoje' : `Agendado para ${dmy(d)}`; }
function finStatus(e) {
  if (e.paid) return 'paid';
  const sch = finSched(e.pay);
  if (sch) return sch < ymd(new Date()) ? 'late' : 'open';
  if (e.overdue) return 'late';
  const cur = monthKey(new Date()), today = new Date().getDate();
  return S.finMonth < cur || (S.finMonth === cur && e.day < today) ? 'late' : 'open';
}
function finSaveLine(l) { const i = S.finLines.findIndex((x) => x.id === l.id); if (i >= 0) S.finLines[i] = l; else S.finLines.push(l); persist('finance_lines', l); }
function finSave(it) { const i = S.finItems.findIndex((x) => x.id === it.id); if (i >= 0) S.finItems[i] = it; else S.finItems.push(it); persist('finance_items', it); }
function finSetPay(it, m, patch) {
  let p = finPay(it.id, m);
  if (!p) { p = { id: detUUID(`fin:${it.id}:${m}`), item_id: it.id, month: m, amount: null, paid: false, paid_at: null }; S.finPays.push(p); }
  Object.assign(p, patch);
  persist('finance_payments', p);
}
// Some da tela na hora; só apaga no banco quando o aviso com "Desfazer" termina.
function finRemove(text, table, id, drop) {
  const saved = Object.keys(drop).map((key) => [key, S[key].map((x, i) => [i, x]).filter(([, x]) => drop[key](x))]);
  Object.keys(drop).forEach((key) => { S[key] = S[key].filter((x) => !drop[key](x)); });
  undoable(text, () => {
    saved.forEach(([key, rows]) => rows.forEach(([i, x]) => { if (!S[key].some((y) => y.id === x.id)) S[key].splice(Math.min(i, S[key].length), 0, x); }));
    render();
  }, () => removeRow(table, id));
}
function finToggle(id, month) {
  const it = finItem(id), m = month || S.finMonth;
  if (!it) return;
  const p = finPay(id, m), paid = !(p && p.paid);
  if (it.kind === 'receivable' && !paid && finRecvMonth(it, m).paid) { toast('Recebido pelos lançamentos. Remova-os no detalhe para desfazer.'); return; }
  const sch = finSched(p);
  finSetPay(it, m, { paid, paid_at: paid ? (sch && sch <= ymd(new Date()) ? finDayISO(sch) : nowISO()) : null });
  if (paid && navigator.vibrate) { try { navigator.vibrate(10); } catch (e) {} }
  render();
}

function finChartMonth(T) {
  const segs = OUT_KINDS.filter((k) => T.byKind[k] > 0);
  if (!T.out) return '<div class="empty sm"><p>Sem gastos neste mês.</p></div>';
  return `<div class="fin-bar" role="img" aria-label="Gastos do mês por tipo: ${segs.map((k) => `${FIN[k].plural} ${money(T.byKind[k])}`).join(', ')}">${segs.map((k) => `<i style="flex:${T.byKind[k]};background:${FIN[k].col}" title="${FIN[k].plural}: ${money(T.byKind[k])}"></i>`).join('')}</div>
      <ul class="fin-legend">${OUT_KINDS.map((k) => `<li><span class="sw" style="background:${FIN[k].col}"></span><span class="grow">${FIN[k].plural}</span><b>${money(T.byKind[k])}</b><small>${T.out ? Math.round((T.byKind[k] / T.out) * 100) : 0}%</small></li>`).join('')}</ul>`;
}
function finChartYear() {
  const months = [0, 1, 2, 3, 4, 5].map((d) => addMonths(S.finMonth, d));
  const data = months.map((m) => { const T = finTotals(finEntries(m)); return { m, T }; });
  const max = Math.max(1, ...data.map((d) => Math.max(d.T.out, d.T.inn)));
  const W = 560, H = 200, top = 22, bot = 28, pl = 8, bw = 44, step = (W - pl * 2) / data.length;
  const y = (v) => top + (H - top - bot) * (1 - v / max);
  let g = '';
  data.forEach((d, i) => {
    const x = pl + step * i + (step - bw) / 2;
    let acc = 0;
    OUT_KINDS.forEach((k) => {
      const v = d.T.byKind[k];
      if (!v) return;
      const y1 = y(acc + v), y0 = y(acc);
      const h = Math.max(0, y0 - y1 - 2);
      if (h > 0) g += `<rect x="${x.toFixed(1)}" y="${(y1).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="4" fill="${FIN[k].col}"><title>${monthLabel(d.m, true)} · ${FIN[k].plural}: ${money(v)}</title></rect>`;
      acc += v;
    });
    if (d.T.inn) g += `<path d="M${(x - 6).toFixed(1)} ${y(d.T.inn).toFixed(1)}h${bw + 12}" stroke="var(--text)" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="1 5"><title>${monthLabel(d.m, true)} · A receber: ${money(d.T.inn)}</title></path>`;
    const sel = d.m === S.finMonth;
    g += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="fin-ax ${sel ? 'on' : ''}">${esc(monthLabel(d.m, true))}</text>`;
    if (d.T.out) {
      let ty = y(d.T.out) - 6;
      const yi = d.T.inn ? y(d.T.inn) : null; // se a linha "a receber" passa sobre o valor, ele sobe
      if (yi !== null && yi < y(d.T.out) + 3 && yi > ty - 18) ty = yi - 7;
      g += `<text x="${(x + bw / 2).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" class="fin-val ${sel ? 'on' : ''}">${moneyShort(d.T.out)}</text>`;
    }
  });
  const base = `<path d="M${pl} ${H - bot}H${W - pl}" class="fin-base"/>`;
  const sr = `<table class="sr-only"><caption>Gastos e valores a receber por mês</caption><tr><th>Mês</th><th>Gastos</th><th>A receber</th></tr>${data.map((d) => `<tr><td>${monthLabel(d.m)}</td><td>${money(d.T.out)}</td><td>${money(d.T.inn)}</td></tr>`).join('')}</table>`;
  const pct = (v) => ((v / max) * 100).toFixed(2);
  const list = `<div class="fin-year-list" aria-hidden="true">${data.map((d) => `<div class="fy-row ${d.m === S.finMonth ? 'on' : ''}"><span class="fy-month">${esc(monthLabel(d.m, true))}</span><span class="fy-track"><span class="fy-bar">${OUT_KINDS.map((k) => (d.T.byKind[k] ? `<i style="width:${pct(d.T.byKind[k])}%;background:${FIN[k].col}"></i>` : '')).join('')}</span>${d.T.inn ? `<u style="left:${pct(d.T.inn)}%"></u>` : ''}</span><span class="fy-val">${money(d.T.out)}</span></div>`).join('')}</div>`;
  return `<div class="fin-year"><svg class="fin-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gastos por mês, de ${monthLabel(data[0].m)} a ${monthLabel(data[5].m)}">${base}${g}</svg>${list}</div>${sr}
      <ul class="fin-legend inline">${OUT_KINDS.map((k) => `<li><span class="sw" style="background:${FIN[k].col}"></span>${FIN[k].plural}</li>`).join('')}<li><span class="tick"></span>A receber</li></ul>`;
}

function finRow(e) {
  const { it } = e, k = FIN[it.kind], isIn = it.kind === 'receivable', open = isIn || it.kind === 'card';
  const st = finStatus(e), cur = monthKey(new Date()), today = new Date().getDate();
  const on = e.paid ? finDateOf(e.pay) : '', sch = finSched(e.pay);
  const status = e.paid ? `${isIn ? 'Recebido' : 'Pago'}${on ? ` em ${dmy(on)}` : ''}` : sch ? `${finSchedText(sch)}${st === 'late' ? ' (atrasado)' : ''}` : st === 'late' ? (e.overdue ? `Venceu em ${monthLabel(e.overdue).split(' de ')[0]}` : 'Atrasado') : (S.finMonth === cur && e.day === today ? 'Vence hoje' : '');
  const meta = [e.overdue ? `venceu dia ${e.day}` : `dia ${e.day}`, it.kind === 'debt' && it.installments ? `parcela ${e.n}/${it.installments}` : '', isIn && it.installments > 1 && e.n ? `parcela ${e.n}/${it.installments}` : '',
    it.kind === 'card' && e.lines.filter((x) => !x.share).length ? plural(e.lines.filter((x) => !x.share).length, 'compra', 'compras') : '',
    it.kind === 'card' && e.others.count ? (e.others.total - e.others.got > REC_TOL ? `${money(e.others.total - e.others.got)} a receber de outras pessoas` : 'outras pessoas já pagaram') : '',
    isIn && !e.paid && e.got > 0 ? `recebido ${money(e.got)}` : '', isIn && e.carry > 0 ? `+${money(e.carry)} anteriores` : '', status].filter(Boolean);
  const inner = `<span class="fin-ico" style="--c:${k.col}">${icon(k.ico, 16)}</span>
        <span class="fin-txt"><b>${esc(it.name)}</b><small class="${st === 'late' ? 'late' : ''}">${esc(k.label)} · ${meta.join(' · ')}</small></span>
        <span class="fin-amt ${isIn ? 'in' : ''}">${e.unset ? '<em>Informar valor</em>' : `${isIn ? '+' : ''}${money(e.amount)}`}</span>${open ? `<span class="fin-go">${icon('chev', 15)}</span>` : ''}`;
  return `<div class="fin-row ${e.paid ? 'paid' : ''}">
      <button type="button" class="fin-chk" data-action="fin-toggle" data-id="${it.id}" data-month="${e.overdue || ''}" aria-pressed="${e.paid}" aria-label="${isIn ? 'Marcar como recebido' : 'Marcar como pago'}: ${esc(it.name)}">${e.paid ? icon('check', 16) : ''}</button>
      ${e.overdue ? (it.kind === 'card' ? `<button type="button" class="fin-main" data-action="fin-open-month" data-id="${it.id}" data-month="${e.overdue}">${inner}</button>` : `<div class="fin-main">${inner}</div>`) : open ? `<a class="fin-main" href="#/financas/item/${it.id}" aria-label="Abrir ${esc(it.name)}">${inner}</a>` : `<button type="button" class="fin-main" data-action="fin-pay" data-id="${it.id}">${inner}</button>`}
      <button type="button" class="icon-btn fin-date" data-action="fin-date" data-id="${it.id}" data-month="${e.overdue || ''}" aria-label="${isIn ? 'Data do recebimento' : 'Data do pagamento'}: ${esc(it.name)}" title="Alterar data ou agendar">${icon('calendar', 16)}</button></div>`;
}
const FIN_TYPES = [['all', 'Todos'], ['bill', 'Contas'], ['card', 'Cartões'], ['debt', 'Dívidas'], ['receivable', 'A receber']];
function finApply(es) {
  const F = S.finF, q = F.q.trim().toLowerCase();
  const r = es.filter((e) => {
    if (F.type !== 'all' && e.it.kind !== F.type) return false;
    if (q && !e.it.name.toLowerCase().includes(q) && !e.lines.some((x) => x.l.name.toLowerCase().includes(q) || (x.l.payer || '').toLowerCase().includes(q))) return false;
    const st = finStatus(e);
    return F.status === 'all' || (F.status === 'pending' ? st !== 'paid' : st === F.status);
  });
  const by = { due: (a, b) => (a.overdue ? 0 : 1) - (b.overdue ? 0 : 1) || finDueYMD(a, S.finMonth).localeCompare(finDueYMD(b, S.finMonth)), name: (a, b) => a.it.name.localeCompare(b.it.name), amount: (a, b) => b.amount - a.amount };
  // O que já foi pago vai para o fim, para o que falta ficar à vista.
  return r.sort((a, b) => (a.paid ? 1 : 0) - (b.paid ? 1 : 0) || (by[F.sort] || by.due)(a, b) || a.it.name.localeCompare(b.it.name));
}
const finFiltered = () => S.finF.q.trim() || S.finF.type !== 'all' || S.finF.status !== 'all';
const lateOpen = new Set();
// Conta com 2 ou mais meses atrasados vira uma linha só, que abre ao tocar.
function finRows(list) {
  const count = {};
  list.forEach((e) => { if (e.overdue) count[e.it.id] = (count[e.it.id] || 0) + 1; });
  const done = new Set(), cut = list.findIndex((e) => e.paid), nPaid = list.filter((e) => e.paid).length;
  return list.map((e, i) => (i === cut && cut > 0 ? `<div class="fin-cut">Pagas e recebidas <span>${nPaid}</span></div>` : '') + one(e)).join('');
  function one(e) {
    const id = e.it.id;
    if (!e.overdue || count[id] < 2) return finRow(e);
    if (done.has(id)) return '';
    done.add(id);
    const mine = list.filter((x) => x.overdue && x.it.id === id), open = lateOpen.has(id);
    return `<div class="fin-group"><button type="button" class="fin-row fin-group-head" data-action="late-fold" data-value="${id}" aria-expanded="${open}"><span class="chev ${open ? 'open' : ''}">${icon('chev', 15)}</span><span class="fin-txt"><b>${esc(e.it.name)}</b><small class="late">${mine.length} meses atrasados</small></span><span class="fin-amt">${money(mine.reduce((n, x) => n + x.amount, 0))}</span></button>
        ${open ? `<div class="fin-group-body">${mine.map(finRow).join('')}</div>` : ''}</div>`;
  }
}
function finListHtml(es) {
  const r = finApply(es);
  if (!r.length) return es.length && finFiltered()
    ? '<div class="card empty sm"><p>Nada encontrado com esses filtros.</p><button type="button" class="link-btn" data-action="fin-clear">Limpar filtros</button></div>'
    : '<div class="card empty sm"><p>Nada neste mês. Use "Adicionar" para cadastrar contas, cartões, dívidas ou valores a receber.</p></div>';
  return `<div class="fin-count" aria-live="polite">${finFiltered() ? `${r.length} de ${es.length}` : plural(r.length, 'item', 'itens')}</div><div class="fin-list">${finRows(r)}</div>`;
}
const finMonthNav = () => `<div class="fin-month"><button type="button" class="icon-btn" data-action="fin-month" data-value="-1" aria-label="Mês anterior">${icon('chevL', 18)}</button><span class="fin-mlabel" aria-live="polite">${esc(monthLabel(S.finMonth))}</span><button type="button" class="icon-btn" data-action="fin-month" data-value="1" aria-label="Próximo mês">${icon('chev', 18)}</button></div>`;
const finCard = (cls, label, val, sub) => `<div class="fin-card ${cls}" role="listitem"><span>${label}</span><b>${val}</b><small>${sub}</small></div>`;
const finBar = (pct, label) => `<div class="fin-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(label)}"><i style="width:${pct}%"></i></div>`;
const finPct = (a, b) => (b > 0 ? clamp(Math.round((a / b) * 100), 0, 100) : 0);

function finToolbar() {
  const F = S.finF;
  const opt = (list, cur) => list.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('');
  return `<div class="fin-tools">
      <label class="search">${icon('search', 15)}<input id="fin-q" data-fin="q" placeholder="Buscar conta ou pessoa" value="${esc(F.q)}" aria-label="Buscar nas contas do mês" autocomplete="off"></label>
      <div class="fin-chips" role="group" aria-label="Tipo">${FIN_TYPES.map(([v, l]) => `<button type="button" class="fin-chip ${F.type === v ? 'on' : ''}" data-action="fin-type" data-value="${v}" aria-pressed="${F.type === v}">${l}</button>`).join('')}</div>
      <div class="fin-sel"><select class="select" data-fin="status" aria-label="Situação">${opt([['all', 'Toda situação'], ['pending', 'Pendentes'], ['late', 'Atrasadas'], ['paid', 'Pagas ou recebidas']], F.status)}</select>
      <select class="select" data-fin="sort" aria-label="Ordenar por">${opt([['due', 'Por vencimento'], ['name', 'Por nome'], ['amount', 'Por valor']], F.sort)}</select></div>
    </div>`;
}
// Medidor em arco: quanto do mês já foi pago
function finGauge(pct, sub) {
  const p = Math.max(0, Math.min(100, pct)), a = Math.PI * (1 - p / 100), x = 100 + 80 * Math.cos(a), y = 100 - 80 * Math.sin(a);
  return `<div class="fin-gauge" role="img" aria-label="${p}% das contas do mês pagas"><svg viewBox="0 0 200 112" aria-hidden="true"><defs><linearGradient id="fg-grad" gradientUnits="userSpaceOnUse" x1="20" y1="0" x2="180" y2="0"><stop offset="0" stop-color="var(--accent)"/><stop offset="1" stop-color="var(--accent2)"/></linearGradient></defs>
      <path d="M20 100A80 80 0 0 1 180 100" class="fg-track"/>${p > 0 ? `<path d="M20 100A80 80 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}" class="fg-fill ${p < 8 ? 'thin' : ''}" pathLength="100"/>` : ''}</svg>
      <b class="fg-pct">${p}%</b></div><p class="fg-sub">${sub}</p>`;
}
function finTabs() {
  return `<div class="segmented fin-tabs" role="tablist" aria-label="Seções de finanças">${[['month', 'Mês'], ['cards', 'Cartões'], ['recv', 'A receber'], ['savings', 'Reservas']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${S.finTab === k}" class="${S.finTab === k ? 'on' : ''}" data-action="fin-tab" data-value="${k}">${l}</button>`).join('')}</div>`;
}
// VR/VA: saldo próprio, separado de contas, guardado e a receber. Saldo = base + créditos − gastos.
const finMealMoves = (id) => round2(S.finMeal.filter((x) => x.item_id === id).reduce((n, x) => n + x.amount, 0));
const finMealBalance = (it) => round2((Number(it.amount) || 0) + finMealMoves(it.id));
const finMealSpent = (m) => round2(-S.finMeal.filter((x) => x.amount < 0 && String(x.day).slice(0, 7) === m).reduce((n, x) => n + x.amount, 0));
function finMealTile(it) {
  const bal = finMealBalance(it), cm = monthKey(new Date());
  const spent = round2(-S.finMeal.filter((x) => x.item_id === it.id && x.amount < 0 && String(x.day).slice(0, 7) === cm).reduce((n, x) => n + x.amount, 0));
  const mv = S.finMeal.filter((x) => x.item_id === it.id).sort((a, b) => String(b.day).localeCompare(String(a.day)) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, 5);
  return `<div class="fin-tile fin-meal">
      <div class="fin-tile-h"><span class="fin-ico" style="--c:${FIN.meal.col}">${icon('utensils', 16)}</span><span class="fin-txt"><b>${esc(it.name)}</b><small>Gasto neste mês: ${money(spent)}</small></span><span class="fin-amt ${bal < 0 ? '' : 'in'}">${money(bal)}</span><button type="button" class="icon-btn sm" data-action="fin-edit" data-id="${it.id}" aria-label="Editar ${esc(it.name)}">${icon('edit', 15)}</button></div>
      <div class="fin-meal-btns"><button type="button" class="btn sm primary" data-action="fin-meal-new" data-id="${it.id}" data-value="credit">Entrou crédito</button><button type="button" class="btn sm" data-action="fin-meal-new" data-id="${it.id}" data-value="spend">Gastei</button></div>
      ${mv.length ? `<ul class="fin-recs">${mv.map((x) => `<li><span>${x.amount > 0 ? 'Crédito' : 'Gasto'} em ${dmy(x.day)}${x.note ? ` · ${esc(x.note)}` : ''}</span><b>${x.amount > 0 ? '+' : '−'} ${money(Math.abs(x.amount))}</b><button type="button" class="icon-btn sm" data-action="fin-meal-del" data-id="${x.id}" aria-label="Remover lançamento de ${money(Math.abs(x.amount))}">${icon('x', 14)}</button></li>`).join('')}</ul>` : ''}
    </div>`;
}
function finMealDialog(itemId, type) {
  const it = finItem(itemId);
  if (!it) return;
  const spend = type === 'spend';
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${spend ? 'Gasto' : 'Crédito'} no ${esc(it.name)}">
      <h2>${spend ? 'Gastei' : 'Entrou crédito'}: ${esc(it.name)}</h2>
      <form data-form="finmeal" data-item="${it.id}" data-type="${spend ? 'spend' : 'credit'}">
        <div class="split">
          <div class="field"><label for="fm-amt">Valor (R$)</label><input class="input" id="fm-amt" name="amount" inputmode="decimal" placeholder="0,00" required></div>
          <div class="field"><label for="fm-day">Data</label><input class="input" id="fm-day" name="day" type="date" value="${ymd(new Date())}" required></div>
        </div>
        <div class="field"><label for="fm-note">Observação (opcional)</label><input class="input" id="fm-note" name="note" placeholder="${spend ? 'Ex.: mercado, almoço' : 'Ex.: crédito do mês'}" maxlength="60"></div>
        <div class="note">${spend ? 'Abate do saldo do vale.' : 'Soma ao saldo do vale. Não conta como dinheiro recebido.'}</div>
        <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('fm-amt'); if (i) i.focus(); }, 30);
}
function finMealSubmit(form) {
  const f = new FormData(form), it = finItem(form.dataset.item), a = parseMoney(f.get('amount')), day = String(f.get('day') || ymd(new Date()));
  if (!it) return;
  if (!(a > 0)) { toast('Informe um valor válido', 'error'); return; }
  const row = { id: uid(), item_id: it.id, day, amount: form.dataset.type === 'spend' ? -a : a, note: String(f.get('note') || '').trim(), created_at: nowISO() };
  S.finMeal.push(row);
  persist('finance_meal', row);
  closeOverlay(); render();
  toast(row.amount < 0 ? 'Gasto registrado' : 'Crédito registrado');
}
function finAcctList(list, ico, col, sub, cls) {
  return list.length ? `<div class="fin-accts">${list.map((a) => `<button type="button" class="fin-acct" data-action="fin-edit" data-id="${a.id}"><span class="fin-ico" style="--c:${col}">${icon(ico, 16)}</span><span class="fin-txt"><b>${esc(a.name)}</b><small>${sub}</small></span><span class="fin-amt ${cls}">${money(a.amount)}</span></button>`).join('')}</div>` : '';
}
function finCardTile(e) {
  const { it } = e, o = e.others, mine = e.amount - o.total, nb = e.lines.filter((x) => !x.share).length;
  return `<a class="fin-tile" href="#/financas/item/${it.id}">
      <div class="fin-tile-h"><span class="fin-ico" style="--c:${FIN.card.col}">${icon('card', 16)}</span><span class="fin-txt"><b>${esc(it.name)}</b><small>Vence dia ${e.day}${nb ? ` · ${plural(nb, 'compra', 'compras')}` : ''}${e.paid ? ' · Paga' : ''}</small></span><span class="fin-amt">${e.unset ? '<em>Informar valor</em>' : money(e.amount)}</span><span class="fin-go">${icon('chev', 15)}</span></div>
      ${o.count ? `<div class="fin-tile-b"><span>Minha parte<b>${money(mine)}</b></span><span>Outras pessoas<b>${money(o.total)}</b></span><span>Já recebi<b>${money(o.got)}</b></span></div>${finBar(finPct(o.got, o.total), `Recebido de outras pessoas em ${it.name}`)}` : ''}
    </a>`;
}
const finRecvKind = (it) => (it.installments === 1 ? 'Só uma vez' : it.installments ? `${it.installments} meses` : 'Todo mês');
function finRecvStats(it) {
  const cur = monthKey(new Date()), ms = finRecvMonths(it, cur), due = ms.filter((x) => x.m <= cur);
  return {
    ms, total: ms.reduce((n, x) => n + x.amount, 0), got: ms.reduce((n, x) => n + x.got, 0),
    open: due.reduce((n, x) => n + Math.max(0, x.amount - x.got), 0), done: ms.filter((x) => x.paid).length, count: ms.length
  };
}
function finRecvTile(it) {
  const st = finRecvStats(it);
  return `<a class="fin-tile" href="#/financas/item/${it.id}">
      <div class="fin-tile-h"><span class="fin-ico" style="--c:${FIN.receivable.col}">${icon('download', 16)}</span><span class="fin-txt"><b>${esc(it.name)}</b><small>${finRecvKind(it)}${it.start_month ? ` · desde ${esc(monthLabel(it.start_month, true))}` : ''}</small></span><span class="fin-amt ${st.open > 0 ? '' : 'in'}">${st.open > 0 ? money(st.open) : 'Em dia'}</span><span class="fin-go">${icon('chev', 15)}</span></div>
      <div class="fin-tile-b"><span>Falta receber<b>${money(st.open)}</b></span><span>Já recebi<b>${money(st.got)}</b></span><span>Previsto<b>${money(st.total)}</b></span></div>${finBar(finPct(st.got, st.total), `Recebido de ${it.name}`)}
    </a>`;
}

function financeView() {
  const m = S.finMonth, tab = S.finTab, es = tab === 'month' ? finMonthList(m) : finEntries(m), T = finTotals(es.filter((e) => !e.overdue));
  const late = es.reduce((n, e) => (e.overdue ? n + e.amount : n), 0); // atrasado aparece à parte, sem inflar o mês
  const accts = S.finItems.filter((i) => i.kind === 'account'), saldo = accts.reduce((n, i) => n + (Number(i.amount) || 0), 0);
  const savs = S.finItems.filter((i) => i.kind === 'saving'), saved = savs.reduce((n, i) => n + (Number(i.amount) || 0), 0);
  const meals = S.finItems.filter((i) => i.kind === 'meal'), mealTotal = meals.reduce((n, i) => n + finMealBalance(i), 0);
  const toPay = T.out - T.paidOut, toGet = T.inn - T.gotIn, pct = finPct(T.paidOut, T.out);
  let body = '';
  if (tab === 'month' && !S.finItems.length) {
    body = `<div class="empty fin-empty">
        <div class="big">${icon('wallet', 30)}</div>
        <h2>Comece pelas contas do mês</h2>
        <p>Cadastre o que você paga todo mês e o saldo das suas contas. O resumo, os gráficos e a previsão do fim do mês aparecem aqui.</p>
        <div class="acts"><button type="button" class="btn primary" data-action="fin-new" data-value="bill">${icon('plus', 16)}Adicionar conta a pagar</button><button type="button" class="btn" data-action="fin-new" data-value="account">Cadastrar conta bancária</button></div>
      </div>`;
  } else if (tab === 'month') {
    const fc = finForecast(m, saldo), curKey = monthKey(new Date());
    body = `<div class="fin-sum" role="list">
        ${finCard('hero', 'A pagar no mês', money(toPay), `de ${money(T.out)} no mês${late > 0 ? `<em class="fin-late">+ ${money(late)} atrasado</em>` : ''}`)}
        ${finCard('', 'A receber', money(toGet), `de ${money(T.inn)} no mês`)}
        ${finCard('', 'Saldo em contas', money(saldo), plural(accts.length, 'conta', 'contas'))}
        ${finCard('', 'Guardado', money(saved), savs.length ? plural(savs.length, 'reserva', 'reservas') : 'Nada cadastrado')}
        ${meals.length ? finCard('', 'VR/VA', money(mealTotal), `gasto no mês: ${money(finMealSpent(m))}`) : ''}
        ${finCard('wide', 'Previsto no fim do mês', fc === null ? '—' : money(fc), fc === null ? 'só do mês atual em diante' : m === curKey ? 'saldo + a receber − a pagar' : `acumulado desde ${monthLabel(curKey).split(' de ')[0]}`)}
      </div>
      <div class="fin-gauges">
        <section class="card fin-open fin-main-chart"><h2>${icon('calendar', 16)}Próximos meses<button type="button" class="icon-btn sm fin-arrow" data-action="fin-tab" data-value="plan" aria-label="Abrir planejamento mês a mês" title="Planejamento mês a mês">${icon('expand', 15)}</button></h2>${finChartYear()}<button type="button" class="fin-open-hit" data-action="fin-tab" data-value="plan" tabindex="-1" aria-hidden="true"></button></section>
        <div class="fin-side">
          <section class="card fin-gauge-card"><h2>Pago no mês</h2>${finGauge(pct, `${money(T.paidOut)} de ${money(T.out)}`)}</section>
          <section class="card fin-types"><h2>Gastos por tipo</h2>${finChartMonth(T)}</section>
        </div>
      </div>
      <div class="section-title"><span>Contas do mês</span><button type="button" class="btn primary sm" data-action="fin-new-sheet">${icon('plus', 16)}Adicionar</button></div>
      ${finToolbar()}<div id="fin-list-box">${finListHtml(es)}</div>`;
  } else if (tab === 'plan') {
    body = finPlanner();
  } else if (tab === 'cards') {
    const cs = es.filter((e) => e.it.kind === 'card'), tot = cs.reduce((n, e) => n + e.amount, 0), oth = cs.reduce((n, e) => n + e.others.total, 0), got = cs.reduce((n, e) => n + e.others.got, 0);
    body = `<div class="fin-sum" role="list">${finCard('hero', 'Faturas do mês', money(tot), plural(cs.length, 'cartão', 'cartões'))}${finCard('', 'Minha parte', money(tot - oth), 'sem contas de outras pessoas')}${finCard('', 'De outras pessoas', money(oth), `já recebi ${money(got)}`)}</div>
      <div class="section-title"><span>Cartões</span><button type="button" class="btn primary sm" data-action="fin-new" data-value="card">${icon('plus', 16)}Novo cartão</button></div>
      ${cs.length ? `<div class="fin-tiles">${cs.map(finCardTile).join('')}</div>` : '<div class="card empty sm"><p>Nenhum cartão com fatura neste mês. Cadastre um cartão para detalhar os lançamentos.</p></div>'}`;
  } else if (tab === 'recv') {
    const rs = S.finItems.filter((i) => i.kind === 'receivable'), stt = rs.map(finRecvStats), open = stt.reduce((n, x) => n + x.open, 0), got = stt.reduce((n, x) => n + x.got, 0);
    body = `<div class="fin-sum" role="list">${finCard('hero', 'Em aberto', money(open), 'parcelas vencidas e não recebidas')}${finCard('', 'Já recebido', money(got), plural(rs.length, 'item', 'itens'))}</div>
      <div class="section-title"><span>Valores a receber</span><button type="button" class="btn primary sm" data-action="fin-new" data-value="receivable">${icon('plus', 16)}Novo</button></div>
      ${rs.length ? `<div class="fin-tiles">${rs.map(finRecvTile).join('')}</div>` : '<div class="card empty sm"><p>Nada a receber cadastrado. Use "Novo" para registrar pensão, clientes ou empréstimos.</p></div>'}`;
  } else {
    body = `<div class="fin-sum" role="list">${finCard('hero', 'Saldo em contas', money(saldo), plural(accts.length, 'conta', 'contas'))}${finCard('', 'Guardado', money(saved), plural(savs.length, 'reserva', 'reservas'))}${meals.length ? finCard('', 'VR/VA', money(mealTotal), plural(meals.length, 'vale', 'vales')) : ''}</div>
      <div class="section-title"><span>Contas bancárias</span><button type="button" class="btn sm" data-action="fin-new" data-value="account">${icon('plus', 16)}Adicionar</button></div>
      ${finAcctList(accts, 'wallet', 'var(--text-2)', 'Saldo', '') || '<div class="card empty sm"><p>Cadastre suas contas para ver o saldo previsto.</p></div>'}
      <div class="section-title"><span>Dinheiro guardado</span><button type="button" class="btn sm" data-action="fin-new" data-value="saving">${icon('plus', 16)}Adicionar</button></div>
      ${finAcctList(savs, 'coin', 'var(--fin-4)', 'Guardado', 'in') || '<div class="card empty sm"><p>Registre aqui o que você já guardou: reserva, investimentos, cofrinho.</p></div>'}
      <div class="section-title"><span>Vale alimentação e refeição</span><button type="button" class="btn sm" data-action="fin-new" data-value="meal">${icon('plus', 16)}Adicionar</button></div>
      ${meals.length ? `<div class="fin-tiles">${meals.map(finMealTile).join('')}</div>` : '<div class="card empty sm"><p>Cadastre seu VR ou VA para controlar o saldo da alimentação, separado das suas contas e do que você recebe.</p></div>'}`;
  }
  return `<div class="page-head"><div><h1>Finanças</h1><p class="sub">Contas, cartões, dívidas e o que você tem a receber.</p></div><div class="fin-head-tools">${tab === 'month' || tab === 'cards' || tab === 'plan' ? finMonthNav() : ''}${finEye()}</div></div>
      ${finTabs()}${body}`;
}
// Planejamento: tabela mês a mês com entradas, contas, cartões, dívidas e saldo
function finPlanner() {
  const months = Array.from({ length: 12 }, (_, i) => addMonths(S.finMonth, i));
  const cols = months.map((m) => { const es = finEntries(m).filter((e) => !e.overdue); return { m, es, T: finTotals(es) }; });
  const items = [], seen = new Set();
  cols.forEach((c) => c.es.forEach((e) => { if (!seen.has(e.it.id)) { seen.add(e.it.id); items.push(e.it); } }));
  const val = (c, id) => c.es.filter((e) => e.it.id === id).reduce((n, e) => n + e.amount + (e.carry || 0), 0);
  const cell = (v, cls = '') => `<td class="${cls}${v ? '' : ' zero'}">${v ? money(v) : '—'}</td>`;
  const group = (kinds, title) => {
    const list = items.filter((it) => kinds.includes(it.kind)).sort((a, b) => (a.due_day || 0) - (b.due_day || 0));
    if (!list.length) return '';
    return `<tr class="pl-group"><th scope="rowgroup" colspan="${cols.length + 1}">${title}</th></tr>${list.map((it) => `<tr><th scope="row"><span class="fin-ico" style="--c:${FIN[it.kind].col}">${icon(FIN[it.kind].ico, 13)}</span>${esc(it.name)}</th>${cols.map((c) => cell(val(c, it.id))).join('')}</tr>`).join('')}`;
  };
  let acc = S.finItems.filter((i) => i.kind === 'account').reduce((n, i) => n + (Number(i.amount) || 0), 0);
  const accRow = cols.map((c) => { acc += c.T.inn - c.T.out; return acc; });
  return `<div class="pl-head"><button type="button" class="btn sm" data-action="fin-tab" data-value="month">${icon('chevL', 15)}Voltar ao mês</button><p class="sub">12 meses a partir de ${esc(monthLabel(S.finMonth))}. Toque em um mês para abri-lo.</p></div>
      <div class="pl-wrap" tabindex="0" role="region" aria-label="Planejamento mês a mês"><table class="pl">
        <thead><tr><th scope="col">Item</th>${cols.map((c) => `<th scope="col"><button type="button" class="pl-m" data-action="fin-open-plan" data-month="${c.m}">${esc(monthLabel(c.m, true))}</button></th>`).join('')}</tr></thead>
        <tbody>
          ${group(['receivable'], 'Entradas')}
          ${group(['bill'], 'Contas')}
          ${group(['card'], 'Cartões')}
          ${group(['debt'], 'Dívidas')}
        </tbody>
        <tfoot>
          <tr><th scope="row">Entradas</th>${cols.map((c) => cell(c.T.inn, 'in')).join('')}</tr>
          <tr><th scope="row">Saídas</th>${cols.map((c) => cell(c.T.out)).join('')}</tr>
          <tr class="pl-res"><th scope="row">Resultado do mês</th>${cols.map((c) => { const v = c.T.inn - c.T.out; return `<td class="${v < 0 ? 'neg' : 'pos'}">${money(v)}</td>`; }).join('')}</tr>
          <tr class="pl-acc"><th scope="row">Saldo previsto</th>${accRow.map((v) => `<td class="${v < 0 ? 'neg' : ''}">${money(v)}</td>`).join('')}</tr>
        </tfoot>
      </table></div>`;
}

/* ---------- detalhe de cartão / a receber (rota #/financas/item/:id) ---------- */
function finBack(it) {
  return `<div class="fin-bar-top"><a class="fin-back" href="#/financas">${icon('chevL', 16)}Finanças</a><span class="fin-head-tools">${finEye()}<button type="button" class="btn sm" data-action="fin-edit" data-id="${it.id}">${icon('edit', 15)}Editar cadastro</button></span></div>`;
}
function finRecList(list) {
  if (!list.length) return '';
  return `<ul class="fin-recs">${list.sort((a, b) => String(a.received_on).localeCompare(String(b.received_on))).map((r) => `<li><span>Recebi em ${r.received_on ? dmy(r.received_on) : 'data não informada'}</span><b>${money(r.amount)}</b><button type="button" class="icon-btn sm" data-action="fin-rec-date" data-id="${r.id}" aria-label="Alterar a data do recebimento de ${money(r.amount)}" title="Alterar data">${icon('calendar', 14)}</button><button type="button" class="icon-btn sm" data-action="fin-rec-del" data-id="${r.id}" aria-label="Remover recebimento de ${money(r.amount)}">${icon('x', 14)}</button></li>`).join('')}</ul>`;
}
// Uma pessoa dentro de uma compra: valor calculado, status e botão "Pagou"
function finPersonRow(it, x, sp, m) {
  const rest = round2(sp.amount - sp.got), done = rest <= REC_TOL, l = x.l, nm = esc(sp.name);
  const recs = S.finRecs.filter((r) => r.line_id === l.id && r.month === m && (r.person || l.payer) === sp.name);
  const d = `data-id="${it.id}" data-line="${l.id}" data-person="${nm}" data-month="${m}"`;
  return `<div class="fin-person ${done ? 'paid' : ''}">
      <span class="fin-ico fin-av" style="--c:var(--fin-3)">${esc(String(sp.name || '?').trim().charAt(0).toUpperCase())}</span>
      <div class="fin-person-main"><div class="fin-person-h"><b>${nm}</b><span class="fin-amt">${money(sp.amount)}</span></div>
        <small>${done ? 'Pagou a parte dela' : sp.got > 0 ? `Pagou ${money(sp.got)} · falta ${money(rest)}` : 'Ainda não pagou'}</small>${finRecList(recs)}</div>
      ${done ? '<span class="fin-pill ok">Pagou</span>' : `<div class="fin-person-btns"><button type="button" class="btn sm primary" data-action="fin-pay-split" ${d}>Marcar como pago</button><button type="button" class="btn sm ghost" data-action="fin-rec-new" ${d}>Pagou parte</button></div>`}
    </div>`;
}
// Linha de uma compra do cartão (pode ser dividida com várias pessoas)
function finLineRow(x, it, m) {
  const l = x.l, nTxt = l.installments ? `parcela ${x.n}/${l.installments}` : 'todo mês';
  return `<div class="fin-line">
      <button type="button" class="fin-main" data-action="fin-line-edit" data-id="${l.id}" aria-label="Editar ${esc(l.name)}">
        <span class="fin-txt"><b>${esc(l.name)}</b><small>${nTxt}${x.other ? ` · dividida com ${plural(x.splits.length, 'pessoa', 'pessoas')}` : ''}</small></span>
        <span class="fin-amt">${money(x.amount)}</span></button>
      ${x.other ? `<div class="fin-split-view"><div class="fin-mine"><span>Você paga</span><b>${money(x.mine)}</b></div>${x.splits.map((sp) => finPersonRow(it, x, sp, m)).join('')}</div>`
        : `<div class="fin-line-s"><button type="button" class="link-btn" data-action="fin-line-edit" data-id="${l.id}">Dividir com alguém</button></div>`}
    </div>`;
}
// Modelo antigo: parte fixa de uma pessoa na fatura inteira
function finShareRow(x, it, m) {
  const l = x.l;
  return `<div class="fin-line"><button type="button" class="fin-main" data-action="fin-line-edit" data-id="${l.id}" aria-label="Editar a parte de ${esc(l.payer)}">
      <span class="fin-txt"><b>${esc(l.payer)}</b><small>${x.pct ? `${x.pctValue}% da fatura` : 'valor fixo por mês'}</small></span><span class="fin-amt">${money(x.amount)}</span></button>
      <div class="fin-split-view">${finPersonRow(it, x, x.splits[0], m)}</div></div>`;
}
function finDetailCard(it) {
  const m = S.finMonth, e = finEntries(m).find((x) => x.it.id === it.id);
  const outs = finLinesOf(it.id).filter((l) => !finLineOcc(l, m));
  const total = e ? e.amount : 0, o = e ? e.others : { total: 0, got: 0, count: 0 }, ls = e ? e.lines : [];
  const shares = ls.filter((x) => x.share), buy = ls.filter((x) => !x.share), people = finPeople(ls);
  const manual = e && e.pay && e.pay.amount != null && buy.length;
  return `${finBack(it)}
      <div class="page-head"><div><h1>${esc(it.name)}</h1><p class="sub">Cartão · vence dia ${it.due_day || 1}</p></div>${finMonthNav()}</div>
      <div class="fin-sum" role="list">
        ${finCard('hero', 'Fatura do mês', e && e.unset ? 'A informar' : money(total), e ? (e.paid ? `Fatura paga${finDateOf(e.pay) ? ` em ${dmy(finDateOf(e.pay))}` : ''}` : finSched(e.pay) ? finSchedText(finSched(e.pay)) : 'Ainda não paguei') : 'Sem fatura neste mês')}
        ${finCard('', 'Minha parte', money(total - o.total), 'o que sai do meu bolso')}
        ${finCard('', 'Outras pessoas', money(o.total), o.count ? `recebi ${money(o.got)} · falta ${money(Math.max(0, o.total - o.got))}` : 'ninguém divide comigo')}
      </div>
      ${e ? `<div class="fin-actions"><button type="button" class="btn ${e.paid ? '' : 'primary'} sm" data-action="fin-toggle" data-id="${it.id}" aria-pressed="${e.paid}">${e.paid ? 'Desmarcar fatura paga' : 'Marcar fatura como paga'}</button><button type="button" class="btn sm" data-action="fin-date" data-id="${it.id}">${icon('calendar', 15)}${e.paid ? 'Alterar data' : finSched(e.pay) ? 'Alterar agendamento' : 'Agendar'}</button><button type="button" class="btn sm" data-action="fin-pay" data-id="${it.id}">${buy.length ? 'Ajustar valor da fatura' : 'Informar valor da fatura'}</button>${manual ? `<button type="button" class="btn sm ghost" data-action="fin-pay-clear" data-id="${it.id}">Usar a soma das compras</button>` : ''}</div>` : ''}
      ${people.length ? `<div class="section-title"><span>Quem me deve este mês</span></div><div class="fin-owe">${people.map((pp) => `<div class="fin-owe-row"><span class="fin-ico fin-av" style="--c:var(--fin-3)">${esc(String(pp.name || '?').trim().charAt(0).toUpperCase())}</span><div class="fin-person-main"><div class="fin-person-h"><b>${esc(pp.name)}</b><span class="fin-amt">${money(pp.total)}</span></div><small>${pp.rest <= REC_TOL ? 'Pagou tudo' : pp.got > REC_TOL ? `Pagou ${money(pp.got)} · falta ${money(pp.rest)}` : `Falta receber ${money(pp.rest)}`}</small>${finBar(finPct(pp.got, pp.total), `Recebido de ${pp.name}`)}</div>${pp.rest <= REC_TOL ? '<span class="fin-pill ok">Pagou</span>' : `<button type="button" class="btn sm primary" data-action="fin-person-paid" data-id="${it.id}" data-person="${esc(pp.name)}" data-month="${m}">Marcar como pago</button>`}</div>`).join('')}</div>` : ''}
      <div class="section-title"><span>Compras e parcelas</span><button type="button" class="btn primary sm" data-action="fin-line-new" data-id="${it.id}">${icon('plus', 16)}Compra</button></div>
      ${buy.length ? `<div class="fin-lines">${buy.map((x) => finLineRow(x, it, m)).join('')}</div>` : '<div class="card empty sm"><p>Sem compras neste mês. Adicione cada compra ou parcelamento (ex.: Renner R$ 100) e divida com quem paga junto: você escolhe quanto cada pessoa paga. Ou informe só o valor da fatura.</p></div>'}
      ${shares.length ? `<details class="fin-fold"><summary>Partes da fatura (modelo antigo)<span>${shares.length}</span></summary><div class="fin-lines">${shares.map((x) => finShareRow(x, it, m)).join('')}</div></details>` : ''}
      ${outs.length ? `<div class="section-title"><span>Fora deste mês</span></div><div class="fin-lines">${outs.map((l) => { const f = monthIdx(l.start_month) > monthIdx(m); return `<button type="button" class="fin-main fin-off" data-action="fin-line-edit" data-id="${l.id}"><span class="fin-txt"><b>${esc(isShare(l) ? `Parte de ${l.payer}` : l.name)}</b><small>${f ? `Começa em ${esc(monthLabel(l.start_month))}` : `Encerrado em ${esc(monthLabel(addMonths(l.start_month, (l.installments || 1) - 1)))}`}</small></span><span class="fin-amt">${l.note === 'sharepct' ? `${l.amount}%` : money(l.amount)}</span></button>`; }).join('')}</div>` : ''}`;
}
function finRecvMonthCard(it, x, cur) {
  const pay = finPay(it.id, x.m), sch = x.paid ? '' : finSched(pay), on = x.paid && pay && pay.paid ? finDateOf(pay) : '';
  const rest = Math.max(0, x.amount - x.got), late = !x.paid && (sch ? sch < ymd(new Date()) : x.m < cur), future = x.m > cur;
  const tag = x.paid ? 'Recebido' : late ? 'Atrasado' : sch ? 'Agendado' : x.got > 0 ? 'Recebi parte' : future ? 'A vencer' : 'Neste mês';
  const cls = x.paid ? 'ok' : late ? 'late' : x.got > 0 || sch ? 'part' : '';
  const dateBtn = x.paid && !(pay && pay.paid) ? '' : `<button type="button" class="btn sm ghost" data-action="fin-date" data-id="${it.id}" data-month="${x.m}">${icon('calendar', 15)}${x.paid ? 'Alterar data' : sch ? 'Alterar agendamento' : 'Agendar'}</button>`;
  const subs = [];
  if (x.base > 0) subs.push(`<div class="fin-sub"><span>${it.installments === 1 ? 'Valor combinado' : 'Valor do mês'}</span><b>${money(x.base)}</b><button type="button" class="icon-btn sm" data-action="fin-pay" data-id="${it.id}" data-month="${x.m}" aria-label="Alterar o valor de ${esc(monthLabel(x.m))}">${icon('edit', 14)}</button></div>`);
  x.extras.forEach((l) => subs.push(`<div class="fin-sub"><span>${l.note === 'bonus' ? 'Bônus' : 'Valor em aberto'}${l.name && l.name !== 'Bônus' && l.name !== 'Mês em aberto' ? ` · ${esc(l.name)}` : ''}</span><b>${money(l.amount)}</b><button type="button" class="icon-btn sm" data-action="fin-line-edit" data-id="${l.id}" aria-label="Editar ${esc(l.name)}">${icon('edit', 14)}</button></div>`));
  return `<div class="fin-line ${x.paid ? 'paid' : ''} ${x.m === cur ? 'now' : ''}">
      <div class="fin-line-h"><span class="fin-txt"><b>${esc(monthLabel(x.m))}</b><small>${x.paid ? (on ? `Recebido em ${dmy(on)}` : 'Recebido por completo') : `Recebi ${money(x.got)} · falta ${money(rest)}${sch ? ` · ${finSchedText(sch).toLowerCase()}` : ''}`}</small></span><span class="fin-pill ${cls}">${tag}</span><span class="fin-amt in">${money(x.amount)}</span></div>
      <div class="fin-subs">${subs.join('')}</div>
      <div class="fin-line-b">${finBar(finPct(x.got, x.amount), `Recebido em ${monthLabel(x.m)}`)}
        ${x.paid && !dateBtn ? '' : `<div class="fin-line-s">${dateBtn || '<span></span>'}${x.paid ? '' : `<button type="button" class="btn sm" data-action="fin-rec-new" data-id="${it.id}" data-month="${x.m}">Recebi deste mês</button>`}</div>`}
        ${finRecList(S.finRecs.filter((r) => r.item_id === it.id && !r.line_id && r.month === x.m))}</div>
    </div>`;
}
function finDetailRecv(it) {
  const st = finRecvStats(it), cur = monthKey(new Date());
  const open = st.ms.filter((x) => x.m <= cur && !x.paid), fut = st.ms.filter((x) => x.m > cur && !x.paid), done = st.ms.filter((x) => x.paid);
  const fold = (title, list) => (list.length ? `<details class="fin-fold"><summary>${title}<span>${list.length}</span></summary><div class="fin-lines">${list.map((x) => finRecvMonthCard(it, x, cur)).join('')}</div></details>` : '');
  return `${finBack(it)}
      <div class="page-head"><div><h1>${esc(it.name)}</h1><p class="sub">${finRecvKind(it)} · ${money(it.amount)}${it.installments === 1 ? '' : ' por mês'}${it.start_month ? ` · desde ${esc(monthLabel(it.start_month))}` : ''}</p></div></div>
      <div class="fin-sum" role="list">
        ${finCard('hero', 'Falta receber', money(st.open), st.open > 0 ? 'vencido e ainda não recebido' : 'tudo em dia')}
        ${finCard('', 'Já recebi', money(st.got), `de ${money(st.total)} previstos`)}
      </div>${finBar(finPct(st.got, st.total), `Recebido de ${it.name}`)}
      <div class="fin-actions">
        <button type="button" class="btn primary" data-action="fin-rec-new" data-id="${it.id}">Recebi um valor</button>
        <button type="button" class="btn" data-action="fin-extra-new" data-id="${it.id}" data-value="month">${icon('plus', 16)}Mês em aberto</button>
        <button type="button" class="btn" data-action="fin-extra-new" data-id="${it.id}" data-value="bonus">${icon('plus', 16)}Bônus</button>
      </div>
      <div class="section-title"><span>Em aberto</span></div>
      ${open.length ? `<div class="fin-lines">${open.map((x) => finRecvMonthCard(it, x, cur)).join('')}</div>` : '<div class="card empty sm"><p>Nada em aberto. Se vier um valor extra ou um mês atrasado, use "Bônus" ou "Mês em aberto".</p></div>'}
      ${fold('Próximos meses', fut)}${fold('Já recebidos', done)}`;
}
const finDetail = (it) => (it.kind === 'card' ? finDetailCard(it) : it.kind === 'receivable' ? finDetailRecv(it) : financeView());
