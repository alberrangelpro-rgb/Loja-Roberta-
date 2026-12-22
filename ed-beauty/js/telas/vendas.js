/* =====================================================================
   Vendas: histórico, detalhes, reimpressão e cancelamento
   ===================================================================== */
(function () {
  const f = { periodo: "hoje", ini: "", fim: "", q: "", forma: "", status: "" };

  function intervalo() {
    const hoje = new Date();
    switch (f.periodo) {
      case "hoje": return [U.startOfDay(hoje), U.endOfDay(hoje)];
      case "ontem": { const o = U.addDays(hoje, -1); return [U.startOfDay(o), U.endOfDay(o)]; }
      case "7": return [U.startOfDay(U.addDays(hoje, -6)), U.endOfDay(hoje)];
      case "mes": return [new Date(hoje.getFullYear(), hoje.getMonth(), 1), U.endOfDay(hoje)];
      case "custom": return [f.ini ? U.fromInputDate(f.ini) : new Date(2000, 0, 1), f.fim ? U.endOfDay(U.fromInputDate(f.fim)) : U.endOfDay(hoje)];
      default: return [new Date(2000, 0, 1), U.endOfDay(U.addDays(hoje, 1))];
    }
  }

  /** Manda o comprovante pelo WhatsApp. Usa o telefone da cliente ou pergunta o número (e pode salvar no cadastro). */
  App.enviarWhats = function (venda) {
    const cli = venda.clienteId ? Loja.cliente(venda.clienteId) : null;
    U.modal({
      title: "Enviar comprovante no WhatsApp",
      body: `<div class="stack">
        <label class="field">WhatsApp da cliente (com DDD)<input class="input input--lg" id="wTel" inputmode="tel" value="${U.esc(cli ? cli.telefone || "" : "")}" placeholder="(88) 99999-9999"></label>
        ${cli && !cli.telefone ? `<label class="check"><input type="checkbox" id="wSalvar" checked> Salvar este número no cadastro de ${U.esc(cli.nome)}</label>` : ""}
        <p class="muted small" style="margin:0">O WhatsApp abre com o comprovante já escrito — é só apertar enviar. Se o computador não tiver WhatsApp, abre o WhatsApp Web.</p></div>`,
      foot: `<button class="btn" data-close>Cancelar</button><button class="btn btn--brand" id="wOk">${U.icon("whats")} Abrir WhatsApp</button>`,
      onOpen: (m, close) => {
        const go = async () => {
          const tel = U.$("#wTel", m).value.trim();
          const d = U.onlyDigits(tel);
          if (d.length < 10 || d.length > 13) { U.toast("Digite o número com DDD, ex.: (88) 99999-9999.", "bad"); return; }
          window.open(U.waLink(tel, Loja.textoWhats(venda)), "_blank", "noopener");
          const salvar = U.$("#wSalvar", m);
          if (cli && salvar && salvar.checked) { cli.telefone = U.fmtPhone(tel); await DB.put("clientes", cli); }
          close();
        };
        U.$("#wOk", m).addEventListener("click", go);
        U.$("#wTel", m).addEventListener("keydown", (e) => e.key === "Enter" && go());
      },
    });
  };

  App.detalheVenda = function (id) {
    const v = DB.get("vendas", id);
    if (!v) return;
    const cli = v.clienteId ? Loja.cliente(v.clienteId) : null;
    U.modal({
      title: `Venda nº ${v.numero}`,
      size: "wide",
      body: `<div class="row mb">
          <span class="badge">${U.fmtDateTime(v.data)}</span>
          ${v.status === "cancelada" ? `<span class="badge badge--bad">Cancelada em ${U.fmtDateTime(v.canceladaEm)}</span>` : `<span class="badge badge--ok">Concluída</span>`}
          ${cli ? `<span class="badge badge--info">${U.esc(cli.nome)}</span>` : ""}</div>
        ${v.status === "cancelada" && v.motivoCancelamento ? `<div class="alert alert--bad mb">Motivo: ${U.esc(v.motivoCancelamento)}</div>` : ""}
        <div class="card"><table class="t compact"><thead><tr><th>Produto</th><th>Variação</th><th class="num">Qtd.</th><th class="num">Preço</th><th class="num">Total</th></tr></thead><tbody>
          ${v.itens.map((i) => `<tr ${i.qtd < 0 ? 'style="background:var(--warn-bg)"' : ""}><td>${U.esc(i.nome)}${i.qtd < 0 ? ' <span class="badge badge--warn">devolução</span>' : ""}${i.preco !== i.precoOriginal && i.precoOriginal ? `<div class="muted small">preço de tabela ${U.money(i.precoOriginal)}</div>` : ""}</td>
            <td>${U.esc([i.cor, i.tamanho].filter(Boolean).join(" · "))}</td><td class="num">${i.qtd}</td><td class="num">${U.money(i.preco)}</td><td class="num">${U.money(i.qtd * i.preco)}</td></tr>`).join("")}
          </tbody><tfoot>
            <tr><td colspan="4">Subtotal</td><td class="num">${U.money(v.subtotal)}</td></tr>
            ${v.desconto ? `<tr><td colspan="4">Desconto</td><td class="num">− ${U.money(v.desconto)}</td></tr>` : ""}
            <tr><td colspan="4">Total</td><td class="num">${U.money(v.total)}</td></tr></tfoot></table></div>
        <div class="card mt"><table class="t compact"><thead><tr><th>Pagamento</th><th class="num">Valor</th></tr></thead><tbody>
          ${v.pagamentos.map((p) => `<tr><td>${Loja.forma(p.forma).nome}${p.parcelas > 1 ? ` · ${p.parcelas}x` : ""}</td><td class="num">${U.money(p.valor)}</td></tr>`).join("")}
          ${v.troco ? `<tr><td>Troco</td><td class="num">${U.money(v.troco)}</td></tr>` : ""}</tbody></table></div>`,
      foot: `${v.status !== "cancelada" ? `<button class="btn btn--danger" id="canc" style="margin-right:auto">${U.icon("x")} Cancelar venda</button>` : ""}
        <button class="btn" id="wpp">${U.icon("whats")} WhatsApp</button>
        <button class="btn btn--primary" id="imp">${U.icon("print")} Imprimir comprovante</button>`,
      onOpen: (m, close) => {
        U.$("#imp", m).addEventListener("click", () => Loja.imprimirCupom(v));
        U.$("#wpp", m).addEventListener("click", () => App.enviarWhats(v));
        const c = U.$("#canc", m);
        if (c) c.addEventListener("click", async () => {
          if (!(await App.autorizar("cancelar a venda"))) return;
          const cxAtual = Loja.caixaAberto();
          const outroCaixa = v.caixaId !== (cxAtual && cxAtual.id);
          const motivo = await U.prompt("Motivo do cancelamento", { title: `Cancelar venda nº ${v.numero}`, ok: "Cancelar venda",
            hint: outroCaixa ? (cxAtual ? "Os produtos voltam para o estoque. Esta venda é de um caixa já fechado: o dinheiro devolvido sai do caixa de hoje (aparece como estorno)." : "Os produtos voltam para o estoque. O caixa está fechado: se devolver dinheiro, registre depois como sangria.")
              : "Os produtos voltam para o estoque e o valor sai do caixa." });
          if (motivo == null) return;
          if (!motivo.trim()) { U.toast("Escreva o motivo do cancelamento.", "bad"); return; }
          const r = await Loja.cancelarVenda(v.id, motivo.trim());
          close();
          U.toast(`Venda nº ${v.numero} cancelada. Produtos devolvidos ao estoque.${r && r.estorno ? ` Estorno de ${U.money(r.estorno.valor)} lançado no caixa.` : ""}`, "ok");
          if (r && r.estorno && Loja.caixaAberto() && Loja.resumoCaixa(Loja.caixaAberto()).esperadoDinheiro < 0)
            U.toast("Atenção: não havia dinheiro suficiente na gaveta para esse estorno — o caixa ficou negativo. Faça um suprimento ou devolva por Pix.", "warn");
          if (r && r.semCaixa) U.toast(`Caixa fechado: o estorno de ${U.money(r.dinheiro)} em dinheiro não foi lançado em nenhum caixa.`, "warn");
          App.rerender();
        });
      },
    });
  };

  App.views.vendas = {
    render(el, param) {
      let caixaId = null;
      if (param && param.startsWith("caixa:")) { caixaId = param.slice(6); }
      const cx = caixaId ? DB.get("caixas", caixaId) : null;

      el.innerHTML = `${App.head("Vendas", cx ? `Vendas do caixa nº ${cx.numero} (${U.fmtDate(cx.abertura)}) · <a href="#/vendas">ver todas</a>` : "Histórico de todas as vendas",
        `<button class="btn" id="csv">${U.icon("down")} Exportar planilha</button>`)}
        ${cx ? "" : `<div class="row mb">
          <div class="seg" id="per">${[["hoje", "Hoje"], ["ontem", "Ontem"], ["7", "7 dias"], ["mes", "Este mês"], ["tudo", "Tudo"], ["custom", "Período…"]].map(([k, n]) => `<button data-per="${k}" class="${f.periodo === k ? "on" : ""}">${n}</button>`).join("")}</div>
          ${f.periodo === "custom" ? `<input type="date" class="input" id="dIni" value="${f.ini}" style="width:auto"> até <input type="date" class="input" id="dFim" value="${f.fim}" style="width:auto">` : ""}
        </div>`}
        <div class="row mb">
          <div class="search grow" style="max-width:380px"><span>${U.icon("search")}</span><input class="input" id="q" placeholder="Nº da venda, cliente ou produto" value="${U.esc(f.q)}"></div>
          <select class="input" id="fForma" style="width:auto"><option value="">Todas as formas</option>${Loja.FORMAS.map((x) => `<option value="${x.id}" ${f.forma === x.id ? "selected" : ""}>${x.nome}</option>`).join("")}</select>
          <select class="input" id="fSt" style="width:auto"><option value="">Concluídas e canceladas</option><option value="concluida" ${f.status === "concluida" ? "selected" : ""}>Só concluídas</option><option value="cancelada" ${f.status === "cancelada" ? "selected" : ""}>Só canceladas</option></select>
        </div>
        <div id="resumo" class="grid grid-4 mb"></div>
        <div class="card table-wrap" id="lista"></div>`;

      const filtrar = () => {
        let vs;
        if (cx) vs = Loja.vendas().filter((v) => v.caixaId === cx.id);
        else { const [a, b] = intervalo(); vs = Loja.vendasPeriodo(a, b, { canceladas: true }); }
        if (f.status) vs = vs.filter((v) => v.status === f.status);
        if (f.forma) vs = vs.filter((v) => v.pagamentos.some((p) => p.forma === f.forma));
        if (f.q.trim()) vs = vs.filter((v) => String(v.numero) === f.q.trim() || U.match(f.q, Loja.nomeCliente(v.clienteId), v.itens.map((i) => `${i.nome} ${i.cor} ${i.codigo}`).join(" ")));
        return vs;
      };

      const desenhar = () => {
        const vs = filtrar();
        const ok = vs.filter((v) => v.status !== "cancelada");
        const tot = ok.reduce((s, v) => s + v.total, 0);
        const pecas = ok.reduce((s, v) => s + v.itens.reduce((a, i) => a + i.qtd, 0), 0);
        const desc = ok.reduce((s, v) => s + v.desconto, 0);
        U.$("#resumo", el).innerHTML = `
          <div class="card stat"><div class="stat__label">Total</div><div class="stat__value">${U.money(tot)}</div></div>
          <div class="card stat"><div class="stat__label">Vendas</div><div class="stat__value">${ok.length}</div><div class="stat__hint">${vs.length - ok.length} cancelada(s)</div></div>
          <div class="card stat"><div class="stat__label">Ticket médio</div><div class="stat__value">${U.money(ok.length ? tot / ok.length : 0)}</div></div>
          <div class="card stat"><div class="stat__label">Itens</div><div class="stat__value">${pecas}</div><div class="stat__hint">${desc ? `${U.money(desc)} em descontos` : "&nbsp;"}</div></div>`;
        U.$("#lista", el).innerHTML = vs.length ? `<table class="t"><thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Itens</th><th>Pagamento</th><th class="num">Total</th><th></th></tr></thead><tbody>
          ${vs.slice(0, 500).map((v) => `<tr class="click" data-v="${v.id}" ${v.status === "cancelada" ? 'style="opacity:.55"' : ""}>
            <td><b>${v.numero}</b></td><td class="nowrap">${U.fmtDateTime(v.data)}</td><td>${U.esc(Loja.nomeCliente(v.clienteId)) || '<span class="muted">—</span>'}</td>
            <td class="small">${U.esc(v.itens.map((i) => `${i.qtd}× ${i.nome} ${i.tamanho || ""}`).join(", ")).slice(0, 90)}</td>
            <td class="small">${v.pagamentos.map((p) => Loja.forma(p.forma).curto + (p.parcelas > 1 ? ` ${p.parcelas}x` : "")).join(" + ")}</td>
            <td class="num"><b>${U.money(v.total)}</b></td>
            <td>${v.status === "cancelada" ? '<span class="badge badge--bad">cancelada</span>' : v.itens.some((i) => i.qtd < 0) ? '<span class="badge badge--warn">troca</span>' : ""}</td></tr>`).join("")}
          </tbody></table>${vs.length > 500 ? `<div class="card__body muted small">Mostrando 500 de ${vs.length}. Use os filtros.</div>` : ""}`
          : `<div class="empty">Nenhuma venda neste período.</div>`;
      };

      U.on(el, "click", "[data-per]", (e, t) => { f.periodo = t.dataset.per; App.rerender(); });
      U.on(el, "click", "[data-v]", (e, t) => App.detalheVenda(t.dataset.v));
      const dI = U.$("#dIni", el), dF = U.$("#dFim", el);
      if (dI) { dI.addEventListener("change", () => { f.ini = dI.value; desenhar(); }); dF.addEventListener("change", () => { f.fim = dF.value; desenhar(); }); }
      U.$("#q", el).addEventListener("input", U.debounce((e) => { f.q = e.target.value; desenhar(); }, 150));
      U.$("#fForma", el).addEventListener("change", (e) => { f.forma = e.target.value; desenhar(); });
      U.$("#fSt", el).addEventListener("change", (e) => { f.status = e.target.value; desenhar(); });
      U.$("#csv", el).addEventListener("click", () => {
        const rows = [["Venda", "Data", "Hora", "Status", "Cliente", "Produto", "Ref", "Tom/cor", "Tamanho", "Código", "Qtd", "Preço unit.", "Total item", "Desconto da venda", "Total da venda", "Pagamentos"]];
        for (const v of filtrar()) for (const i of v.itens) rows.push([
          v.numero, U.fmtDate(v.data), U.fmtTime(v.data), v.status, Loja.nomeCliente(v.clienteId), i.nome, i.ref, i.cor, i.tamanho, i.codigo,
          i.qtd, i.preco, U.round2(i.qtd * i.preco), v.desconto, v.total, v.pagamentos.map((p) => `${Loja.forma(p.forma).curto} ${U.num2(p.valor)}`).join(" + "),
        ]);
        U.download(`vendas-${U.dayKey(new Date())}.csv`, U.csv(rows), "text/csv;charset=utf-8");
      });
      desenhar();
    },
  };
})();
