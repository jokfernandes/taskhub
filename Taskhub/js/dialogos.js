/* Taskhub: Diálogos, rotas e sincronização. */
'use strict';

/* ---------- diálogos ---------- */
function finRecvDialog(it) {
  const once = !!(it && it.installments === 1);
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${it ? 'Editar' : 'Novo'} valor a receber">
      <h2>${it ? 'Editar' : 'Novo'} valor a receber</h2>
      <form data-form="finrecv" data-id="${it ? it.id : ''}">
        <div class="field"><label for="fn-name">De quem ou o quê</label><input class="input" id="fn-name" name="name" value="${esc(it ? it.name : '')}" placeholder="Ex.: Pensão, Cliente Duo" required maxlength="60"></div>
        <div class="field"><span class="lbl">Como você recebe?</span>
          <div class="fin-choice" role="radiogroup" aria-label="Como você recebe?">
            <label class="fin-opt"><input type="radio" name="mode" value="monthly" ${once ? '' : 'checked'}><span><b>Todo mês</b><small>Se repete, como pensão ou mensalidade</small></span></label>
            <label class="fin-opt"><input type="radio" name="mode" value="once" ${once ? 'checked' : ''}><span><b>Só uma vez</b><small>Um valor único</small></span></label>
          </div></div>
        <div class="split">
          <div class="field"><label for="fn-amt">Valor (R$)</label><input class="input" id="fn-amt" name="amount" inputmode="decimal" value="${it && it.amount ? String(it.amount).replace('.', ',') : ''}" placeholder="0,00" required></div>
          <div class="field"><label for="fn-start">Do mês de</label><input class="input" id="fn-start" name="start_month" type="month" value="${esc(it && it.start_month ? it.start_month : monthKey(new Date()))}" required></div>
        </div>
        <div class="note" id="fn-amt-hint" style="margin-top:-6px">${once ? 'Valor total que você tem a receber.' : 'Valor de cada mês.'}</div>
        <div class="split">
          <div class="field"><label for="fn-day">Dia que costuma cair</label><input class="input" id="fn-day" name="due_day" type="number" min="1" max="31" value="${it && it.due_day ? it.due_day : 10}" required></div>
          <div class="field" id="fn-inst-wrap" ${once ? 'hidden' : ''}><label for="fn-inst">Por quantos meses?</label><input class="input" id="fn-inst" name="installments" type="number" min="2" max="600" value="${it && it.installments > 1 ? it.installments : ''}" placeholder="Sem fim"></div>
        </div>
        <div class="note">Depois de salvar, abra o item para registrar o que já recebeu (mesmo aos poucos), adicionar bônus ou meses em aberto.</div>
        <div class="acts">${it ? `<div class="r"><button type="button" class="btn ghost" data-action="fin-end" data-id="${it.id}">Encerrar neste mês</button><button type="button" class="btn danger ghost" data-action="fin-delete" data-id="${it.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${it ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('fn-name'); if (i) i.focus(); }, 30);
}
function finRecvSubmit(form) {
  const f = new FormData(form), old = finItem(form.dataset.id), name = String(f.get('name')).trim(), amount = parseMoney(f.get('amount'));
  if (!name) return;
  if (amount == null || amount <= 0) { toast('Informe um valor válido', 'error'); return; }
  const inst = parseInt(f.get('installments'), 10);
  const row = {
    ...(old || { id: uid(), created_at: nowISO(), note: '' }),
    kind: 'receivable', name, amount,
    due_day: clamp(parseInt(f.get('due_day'), 10) || 10, 1, 31),
    start_month: String(f.get('start_month') || monthKey(new Date())),
    installments: f.get('mode') === 'once' ? 1 : inst > 1 ? clamp(inst, 2, 600) : null
  };
  finSave(row);
  closeOverlay();
  if (!old) { S.finTab = 'recv'; location.hash = `#/financas/item/${row.id}`; } else render();
  toast(old ? 'Alterações salvas' : 'Adicionado. Agora registre o que já recebeu');
}
function finExtraDialog(itemId, kind, l) {
  const it = finItem(itemId);
  if (!it) return;
  const k = l ? (l.note === 'bonus' ? 'bonus' : 'month') : kind, bonus = k === 'bonus';
  const mdef = l ? l.start_month : bonus ? monthKey(new Date()) : addMonths(monthKey(new Date()), -1);
  const dflt = bonus ? 'Bônus' : 'Mês em aberto', nm = l && l.name !== dflt ? l.name : '';
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${bonus ? 'Bônus' : 'Mês em aberto'}">
      <h2>${l ? 'Editar' : 'Adicionar'}: ${bonus ? 'bônus' : 'mês em aberto'}</h2>
      <form data-form="finextra" data-item="${it.id}" data-id="${l ? l.id : ''}" data-note="${k}">
        <div class="split">
          <div class="field"><label for="fx-month">${bonus ? 'Veio em qual mês?' : 'De qual mês é?'}</label><input class="input" id="fx-month" name="month" type="month" value="${esc(mdef)}" required></div>
          <div class="field"><label for="fx-amt">Valor (R$)</label><input class="input" id="fx-amt" name="amount" inputmode="decimal" value="${l && l.amount ? String(l.amount).replace('.', ',') : ''}" placeholder="0,00" required></div>
        </div>
        <div class="field"><label for="fx-name">Descrição (opcional)</label><input class="input" id="fx-name" name="name" value="${esc(nm)}" placeholder="${bonus ? 'Ex.: 13º, hora extra' : 'Ex.: parte que faltou'}" maxlength="60"></div>
        <div class="note">${bonus ? 'Valor extra além do combinado. Soma ao que falta receber.' : 'Um valor que ficou em aberto de outro mês. Soma ao que falta receber.'}</div>
        <div class="acts">${l ? `<div class="r"><button type="button" class="btn danger ghost" data-action="fin-line-delete" data-id="${l.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${l ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('fx-amt'); if (i) i.focus(); }, 30);
}
function finExtraSubmit(form) {
  const f = new FormData(form), it = finItem(form.dataset.item), old = S.finLines.find((x) => x.id === form.dataset.id), note = form.dataset.note === 'bonus' ? 'bonus' : 'month';
  const amount = parseMoney(f.get('amount'));
  if (!it) return;
  if (amount == null || amount <= 0) { toast('Informe um valor válido', 'error'); return; }
  finSaveLine({
    ...(old || { id: uid(), item_id: it.id, created_at: nowISO(), payer: '' }),
    name: String(f.get('name') || '').trim() || (note === 'bonus' ? 'Bônus' : 'Mês em aberto'), amount, note,
    start_month: String(f.get('month') || monthKey(new Date())), installments: 1
  });
  closeOverlay(); render(); toast(old ? 'Alterações salvas' : 'Adicionado');
}
function finShareDialog(itemId, l) {
  const it = finItem(itemId);
  if (!it) return;
  const people = [...new Set(S.finLines.map((x) => (x.payer || '').trim()).filter(Boolean))], pct = !!(l && l.note === 'sharepct');
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${l ? 'Editar parte' : 'Nova pessoa'}">
      <h2>${l ? 'Editar parte de ' + esc(l.payer) : 'Quem paga comigo'}</h2>
      <form data-form="finshare" data-item="${it.id}" data-id="${l ? l.id : ''}">
        <div class="field"><label for="fs-name">Nome da pessoa</label><input class="input" id="fs-name" name="payer" list="fs-people" value="${esc(l ? l.payer : '')}" placeholder="Ex.: Ana" required maxlength="40" autocomplete="off"><datalist id="fs-people">${people.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>
        <div class="field"><label for="fs-amt">Quanto ela paga por mês</label>
          <div class="fin-amt-row"><input class="input" id="fs-amt" name="amount" inputmode="decimal" value="${l && l.amount ? String(l.amount).replace('.', ',') : ''}" placeholder="0,00" required>
            <select class="select" name="unit" aria-label="Tipo de valor"><option value="brl" ${pct ? '' : 'selected'}>R$</option><option value="pct" ${pct ? 'selected' : ''}>% da fatura</option></select></div></div>
        <div class="split">
          <div class="field"><label for="fs-start">A partir de</label><input class="input" id="fs-start" name="start_month" type="month" value="${esc(l && l.start_month ? l.start_month : S.finMonth)}" required></div>
          <div class="field"><label for="fs-inst">Por quantos meses?</label><input class="input" id="fs-inst" name="installments" type="number" min="1" max="600" value="${l && l.installments ? l.installments : ''}" placeholder="Sem fim"></div>
        </div>
        <div class="note">Mudar o valor vale para todos os meses. Para mudar só daqui para frente, encerre esta parte e crie outra.</div>
        <div class="acts">${l ? `<div class="r"><button type="button" class="btn ghost" data-action="fin-line-end" data-id="${l.id}">Encerrar neste mês</button><button type="button" class="btn danger ghost" data-action="fin-line-delete" data-id="${l.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${l ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('fs-name'); if (i) i.focus(); }, 30);
}
function finShareSubmit(form) {
  const f = new FormData(form), it = finItem(form.dataset.item), old = S.finLines.find((x) => x.id === form.dataset.id);
  const payer = String(f.get('payer')).trim(), amount = parseMoney(f.get('amount')), pct = f.get('unit') === 'pct', inst = parseInt(f.get('installments'), 10);
  if (!it || !payer) return;
  if (amount == null || amount <= 0 || (pct && amount > 100)) { toast(pct ? 'Informe uma porcentagem entre 1 e 100' : 'Informe um valor válido', 'error'); return; }
  finSaveLine({
    ...(old || { id: uid(), item_id: it.id, created_at: nowISO() }),
    name: `Parte de ${payer}`, payer, amount, note: pct ? 'sharepct' : 'share',
    start_month: String(f.get('start_month') || S.finMonth), installments: inst > 0 ? clamp(inst, 1, 600) : null
  });
  closeOverlay(); render(); toast(old ? 'Alterações salvas' : 'Adicionado');
}
const finSplitRow = (sp) => `<div class="fin-split-row"><input class="input" name="sp_name" list="fl-payers" value="${esc(sp ? sp.n : '')}" placeholder="Nome" aria-label="Nome da pessoa" autocomplete="off" maxlength="40"><input class="input" name="sp_val" inputmode="decimal" value="${sp && sp.v ? String(sp.v).replace('.', ',') : ''}" placeholder="0,00" aria-label="Quanto ela paga por parcela"><select class="select" name="sp_unit" aria-label="Tipo de valor"><option value="brl" ${sp && sp.pct ? '' : 'selected'}>R$</option><option value="pct" ${sp && sp.pct ? 'selected' : ''}>%</option></select><button type="button" class="icon-btn" data-action="fin-split-del" aria-label="Remover pessoa">${icon('x', 16)}</button></div>`;
function finSplitPreview() {
  const f = document.querySelector('[data-form="finline"]'), out = document.getElementById('fl-mine');
  if (!f || !out) return;
  const a = parseMoney(f.querySelector('#fl-amt').value) || 0, rows = [...f.querySelectorAll('.fin-split-row')];
  let sum = 0;
  rows.forEach((r) => { const v = parseMoney(r.querySelector('[name=sp_val]').value) || 0; sum += r.querySelector('[name=sp_unit]').value === 'pct' ? (a * v) / 100 : v; });
  sum = round2(sum);
  const bad = sum > a + REC_TOL;
  out.className = 'fin-mine-prev' + (bad ? ' err' : '');
  out.textContent = !rows.length ? '' : bad ? `A soma das pessoas (${money(sum)}) passa do valor da parcela.` : `Você fica com ${money(a - sum)} · outras pessoas ${money(sum)} por parcela.`;
}
function finLineDialog(itemId, l) {
  const it = finItem(itemId);
  if (!it) return;
  const people = [...new Set([...S.finLines.map((x) => (x.payer || '').trim()), ...S.finLines.flatMap((x) => (x.splits || []).map((sp) => sp.n))].filter(Boolean))];
  const sps = l ? finSplitsOf(l) : [];
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${l ? 'Editar compra' : 'Nova compra'}">
      <h2>${l ? 'Editar compra' : 'Nova compra no cartão'}</h2>
      <form data-form="finline" data-item="${it.id}" data-id="${l ? l.id : ''}">
        <div class="field"><label for="fl-name">Descrição</label><input class="input" id="fl-name" name="name" value="${esc(l ? l.name : '')}" placeholder="Ex.: Renner em 3x" required maxlength="80"></div>
        <div class="split">
          <div class="field"><label for="fl-amt">Valor da parcela (R$)</label><input class="input" id="fl-amt" name="amount" inputmode="decimal" value="${l && l.amount ? String(l.amount).replace('.', ',') : ''}" placeholder="0,00" required></div>
          <div class="field"><label for="fl-inst">Parcelas</label><input class="input" id="fl-inst" name="installments" type="number" min="1" max="600" value="${l && l.installments ? l.installments : ''}" placeholder="Todo mês"></div>
        </div>
        <div class="field"><label for="fl-start">Começa em</label><input class="input" id="fl-start" name="start_month" type="month" value="${esc(l && l.start_month ? l.start_month : S.finMonth)}" required></div>
        <fieldset class="fin-splits"><legend>Dividir com outras pessoas (opcional)</legend>
          <div id="fl-splits">${sps.map(finSplitRow).join('')}</div>
          <datalist id="fl-payers">${people.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
          <div><button type="button" class="btn sm" data-action="fin-split-add">${icon('plus', 16)}Adicionar pessoa</button></div>
          <div class="fin-mine-prev" id="fl-mine" aria-live="polite"></div>
        </fieldset>
        <div class="note">Valor por parcela, em R$ ou %. O que sobra fica com você. Parcelas vazias = todo mês, sem data final.</div>
        <div class="acts">${l ? `<div class="r"><button type="button" class="btn ghost" data-action="fin-line-end" data-id="${l.id}">Encerrar neste mês</button><button type="button" class="btn danger ghost" data-action="fin-line-delete" data-id="${l.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${l ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
  finSplitPreview();
  setTimeout(() => { const i = document.getElementById('fl-name'); if (i) i.focus(); }, 30);
}
function finLineSubmit(form) {
  const f = new FormData(form), it = finItem(form.dataset.item), old = S.finLines.find((x) => x.id === form.dataset.id);
  const name = String(f.get('name')).trim(), amount = parseMoney(f.get('amount')), inst = parseInt(f.get('installments'), 10);
  if (!it || !name) return;
  if (amount == null || amount <= 0) { toast('Informe um valor válido', 'error'); return; }
  const names = f.getAll('sp_name'), vals = f.getAll('sp_val'), units = f.getAll('sp_unit'), splits = [];
  for (let i = 0; i < names.length; i++) {
    const n = String(names[i]).trim(), v = parseMoney(vals[i]), pct = units[i] === 'pct';
    if (!n && (v == null || v <= 0)) continue;
    if (!n) { toast('Informe o nome da pessoa', 'error'); return; }
    if (v == null || v <= 0 || (pct && v > 100)) { toast(pct ? `Informe uma porcentagem de 1 a 100 para ${n}` : `Informe quanto ${n} paga`, 'error'); return; }
    splits.push({ n, v, pct });
  }
  const sum = splits.reduce((t, sp) => t + (sp.pct ? (amount * sp.v) / 100 : sp.v), 0);
  if (sum > amount + REC_TOL) { toast('A soma das pessoas passa do valor da parcela', 'error'); return; }
  if (old && (old.payer || '').trim()) S.finRecs.filter((r) => r.line_id === old.id && !r.person).forEach((r) => { r.person = old.payer.trim(); persist('finance_receipts', r); });
  finSaveLine({
    ...(old || { id: uid(), item_id: it.id, created_at: nowISO(), note: '' }),
    name, amount, payer: '', splits,
    start_month: String(f.get('start_month') || S.finMonth), installments: inst > 0 ? clamp(inst, 1, 600) : null
  });
  closeOverlay(); render(); toast(old ? 'Alterações salvas' : 'Adicionado');
}
// Recebimento: de uma pessoa do cartão (line + person) ou de um "a receber" (sem mês = abate do mais antigo)
function finRecDialog(itemId, month, lineId, person) {
  const it = finItem(itemId);
  if (!it) return;
  const l = lineId ? S.finLines.find((x) => x.id === lineId) : null;
  let rest, ctx, title, who = person || '';
  if (l) {
    const x = finCardLines(it, month).find((y) => y.l.id === l.id), sp = x && (x.splits.find((z) => z.name === who) || x.splits[0]);
    who = sp ? sp.name : who; rest = sp ? Math.max(0, sp.amount - sp.got) : 0; ctx = `${l.name} · ${monthLabel(month)}`; title = `Recebi de ${esc(who)}`;
  } else {
    const ms = finRecvMonths(it, monthKey(new Date())).filter((x) => !month || x.m === month);
    rest = ms.reduce((n, x) => n + Math.max(0, x.amount - x.got), 0);
    ctx = month ? monthLabel(month) : 'abate do mês mais antigo para o mais novo'; title = month ? `Recebi de ${esc(monthLabel(month))}` : 'Recebi um valor';
  }
  rest = round2(rest);
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${title}">
      <h2>${title}</h2>
      <form data-form="finrec" data-item="${it.id}" data-line="${l ? l.id : ''}" data-month="${month || ''}" data-person="${esc(who)}">
        <div class="note" style="margin:0 0 12px">${esc(l ? ctx : `${it.name} · ${ctx}`)}</div>
        <div class="split">
          <div class="field"><label for="fr-amt">Quanto recebi (R$)</label><input class="input" id="fr-amt" name="amount" inputmode="decimal" value="${month || l ? (rest ? String(rest).replace('.', ',') : '') : ''}" placeholder="0,00" required></div>
          <div class="field"><label for="fr-date">Em que dia</label><input class="input" id="fr-date" name="received_on" type="date" value="${ymd(new Date())}" required></div>
        </div>
        ${rest ? `<div class="note">Falta receber ${money(rest)}. <button type="button" class="link-btn" data-action="fin-fill" data-value="${String(rest).replace('.', ',')}">Receber tudo</button></div>` : ''}
        <div class="note">Pode ser só uma parte. O restante continua em aberto.</div>
        <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Registrar</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('fr-amt'); if (i) { i.focus(); i.select(); } }, 30);
}
function finRecSubmit(form) {
  const f = new FormData(form), it = finItem(form.dataset.item), v = parseMoney(f.get('amount')), line = form.dataset.line || null, month = form.dataset.month || '', person = form.dataset.person || null;
  if (!it || v == null || v <= 0) { toast('Informe um valor válido', 'error'); return; }
  const on = String(f.get('received_on') || ymd(new Date()));
  if (line) {
    const x = finCardLines(it, month).find((y) => y.l.id === line), sp = x && x.splits.find((z) => z.name === person), open = sp ? sp.amount - sp.got : 0;
    if (v > open + REC_TOL) { toast(`O valor passa do que falta (${money(open)})`, 'error'); return; }
    finAddReceipt(it.id, line, person, month, v, on);
  } else {
    const ms = finRecvMonths(it, monthKey(new Date())).filter((x) => x.amount - x.got > REC_TOL && (!month || x.m === month));
    const open = ms.reduce((n, x) => n + x.amount - x.got, 0);
    if (v > open + REC_TOL) { toast(`O valor passa do que falta (${money(open)}). Se veio a mais, adicione um bônus.`, 'error'); return; }
    let left = v;
    for (const x of ms) { if (left <= REC_TOL) break; const take = Math.min(left, x.amount - x.got); finAddReceipt(it.id, null, null, x.m, take, on); left -= take; }
  }
  closeOverlay(); render(); toast('Recebimento registrado');
}

// Data de um mês: já paguei/recebi (hoje ou antes) ou agendar
function finDateDialog(id, month) {
  const it = finItem(id);
  if (!it) return;
  const m = month || S.finMonth, pay = finPay(id, m), isIn = it.kind === 'receivable', today = ymd(new Date());
  if (isIn && !(pay && pay.paid) && finRecvMonth(it, m).paid) {
    const recs = S.finRecs.filter((r) => r.item_id === id && !r.line_id && r.month === m);
    if (recs.length === 1) { finRecDateDialog(recs[0].id); return; }
    S.finMonth = m; location.hash = `#/financas/item/${id}`; toast('Altere a data em cada recebimento, em "Já recebidos"'); return;
  }
  const e = finEntries(m).find((x) => x.it.id === id), paid = !!(pay && pay.paid), cur = finDateOf(pay);
  const due = `${m}-${String(e ? e.day : clamp(it.due_day || 1, 1, 28)).padStart(2, '0')}`;
  const done = paid || (!cur && due <= today), val = cur || (done ? today : due);
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Data de ${esc(it.name)}">
      <h2>${esc(it.name)}</h2>
      <form data-form="findate" data-id="${it.id}" data-month="${m}">
        <div class="note" style="margin:0 0 12px">${esc(monthLabel(m))}</div>
        <div class="field"><span class="lbl">Situação</span>
          <div class="fin-choice" role="radiogroup" aria-label="Situação">
            <label class="fin-opt"><input type="radio" name="state" value="done" ${done ? 'checked' : ''}><span><b>${isIn ? 'Já recebi' : 'Já paguei'}</b><small>Informe o dia certo</small></span></label>
            <label class="fin-opt"><input type="radio" name="state" value="sched" ${done ? '' : 'checked'}><span><b>Agendar</b><small>${isIn ? 'Dia em que vou receber' : 'Dia em que vou pagar'}</small></span></label>
          </div></div>
        <div class="field"><label for="fd-date">Data</label><input class="input" id="fd-date" name="date" type="date" value="${val}" required></div>
        <div class="note">Vale só para este mês.</div>
        <div class="acts">${cur ? `<button type="button" class="btn ghost" data-action="fin-date-clear" data-id="${it.id}" data-month="${m}">${paid ? (isIn ? 'Desmarcar recebido' : 'Desmarcar pago') : 'Remover agendamento'}</button>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('fd-date'); if (i) i.focus(); }, 30);
}
function finDateSubmit(form) {
  const f = new FormData(form), it = finItem(form.dataset.id), d = String(f.get('date') || ''), paid = f.get('state') === 'done';
  if (!it || !d) return;
  if (paid && d > ymd(new Date())) { toast('Essa data ainda não chegou. Escolha "Agendar"', 'error'); return; }
  finSetPay(it, form.dataset.month, { paid, paid_at: finDayISO(d) });
  closeOverlay(); render(); toast(paid ? 'Data salva' : `${finSchedText(d)}`);
}
function finRecDateDialog(recId) {
  const r = S.finRecs.find((x) => x.id === recId), it = r && finItem(r.item_id);
  if (!it) return;
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Data do recebimento">
      <h2>Data do recebimento</h2>
      <form data-form="finrecdate" data-id="${r.id}">
        <div class="note" style="margin:0 0 12px">${esc(r.person ? `${r.person} · ${it.name}` : it.name)} · ${money(r.amount)}</div>
        <div class="field"><label for="frd-date">Em que dia recebi</label><input class="input" id="frd-date" name="received_on" type="date" value="${esc(r.received_on || ymd(new Date()))}" max="${ymd(new Date())}" required></div>
        <div class="acts"><span></span><div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('frd-date'); if (i) i.focus(); }, 30);
}
function finRecDateSubmit(form) {
  const r = S.finRecs.find((x) => x.id === form.dataset.id), on = String(new FormData(form).get('received_on') || '');
  if (!r || !on) return;
  r.received_on = on;
  persist('finance_receipts', r);
  closeOverlay(); render(); toast('Data salva');
}

function finKindSheet() {
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay sheet-bg" data-action="close-overlay-bg"><div class="sheet" role="dialog" aria-label="O que adicionar">
      <div class="sheet-title">O que adicionar?</div>
      ${['bill', 'card', 'debt', 'receivable', 'account', 'saving', 'meal'].map((k) => `<button type="button" class="nav-item" data-action="fin-new" data-value="${k}"><span class="nav-ico">${icon(FIN[k].ico)}</span><span class="grow">${FIN[k].label}</span></button>`).join('')}</div></div>`;
}
function finDialog(kind, it) {
  const k = it ? it.kind : kind, acc = k === 'account' || k === 'saving' || k === 'meal';
  if (k === 'receivable') { finRecvDialog(it); return; }
  const dueLbl = k === 'receivable' ? 'Dia do recebimento' : 'Dia do vencimento';
  const hint = { bill: 'Valor fixo que se repete todo mês.', card: 'Valor habitual é opcional. Depois de criar, abra o cartão para detalhar os lançamentos (compras parceladas, contas de outras pessoas).', debt: 'Informe o valor da parcela e quantas parcelas faltam desde o mês inicial.', receivable: 'Valor de cada parcela. Depois de criar, abra o item para registrar o que já recebeu, mesmo em partes. Para valor único, use 1 mês.', account: 'O saldo é atualizado por você, quando quiser.', saving: 'Informe quanto já está guardado. Atualize o valor quando guardar mais ou retirar.', meal: 'Informe o saldo atual do vale. Depois use “Entrou crédito” e “Gastei” para atualizar. Não conta como dinheiro recebido nem entra no saldo das contas.' }[k];
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="${it ? 'Editar' : 'Novo'}: ${FIN[k].label}">
      <h2>${it ? 'Editar' : 'Novo'}: ${FIN[k].label.toLowerCase()}</h2>
      <form data-form="finance" data-id="${it ? it.id : ''}" data-kind="${k}">
        <div class="field"><label for="fn-name">Nome</label><input class="input" id="fn-name" name="name" value="${esc(it ? it.name : '')}" placeholder="${{ bill: 'Ex.: Internet', card: 'Ex.: Nubank', debt: 'Ex.: Financiamento', receivable: 'Ex.: Cliente Duo', account: 'Ex.: Conta corrente', saving: 'Ex.: Reserva de emergência', meal: 'Ex.: Alelo, Sodexo, VR' }[k]}" required maxlength="60"></div>
        <div class="split">
          <div class="field"><label for="fn-amt">${k === 'saving' ? 'Valor guardado (R$)' : k === 'meal' ? 'Saldo atual (R$)' : acc ? 'Saldo (R$)' : k === 'card' ? 'Valor habitual (R$)' : k === 'debt' || k === 'receivable' ? 'Valor da parcela (R$)' : 'Valor (R$)'}</label><input class="input" id="fn-amt" name="amount" inputmode="decimal" value="${(() => { const sh = it ? (k === 'meal' ? finMealBalance(it) : it.amount) : 0; return sh ? String(sh).replace('.', ',') : ''; })()}" placeholder="0,00" ${k === 'card' || acc ? '' : 'required'}></div>
          ${acc ? '' : `<div class="field"><label for="fn-day">${dueLbl}</label><input class="input" id="fn-day" name="due_day" type="number" min="1" max="31" value="${it && it.due_day ? it.due_day : new Date().getDate()}" required></div>`}
        </div>
        ${acc ? '' : `<div class="split">
          <div class="field"><label for="fn-start">Começa em</label><input class="input" id="fn-start" name="start_month" type="month" value="${esc(it && it.start_month ? it.start_month : S.finMonth)}" required></div>
          <div class="field"><label for="fn-inst">${k === 'debt' || k === 'receivable' ? 'Parcelas' : 'Repete por (meses)'}</label><input class="input" id="fn-inst" name="installments" type="number" min="1" max="600" value="${it && it.installments ? it.installments : (k === 'debt' ? 12 : '')}" placeholder="Sem fim" ${k === 'debt' ? 'required' : ''}></div>
        </div>`}
        <div class="note">${hint}</div>
        <div class="acts">${it ? `<div class="r">${acc ? '' : '<button type="button" class="btn ghost" data-action="fin-end" data-id="' + it.id + '">Encerrar neste mês</button>'}<button type="button" class="btn danger ghost" data-action="fin-delete" data-id="${it.id}">Excluir</button></div>` : '<span></span>'}
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">${it ? 'Salvar' : 'Adicionar'}</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('fn-name'); if (i) i.focus(); }, 30);
}
function finPayDialog(id, month) {
  const it = finItem(id);
  if (!it) return;
  if (month) S.finMonth = month;
  if (it.kind === 'account' || it.kind === 'saving' || it.kind === 'meal') { finDialog(null, it); return; }
  const m = S.finMonth, e = finEntries(m).find((x) => x.it.id === id);
  if (!e) return;
  blurIn(overlay);
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog" role="dialog" aria-label="Valor de ${esc(monthLabel(m))}">
      <h2>${esc(it.name)}</h2>
      <form data-form="finpay" data-id="${it.id}">
        <div class="field"><label for="fp-amt">Valor de ${esc(monthLabel(m))} (R$)</label><input class="input" id="fp-amt" name="amount" inputmode="decimal" value="${e.unset ? '' : String(e.amount).replace('.', ',')}" placeholder="0,00" required></div>
        <div class="note">Vale só para este mês. Para mudar o valor de todos os meses, edite o cadastro.</div>
        <div class="acts"><button type="button" class="btn ghost" data-action="fin-edit" data-id="${it.id}">Editar cadastro</button>
          <div class="r"><button type="button" class="btn" data-action="close-overlay">Cancelar</button><button class="btn primary" type="submit">Salvar</button></div></div>
      </form></div></div>`;
  setTimeout(() => { const i = document.getElementById('fp-amt'); if (i) { i.focus(); i.select(); } }, 30);
}
function finSubmit(form) {
  const f = new FormData(form), k = form.dataset.kind, old = finItem(form.dataset.id);
  const name = String(f.get('name')).trim();
  if (!name) return;
  const amount = parseMoney(f.get('amount'));
  if (amount == null && k !== 'card' && k !== 'account' && k !== 'saving' && k !== 'meal') { toast('Informe um valor válido', 'error'); return; }
  const inst = parseInt(f.get('installments'), 10), noSched = k === 'account' || k === 'saving' || k === 'meal';
  const row = {
    ...(old || { id: uid(), created_at: nowISO(), note: '' }),
    kind: k, name, amount: k === 'meal' && old ? round2((amount || 0) - finMealMoves(old.id)) : amount || 0, // VR/VA: o que você digita é o saldo de hoje; guardamos a base sem os lançamentos
    due_day: noSched ? null : clamp(parseInt(f.get('due_day'), 10) || 1, 1, 31),
    start_month: noSched ? null : String(f.get('start_month') || S.finMonth),
    installments: noSched || !(inst > 0) ? null : clamp(inst, 1, 600)
  };
  finSave(row);
  closeOverlay();
  render();
  toast(old ? 'Alterações salvas' : 'Adicionado');
}

/* ---------- rotas e sincronização ---------- */
function openPending() {
  shareIn();
  if (!pendingNew || S.loading || S.loadError || (Store.mode === 'cloud' && !S.user)) return;
  pendingNew = false;
  try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (err) {}
  S.route = { view: 'home' };
  newTaskSheet();
}

/* ---------- atalhos do teclado (?) ---------- */
function keysDialog() {
  const mod = IS_MAC ? '⌘' : 'Ctrl', alt = IS_MAC ? '⌥' : 'Alt';
  const groups = [
    ['Em qualquer tela', [[['N'], 'Nova tarefa'], [[mod, 'K'], 'Buscar ou fazer algo'], [['Esc'], 'Fechar ou cancelar'], [['?'], 'Ver esta lista']]],
    ['No projeto', [[['/'], 'Buscar tarefa'], [['↑', '↓'], 'Trocar de tarefa com o painel aberto'], [['Shift', 'clique'], 'Selecionar um intervalo']]],
    ['Para mover', [[[alt, '↑', '↓'], 'Projeto no menu'], [[alt, '←', '→'], 'Tarefa de dia no calendário'], [['←', '↑', '→', '↓'], 'Item em Referências'], [['Shift', 'setas'], 'Item em Referências, passo maior']]]
  ];
  blurIn(overlay);
  if (drawerId) closeOverlay();
  overlay.innerHTML = `<div class="overlay center" data-action="close-overlay-bg"><div class="dialog keys" role="dialog" aria-modal="true" aria-label="Atalhos do teclado">
      <h2>Atalhos do teclado</h2>
      ${groups.map(([t, rows]) => `<h3>${t}</h3><dl>${rows.map(([ks, d]) => `<div><dt>${d}</dt><dd>${ks.map((k) => `<kbd class="kbd">${k}</kbd>`).join('')}</dd></div>`).join('')}</dl>`).join('')}
      <div class="acts"><span></span><div class="r"><button type="button" class="btn primary" data-action="close-overlay">Fechar</button></div></div>
    </div></div>`;
  const b = overlay.querySelector('.btn.primary'); if (b) b.focus();
}
