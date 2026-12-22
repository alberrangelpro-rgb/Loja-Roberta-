/* Painel: visão geral do dia */
App.views.painel = {
  render(el) {
    const hoje = new Date();
    const vHoje = Loja.vendasPeriodo(U.startOfDay(hoje), U.endOfDay(hoje));
    const totHoje = vHoje.reduce((s, v) => s + v.total, 0);
    const pecasHoje = vHoje.reduce((s, v) => s + v.itens.reduce((a, i) => a + i.qtd, 0), 0);
    const cx = Loja.caixaAberto();
    const rcx = cx ? Loja.resumoCaixa(cx) : null;
    const fiado = Loja.clientes().reduce((s, c) => s + Math.max(0, Loja.saldoFiado(c.id)), 0);
    const baixo = Loja.estoqueBaixo();
    const vazio = DB.count("produtos") === 0;
    const diasBackup = Loja.diasSemBackup();
    const vencendo = Loja.lotesVencendo();
    const vencidos = vencendo.filter((l) => l.dias < 0);
    const contas = Loja.contasAVencer(7);
    const resMes = Loja.resultado(new Date(hoje.getFullYear(), hoje.getMonth(), 1), U.endOfDay(hoje));
    const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0, 23, 59, 59);
    const despMes = Loja.despesasPeriodo(new Date(hoje.getFullYear(), hoje.getMonth(), 1), fimMes).reduce((s, d) => s + d.valor, 0);
    const equilibrio = resMes.margemBruta > 0 ? despMes / resMes.margemBruta : null;
    const h = hoje.getHours();

    // Últimos 14 dias
    const dias = [];
    for (let i = 13; i >= 0; i--) {
      const d = U.addDays(hoje, -i);
      const vs = Loja.vendasPeriodo(U.startOfDay(d), U.endOfDay(d));
      dias.push({ d, total: vs.reduce((s, v) => s + v.total, 0), n: vs.length });
    }
    const max = Math.max(1, ...dias.map((d) => d.total));

    // Mais vendidos (30 dias)
    const rank = new Map();
    for (const v of Loja.vendasPeriodo(U.startOfDay(U.addDays(hoje, -29)), U.endOfDay(hoje))) {
      for (const it of v.itens) {
        const r = rank.get(it.produtoId) || { nome: it.nome, qtd: 0, valor: 0 };
        r.qtd += it.qtd; r.valor += it.qtd * it.preco;
        rank.set(it.produtoId, r);
      }
    }
    const top = [...rank.values()].filter((r) => r.qtd > 0).sort((a, b) => b.qtd - a.qtd).slice(0, 8);
    const maxTop = Math.max(1, ...top.map((t) => t.qtd));

    const mes = hoje.getMonth() + 1;
    const aniv = Loja.clientes().filter((c) => c.nascimento && Number(c.nascimento.split("-")[1]) === mes)
      .sort((a, b) => a.nascimento.slice(8).localeCompare(b.nascimento.slice(8)));

    el.innerHTML = `
      ${App.head(`${h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"} ✨`, hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
        `<button class="btn btn--lg" data-desp>${U.icon("wallet")} Lançar despesa</button><a class="btn btn--brand btn--lg" href="#/vender">${U.icon("cart")} Vender</a>`)}

      ${vazio ? `
      <div class="card mb boas-vindas"><div class="card__body row" style="align-items:flex-start;gap:20px;flex-wrap:nowrap">
        <svg class="marca__simbolo" style="color:var(--mauve-700)"><use href="#marca" /></svg>
        <div><h2>Bem-vinda ao sistema da ED Beauty</h2>
        <ol>
          <li>Em <a href="#/config">Ajustes</a>, confira os dados da loja (saem no comprovante) e as taxas da maquininha.</li>
          <li>Cadastre os produtos em <a href="#/estoque">Produtos</a> (com marca, tom e o <b>EAN</b> da caixa) — ou importe uma planilha em <a href="#/config">Ajustes</a>.</li>
          <li>Dê <b>entrada</b> nas quantidades, com <b>validade</b> e o <b>frete</b> da compra (ele entra no custo).</li>
          <li>Lance as contas da loja em <a href="#/despesas">Despesas</a> — aluguel, energia, embalagens… — para ver o <b>lucro líquido</b>.</li>
          <li>Abra o <a href="#/caixa">caixa</a> e comece a <a href="#/vender">vender</a>! 💜</li>
        </ol></div>
      </div></div>` : ""}

      ${vencidos.length ? `<div class="alert alert--bad mb">${U.icon("alert")}<div><b>${vencidos.reduce((s, l) => s + l.qtd, 0)} unidade(s) vencida(s) no estoque:</b>
        ${vencidos.slice(0, 4).map((l) => `${U.esc(Loja.nomeCompleto(l.p))}${Loja.descVar(l.v) ? ` (${U.esc(Loja.descVar(l.v))})` : ""}`).join(", ")}${vencidos.length > 4 ? "…" : ""}.
        Tire da prateleira e <a href="#/estoque" data-aba-val>dê saída</a>.</div></div>` : ""}
      ${contas.length ? `<div class="alert alert--warn mb">${U.icon("wallet")}<div><b>Contas para pagar até ${U.fmtDate(U.addDays(hoje, 7))}:</b>
        ${contas.slice(0, 5).map((d) => `${U.esc(d.descricao)} ${U.money(d.valor)} (${Loja.diasPara(d.vencimento) < 0 ? "<b>atrasada</b>" : U.fmtDate(U.fromInputDate(d.vencimento))})`).join(" · ")}${contas.length > 5 ? "…" : ""}
        — <a href="#/despesas">ver despesas</a></div></div>` : ""}

      ${!vazio && diasBackup >= 7 && !Nuvem.ligada() ? `<div class="alert alert--warn mb">${U.icon("alert")}<div>
        ${diasBackup === Infinity ? "Você ainda não fez nenhum backup." : `Seu último backup foi há ${diasBackup} dias.`}
        Os dados ficam só neste computador — <button class="linkbtn" data-backup>baixe um backup agora</button> e guarde no Google Drive ou no WhatsApp.</div></div>` : ""}

      ${Loja.caixaEsquecido() ? `<div class="alert alert--warn mb">${U.icon("alert")}<div>O caixa foi aberto em <b>${U.fmtDate(cx.abertura)}</b> e não foi fechado.
        <a href="#/caixa">Feche o caixa</a> conferindo o dinheiro e abra um novo para hoje.</div></div>` : ""}

      <div class="grid grid-4 mb">
        <div class="card stat"><div class="stat__label">Vendido hoje</div><div class="stat__value">${U.money(totHoje)}</div>
          <div class="stat__hint">${vHoje.length} venda${vHoje.length === 1 ? "" : "s"}${vHoje.length ? ` · ticket médio ${U.money(totHoje / vHoje.length)}` : ""}</div></div>
        <div class="card stat stat--destaque"><div class="stat__label">Lucro líquido do mês</div><div class="stat__value" style="color:${resMes.liquido < 0 ? "var(--bad)" : "var(--ok)"}">${U.money(resMes.liquido)}</div>
          <div class="stat__hint">${U.money(resMes.fat)} vendidos − custos − ${U.money(resMes.despesas)} de despesas</div>
          ${equilibrio ? `<div class="meta" style="margin-top:8px" title="Ponto de equilíbrio: ${U.money(equilibrio)}"><i style="width:${Math.min(100, (resMes.fat / equilibrio) * 100)}%"></i></div>
            <div class="stat__hint">${resMes.fat >= equilibrio ? "despesas do mês cobertas 🎉" : `faltam ${U.money(equilibrio - resMes.fat)} para cobrir as despesas`}</div>` : ""}</div>
        <div class="card stat"><div class="stat__label">Caixa</div>
          <div class="stat__value">${cx ? U.money(rcx.esperadoDinheiro) : "Fechado"}</div>
          <div class="stat__hint">${cx ? `dinheiro na gaveta · aberto às ${U.fmtTime(cx.abertura)}` : `<a href="#/caixa">Abrir caixa</a>`}</div></div>
        <div class="card stat"><div class="stat__label">Fiado a receber</div><div class="stat__value">${U.money(fiado)}</div>
          <div class="stat__hint"><a href="#/clientes">ver clientes</a></div></div>
      </div>

      <div class="grid mb grid-painel">
        <div class="card">
          <div class="card__head"><h2>Vendas dos últimos 14 dias</h2><span class="spacer"></span><span class="muted small">${U.money(dias.reduce((s, d) => s + d.total, 0))} no período</span></div>
          <div class="card__body">
            <div class="bars">${dias.map((d, i) => `
              <div class="bars__col ${i === 13 ? "today" : ""}">
                <div class="bars__tip">${U.fmtDate(d.d)} · ${U.money(d.total)} · ${d.n} venda${d.n === 1 ? "" : "s"}</div>
                <div class="bars__bar" style="height:${(d.total / max) * 100}%"></div>
              </div>`).join("")}</div>
            <div class="bars__labels">${dias.map((d) => `<span>${d.d.getDate()}<br>${U.weekday(d.d)}</span>`).join("")}</div>
          </div>
        </div>
        <div class="card">
          <div class="card__head"><h2>Mais vendidos (30 dias)</h2></div>
          <div class="card__body">${top.length ? `<table class="t compact"><tbody>${top.map((t) => `
            <tr><td>${U.esc(t.nome)}</td><td style="width:35%"><div class="hbar"><i style="width:${(t.qtd / maxTop) * 100}%"></i></div></td><td class="num">${t.qtd} un</td></tr>`).join("")}
            </tbody></table>` : `<div class="empty">Os produtos mais vendidos aparecem aqui.</div>`}</div>
        </div>
      </div>

      <div class="grid grid-3">
        <div class="card">
          <div class="card__head"><h2>Validade</h2><span class="spacer"></span>${vencendo.length ? `<span class="badge badge--warn">${vencendo.length}</span>` : ""}</div>
          <div class="card__body flush">${vencendo.length ? `<table class="t compact"><tbody>${vencendo.slice(0, 8).map((l) => `
            <tr class="click" data-prod="${l.p.id}"><td>${U.esc(Loja.nomeCompleto(l.p))}<div class="muted small">${U.esc([Loja.descVar(l.v), l.lote && "lote " + l.lote, l.qtd + " un"].filter(Boolean).join(" · "))}</div></td>
            <td class="num">${App.badgeValidade(l.dias)}</td></tr>`).join("")}</tbody></table>
            ${vencendo.length > 8 ? `<div class="card__body"><a href="#/estoque" data-aba-val>ver todos (${vencendo.length})</a></div>` : ""}`
            : `<div class="empty">Nada vencendo nos próximos ${Loja.cfg().diasValidade} dias. ✨</div>`}</div>
        </div>
        <div class="card">
          <div class="card__head"><h2>Estoque baixo</h2><span class="spacer"></span>${baixo.length ? `<span class="badge badge--warn">${baixo.length}</span>` : ""}</div>
          <div class="card__body flush">${baixo.length ? `<table class="t compact"><tbody>${baixo.slice(0, 10).map((b) => `
            <tr class="click" data-prod="${b.p.id}"><td>${U.esc(Loja.nomeCompleto(b.p))}<div class="muted small">${U.esc(Loja.descVar(b.v))}</div></td>
            <td class="num"><span class="badge ${b.v.estoque <= 0 ? "badge--bad" : "badge--warn"}">${b.v.estoque <= 0 ? "esgotado" : b.v.estoque + " un"}</span></td></tr>`).join("")}
            </tbody></table>${baixo.length > 10 ? `<div class="card__body"><a href="#/estoque">ver todos (${baixo.length})</a></div>` : ""}`
            : `<div class="empty">Nenhum produto com estoque baixo. ✨</div>`}</div>
        </div>
        <div class="card">
          <div class="card__head"><h2>Aniversariantes de ${hoje.toLocaleDateString("pt-BR", { month: "long" })}</h2></div>
          <div class="card__body flush">${aniv.length ? `<table class="t compact"><tbody>${aniv.map((c) => `
            <tr><td>${U.esc(c.nome)}</td><td>${c.nascimento.slice(8)}/${c.nascimento.slice(5, 7)}</td>
            <td class="right">${c.telefone ? `<a class="btn btn--sm" target="_blank" rel="noopener" href="${U.waLink(c.telefone, `Oi, ${c.nome.split(" ")[0]}! Feliz aniversário! 🎉 A ${Loja.cfg().loja.nome} preparou um mimo pra você.`)}">${U.icon("whats")} Parabéns</a>` : ""}</td></tr>`).join("")}
            </tbody></table>` : `<div class="empty">Cadastre a data de nascimento das clientes para ver aqui.</div>`}</div>
        </div>
      </div>`;

    U.on(el, "click", "[data-prod]", (e, t) => App.ir("estoque/" + t.dataset.prod));
    U.on(el, "click", "[data-backup]", () => { Loja.baixarBackup(); App.rerender(); });
    U.on(el, "click", "[data-desp]", () => App.despesaNova({}));
    U.on(el, "click", "[data-aba-val]", () => App.estoqueAba && App.estoqueAba("validade"));
  },
};
