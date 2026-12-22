/* =====================================================================
   Clientes: cadastro, histórico de compras e crediário (fiado)
   ===================================================================== */
(function () {
  let q = "";
  let soFiado = false;

  function editor(cli, aposSalvar) {
    const c = cli ? { ...cli } : { id: U.uid(), nome: "", telefone: "", cpf: "", nascimento: "", instagram: "", endereco: "", obs: "", criadoEm: U.now() };
    U.modal({
      title: cli ? "Editar cliente" : "Nova cliente",
      size: "wide",
      body: `<div class="form-grid">
        <label class="field full">Nome<input class="input" id="cNome" value="${U.esc(c.nome)}" autofocus></label>
        <label class="field">WhatsApp / telefone<input class="input" id="cTel" value="${U.esc(c.telefone)}" inputmode="tel" placeholder="(88) 99999-9999"></label>
        <label class="field">Data de nascimento<input class="input" type="date" id="cNasc" value="${U.esc(c.nascimento)}"></label>
        <label class="field">CPF<input class="input" id="cCpf" value="${U.esc(c.cpf)}" inputmode="numeric"></label>
        <label class="field">Instagram<input class="input" id="cInsta" value="${U.esc(c.instagram)}" placeholder="@"></label>
        <label class="field full">Endereço<input class="input" id="cEnd" value="${U.esc(c.endereco)}"></label>
        <label class="field full">Observações <span class="hint">tipo de pele, tom de base, alergias, marcas preferidas…</span><textarea class="input" id="cObs" rows="2">${U.esc(c.obs)}</textarea></label></div>`,
      foot: `${cli ? `<button class="btn btn--danger" id="cDel" style="margin-right:auto">${U.icon("trash")} Excluir</button>` : ""}<button class="btn" data-close>Cancelar</button><button class="btn btn--primary" id="cOk">Salvar</button>`,
      onOpen: (m, close) => {
        U.$("#cOk", m).addEventListener("click", async () => {
          c.nome = U.$("#cNome", m).value.trim();
          if (!c.nome) { U.toast("Informe o nome.", "bad"); return; }
          c.telefone = U.fmtPhone(U.$("#cTel", m).value.trim());
          c.nascimento = U.$("#cNasc", m).value;
          c.cpf = U.$("#cCpf", m).value.trim();
          c.instagram = U.$("#cInsta", m).value.trim();
          c.endereco = U.$("#cEnd", m).value.trim();
          c.obs = U.$("#cObs", m).value.trim();
          await DB.put("clientes", c);
          close(); U.toast("Cliente salva.", "ok");
          if (aposSalvar) aposSalvar(c); else App.rerender();
        });
        const d = U.$("#cDel", m);
        if (d) d.addEventListener("click", async () => {
          if (Loja.comprasCliente(c.id).length || DB.all("recebimentos").some((r) => r.clienteId === c.id)) { U.toast("Esta cliente tem compras registradas e não pode ser excluída.", "bad"); return; }
          if (!(await U.confirm(`Excluir ${U.esc(c.nome)}?`, { ok: "Excluir", danger: true }))) return;
          await DB.del("clientes", c.id); close(); App.rerender();
        });
      },
    });
  }

  function receber(cli, aposReceber) {
    const saldo = Loja.saldoFiado(cli.id);
    let forma = "dinheiro";
    U.modal({
      title: "Receber do crediário",
      body: `<p style="margin-top:0">${U.esc(cli.nome)} deve <b>${U.money(saldo)}</b>.</p>
        <div class="pay-grid mb">${Loja.FORMAS.filter((f) => !["fiado", "vale"].includes(f.id)).map((f) => `<button class="pay-btn ${f.id === forma ? "on" : ""}" data-f="${f.id}">${U.icon(f.icon)}<span>${f.curto}</span></button>`).join("")}</div>
        <label class="field">Valor recebido (R$)<input class="input input--lg num" id="rv" inputmode="decimal" value="${U.num2(Math.max(0, saldo))}"></label>
        ${!Loja.caixaAberto() ? `<div class="alert alert--warn mt">O caixa está fechado: o recebimento fica registrado, mas não entra em nenhum caixa.</div>` : ""}`,
      foot: `<button class="btn" data-close>Cancelar</button><button class="btn btn--primary" id="rok">Registrar recebimento</button>`,
      onOpen: (m, close) => {
        U.on(m, "click", "[data-f]", (e, t) => { forma = t.dataset.f; U.$$("[data-f]", m).forEach((b) => b.classList.toggle("on", b === t)); });
        const go = async () => {
          const v = U.parseMoney(U.$("#rv", m).value);
          if (v <= 0) return U.toast("Informe o valor.", "bad");
          await Loja.receberFiado(cli.id, v, forma);
          close(); U.toast(`Recebido ${U.money(v)} de ${cli.nome}.`, "ok");
          aposReceber ? aposReceber() : App.rerender();
        };
        U.$("#rok", m).addEventListener("click", go);
        U.$("#rv", m).addEventListener("keydown", (e) => e.key === "Enter" && go());
      },
    });
  }

  function ficha(id) {
    const c = Loja.cliente(id);
    const compras = Loja.comprasCliente(id);
    const ok = compras.filter((v) => v.status !== "cancelada");
    const gasto = ok.reduce((s, v) => s + v.total, 0);
    const saldo = Loja.saldoFiado(id);
    const vale = Loja.creditoVale(id);
    const recs = DB.all("recebimentos").filter((r) => r.clienteId === id).sort((a, b) => b.data.localeCompare(a.data));
    const tams = {};
    ok.forEach((v) => v.itens.forEach((i) => { if (i.tamanho && i.qtd > 0) tams[i.tamanho] = (tams[i.tamanho] || 0) + i.qtd; }));
    const tamFav = Object.entries(tams).sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]);
    const primeiro = c.nome.split(" ")[0];
    U.modal({
      title: c.nome,
      size: "wide",
      body: `<div class="row mb">
          ${c.telefone ? `<a class="badge badge--ok" target="_blank" rel="noopener" href="${U.waLink(c.telefone)}">${U.esc(c.telefone)}</a>` : ""}
          ${c.instagram ? `<span class="badge">${U.esc(c.instagram)}</span>` : ""}
          ${c.nascimento ? `<span class="badge">🎂 ${U.fmtDate(U.fromInputDate(c.nascimento))}</span>` : ""}
          ${tamFav.length ? `<span class="badge badge--info">costuma levar ${tamFav.join(" / ")}</span>` : ""}
          ${vale > 0 ? `<span class="badge badge--ok">vale-troca ${U.money(vale)}</span>` : ""}</div>
        ${c.obs ? `<p class="muted" style="margin-top:0">${U.esc(c.obs)}</p>` : ""}
        <div class="grid grid-3 mb">
          <div class="card stat"><div class="stat__label">Compras</div><div class="stat__value">${ok.length}</div></div>
          <div class="card stat"><div class="stat__label">Total gasto</div><div class="stat__value">${U.money(gasto)}</div></div>
          <div class="card stat"><div class="stat__label">Fiado em aberto</div><div class="stat__value" style="color:${saldo > 0 ? "var(--bad)" : "inherit"}">${U.money(saldo)}</div></div>
        </div>
        <div class="card mb"><div class="card__head"><h3>Compras</h3></div>${compras.length ? `<table class="t compact"><tbody>
          ${compras.map((v) => `<tr class="click" data-venda="${v.id}" ${v.status === "cancelada" ? 'style="opacity:.5"' : ""}><td>nº ${v.numero}</td><td>${U.fmtDate(v.data)}</td>
            <td class="small">${U.esc(v.itens.map((i) => `${i.qtd}× ${i.nome} ${i.tamanho || ""}`).join(", ")).slice(0, 80)}</td>
            <td class="small">${v.pagamentos.map((p) => Loja.forma(p.forma).curto).join(" + ")}</td><td class="num">${U.money(v.total)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty">Nenhuma compra ainda.</div>`}</div>
        ${recs.length ? `<div class="card"><div class="card__head"><h3>Pagamentos do fiado</h3></div><table class="t compact"><tbody>
          ${recs.map((r) => `<tr><td>${U.fmtDateTime(r.data)}</td><td>${Loja.forma(r.forma).nome}</td><td class="num">${U.money(r.valor)}</td></tr>`).join("")}</tbody></table></div>` : ""}`,
      foot: `${saldo > 0 && c.telefone ? `<a class="btn" target="_blank" rel="noopener" href="${U.waLink(c.telefone, `Oi, ${primeiro}! Tudo bem? Passando para lembrar do seu saldo de ${U.money(saldo)} aqui na ${Loja.cfg().loja.nome}. Qualquer dúvida é só chamar 💜`)}">${U.icon("whats")} Lembrar no WhatsApp</a>` : ""}
        ${saldo > 0 ? `<button class="btn btn--brand" id="rec">${U.icon("cash")} Receber fiado</button>` : ""}
        <button class="btn btn--primary" id="ed">${U.icon("edit")} Editar</button>`,
      onOpen: (m, close) => {
        U.on(m, "click", "[data-venda]", (e, t) => App.detalheVenda(t.dataset.venda));
        U.$("#ed", m).addEventListener("click", () => { close(); editor(c); });
        const r = U.$("#rec", m);
        if (r) r.addEventListener("click", () => { close(); receber(c); });
      },
    });
  }

  /** Janela para escolher (ou cadastrar) cliente. Retorna Promise<id|null> */
  App.escolherCliente = () => new Promise((res) => {
    let escolhido = null;
    U.modal({
      title: "Escolher cliente",
      body: `<div class="row mb"><div class="search grow"><span>${U.icon("search")}</span><input class="input" id="ecQ" placeholder="Nome, telefone ou CPF" autofocus></div>
        <button class="btn btn--primary" id="ecNova">${U.icon("plus")} Nova</button></div>
        <div id="ecLista" style="max-height:50vh;overflow:auto"></div>`,
      onOpen: (m, close) => {
        const lista = U.$("#ecLista", m);
        const desenhar = () => {
          const t = U.$("#ecQ", m).value;
          const cs = Loja.clientes().filter((c) => U.match(t, c.nome, c.telefone, U.onlyDigits(c.telefone), c.cpf, c.instagram)).slice(0, 50);
          lista.innerHTML = cs.length ? `<table class="t compact"><tbody>${cs.map((c) => {
            const s = Loja.saldoFiado(c.id);
            const vl = Loja.creditoVale(c.id);
            return `<tr class="click" data-ec="${c.id}"><td><b style="font-weight:500">${U.esc(c.nome)}</b></td><td class="muted">${U.esc(c.telefone)}</td><td class="num">${s > 0 ? `<span class="badge badge--warn">deve ${U.money(s)}</span>` : ""}${vl > 0 ? ` <span class="badge badge--ok">vale ${U.money(vl)}</span>` : ""}</td></tr>`;
          }).join("")}</tbody></table>` : `<div class="empty">Nenhuma cliente encontrada.</div>`;
        };
        U.$("#ecQ", m).addEventListener("input", desenhar);
        U.$("#ecQ", m).addEventListener("keydown", (e) => {
          if (e.key === "Enter") { const first = U.$("[data-ec]", lista); if (first) { escolhido = first.dataset.ec; close(); } }
        });
        U.on(m, "click", "[data-ec]", (e, t) => { escolhido = t.dataset.ec; close(); });
        U.$("#ecNova", m).addEventListener("click", () => {
          const nomeDigitado = U.$("#ecQ", m).value;
          editor(null, (c) => { escolhido = c.id; close(); });
          const top = U.topModal().el;
          if (nomeDigitado && !/\d/.test(nomeDigitado)) U.$("#cNome", top).value = nomeDigitado;
          else if (nomeDigitado) U.$("#cTel", top).value = nomeDigitado;
        });
        desenhar();
      },
      onClose: () => res(escolhido),
    });
  });

  App.views.clientes = {
    render(el) {
      el.innerHTML = `${App.head("Clientes", "", `<button class="btn btn--primary" id="nova">${U.icon("plus")} Nova cliente</button>`)}
        <div class="row mb">
          <div class="search grow" style="max-width:420px"><span>${U.icon("search")}</span><input class="input" id="q" placeholder="Buscar por nome, telefone, CPF ou Instagram" value="${U.esc(q)}"></div>
          <label class="check"><input type="checkbox" id="sf" ${soFiado ? "checked" : ""}> Só quem tem fiado em aberto</label>
        </div>
        <div class="card table-wrap" id="lista"></div>`;
      const desenhar = () => {
        const vendas = DB.all("vendas").filter((v) => v.status !== "cancelada");
        let cs = Loja.clientes().filter((c) => U.match(q, c.nome, c.telefone, U.onlyDigits(c.telefone), c.cpf, c.instagram)).map((c) => {
          const vs = vendas.filter((v) => v.clienteId === c.id);
          return { c, n: vs.length, gasto: vs.reduce((s, v) => s + v.total, 0), ultima: vs.map((v) => v.data).sort().pop(), saldo: Loja.saldoFiado(c.id) };
        });
        if (soFiado) cs = cs.filter((x) => x.saldo > 0);
        const totFiado = cs.reduce((s, x) => s + Math.max(0, x.saldo), 0);
        U.$("#lista", el).innerHTML = cs.length ? `<table class="t"><thead><tr><th>Nome</th><th>WhatsApp</th><th class="num">Compras</th><th class="num">Total gasto</th><th>Última compra</th><th class="num">Fiado</th></tr></thead><tbody>
          ${cs.map((x) => `<tr class="click" data-c="${x.c.id}"><td><b style="font-weight:500">${U.esc(x.c.nome)}</b></td>
            <td>${x.c.telefone ? `<a href="${U.waLink(x.c.telefone)}" target="_blank" rel="noopener" data-stop>${U.esc(x.c.telefone)}</a>` : ""}</td>
            <td class="num">${x.n}</td><td class="num">${U.money(x.gasto)}</td><td>${x.ultima ? U.fmtDate(x.ultima) : '<span class="muted">—</span>'}</td>
            <td class="num">${x.saldo > 0 ? `<span class="badge badge--warn">${U.money(x.saldo)}</span>` : '<span class="muted">—</span>'}</td></tr>`).join("")}
          </tbody>${totFiado ? `<tfoot><tr><td colspan="5">Total de fiado em aberto</td><td class="num">${U.money(totFiado)}</td></tr></tfoot>` : ""}</table>`
          : `<div class="empty"><b>${DB.count("clientes") ? "Ninguém encontrado" : "Nenhuma cliente cadastrada"}</b>Cadastre aqui ou direto no Vender (botão Cliente).</div>`;
      };
      U.$("#q", el).addEventListener("input", U.debounce((e) => { q = e.target.value; desenhar(); }, 150));
      U.$("#sf", el).addEventListener("change", (e) => { soFiado = e.target.checked; desenhar(); });
      U.$("#nova", el).addEventListener("click", () => editor(null));
      U.on(el, "click", "[data-c]", (e, t) => { if (!e.target.closest("[data-stop]")) ficha(t.dataset.c); });
      desenhar();
    },
  };
})();
