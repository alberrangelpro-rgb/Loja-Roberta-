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
      ${App.head("Olá! 👋", hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
        `<a class="btn btn--brand btn--lg" href="#/vender">${U.icon("cart")} Vender</a>`)}

      ${vazio ? `
      <div class="card mb"><div class="card__body">
        <h2 style="font-family:var(--serif);font-size:26px;margin-bottom:8px">Primeiros passos</h2>
        <ol style="margin:0;padding-left:20px;line-height:1.9">
          <li>Em <a href="#/config">Configurações</a>, confira os dados da loja (saem no comprovante).</li>
          <li>Cadastre as peças em <a href="#/estoque">Produtos e estoque</a> — ou <a href="#/config">importe as 44 peças do catálogo 2026</a> com um clique.</li>
          <li>Dê <b>entrada</b> nas quantidades de cada cor e tamanho.</li>
          <li>Imprima as <a href="#/etiquetas">etiquetas</a> com código de barras.</li>
          <li>Abra o <a href="#/caixa">caixa</a> e comece a <a href="#/vender">vender</a>!</li>
        </ol>
      </div></div>` : ""}

      ${!vazio && diasBackup >= 7 && !Nuvem.ligada() ? `<div class="alert alert--warn mb">${U.icon("alert")}<div>
        ${diasBackup === Infinity ? "Você ainda não fez nenhum backup." : `Seu último backup foi há ${diasBackup} dias.`}
        Os dados ficam só neste computador — <button class="linkbtn" data-backup>baixe um backup agora</button> e guarde no Google Drive ou no WhatsApp.</div></div>` : ""}

      ${Loja.caixaEsquecido() ? `<div class="alert alert--warn mb">${U.icon("alert")}<div>O caixa foi aberto em <b>${U.fmtDate(cx.abertura)}</b> e não foi fechado.
        <a href="#/caixa">Feche o caixa</a> conferindo o dinheiro e abra um novo para hoje.</div></div>` : ""}

      <div class="grid grid-4 mb">
        <div class="card stat"><div class="stat__label">Vendido hoje</div><div class="stat__value">${U.money(totHoje)}</div>
          <div class="stat__hint">${vHoje.length} venda${vHoje.length === 1 ? "" : "s"}${vHoje.length ? ` · ticket médio ${U.money(totHoje / vHoje.length)}` : ""}</div></div>
        <div class="card stat"><div class="stat__label">Peças vendidas hoje</div><div class="stat__value">${U.int(pecasHoje)}</div>
          <div class="stat__hint">${Loja.valorEstoque().pecas} peças em estoque</div></div>
        <div class="card stat"><div class="stat__label">Caixa</div>
          <div class="stat__value">${cx ? U.money(rcx.esperadoDinheiro) : "Fechado"}</div>
          <div class="stat__hint">${cx ? `dinheiro na gaveta · aberto às ${U.fmtTime(cx.abertura)}` : `<a href="#/caixa">Abrir caixa</a>`}</div></div>
        <div class="card stat"><div class="stat__label">Fiado a receber</div><div class="stat__value">${U.money(fiado)}</div>
          <div class="stat__hint"><a href="#/clientes">ver clientes</a></div></div>
      </div>

      <div class="grid grid-2 mb" style="grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)">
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
            <tr><td>${U.esc(t.nome)}</td><td style="width:35%"><div class="hbar"><i style="width:${(t.qtd / maxTop) * 100}%"></i></div></td><td class="num">${t.qtd} pç</td></tr>`).join("")}
            </tbody></table>` : `<div class="empty">As peças mais vendidas aparecem aqui.</div>`}</div>
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card__head"><h2>Estoque baixo</h2><span class="spacer"></span>${baixo.length ? `<span class="badge badge--warn">${baixo.length}</span>` : ""}</div>
          <div class="card__body flush">${baixo.length ? `<table class="t compact"><tbody>${baixo.slice(0, 10).map((b) => `
            <tr class="click" data-prod="${b.p.id}"><td>${U.esc(b.p.nome)}<div class="muted small">${U.esc(Loja.descVar(b.v))}</div></td>
            <td class="num"><span class="badge ${b.v.estoque <= 0 ? "badge--bad" : "badge--warn"}">${b.v.estoque <= 0 ? "esgotado" : b.v.estoque + " un"}</span></td></tr>`).join("")}
            </tbody></table>${baixo.length > 10 ? `<div class="card__body"><a href="#/estoque">ver todos (${baixo.length})</a></div>` : ""}`
            : `<div class="empty">Nenhuma peça com estoque baixo. ✨</div>`}</div>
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
  },
};
