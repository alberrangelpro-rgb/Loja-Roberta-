/* =====================================================================
   Despesas: custos da loja (aluguel, energia, embalagens, marketing,
   funcionária, impostos…). Contas fixas que se repetem todo mês,
   contas a pagar/pagas, pagamento com o dinheiro do caixa e resumo
   por categoria. Entram no resultado (lucro líquido) em Resultados.
   ===================================================================== */
(function () {
  const hoje0 = new Date();
  const f = { ano: hoje0.getFullYear(), mes: hoje0.getMonth(), status: "", cat: "", q: "" };
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  const situacao = (d) => {
    if (d.pagoEm) return { k: "paga", html: `<span class="badge badge--ok">paga ${U.fmtDate(d.pagoEm)}</span>` };
    const dias = Loja.diasPara(d.vencimento);
    if (dias < 0) return { k: "atrasada", html: `<span class="badge badge--bad">atrasada ${-dias} dia${dias < -1 ? "s" : ""}</span>` };
    if (dias === 0) return { k: "hoje", html: `<span class="badge badge--bad">vence hoje</span>` };
    if (dias <= 7) return { k: "breve", html: `<span class="badge badge--warn">vence em ${dias} dia${dias > 1 ? "s" : ""}</span>` };
    return { k: "aberta", html: `<span class="badge">a pagar</span>` };
  };

  const categorias = () => [...new Set([...Loja.cfg().categoriasDespesa, ...DB.all("despesas").map((d) => d.categoria).filter(Boolean)])];
  const podeCaixa = () => !!Loja.caixaAberto();

  // ------------------------------------------------------------------
  // Lançar / editar
  // ------------------------------------------------------------------
  function editor(desp, { modelo } = {}) {
    const nova = !desp;
    const d = desp ? { ...desp } : { id: U.uid(), descricao: "", categoria: "", valor: 0, vencimento: U.dayKey(new Date()), pagoEm: null, forma: "pix", recorrente: false, obs: "", criadoEm: U.now(), ...(modelo || {}) };
    const travado = !!d.caixaMovId; // valor ligado a uma saída do caixa
    const serie = DB.all("despesas").filter((x) => x.serieId === (d.serieId || d.id) && x.id !== d.id && !x.pagoEm && x.vencimento > d.vencimento).length;
    const m = U.modal({
      title: nova ? "Nova despesa" : "Editar despesa",
      size: "wide",
      body: `<div class="form-grid">
          <label class="field full">Descrição<input class="input" id="dDesc" value="${U.esc(d.descricao)}" placeholder="Ex.: Aluguel da loja, Conta de luz, Sacolas personalizadas" autofocus></label>
          <label class="field">Categoria<input class="input" id="dCat" list="dCats" value="${U.esc(d.categoria)}" placeholder="Escolha ou digite">
            <datalist id="dCats">${categorias().map((c) => `<option value="${U.esc(c)}">`).join("")}</datalist></label>
          <label class="field">Valor (R$)<input class="input num input--lg" id="dValor" inputmode="decimal" value="${d.valor ? U.num2(d.valor) : ""}" ${travado ? "disabled" : ""}>
            ${travado ? `<span class="hint">saiu do caixa — desfaça o pagamento para mudar o valor</span>` : ""}</label>
          <label class="field">Vencimento<input class="input" type="date" id="dVenc" value="${d.vencimento}"></label>
          <label class="field" style="justify-content:flex-end"><span class="check"><input type="checkbox" id="dRec" ${d.recorrente ? "checked" : ""}> ${U.icon("repeat")} Conta fixa — repete todo mês</span>
            <span class="hint">o sistema lança sozinho os próximos meses (aluguel, internet, contador…)</span></label>
          ${nova ? `<div class="full card" style="box-shadow:none;background:var(--mauve-50)"><div class="card__body stack" style="gap:10px">
            <label class="check"><input type="checkbox" id="dPaga" ${modelo && modelo.pagoEm ? "checked" : ""}> <b>Já está paga</b></label>
            <div class="row" id="dPagaBox" hidden>
              <label class="field">Pagou com<select class="input" id="dForma">${Loja.FORMAS_DESPESA.map(([k, n]) => `<option value="${k}" ${d.forma === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
              <label class="field">Data do pagamento<input class="input" type="date" id="dPagoEm" value="${U.dayKey(new Date())}"></label>
              <label class="check" id="dCxBox" ${podeCaixa() ? "" : 'title="Abra o caixa para usar o dinheiro da gaveta"'}><input type="checkbox" id="dCaixa" ${podeCaixa() ? "" : "disabled"}> Paguei com o dinheiro do caixa (sai da gaveta)</label>
            </div></div></div>` : ""}
          <label class="field full">Observações<input class="input" id="dObs" value="${U.esc(d.obs || "")}" placeholder="Nº do boleto, chave Pix, fornecedor…"></label>
          ${!nova && d.recorrente && serie ? `<label class="check full"><input type="checkbox" id="dProx" checked> Aplicar as mudanças também nos próximos ${serie} lançamento(s) desta conta fixa</label>` : ""}
        </div>`,
      foot: `${!nova ? `<button class="btn btn--danger" id="dExc" style="margin-right:auto">${U.icon("trash")} Excluir</button>` : ""}
        <button class="btn" data-close>Cancelar</button><button class="btn btn--primary" id="dOk">${U.icon("check")} Salvar</button>`,
    });
    const el = m.el;
    const paga = U.$("#dPaga", el);
    if (paga) {
      const mostrar = () => { U.$("#dPagaBox", el).hidden = !paga.checked; };
      paga.addEventListener("change", mostrar); mostrar();
      U.$("#dCaixa", el).addEventListener("change", (e) => { if (e.target.checked) U.$("#dForma", el).value = "dinheiro"; });
    }
    U.$("#dOk", el).addEventListener("click", async () => {
      d.descricao = U.$("#dDesc", el).value.trim();
      d.categoria = U.$("#dCat", el).value.trim() || "Outros";
      if (!travado) d.valor = U.parseMoney(U.$("#dValor", el).value);
      d.vencimento = U.$("#dVenc", el).value || U.dayKey(new Date());
      d.recorrente = U.$("#dRec", el).checked;
      d.obs = U.$("#dObs", el).value.trim();
      if (!d.descricao) { U.toast("Escreva a descrição da despesa.", "bad"); U.$("#dDesc", el).focus(); return; }
      if (!(d.valor > 0)) { U.toast("Informe o valor.", "bad"); U.$("#dValor", el).focus(); return; }
      const prox = U.$("#dProx", el);
      try {
        await Loja.salvarDespesa(d, { proximas: !!(prox && prox.checked) });
        if (paga && paga.checked) {
          const dt = U.$("#dPagoEm", el).value;
          await Loja.pagarDespesa(d.id, { forma: U.$("#dForma", el).value, doCaixa: U.$("#dCaixa", el).checked, data: dt ? U.fromInputDate(dt).toISOString() : U.now() });
        }
      } catch (e) { U.toast(e.message, "bad"); return; }
      m.close();
      U.toast(nova ? `Despesa lançada${d.recorrente ? " — e repetida nos próximos meses" : ""}.` : "Despesa atualizada.", "ok");
      // mostra o mês da despesa lançada
      const v = U.fromInputDate(d.vencimento); f.ano = v.getFullYear(); f.mes = v.getMonth();
      App.rerender();
    });
    const exc = U.$("#dExc", el);
    if (exc) exc.addEventListener("click", () => { m.close(); excluir(d.id); });
  }

  async function excluir(id) {
    const d = DB.get("despesas", id);
    if (!d) return;
    if (!(await App.autorizar("excluir despesa"))) return;
    let serie = false;
    if (d.recorrente) {
      const r = await escolher(`<b>${U.esc(d.descricao)}</b> é uma conta fixa. O que você quer excluir?`,
        [["um", `Só a de ${MESES[+d.vencimento.slice(5, 7) - 1]}`], ["serie", "Esta e as próximas (parar de repetir)"]]);
      if (!r) return;
      serie = r === "serie";
    } else if (!(await U.confirm(`Excluir a despesa <b>${U.esc(d.descricao)}</b> (${U.money(d.valor)})?`, { title: "Excluir despesa", ok: "Excluir", danger: true }))) return;
    try { await Loja.excluirDespesa(id, { serie }); } catch (e) { U.toast(e.message, "bad"); return; }
    U.toast("Despesa excluída.", "ok");
    App.rerender();
  }

  const escolher = (msg, opcoes) => new Promise((res) => {
    U.modal({
      title: "Excluir despesa",
      body: `<p style="margin-top:0">${msg}</p>`,
      foot: `<button class="btn" data-close>Cancelar</button>${opcoes.map(([k, n]) => `<button class="btn btn--danger" data-op="${k}">${n}</button>`).join("")}`,
      onOpen: (el, close) => U.on(el, "click", "[data-op]", (e, t) => { res(t.dataset.op); close(t.dataset.op); }),
      onClose: (v) => { if (!v) res(null); },
    });
  });

  function pagar(id) {
    const d = DB.get("despesas", id);
    const m = U.modal({
      title: "Pagar despesa",
      body: `<div class="stack">
        <div class="big-total"><div class="bt-lbl">${U.esc(d.descricao)}</div><div class="val">${U.money(d.valor)}</div><div class="muted small">vencimento ${U.fmtDate(U.fromInputDate(d.vencimento))}</div></div>
        <div class="form-grid">
          <label class="field">Pagou com<select class="input" id="pForma">${Loja.FORMAS_DESPESA.map(([k, n]) => `<option value="${k}" ${d.forma === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
          <label class="field">Data do pagamento<input class="input" type="date" id="pData" value="${U.dayKey(new Date())}"></label>
        </div>
        <label class="check"><input type="checkbox" id="pCaixa" ${podeCaixa() ? "" : "disabled"}> Paguei com o dinheiro do caixa (lança a saída na gaveta)</label>
        ${podeCaixa() ? "" : `<span class="muted small">O caixa está fechado — para tirar da gaveta, abra o caixa primeiro.</span>`}
      </div>`,
      foot: `<button class="btn" data-close>Cancelar</button><button class="btn btn--primary" id="pOk">${U.icon("check")} Confirmar pagamento</button>`,
    });
    U.$("#pCaixa", m.el).addEventListener("change", (e) => { if (e.target.checked) U.$("#pForma", m.el).value = "dinheiro"; });
    U.$("#pOk", m.el).addEventListener("click", async () => {
      const dt = U.$("#pData", m.el).value;
      const doCaixa = U.$("#pCaixa", m.el).checked;
      if (doCaixa && !(await App.autorizar("tirar dinheiro do caixa"))) return;
      try { await Loja.pagarDespesa(id, { forma: U.$("#pForma", m.el).value, doCaixa, data: dt ? U.fromInputDate(dt).toISOString() : U.now() }); }
      catch (e) { U.toast(e.message, "bad"); return; }
      m.close();
      U.toast(doCaixa ? `Pago — ${U.money(d.valor)} saiu do caixa.` : "Despesa marcada como paga.", "ok");
      App.rerender();
    });
  }

  // ------------------------------------------------------------------
  // Tela
  // ------------------------------------------------------------------
  App.views.despesas = {
    render(el) {
      const ini = new Date(f.ano, f.mes, 1), fim = new Date(f.ano, f.mes + 1, 0, 23, 59, 59);
      const doMes = Loja.despesasPeriodo(ini, fim);
      let lista = doMes;
      if (f.cat) lista = lista.filter((d) => d.categoria === f.cat);
      if (f.q) lista = lista.filter((d) => U.match(f.q, d.descricao, d.categoria, d.obs));
      if (f.status === "pagar") lista = lista.filter((d) => !d.pagoEm);
      if (f.status === "pagas") lista = lista.filter((d) => d.pagoEm);
      if (f.status === "atrasadas") lista = lista.filter((d) => !d.pagoEm && Loja.diasPara(d.vencimento) < 0);
      lista = lista.sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.descricao.localeCompare(b.descricao));

      const soma = (arr) => arr.reduce((s, d) => s + d.valor, 0);
      const total = soma(doMes), pagas = soma(doMes.filter((d) => d.pagoEm));
      const atrasadasTodas = DB.all("despesas").filter((d) => !d.pagoEm && Loja.diasPara(d.vencimento) < 0);
      const fixas = soma(doMes.filter((d) => d.recorrente));
      const res = Loja.resultado(ini, fim);
      const porCat = Object.entries(doMes.reduce((o, d) => ((o[d.categoria] = (o[d.categoria] || 0) + d.valor), o), {})).sort((a, b) => b[1] - a[1]);
      const maxCat = Math.max(1, ...porCat.map((c) => c[1]));
      const cats = [...new Set(doMes.map((d) => d.categoria))].sort();
      const nomeMes = `${MESES[f.mes]} de ${f.ano}`;

      el.innerHTML = `${App.head("Despesas da loja", "Tudo o que a loja gasta além dos produtos — entra no lucro de verdade",
        `<button class="btn" id="csv">${U.icon("down")} Exportar</button><button class="btn btn--primary" id="nova">${U.icon("plus")} Nova despesa</button>`)}
        ${atrasadasTodas.length ? `<div class="alert alert--bad mb">${U.icon("alert")}<div><b>${atrasadasTodas.length} conta${atrasadasTodas.length > 1 ? "s" : ""} atrasada${atrasadasTodas.length > 1 ? "s" : ""}</b> somando ${U.money(soma(atrasadasTodas))}:
          ${atrasadasTodas.slice(0, 4).map((d) => `${U.esc(d.descricao)} (${U.fmtDate(U.fromInputDate(d.vencimento))})`).join(", ")}${atrasadasTodas.length > 4 ? "…" : ""}</div></div>` : ""}

        <div class="row mb">
          <div class="mes-nav"><button class="iconbtn" id="mAnt" title="Mês anterior">‹</button><b>${nomeMes}</b><button class="iconbtn" id="mProx" title="Próximo mês">›</button></div>
          ${f.ano !== hoje0.getFullYear() || f.mes !== hoje0.getMonth() ? `<button class="btn btn--sm btn--ghost" id="mHoje">voltar para este mês</button>` : ""}
          <span class="spacer"></span>
          <div class="seg">${[["", "Todas"], ["pagar", "A pagar"], ["atrasadas", "Atrasadas"], ["pagas", "Pagas"]].map(([k, n]) => `<button data-st="${k}" class="${f.status === k ? "on" : ""}">${n}</button>`).join("")}</div>
        </div>

        <div class="grid grid-4 mb">
          <div class="card stat"><div class="stat__label">Despesas do mês</div><div class="stat__value">${U.money(total)}</div><div class="stat__hint">${doMes.length} lançamento(s) · ${U.money(fixas)} em contas fixas</div></div>
          <div class="card stat"><div class="stat__label">Já pagas</div><div class="stat__value">${U.money(pagas)}</div><div class="stat__hint">${total ? U.pct((pagas / total) * 100) : "0%"} do mês</div></div>
          <div class="card stat"><div class="stat__label">Falta pagar</div><div class="stat__value" style="color:${total - pagas > 0 ? "var(--bad)" : "inherit"}">${U.money(total - pagas)}</div><div class="stat__hint">${doMes.filter((d) => !d.pagoEm).length} conta(s) em aberto</div></div>
          <div class="card stat"><div class="stat__label">Lucro líquido do mês</div><div class="stat__value" style="color:${res.liquido < 0 ? "var(--bad)" : "var(--ok)"}">${U.money(res.liquido)}</div>
            <div class="stat__hint">lucro bruto ${U.money(res.bruto)} − despesas · <a href="#/relatorios">ver resultado</a></div></div>
        </div>

        <div class="grid mb grid-desp">
          <div class="card">
            <div class="card__head"><div class="search grow" style="max-width:340px"><span>${U.icon("search")}</span><input class="input" id="q" placeholder="Buscar despesa" value="${U.esc(f.q)}"></div>
              <select class="input" id="fc" style="width:auto"><option value="">Todas as categorias</option>${cats.map((c) => `<option ${f.cat === c ? "selected" : ""}>${U.esc(c)}</option>`).join("")}</select></div>
            <div class="table-wrap">${lista.length ? `<table class="t"><thead><tr><th>Vencimento</th><th>Despesa</th><th class="num">Valor</th><th>Situação</th><th></th></tr></thead><tbody>
              ${lista.map((d) => {
                const st = situacao(d);
                return `<tr class="click" data-ed="${d.id}"><td class="nowrap">${U.fmtDate(U.fromInputDate(d.vencimento))}<div class="muted small">${U.weekday(U.fromInputDate(d.vencimento))}</div></td>
                  <td><b style="font-weight:600">${U.esc(d.descricao)}</b> ${d.recorrente ? `<span class="badge" title="Conta fixa: repete todo mês">${U.icon("repeat")} fixa</span>` : ""}
                    <div class="muted small">${U.esc(d.categoria)}${d.pagoEm ? ` · ${d.doCaixa ? "dinheiro do caixa" : U.esc(Loja.formaDespesa(d.forma))}` : ""}${d.obs ? ` · ${U.esc(d.obs)}` : ""}</div></td>
                  <td class="num"><b>${U.money(d.valor)}</b></td><td>${st.html}</td>
                  <td class="right nowrap">${d.pagoEm ? `<button class="btn btn--sm btn--ghost" data-desfazer="${d.id}" title="Desfazer pagamento">${U.icon("history")}</button>`
                    : `<button class="btn btn--sm btn--primary" data-pagar="${d.id}">${U.icon("check")} Pagar</button>`}
                    <button class="btn btn--sm btn--ghost" data-dup="${d.id}" title="Lançar outra igual">${U.icon("copy")}</button>
                    <button class="btn btn--sm btn--danger btn--ghost" data-exc="${d.id}" title="Excluir">${U.icon("trash")}</button></td></tr>`;
              }).join("")}</tbody><tfoot><tr><td></td><td>${lista.length} despesa(s)</td><td class="num">${U.money(soma(lista))}</td><td colspan="2"></td></tr></tfoot></table>`
              : `<div class="empty"><b>${doMes.length ? "Nenhuma despesa com esse filtro" : `Nenhuma despesa em ${nomeMes}`}</b>Lance aluguel, energia, internet, embalagens, anúncios, contador, DAS/MEI…
                  Marque <b>conta fixa</b> nas que se repetem e o sistema lança sozinho todo mês.</div>`}</div>
          </div>
          <div class="stack" style="gap:18px">
            <div class="card"><div class="card__head"><h2>Por categoria</h2></div><div class="card__body">
              ${porCat.length ? `<table class="t compact"><tbody>${porCat.map(([c, v]) => `<tr><td>${U.esc(c)}</td><td style="width:38%"><div class="hbar"><i style="width:${(v / maxCat) * 100}%"></i></div></td><td class="num">${U.money(v)}</td></tr>`).join("")}</tbody></table>`
                : `<div class="muted small">Sem despesas neste mês.</div>`}</div></div>
            <div class="card"><div class="card__head"><h2>Atalhos</h2><span class="spacer"></span><span class="muted small">clique para lançar</span></div><div class="card__body chips">
              ${[["Aluguel", "Aluguel", true], ["Energia", "Energia e água", true], ["Água", "Energia e água", true], ["Internet", "Internet e telefone", true], ["Contador", "Contador", true],
                ["DAS / MEI", "Impostos (DAS/MEI)", true], ["Funcionária", "Funcionária / pró-labore", true], ["Anúncios Instagram", "Marketing e anúncios", false],
                ["Sacolas e embalagens", "Embalagens e sacolas", false], ["Frete / motoboy", "Frete e entregas", false], ["Taxa da maquininha", "Maquininha e banco", true]]
                .map(([n, c, r]) => `<button class="chip" data-atalho="${U.esc(n)}" data-cat="${U.esc(c)}" data-rec="${r ? 1 : ""}">${U.icon("plus")} ${n}</button>`).join("")}
            </div></div>
            <div class="card"><div class="card__body small muted">
              <b style="color:var(--plum-700)">Como entra no lucro:</b> vendas − custo dos produtos (com frete e extras rateados) − taxas do cartão = <b>lucro bruto</b>;
              lucro bruto − estas despesas = <b>lucro líquido</b>. O mês de cada despesa é o do <b>vencimento</b>.
              Pagou com dinheiro da gaveta? Marque <b>"paguei com o dinheiro do caixa"</b> que a saída cai no caixa sozinha.</div></div>
          </div>
        </div>`;

      const mudarMes = (n) => { const d = new Date(f.ano, f.mes + n, 1); f.ano = d.getFullYear(); f.mes = d.getMonth(); App.rerender(); };
      U.$("#mAnt", el).addEventListener("click", () => mudarMes(-1));
      U.$("#mProx", el).addEventListener("click", () => mudarMes(1));
      const mh = U.$("#mHoje", el); if (mh) mh.addEventListener("click", () => { f.ano = hoje0.getFullYear(); f.mes = hoje0.getMonth(); App.rerender(); });
      U.on(el, "click", "[data-st]", (e, t) => { f.status = t.dataset.st; App.rerender(); });
      U.$("#fc", el).addEventListener("change", (e) => { f.cat = e.target.value; App.rerender(); });
      U.$("#q", el).addEventListener("input", U.debounce((e) => { f.q = e.target.value; App.rerender(); setTimeout(() => { const q = U.$("#q"); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }); }, 300));
      U.$("#nova", el).addEventListener("click", () => editor(null, { modelo: { vencimento: f.ano === hoje0.getFullYear() && f.mes === hoje0.getMonth() ? U.dayKey(new Date()) : U.dayKey(new Date(f.ano, f.mes, 1)) } }));
      U.on(el, "click", "[data-ed]", (e, t) => { if (!e.target.closest("button")) editor(DB.get("despesas", t.dataset.ed)); });
      U.on(el, "click", "[data-pagar]", (e, t) => pagar(t.dataset.pagar));
      U.on(el, "click", "[data-exc]", (e, t) => excluir(t.dataset.exc));
      U.on(el, "click", "[data-dup]", (e, t) => {
        const d = DB.get("despesas", t.dataset.dup);
        editor(null, { modelo: { descricao: d.descricao, categoria: d.categoria, valor: d.valor, obs: d.obs, forma: d.forma, vencimento: U.dayKey(new Date()) } });
      });
      U.on(el, "click", "[data-desfazer]", async (e, t) => {
        const d = DB.get("despesas", t.dataset.desfazer);
        if (!(await U.confirm(`Desfazer o pagamento de <b>${U.esc(d.descricao)}</b>?${d.caixaMovId ? " A saída lançada no caixa também é desfeita." : ""}`, { ok: "Desfazer" }))) return;
        try { await Loja.desfazerPagamento(d.id); } catch (err) { U.toast(err.message, "bad"); return; }
        U.toast("Pagamento desfeito.", "ok"); App.rerender();
      });
      U.on(el, "click", "[data-atalho]", (e, t) => editor(null, { modelo: { descricao: t.dataset.atalho, categoria: t.dataset.cat, recorrente: !!t.dataset.rec,
        vencimento: f.ano === hoje0.getFullYear() && f.mes === hoje0.getMonth() ? U.dayKey(new Date()) : U.dayKey(new Date(f.ano, f.mes, 1)) } }));
      U.$("#csv", el).addEventListener("click", () => {
        const rows = [["Vencimento", "Descrição", "Categoria", "Valor", "Situação", "Pago em", "Forma", "Conta fixa", "Obs."]];
        DB.all("despesas").sort((a, b) => a.vencimento.localeCompare(b.vencimento)).forEach((d) => rows.push([U.fmtDate(U.fromInputDate(d.vencimento)), d.descricao, d.categoria, d.valor,
          d.pagoEm ? "paga" : "a pagar", d.pagoEm ? U.fmtDate(d.pagoEm) : "", d.pagoEm ? (d.doCaixa ? "Dinheiro do caixa" : Loja.formaDespesa(d.forma)) : "", d.recorrente ? "sim" : "", d.obs || ""]));
        U.download(`despesas-${U.dayKey(new Date())}.csv`, U.csv(rows), "text/csv;charset=utf-8");
      });
      // contas fixas: garante que os meses seguintes estão lançados
      Loja.gerarRecorrentes().then((n) => { if (n && App.atual === App.views.despesas) App.rerender(); });
    },
  };
  App.despesaNova = (modelo) => editor(null, { modelo });
})();
