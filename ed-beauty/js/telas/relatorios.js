/* =====================================================================
   Resultados: faturamento, lucro bruto e LÍQUIDO (com as despesas da loja),
   ponto de equilíbrio, formas de pagamento, categorias, marcas, ranking
   de produtos e produtos parados
   ===================================================================== */
(function () {
  const f = { periodo: "mes", ini: "", fim: "" };

  function intervalo() {
    const hoje = new Date();
    switch (f.periodo) {
      case "hoje": return [U.startOfDay(hoje), U.endOfDay(hoje)];
      case "7": return [U.startOfDay(U.addDays(hoje, -6)), U.endOfDay(hoje)];
      case "30": return [U.startOfDay(U.addDays(hoje, -29)), U.endOfDay(hoje)];
      case "mes": return [new Date(hoje.getFullYear(), hoje.getMonth(), 1), U.endOfDay(hoje)];
      case "mesant": return [new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1), U.endOfDay(new Date(hoje.getFullYear(), hoje.getMonth(), 0))];
      case "ano": return [new Date(hoje.getFullYear(), 0, 1), U.endOfDay(hoje)];
      case "custom": return [f.ini ? U.fromInputDate(f.ini) : new Date(2000, 0, 1), f.fim ? U.endOfDay(U.fromInputDate(f.fim)) : U.endOfDay(hoje)];
      default: return [new Date(2000, 0, 1), U.endOfDay(hoje)];
    }
  }

  const tabelaBarras = (linhas, colunas, total) => {
    const max = Math.max(1, ...linhas.map((l) => l.valor));
    return `<table class="t compact"><thead><tr><th>${colunas[0]}</th><th class="num">${colunas[1]}</th><th class="num">${colunas[2]}</th><th style="width:30%"></th><th class="num">%</th></tr></thead><tbody>
      ${linhas.map((l) => `<tr><td>${U.esc(l.nome)}</td><td class="num">${l.qtd}</td><td class="num">${U.money(l.valor)}</td>
        <td><div class="hbar"><i style="width:${Math.max(0, (l.valor / max) * 100)}%"></i></div></td><td class="num">${U.pct(total ? (l.valor / total) * 100 : 0)}</td></tr>`).join("")}
      </tbody></table>`;
  };

  App.views.relatorios = {
    render(el) {
      const [ini, fim] = intervalo();
      const vendas = Loja.vendasPeriodo(ini, fim);
      const canceladas = Loja.vendasPeriodo(ini, fim, { canceladas: true }).filter((v) => v.status === "cancelada");

      let fat = 0, desc = 0, devol = 0, cmv = 0, taxas = 0, pecas = 0, bruto = 0;
      const porForma = {}, porCat = {}, porMarca = {}, porProd = {}, porDia = {};
      for (const v of vendas) {
        fat += v.total; desc += v.desconto;
        const fator = v.subtotal ? v.total / v.subtotal : 1; // distribui o desconto proporcionalmente
        for (const p of v.pagamentos) {
          porForma[p.forma] = porForma[p.forma] || { nome: Loja.forma(p.forma).nome, qtd: 0, valor: 0 };
          porForma[p.forma].qtd++;
          const valor = p.forma === "dinheiro" ? p.valor - (v.troco || 0) : p.valor;
          porForma[p.forma].valor += valor;
          taxas += Loja.taxaPagamento({ ...p, valor });
        }
        const dk = U.dayKey(v.data);
        porDia[dk] = porDia[dk] || { n: 0, valor: 0, pecas: 0 };
        porDia[dk].n++; porDia[dk].valor += v.total;
        for (const i of v.itens) {
          const val = i.qtd * i.preco * (v.subtotal > 0 ? fator : 1);
          if (i.qtd < 0) devol += -i.qtd * i.preco; else bruto += i.qtd * i.preco;
          pecas += i.qtd; porDia[dk].pecas += i.qtd;
          cmv += i.qtd * (i.custo || 0);
          const cat = i.categoria || "Sem categoria";
          porCat[cat] = porCat[cat] || { nome: cat, qtd: 0, valor: 0 };
          porCat[cat].qtd += i.qtd; porCat[cat].valor += val;
          const mc = i.marca || "Sem marca";
          porMarca[mc] = porMarca[mc] || { nome: mc, qtd: 0, valor: 0 };
          porMarca[mc].qtd += i.qtd; porMarca[mc].valor += val;
          porProd[i.produtoId] = porProd[i.produtoId] || { nome: i.nome, qtd: 0, valor: 0, custo: 0, semCusto: false };
          porProd[i.produtoId].qtd += i.qtd; porProd[i.produtoId].valor += val; porProd[i.produtoId].custo += i.qtd * (i.custo || 0);
          if (!i.custo) porProd[i.produtoId].semCusto = true;
        }
      }
      const lucro = fat - cmv - taxas;
      // despesas da loja no período (pelo vencimento)
      const desp = Loja.despesasPeriodo(ini, fim);
      const totDesp = desp.reduce((s, d) => s + d.valor, 0);
      const liquido = lucro - totDesp;
      const despCat = Object.entries(desp.reduce((o, d) => ((o[d.categoria] = (o[d.categoria] || 0) + d.valor), o), {})).sort((a, b) => b[1] - a[1]);
      const margemBruta = fat > 0 ? lucro / fat : 0;
      const equilibrio = margemBruta > 0 ? totDesp / margemBruta : null; // quanto precisa vender para pagar as despesas
      const custoExtraVendido = vendas.reduce((s, v) => s + v.itens.reduce((a, i) => { const p = Loja.produto(i.produtoId); return a + (p && p.custoExtra ? i.qtd * p.custoExtra : 0); }, 0), 0);
      const semCusto = Object.values(porProd).some((p) => p.semCusto);
      const ranking = Object.values(porProd).sort((a, b) => b.qtd - a.qtd || b.valor - a.valor);

      // Produtos parados: com estoque e sem venda há 60 dias
      const limite = U.addDays(new Date(), -60).toISOString();
      const ultimaVenda = {};
      DB.all("vendas").forEach((v) => v.status !== "cancelada" && v.itens.forEach((i) => { if (i.qtd > 0 && (!ultimaVenda[i.produtoId] || v.data > ultimaVenda[i.produtoId])) ultimaVenda[i.produtoId] = v.data; }));
      const paradas = Loja.produtos().filter((p) => Loja.estoqueTotal(p) > 0 && (!ultimaVenda[p.id] || ultimaVenda[p.id] < limite) && (p.criadoEm || "") < limite)
        .map((p) => ({ p, ult: ultimaVenda[p.id], est: Loja.estoqueTotal(p) })).sort((a, b) => b.est - a.est).slice(0, 20);
      const ve = Loja.valorEstoque();
      const dias = Object.entries(porDia).sort((a, b) => b[0].localeCompare(a[0]));

      el.innerHTML = `${App.head("Resultados", `${U.fmtDate(ini)} a ${U.fmtDate(fim)}`, `<button class="btn" id="csv">${U.icon("down")} Exportar ranking</button>`)}
        <div class="row mb">
          <div class="seg">${[["hoje", "Hoje"], ["7", "7 dias"], ["30", "30 dias"], ["mes", "Este mês"], ["mesant", "Mês passado"], ["ano", "Este ano"], ["tudo", "Tudo"], ["custom", "Período…"]].map(([k, n]) => `<button data-per="${k}" class="${f.periodo === k ? "on" : ""}">${n}</button>`).join("")}</div>
          ${f.periodo === "custom" ? `<input type="date" class="input" id="dIni" value="${f.ini}" style="width:auto"> até <input type="date" class="input" id="dFim" value="${f.fim}" style="width:auto">` : ""}
        </div>

        <div class="grid grid-4 mb">
          <div class="card stat"><div class="stat__label">Faturamento</div><div class="stat__value">${U.money(fat)}</div><div class="stat__hint">${vendas.length} vendas · ${canceladas.length} cancelada(s)</div></div>
          <div class="card stat"><div class="stat__label">Ticket médio</div><div class="stat__value">${U.money(vendas.length ? fat / vendas.length : 0)}</div><div class="stat__hint">${pecas} itens · ${vendas.length ? (pecas / vendas.length).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : 0} por venda</div></div>
          <div class="card stat"><div class="stat__label">Lucro bruto</div><div class="stat__value">${U.money(lucro)}</div><div class="stat__hint">margem ${U.pct(fat ? (lucro / fat) * 100 : 0)}${semCusto ? " · ⚠ produtos sem custo" : ""}</div></div>
          <div class="card stat stat--destaque"><div class="stat__label">Lucro líquido</div><div class="stat__value" style="color:${liquido < 0 ? "var(--bad)" : "var(--ok)"}">${U.money(liquido)}</div>
            <div class="stat__hint">depois de ${U.money(totDesp)} em despesas · ${U.pct(fat ? (liquido / fat) * 100 : 0)} do faturamento</div></div>
        </div>

        <div class="grid grid-2 mb">
          <div class="card"><div class="card__head"><h2>Resultado do período (DRE)</h2></div><div class="card__body flush"><table class="t compact dre">
            <tr><td>Vendas brutas (preço praticado)</td><td class="num">${U.money(bruto)}</td></tr>
            <tr><td>− Devoluções / trocas</td><td class="num">${U.money(devol)}</td></tr>
            <tr><td>− Descontos</td><td class="num">${U.money(desc)}</td></tr>
            <tr class="dre__sub"><td>= Faturamento</td><td class="num">${U.money(fat)}</td></tr>
            <tr><td>− Custo dos produtos vendidos <span class="muted small">(com frete/impostos rateados${custoExtraVendido ? ` e ${U.money(custoExtraVendido)} de embalagem/extras` : ""})</span></td><td class="num">${U.money(cmv)}</td></tr>
            <tr><td>− Taxas de cartão (estimadas)</td><td class="num">${U.money(taxas)}</td></tr>
            <tr class="dre__sub"><td>= Lucro bruto</td><td class="num">${U.money(lucro)}</td></tr>
            ${despCat.map(([c, v]) => `<tr><td>− ${U.esc(c)}</td><td class="num">${U.money(v)}</td></tr>`).join("") || `<tr><td class="muted">− Despesas da loja <a href="#/despesas">(lançar)</a></td><td class="num">${U.money(0)}</td></tr>`}
            <tfoot><tr class="${liquido < 0 ? "dre__neg" : "dre__pos"}"><td>= Lucro líquido</td><td class="num">${U.money(liquido)}</td></tr></tfoot></table>
            <div class="card__body muted small">${semCusto ? "⚠ Alguns produtos vendidos estão sem custo cadastrado — o lucro aparece maior do que é. " : ""}As despesas contam pelo mês de vencimento (pagas ou não).
              As taxas de cartão são configuradas em Ajustes.</div></div></div>
          <div class="stack" style="gap:18px">
            <div class="card"><div class="card__head"><h2>Ponto de equilíbrio</h2></div><div class="card__body">
              ${equilibrio == null ? `<div class="muted">Precisa de vendas com custo cadastrado no período para calcular.</div>` : `
                <div class="row" style="align-items:baseline"><span class="stat__value" style="margin:0">${U.money(equilibrio)}</span><span class="muted">em vendas para pagar todas as despesas</span></div>
                <div class="meta mt"><i style="width:${Math.min(100, equilibrio ? (fat / equilibrio) * 100 : 100)}%"></i></div>
                <div class="small mt">${fat >= equilibrio ? `🎉 Passou do ponto de equilíbrio em <b>${U.money(fat - equilibrio)}</b> — a partir dele, cada venda é lucro.`
                  : `Faltam <b>${U.money(equilibrio - fat)}</b> em vendas (${U.pct(equilibrio ? ((equilibrio - fat) / equilibrio) * 100 : 0)}) para cobrir as despesas.`}
                  <span class="muted">Com a margem bruta atual de ${U.pct(margemBruta * 100)}.</span></div>`}</div></div>
            <div class="card"><div class="card__head"><h2>Formas de pagamento</h2></div><div class="card__body flush">
              ${Object.keys(porForma).length ? tabelaBarras(Object.values(porForma).sort((a, b) => b.valor - a.valor), ["Forma", "Vezes", "Valor"], fat) : `<div class="empty">Sem vendas.</div>`}</div></div>
          </div>
        </div>

        <div class="grid grid-2 mb">
          <div class="card"><div class="card__head"><h2>Por categoria</h2></div><div class="card__body flush">
            ${Object.keys(porCat).length ? tabelaBarras(Object.values(porCat).sort((a, b) => b.valor - a.valor), ["Categoria", "Itens", "Valor"], fat) : `<div class="empty">Sem vendas.</div>`}</div></div>
          <div class="card"><div class="card__head"><h2>Por marca</h2><span class="spacer"></span><span class="muted small">ajuda a decidir a próxima compra</span></div><div class="card__body flush">
            ${Object.keys(porMarca).length ? tabelaBarras(Object.values(porMarca).sort((a, b) => b.valor - a.valor), ["Marca", "Itens", "Valor"], fat) : `<div class="empty">Sem vendas.</div>`}</div></div>
        </div>

        <div class="card mb"><div class="card__head"><h2>Produtos mais vendidos</h2></div><div class="card__body flush table-wrap">
          ${ranking.length ? `<table class="t compact"><thead><tr><th>#</th><th>Produto</th><th class="num">Qtd.</th><th class="num">Faturado</th><th class="num">Custo</th><th class="num">Lucro</th><th class="num">Margem</th></tr></thead><tbody>
            ${ranking.slice(0, 30).map((r, i) => `<tr><td class="muted">${i + 1}</td><td>${U.esc(r.nome)}</td><td class="num">${r.qtd}</td><td class="num">${U.money(r.valor)}</td>
              <td class="num">${r.semCusto ? '<span class="badge badge--warn">sem custo</span>' : U.money(r.custo)}</td><td class="num">${U.money(r.valor - r.custo)}</td><td class="num">${r.valor && !r.semCusto ? U.pct(((r.valor - r.custo) / r.valor) * 100) : "—"}</td></tr>`).join("")}
          </tbody></table>` : `<div class="empty">Sem vendas no período.</div>`}</div></div>

        <div class="card mb"><div class="card__head"><h2>Últimos 6 meses</h2><span class="spacer"></span><span class="muted small">faturamento, despesas e lucro líquido de cada mês</span></div>
          <div class="card__body flush table-wrap"><table class="t compact"><thead><tr><th>Mês</th><th class="num">Faturamento</th><th class="num">Lucro bruto</th><th class="num">Despesas</th><th class="num">Lucro líquido</th><th style="width:28%"></th></tr></thead><tbody>
            ${(() => {
              const hoje = new Date();
              const ms = Array.from({ length: 6 }, (_, k) => { const a = new Date(hoje.getFullYear(), hoje.getMonth() - 5 + k, 1); return { a, r: Loja.resultado(a, new Date(a.getFullYear(), a.getMonth() + 1, 0, 23, 59, 59)) }; });
              const mx = Math.max(1, ...ms.map((x) => Math.abs(x.r.liquido)));
              return ms.reverse().map(({ a, r }) => `<tr><td>${a.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</td><td class="num">${U.money(r.fat)}</td><td class="num">${U.money(r.bruto)}</td>
                <td class="num">${U.money(r.despesas)}</td><td class="num"><b style="color:${r.liquido < 0 ? "var(--bad)" : "var(--ok)"}">${U.money(r.liquido)}</b></td>
                <td><div class="hbar ${r.liquido < 0 ? "hbar--neg" : ""}"><i style="width:${(Math.abs(r.liquido) / mx) * 100}%"></i></div></td></tr>`).join("");
            })()}</tbody></table></div></div>

        <div class="grid grid-2">
          <div class="card"><div class="card__head"><h2>Vendas por dia</h2></div><div class="card__body flush" style="max-height:420px;overflow:auto">
            ${dias.length ? `<table class="t compact"><thead><tr><th>Dia</th><th class="num">Vendas</th><th class="num">Itens</th><th class="num">Valor</th></tr></thead><tbody>
              ${dias.map(([d, x]) => `<tr><td>${U.fmtDate(U.fromInputDate(d))} <span class="muted small">${U.weekday(U.fromInputDate(d))}</span></td><td class="num">${x.n}</td><td class="num">${x.pecas}</td><td class="num">${U.money(x.valor)}</td></tr>`).join("")}
            </tbody></table>` : `<div class="empty">Sem vendas.</div>`}</div></div>
          <div class="card"><div class="card__head"><h2>Produtos parados</h2><span class="spacer"></span><span class="muted small">com estoque e sem venda há 60+ dias</span></div><div class="card__body flush">
            ${paradas.length ? `<table class="t compact"><thead><tr><th>Produto</th><th class="num">Estoque</th><th>Última venda</th></tr></thead><tbody>
              ${paradas.map((x) => `<tr class="click" data-prod="${x.p.id}"><td>${U.esc(x.p.nome)}</td><td class="num">${x.est}</td><td>${x.ult ? U.fmtDate(x.ult) : '<span class="muted">nunca</span>'}</td></tr>`).join("")}
            </tbody></table><div class="card__body muted small">Bons candidatos para kit, brinde ou promoção. 😉</div>` : `<div class="empty">Nenhum produto parado.</div>`}</div></div>
        </div>`;

      U.on(el, "click", "[data-per]", (e, t) => { f.periodo = t.dataset.per; App.rerender(); });
      U.on(el, "click", "[data-prod]", (e, t) => App.ir("estoque/" + t.dataset.prod));
      const dI = U.$("#dIni", el), dF = U.$("#dFim", el);
      if (dI) { dI.addEventListener("change", () => { f.ini = dI.value; App.rerender(); }); dF.addEventListener("change", () => { f.fim = dF.value; App.rerender(); }); }
      U.$("#csv", el).addEventListener("click", () => {
        const rows = [["Produto", "Quantidade", "Faturado", "Custo", "Lucro"]];
        ranking.forEach((r) => rows.push([r.nome, r.qtd, U.round2(r.valor), U.round2(r.custo), U.round2(r.valor - r.custo)]));
        U.download(`ranking-produtos-${U.dayKey(ini)}-a-${U.dayKey(fim)}.csv`, U.csv(rows), "text/csv;charset=utf-8");
      });
    },
  };
})();
