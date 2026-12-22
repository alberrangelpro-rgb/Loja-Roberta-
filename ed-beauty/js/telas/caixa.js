/* =====================================================================
   Caixa: abertura, sangria, suprimento, fechamento e histórico
   ===================================================================== */
(function () {
  const NOME_MOV = { sangria: "Sangria", suprimento: "Suprimento", estorno: "Estorno" };
  const SAI = (m) => m.tipo === "sangria" || m.tipo === "estorno";
  function tabelaResumo(cx, r) {
    const linhas = Loja.FORMAS.map((f) => {
      const v = r.porForma[f.id] || 0, rc = r.recebPorForma[f.id] || 0;
      if (!v && !rc) return "";
      return `<tr><td>${f.nome}</td><td class="num">${U.money(v)}</td><td class="num">${rc ? U.money(rc) : "—"}</td><td class="num"><b>${U.money(v + rc - (f.id === "dinheiro" ? r.troco : 0))}</b></td></tr>`;
    }).join("");
    return `<table class="t">
      <thead><tr><th>Forma</th><th class="num">Vendas</th><th class="num">Fiado recebido</th><th class="num">Total</th></tr></thead>
      <tbody>${linhas || `<tr><td colspan="4" class="muted">Nenhuma venda ainda.</td></tr>`}
        ${r.troco ? `<tr><td class="muted">(troco dado em dinheiro)</td><td class="num muted">− ${U.money(r.troco)}</td><td></td><td></td></tr>` : ""}
      </tbody></table>`;
  }

  function blocoDinheiro(cx, r) {
    return `<table class="t compact">
      <tr><td>Fundo de troco (abertura)</td><td class="num">${U.money(cx.fundo)}</td></tr>
      <tr><td>+ Vendas em dinheiro (já tirando o troco)</td><td class="num">${U.money(r.dinheiroVendas)}</td></tr>
      ${r.recebPorForma.dinheiro ? `<tr><td>+ Fiado recebido em dinheiro</td><td class="num">${U.money(r.recebPorForma.dinheiro)}</td></tr>` : ""}
      <tr><td>+ Suprimentos</td><td class="num">${U.money(r.suprimentos)}</td></tr>
      <tr><td>− Sangrias, retiradas e estornos</td><td class="num">${U.money(r.sangrias)}</td></tr>
      <tfoot><tr><td>Dinheiro que deve ter na gaveta</td><td class="num">${U.money(r.esperadoDinheiro)}</td></tr></tfoot>
    </table>`;
  }

  function relatorioImpresso(cx) {
    const r = Loja.resumoCaixa(cx);
    const lj = Loja.cfg().loja;
    const larg = Loja.cfg().cupom.largura;
    const lin = (a, b) => `<tr><td>${a}</td><td class="r">${b}</td></tr>`;
    return `<div class="cupom ${larg === "a4" ? "relatorio-a4" : ""}" style="width:${larg === 58 ? 48 : larg === "a4" ? 110 : 72}mm;padding:2mm ${larg === 58 ? 2 : 4}mm;${larg === "a4" ? "font-size:13px" : ""}">
      <div class="c loja">${U.esc(lj.nome)}</div><hr>
      <div class="c b">${cx.fechamento ? "FECHAMENTO" : "RESUMO PARCIAL"} DE CAIXA Nº ${cx.numero}</div><hr>
      <table>${lin("Abertura", U.fmtDateTime(cx.abertura))}${cx.fechamento ? lin("Fechamento", U.fmtDateTime(cx.fechamento)) : ""}
        ${lin("Vendas", r.vendas.length)}${lin("Canceladas", r.canceladas)}${lin("Itens", r.pecas)}${lin("Ticket médio", U.num2(r.ticket))}</table><hr>
      <div class="b">POR FORMA DE PAGAMENTO</div>
      <table>${Loja.FORMAS.map((f) => (r.porForma[f.id] || r.recebPorForma[f.id]) ? lin(f.nome, U.num2((r.porForma[f.id] || 0) + (r.recebPorForma[f.id] || 0) - (f.id === "dinheiro" ? r.troco : 0))) : "").join("")}
        <tr class="b">${`<td>TOTAL VENDIDO</td><td class="r">${U.num2(r.total)}</td>`}</tr></table><hr>
      <div class="b">DINHEIRO NA GAVETA</div>
      <table>${lin("Fundo de troco", U.num2(cx.fundo))}${lin("Vendas (líq. troco)", U.num2(r.dinheiroVendas))}
        ${r.recebPorForma.dinheiro ? lin("Fiado recebido", U.num2(r.recebPorForma.dinheiro)) : ""}
        ${lin("Suprimentos", U.num2(r.suprimentos))}${lin("Sangrias", "-" + U.num2(r.sangrias))}
        <tr class="b"><td>ESPERADO</td><td class="r">${U.num2(r.esperadoDinheiro)}</td></tr>
        ${cx.fechamento ? lin("Contado", U.num2(cx.contado)) + `<tr class="b"><td>DIFERENÇA</td><td class="r">${U.num2(cx.diferenca)}</td></tr>` : ""}</table>
      ${cx.movimentos.length ? `<hr><div class="b">SANGRIAS E SUPRIMENTOS</div><table>${cx.movimentos.map((m) => lin(`${U.fmtTime(m.data)} ${NOME_MOV[m.tipo] || m.tipo} ${U.esc(m.obs)}`, (SAI(m) ? "-" : "") + U.num2(m.valor))).join("")}</table>` : ""}
      ${cx.obsFechamento ? `<hr><div>Obs.: ${U.esc(cx.obsFechamento)}</div>` : ""}
      <hr><div class="c">Impresso em ${U.fmtDateTime(new Date())}</div><div class="c" style="margin-top:4mm">.</div></div>`;
  }
  const imprimirRelatorio = (cx) => {
    const larg = Loja.cfg().cupom.largura;
    U.print(relatorioImpresso(cx), larg === "a4" ? "size: A4; margin: 15mm" : `size: ${larg}mm auto; margin: 0`);
  };

  async function movimento(tipo) {
    U.modal({
      title: tipo === "sangria" ? "Sangria (retirada)" : "Suprimento (reforço)",
      body: `<div class="stack">
        <p class="muted" style="margin:0">${tipo === "sangria" ? 'Dinheiro tirado da gaveta (depósito no banco, retirada da dona…).<br><b>Vai pagar uma conta da loja com esse dinheiro?</b> Lance em <a href="#/despesas">Despesas</a> marcando "paguei com o dinheiro do caixa": a saída cai aqui sozinha e o valor entra no resultado do mês.' : "Dinheiro colocado na gaveta (mais troco, por exemplo)."}</p>
        <label class="field">Valor (R$)<input class="input input--lg num" id="mv" inputmode="decimal"></label>
        <label class="field">Motivo<input class="input" id="mo" placeholder="${tipo === "sangria" ? "Ex.: depósito no banco" : "Ex.: troco extra"}"></label></div>`,
      foot: `<button class="btn" data-close>Cancelar</button><button class="btn btn--primary" id="ok">Registrar</button>`,
      onOpen: (m, close) => {
        const go = async () => {
          const v = U.parseMoney(U.$("#mv", m).value);
          if (v <= 0) return U.toast("Informe o valor.", "bad");
          await Loja.movCaixa(tipo, v, U.$("#mo", m).value);
          close(); U.toast(tipo === "sangria" ? "Sangria registrada." : "Suprimento registrado.", "ok"); App.rerender();
        };
        U.$("#ok", m).addEventListener("click", go);
        m.addEventListener("keydown", (e) => e.key === "Enter" && go());
      },
    });
  }

  function fechar() {
    const cx = Loja.caixaAberto();
    const r = Loja.resumoCaixa(cx);
    U.modal({
      title: "Fechar caixa",
      size: "wide",
      body: `<div class="grid grid-2" style="gap:22px">
        <div>${blocoDinheiro(cx, r)}<div class="mt">${tabelaResumo(cx, r)}</div></div>
        <div class="stack">
          <label class="field">Quanto dinheiro tem na gaveta agora? (conte as notas e moedas)
            <input class="input input--lg num" id="contado" inputmode="decimal" value=""></label>
          <div id="dif"></div>
          <label class="field">Observações<textarea class="input" id="obs" rows="2"></textarea></label>
          <label class="check"><input type="checkbox" id="imp" checked> Imprimir relatório de fechamento</label>
          <label class="check"><input type="checkbox" id="bkp" ${Nuvem.ligada() ? "" : "checked"}> Baixar backup dos dados</label>
        </div></div>`,
      foot: `<button class="btn" data-close>Cancelar</button><button class="btn btn--primary" id="ok">${U.icon("lock")} Fechar caixa</button>`,
      onOpen: (m, close) => {
        const inp = U.$("#contado", m);
        const upd = () => {
          if (!inp.value.trim()) { U.$("#dif", m).innerHTML = ""; return; }
          const d = U.round2(U.parseMoney(inp.value) - r.esperadoDinheiro);
          U.$("#dif", m).innerHTML = Math.abs(d) < 0.01 ? `<div class="alert alert--ok">${U.icon("check")} Caixa batendo certinho!</div>`
            : `<div class="alert ${d > 0 ? "alert--info" : "alert--bad"}">${d > 0 ? "Sobrando" : "Faltando"} <b>${U.money(Math.abs(d))}</b> em dinheiro.</div>`;
        };
        inp.addEventListener("input", upd);
        U.$("#ok", m).addEventListener("click", async () => {
          if (!inp.value.trim()) { U.toast("Informe quanto dinheiro foi contado.", "bad"); inp.focus(); return; }
          const fechado = await Loja.fecharCaixa(U.parseMoney(inp.value), U.$("#obs", m).value);
          const imp = U.$("#imp", m).checked, bkp = U.$("#bkp", m).checked;
          close();
          if (bkp) await Loja.baixarBackup();
          if (imp) imprimirRelatorio(fechado);
          U.toast("Caixa fechado.", "ok");
          App.rerender();
        });
      },
    });
  }

  function detalhe(cx) {
    const r = Loja.resumoCaixa(cx);
    U.modal({
      title: `Caixa nº ${cx.numero}`,
      size: "wide",
      body: `<p class="muted" style="margin-top:0">Aberto em ${U.fmtDateTime(cx.abertura)}${cx.fechamento ? ` · fechado em ${U.fmtDateTime(cx.fechamento)}` : ""}</p>
        <div class="grid grid-2">${blocoDinheiro(cx, r)}<div>${tabelaResumo(cx, r)}</div></div>
        ${cx.fechamento ? `<div class="alert ${Math.abs(cx.diferenca) < 0.01 ? "alert--ok" : cx.diferenca > 0 ? "alert--info" : "alert--bad"} mt">Contado: <b>${U.money(cx.contado)}</b> · Diferença: <b>${U.money(cx.diferenca)}</b>${cx.obsFechamento ? ` · ${U.esc(cx.obsFechamento)}` : ""}</div>` : ""}`,
      foot: `<a class="btn" href="#/vendas/caixa:${cx.id}" data-close>Ver vendas</a><button class="btn btn--primary" id="imp">${U.icon("print")} Imprimir</button>`,
      onOpen: (m) => U.$("#imp", m).addEventListener("click", () => imprimirRelatorio(cx)),
    });
  }

  App.views.caixa = {
    render(el) {
      const cx = Loja.caixaAberto();
      const hist = Loja.caixas().filter((c) => c.fechamento).slice(0, 60);
      let topo;
      if (!cx) {
        topo = `<div class="card mb" style="max-width:460px"><div class="card__body stack">
          <div class="alert alert--info">${U.icon("lock")} Caixa fechado.</div>
          <label class="field">Dinheiro na gaveta para troco (R$)<input class="input input--lg num" id="fundo" inputmode="decimal" value="${U.num2(hist[0] ? hist[0].contado : 0)}">
          <span class="hint">${hist[0] ? `No último fechamento ficaram ${U.money(hist[0].contado)}.` : "O valor que fica na gaveta para dar troco."}</span></label>
          <button class="btn btn--brand btn--lg" id="abrir">${U.icon("unlock")} Abrir caixa</button></div></div>`;
      } else {
        const r = Loja.resumoCaixa(cx);
        const esq = Loja.caixaEsquecido();
        topo = `${esq ? `<div class="alert alert--warn mb">${U.icon("alert")}<div>Este caixa foi aberto em <b>${U.fmtDate(esq.abertura)}</b> e ainda não foi fechado.
            Feche-o (conferindo o dinheiro) e abra um novo para as vendas de hoje ficarem separadas.</div></div>` : ""}
          <div class="grid grid-4 mb">
            <div class="card stat"><div class="stat__label">Caixa nº ${cx.numero}</div><div class="stat__value" style="font-size:22px">Aberto</div><div class="stat__hint">desde ${U.fmtDateTime(cx.abertura)}</div></div>
            <div class="card stat"><div class="stat__label">Total vendido</div><div class="stat__value">${U.money(r.total)}</div><div class="stat__hint">${r.vendas.length} vendas · ${r.pecas} itens</div></div>
            <div class="card stat"><div class="stat__label">Ticket médio</div><div class="stat__value">${U.money(r.ticket)}</div><div class="stat__hint">${r.canceladas ? r.canceladas + " cancelada(s)" : "&nbsp;"}</div></div>
            <div class="card stat"><div class="stat__label">Dinheiro na gaveta</div><div class="stat__value">${U.money(r.esperadoDinheiro)}</div><div class="stat__hint">esperado</div></div>
          </div>
          <div class="grid grid-2 mb">
            <div class="card"><div class="card__head"><h2>Por forma de pagamento</h2></div><div class="card__body flush">${tabelaResumo(cx, r)}</div></div>
            <div class="card"><div class="card__head"><h2>Dinheiro</h2></div><div class="card__body flush">${blocoDinheiro(cx, r)}</div></div>
          </div>
          ${cx.movimentos.length ? `<div class="card mb"><div class="card__head"><h2>Sangrias e suprimentos</h2></div><div class="card__body flush">
            <table class="t"><thead><tr><th>Hora</th><th>Tipo</th><th>Motivo</th><th class="num">Valor</th></tr></thead><tbody>
            ${cx.movimentos.map((m) => `<tr><td>${U.fmtTime(m.data)}</td><td><span class="badge ${SAI(m) ? "badge--warn" : "badge--ok"}">${NOME_MOV[m.tipo] || m.tipo}</span></td><td>${U.esc(m.obs)}</td><td class="num">${SAI(m) ? "− " : ""}${U.money(m.valor)}</td></tr>`).join("")}
            </tbody></table></div></div>` : ""}`;
      }

      el.innerHTML = `${App.head("Caixa", "Abertura, retiradas e fechamento do dia",
        cx ? `<button class="btn" id="sup">${U.icon("in")} Suprimento</button>
              <button class="btn" id="san">${U.icon("up")} Sangria</button>
              <button class="btn" id="parc">${U.icon("print")} Resumo parcial</button>
              <button class="btn btn--primary" id="fechar">${U.icon("lock")} Fechar caixa</button>` : "")}
        ${topo}
        <div class="card"><div class="card__head"><h2>Caixas anteriores</h2></div><div class="card__body flush table-wrap">
          ${hist.length ? `<table class="t"><thead><tr><th>Nº</th><th>Abertura</th><th>Fechamento</th><th class="num">Vendido</th><th class="num">Dinheiro esperado</th><th class="num">Contado</th><th class="num">Diferença</th></tr></thead><tbody>
          ${hist.map((c) => `<tr class="click" data-cx="${c.id}"><td>${c.numero}</td><td>${U.fmtDateTime(c.abertura)}</td><td>${U.fmtDateTime(c.fechamento)}</td>
            <td class="num">${U.money(c.totalVendas)}</td><td class="num">${U.money(c.esperado)}</td><td class="num">${U.money(c.contado)}</td>
            <td class="num"><span class="badge ${Math.abs(c.diferenca) < 0.01 ? "badge--ok" : c.diferenca > 0 ? "badge--info" : "badge--bad"}">${U.money(c.diferenca)}</span></td></tr>`).join("")}
          </tbody></table>` : `<div class="empty">Os caixas fechados aparecem aqui.</div>`}</div></div>`;

      if (!cx) {
        const go = async () => {
          try { await Loja.abrirCaixa(U.parseMoney(U.$("#fundo").value)); U.toast("Caixa aberto. Boas vendas! 💜", "ok"); App.rerender(); }
          catch (e) { U.toast(e.message, "bad"); }
        };
        U.$("#abrir").addEventListener("click", go);
        U.$("#fundo").addEventListener("keydown", (e) => e.key === "Enter" && go());
      } else {
        U.$("#sup").addEventListener("click", () => movimento("suprimento"));
        U.$("#san").addEventListener("click", async () => { if (await App.autorizar("fazer sangria")) movimento("sangria"); });
        U.$("#parc").addEventListener("click", () => imprimirRelatorio(cx));
        U.$("#fechar").addEventListener("click", fechar);
      }
      U.on(el, "click", "[data-cx]", (e, t) => detalhe(DB.get("caixas", t.dataset.cx)));
    },
  };
})();
