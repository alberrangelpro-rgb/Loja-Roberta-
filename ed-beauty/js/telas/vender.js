/* =====================================================================
   Vender (PDV): bipar/buscar produtos, carrinho, desconto, pagamento, troca
   ===================================================================== */
(function () {
  const CHAVE = "edb-carrinho";
  const vazio = () => ({ itens: [], desconto: 0, descontoTxt: "", clienteId: null, obs: "" });
  let car = (() => { try { return JSON.parse(localStorage.getItem(CHAVE)) || vazio(); } catch { return vazio(); } })();
  let modoDev = false;
  let el = null;
  let teclas = null;

  const salvar = () => localStorage.setItem(CHAVE, JSON.stringify(car));
  const subtotal = () => U.round2(car.itens.reduce((s, i) => s + i.qtd * i.preco, 0));
  const calcDesconto = () => {
    const t = String(car.descontoTxt || "").trim();
    if (!t) return 0;
    const base = Math.max(0, car.itens.filter((i) => i.qtd > 0).reduce((s, i) => s + i.qtd * i.preco, 0));
    if (t.endsWith("%")) return U.round2(base * Math.min(100, U.parseMoney(t)) / 100);
    return U.round2(Math.min(base, U.parseMoney(t)));
  };
  const total = () => U.round2(subtotal() - calcDesconto());

  function adicionar(varianteId, qtd = 1) {
    const achado = Loja.variante(varianteId);
    if (!achado) return;
    const { p, v } = achado;
    const sinal = modoDev ? -1 : 1;
    qtd = Math.abs(qtd) * sinal;
    let it = car.itens.find((i) => i.varianteId === varianteId && Math.sign(i.qtd) === sinal);
    if (it) it.qtd += qtd;
    else { it = { varianteId, qtd, preco: Loja.precoVar(p, v) }; car.itens.push(it); }
    if (!modoDev) {
      const noCarrinho = car.itens.filter((i) => i.varianteId === varianteId).reduce((s, i) => s + i.qtd, 0);
      if ((v.estoque || 0) - noCarrinho < 0) {
        if (!Loja.cfg().permitirNegativo) {
          it.qtd -= qtd;
          if (!it.qtd) car.itens.splice(car.itens.indexOf(it), 1);
          U.toast(`Sem estoque de ${p.nome} (${Loja.descVar(v)}).`, "bad");
          return;
        }
        U.toast(`Atenção: o sistema mostra ${v.estoque || 0} un. de ${p.nome} ${Loja.descVar(v)} em estoque.`, "warn");
      }
    }
    if (!Loja.precoVar(p, v)) U.toast("Este produto está sem preço — clique no valor no carrinho para informar.", "warn");
    else if (!modoDev) {
      // cosmético vencido ou quase: avisa (sai sempre do lote que vence primeiro)
      const lv = Loja.proxValidade(v);
      const d = lv ? Loja.diasPara(lv.validade) : null;
      if (d != null && d < 0) U.toast(`⚠️ Atenção: o lote de ${p.nome} que sai agora está VENCIDO (${U.fmtDate(U.fromInputDate(lv.validade))}). Confira a embalagem.`, "bad");
      else if (d != null && d <= 30) U.toast(`${p.nome}: o lote que sai agora vence em ${d} dia(s) (${U.fmtDate(U.fromInputDate(lv.validade))}).`, "warn");
    }
    salvar();
    desenharCarrinho();
    flash(varianteId);
  }

  function flash(varId) {
    const row = el && el.querySelector(`.cart-item[data-var="${varId}"]`);
    if (row) { row.style.transition = "none"; row.style.background = "#f3e3fb"; setTimeout(() => { row.style.transition = "background .8s"; row.style.background = ""; }, 50); row.scrollIntoView({ block: "nearest" }); }
  }

  function processarBusca(valor) {
    let q = valor.trim();
    if (!q) return;
    let mult = 1;
    const m = q.match(/^(\d{1,3})\s*[*xX]\s*(.+)$/);
    if (m) { mult = +m[1]; q = m[2].trim(); }
    const porCod = Loja.porCodigo(q);
    if (porCod) { adicionar(porCod.v.id, mult); return true; }
    const naLixeira = Loja.porCodigo(q, { lixeira: true });
    if (naLixeira) { U.toast(`${naLixeira.p.nome} está na lixeira. Restaure em Produtos e estoque → Lixeira para vender.`, "bad"); return false; }
    const res = Loja.buscarProdutos(q);
    if (res.length === 1 && res[0].variantes.length === 1) { adicionar(res[0].variantes[0].id, mult); return true; }
    if (!res.length) U.toast(`Nada encontrado para "${q}".`, "bad");
    return false;
  }

  // ---------- Desenho ----------
  function desenharResultados() {
    const q = U.$("#pdvBusca", el).value;
    const lista = (q.trim() ? Loja.buscarProdutos(q) : Loja.produtos().filter((p) => Loja.estoqueTotal(p) > 0)).slice(0, 40);
    const box = U.$("#pdvResultados", el);
    if (!DB.count("produtos")) { box.innerHTML = `<div class="empty"><b>Nenhum produto cadastrado</b>Cadastre em <a href="#/estoque">Produtos e estoque</a>.</div>`; return; }
    if (!lista.length) { box.innerHTML = `<div class="empty">${q.trim() ? "Nenhum produto encontrado." : "Nenhum produto com estoque. Busque pelo nome para vender mesmo assim."}</div>`; return; }
    box.innerHTML = lista.map((p) => `
      <div class="prod-hit">
        <div class="prod-hit__top">${p.marca ? `<span class="muted small" style="text-transform:uppercase;letter-spacing:.06em">${U.esc(p.marca)}</span>` : ""}<b>${U.esc(p.nome)}</b><span class="muted small">${U.esc(p.ref || "")}</span><span class="spacer"></span><b class="mono">${U.money(p.preco)}</b></div>
        <div class="grade">${Loja.grade(p).map((g) => `
          <div class="grade__row"><div class="grade__cor" title="${U.esc(g.cor)}">${U.esc(g.cor || (p.variantes.length === 1 ? "" : "—"))}</div>
            ${g.vars.map((v) => `<button class="var-btn ${(v.estoque || 0) <= 0 ? "zero" : ""}" data-add="${v.id}" title="${U.esc(Loja.descVar(v))} · ${U.money(Loja.precoVar(p, v))}">
              <b>${U.esc(v.tamanho || (g.cor ? "＋" : "vender"))}</b><small>${v.estoque || 0} un</small></button>`).join("")}
          </div>`).join("")}</div>
      </div>`).join("");
  }

  function desenharCarrinho() {
    const box = U.$("#pdvCarrinho", el);
    if (!box) return;
    const cli = car.clienteId ? Loja.cliente(car.clienteId) : null;
    const desc = calcDesconto();
    const tot = total();
    const pecas = car.itens.reduce((s, i) => s + i.qtd, 0);
    box.innerHTML = `
      <div class="card__head">
        <h2>Venda atual</h2><span class="spacer"></span>
        <button class="btn btn--sm" data-cli title="F4">${U.icon("users")} ${cli ? U.esc(cli.nome.split(" ").slice(0, 2).join(" ")) : "Cliente"}</button>
        ${cli ? `<button class="iconbtn" data-semcli title="Tirar cliente">${U.icon("x")}</button>` : ""}
      </div>
      <div class="cart__items">${car.itens.length ? car.itens.map((i, idx) => {
        const a = Loja.variante(i.varianteId);
        const nome = a ? Loja.nomeCompleto(a.p) + (a.p.excluidoEm ? " (na lixeira)" : "") : "(produto apagado)";
        const desc = a ? Loja.descVar(a.v) : "";
        return `<div class="cart-item ${i.qtd < 0 ? "dev" : ""}" data-var="${i.varianteId}">
          <div><div class="cart-item__name">${U.esc(nome)}</div>
            <div class="cart-item__meta">${[U.esc(desc), i.qtd < 0 ? "<b>devolução</b>" : ""].filter(Boolean).join(" · ")}${desc || i.qtd < 0 ? " · " : ""}<button class="linkbtn" data-preco="${idx}">${i.preco > 0 ? `${U.money(i.preco)} un` : '<b style="color:var(--bad)">informar preço</b>'}</button></div></div>
          <div class="cart-item__price">${U.money(i.qtd * i.preco)}</div>
          <div class="cart-item__qty"><button data-menos="${idx}">−</button><span>${Math.abs(i.qtd)}</span><button data-mais="${idx}">+</button></div>
          <div class="right"><button class="iconbtn" data-rm="${idx}" title="Remover">${U.icon("trash")}</button></div>
        </div>`;
      }).join("") : `<div class="empty">Bipe o código de barras (o da etiqueta ou o EAN da caixa)<br>ou clique no produto ao lado.</div>`}</div>
      <div class="cart__totals">
        <div class="tot-row"><span>Subtotal (${pecas} ${Math.abs(pecas) === 1 ? "item" : "itens"})</span><span>${U.money(subtotal())}</span></div>
        <div class="tot-row"><span><button class="linkbtn" data-desc>Desconto${car.descontoTxt && car.descontoTxt.includes("%") ? ` (${U.esc(car.descontoTxt)})` : ""}</button></span><span>${desc ? "− " + U.money(desc) : "—"}</span></div>
        <div class="tot-row big"><span>${tot < 0 ? "Devolver" : "Total"}</span><span>${U.money(Math.abs(tot))}</span></div>
        <div class="row" style="margin-top:12px">
          <button class="btn" data-limpar ${car.itens.length ? "" : "disabled"}>Limpar</button>
          <button class="btn btn--brand btn--lg grow" data-fim ${car.itens.length ? "" : "disabled"}>Finalizar <span class="small" style="opacity:.7">F2</span></button>
        </div>
      </div>`;
  }

  // ---------- Ações ----------
  async function editarPreco(idx) {
    const it = car.itens[idx];
    // produto sem preço pode receber preço sem senha; mudar um preço que já existe precisa de autorização
    if (it.preco > 0 && !(await App.autorizar("alterar o preço"))) return;
    const v = await U.prompt("Preço unitário deste produto (R$)", { title: "Alterar preço", value: U.num2(it.preco), type: "money" });
    if (v == null) return;
    it.preco = U.round2(U.parseMoney(v));
    salvar(); desenharCarrinho();
  }
  async function editarDesconto() {
    if (!(await App.autorizar("dar desconto"))) return;
    const v = await U.prompt("Desconto na venda", { title: "Desconto", value: car.descontoTxt || "", hint: "Ex.: 10% ou 25,00. Deixe vazio para tirar o desconto." });
    if (v == null) return;
    car.descontoTxt = v.trim();
    salvar(); desenharCarrinho();
  }
  async function escolherCliente() {
    const id = await App.escolherCliente();
    if (id) { car.clienteId = id; salvar(); desenharCarrinho(); }
  }

  function finalizar() {
    if (!car.itens.length) return;
    if (car.itens.some((i) => !Loja.variante(i.varianteId) || Loja.variante(i.varianteId).p.excluidoEm)) { U.toast("Há um produto que foi excluído do cadastro. Remova-o do carrinho.", "bad"); return; }
    const semPreco = car.itens.findIndex((i) => !(i.preco > 0));
    if (semPreco >= 0) { U.toast("Há produto sem preço no carrinho. Informe o valor antes de finalizar.", "bad"); editarPreco(semPreco); return; }
    const tot = total();
    const pags = [];
    let forma = "dinheiro";
    const cfg = Loja.cfg();
    let imprimir = cfg.cupom.auto;

    const restante = () => U.round2(tot - pags.reduce((s, p) => s + p.valor, 0));
    const m = U.modal({
      title: tot < 0 ? "Devolver valor" : "Pagamento",
      size: "wide",
      sticky: true,
      body: `<div class="grid grid-2" style="gap:22px">
        <div>
          <div class="big-total"><div class="bt-lbl">${tot < 0 ? "Valor a devolver" : "Total da venda"}</div><div class="val">${U.money(Math.abs(tot))}</div></div>
          <div id="pgLista"></div>
          <div id="pgResumo" class="mt"></div>
        </div>
        <div id="pgForm"></div>
      </div>`,
      foot: `<label class="check" style="margin-right:auto"><input type="checkbox" id="pgImprimir" ${imprimir ? "checked" : ""}> Imprimir comprovante</label>
        <button class="btn" data-close>Voltar</button>
        <button class="btn btn--brand btn--lg" id="pgOk">Concluir venda</button>`,
      onOpen: (mel) => {
        const desenhar = () => {
          const r = restante();
          const pago = pags.reduce((s, p) => s + p.valor, 0);
          U.$("#pgLista", mel).innerHTML = pags.length ? `<div class="pay-list">${pags.map((p, i) => `
            <div><span>${U.esc(Loja.forma(p.forma).nome)}${p.parcelas > 1 ? ` · ${p.parcelas}x de ${U.money(p.valor / p.parcelas)}` : ""}</span>
            <span class="row"><b class="mono">${U.money(p.valor)}</b><button class="iconbtn" data-rmpg="${i}">${U.icon("x")}</button></span></div>`).join("")}</div>` : "";
          const troco = tot > 0 ? Math.max(0, U.round2(pago - tot)) : 0;
          U.$("#pgResumo", mel).innerHTML = tot > 0
            ? (r > 0 ? `<div class="tot-row big"><span>Falta</span><span>${U.money(r)}</span></div>`
              : `<div class="tot-row big" style="color:var(--ok)"><span>Troco</span><span>${U.money(troco)}</span></div>`)
            : "";
          const ok = tot <= 0 ? (tot === 0 || pags.length > 0) : r <= 0.004;
          U.$("#pgOk", mel).disabled = !ok;
          U.$("#pgOk", mel).textContent = tot < 0 ? "Concluir troca" : "Concluir venda";

          // Formulário de pagamento
          const credito = car.clienteId ? Loja.creditoVale(car.clienteId) - pags.filter((p) => p.forma === "vale").reduce((s, p) => s + p.valor, 0) : 0;
          const formas = tot < 0 ? Loja.FORMAS.filter((f) => ["dinheiro", "pix", "vale", "debito", "credito"].includes(f.id))
            : Loja.FORMAS.filter((f) => f.id !== "vale" || credito > 0.004);
          const precisaForm = tot < 0 ? pags.length === 0 : r > 0.004;
          U.$("#pgForm", mel).innerHTML = !precisaForm ? (tot === 0 ? `<div class="alert alert--info">Troca sem diferença de valor. É só concluir.</div>` : `<div class="alert alert--ok">${U.icon("check")} Pagamento completo.</div>`) : `
            <div class="pay-grid">${formas.map((f) => `<button class="pay-btn ${forma === f.id ? "on" : ""}" data-forma="${f.id}">${U.icon(f.icon)}<span>${tot < 0 && f.id === "debito" ? "Estorno débito" : tot < 0 && f.id === "credito" ? "Estorno crédito" : f.curto}</span></button>`).join("")}</div>
            <div class="form-grid mt" style="grid-template-columns:1fr ${forma === "credito" ? "120px" : ""}">
              <label class="field">Valor (R$)<input class="input input--lg num" id="pgValor" inputmode="decimal" value="${U.num2(Math.abs(tot < 0 ? tot : forma === "vale" ? Math.min(r, credito) : r))}"></label>
              ${forma === "credito" ? `<label class="field">Parcelas<select class="input input--lg" id="pgParc">${Array.from({ length: cfg.parcelasMax }, (_, i) => `<option value="${i + 1}">${i + 1}x</option>`).join("")}</select></label>` : ""}
            </div>
            ${forma === "fiado" && !car.clienteId ? `<div class="alert alert--warn mt">Escolha a cliente para vender no crediário. <button class="linkbtn" data-pgcli>Escolher cliente</button></div>` : ""}
            ${forma === "fiado" && car.clienteId ? `<div class="alert alert--info mt">Fica anotado na conta de <b>${U.esc(Loja.nomeCliente(car.clienteId))}</b> (saldo atual ${U.money(Loja.saldoFiado(car.clienteId))}).</div>` : ""}
            ${forma === "vale" && !car.clienteId ? `<div class="alert alert--warn mt">O vale-troca fica no nome da cliente. <button class="linkbtn" data-pgcli>Escolher cliente</button></div>` : ""}
            ${forma === "vale" && car.clienteId ? `<div class="alert alert--info mt">${tot < 0 ? `O valor vira crédito para <b>${U.esc(Loja.nomeCliente(car.clienteId))}</b> usar numa próxima compra.` : `<b>${U.esc(Loja.nomeCliente(car.clienteId))}</b> tem ${U.money(credito)} de vale-troca.`}</div>` : ""}
            <button class="btn btn--primary btn--block mt" id="pgAdd">${tot < 0 ? "Confirmar forma de devolução" : "Adicionar pagamento"} <span class="small" style="opacity:.7">Enter</span></button>
            ${tot < 0 ? "" : `<p class="muted small" style="margin:10px 0 0">Pode dividir: ex. parte no Pix e parte no cartão. ${forma === "dinheiro" ? "Em dinheiro, digite o valor recebido para calcular o troco." : ""}</p>`}`;
          const inp = U.$("#pgValor", mel);
          if (inp) setTimeout(() => { inp.focus(); inp.select(); }, 20);
        };
        const addPg = () => {
          const inp = U.$("#pgValor", mel);
          if (!inp) return;
          let v = U.round2(U.parseMoney(inp.value));
          if (!v) return;
          if ((forma === "fiado" || forma === "vale") && !car.clienteId) { U.toast("Escolha a cliente primeiro.", "bad"); return; }
          if (forma === "vale" && tot > 0) {
            const disp = Loja.creditoVale(car.clienteId) - pags.filter((p) => p.forma === "vale").reduce((s, p) => s + p.valor, 0);
            if (v > disp) { v = U.round2(disp); U.toast(`Vale-troca disponível: ${U.money(disp)}.`, "warn"); }
            if (v <= 0) return;
          }
          if (tot < 0) v = -Math.abs(v);
          else if (forma !== "dinheiro" && v > restante()) { v = restante(); U.toast("Só o dinheiro pode passar do total (para dar troco).", "warn"); }
          const parcelas = forma === "credito" ? +U.$("#pgParc", mel).value : 1;
          const ex = pags.find((p) => p.forma === forma && (p.parcelas || 1) === parcelas);
          if (ex) ex.valor = U.round2(ex.valor + v); else pags.push({ forma, valor: v, parcelas });
          desenhar();
        };
        U.on(mel, "click", "[data-forma]", (e, t) => { forma = t.dataset.forma; desenhar(); });
        U.on(mel, "click", "[data-rmpg]", (e, t) => { pags.splice(+t.dataset.rmpg, 1); desenhar(); });
        U.on(mel, "click", "#pgAdd", addPg);
        U.on(mel, "click", "[data-pgcli]", async () => { await escolherCliente(); desenhar(); });
        mel.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (U.$("#pgValor", mel)) addPg();
          else if (!U.$("#pgOk", mel).disabled) concluir();
        });
        U.$("#pgImprimir", mel).addEventListener("change", (e) => (imprimir = e.target.checked));
        U.$("#pgOk", mel).addEventListener("click", concluir);
        desenhar();
        if (tot === 0) setTimeout(() => U.$("#pgOk", mel).focus(), 30);
      },
    });

    let enviando = false;
    async function concluir() {
      if (enviando) return;
      enviando = true;
      try {
        const venda = await Loja.registrarVenda({
          itens: car.itens, desconto: calcDesconto(), pagamentos: pags, clienteId: car.clienteId, obs: car.obs,
        });
        m.close();
        car = vazio();
        modoDev = false;
        salvar();
        if (imprimir) Loja.imprimirCupom(venda);
        vendaConcluida(venda);
        App.rerender();
      } catch (e) {
        U.toast(e.message, "bad");
      } finally { enviando = false; }
    }
  }

  function vendaConcluida(venda) {
    const cli = venda.clienteId ? Loja.cliente(venda.clienteId) : null;
    U.modal({
      title: `Venda nº ${venda.numero} concluída`,
      body: `<div class="big-total">${venda.troco ? `<div class="bt-lbl">Troco</div><div class="val" style="color:var(--ok)">${U.money(venda.troco)}</div>`
        : `<div class="bt-lbl">${venda.total < 0 ? "Devolvido" : "Total"}</div><div class="val">${U.money(Math.abs(venda.total))}</div>`}</div>`,
      foot: `<button class="btn" data-imp>${U.icon("print")} Imprimir comprovante</button>
        ${cli && cli.telefone ? `<a class="btn" target="_blank" rel="noopener" href="${U.waLink(cli.telefone, Loja.textoWhats(venda))}">${U.icon("whats")} Enviar no WhatsApp de ${U.esc(cli.nome.split(" ")[0])}</a>`
          : `<button class="btn" data-wpp>${U.icon("whats")} Enviar no WhatsApp</button>`}
        <button class="btn btn--brand" data-close autofocus>Nova venda</button>`,
      onOpen: (mel) => {
        U.on(mel, "click", "[data-imp]", () => Loja.imprimirCupom(venda));
        U.on(mel, "click", "[data-wpp]", () => App.enviarWhats(venda));
        setTimeout(() => mel.querySelector(".btn--brand").focus(), 40);
      },
      onClose: () => { const b = U.$("#pdvBusca"); b && b.focus(); },
    });
  }

  function telaCaixaFechado(main) {
    main.innerHTML = `${App.head("Vender")}
      <div class="card" style="max-width:460px"><div class="card__body stack">
        <div class="alert alert--info">${U.icon("lock")} O caixa está fechado. Abra o caixa para começar a vender.</div>
        <label class="field">Dinheiro na gaveta para troco (R$)<input class="input input--lg num" id="fundo" inputmode="decimal" value="0,00"></label>
        <button class="btn btn--brand btn--lg" id="abrir">${U.icon("unlock")} Abrir caixa</button>
      </div></div>`;
    const go = async () => {
      try { await Loja.abrirCaixa(U.parseMoney(U.$("#fundo").value)); U.toast("Caixa aberto. Boas vendas! 💜", "ok"); App.rerender(); }
      catch (e) { U.toast(e.message, "bad"); }
    };
    U.$("#abrir").addEventListener("click", go);
    U.$("#fundo").addEventListener("keydown", (e) => e.key === "Enter" && go());
    setTimeout(() => { U.$("#fundo").focus(); U.$("#fundo").select(); }, 30);
  }

  App.views.vender = {
    render(main) {
      el = main;
      if (!Loja.caixaAberto()) return telaCaixaFechado(main);
      main.innerHTML = `${App.head("Vender", "", `
        <button class="btn ${modoDev ? "btn--primary" : ""}" id="pdvDev" title="F8">${U.icon("swap")} ${modoDev ? "Modo troca/devolução ATIVO" : "Troca / devolução"} <span class="small" style="opacity:.6">F8</span></button>`)}
        <div class="pdv">
          <div class="stack">
            <div class="search"><span>${U.icon("barcode")}</span>
              <input class="input input--lg" id="pdvBusca" placeholder="Bipe o código de barras ou digite o nome, marca ou tom…" autocomplete="off"></div>
            ${Loja.caixaEsquecido() ? `<div class="alert alert--warn">${U.icon("alert")}<div>O caixa aberto é do dia <b>${U.fmtDate(Loja.caixaAberto().abertura)}</b>. <a href="#/caixa">Feche o caixa</a> e abra um novo para separar as vendas de hoje.</div></div>` : ""}
            ${modoDev ? `<div class="alert alert--warn">${U.icon("swap")} <div><b>Modo troca/devolução:</b> os produtos bipados agora <b>voltam para o estoque</b> e são descontadas da venda. Depois desligue (F8) e bipe as peças novas que a cliente vai levar.</div></div>` : ""}
            <div class="card"><div class="pdv__results" id="pdvResultados"></div></div>
            <p class="muted small" style="margin:0">Dica: digite <b>3*código</b> para lançar 3 unidades de uma vez. Atalhos: <b>F2</b> finalizar · <b>F4</b> cliente · <b>F8</b> troca · <b>Esc</b> limpa a busca.</p>
          </div>
          <div class="card cart" id="pdvCarrinho"></div>
        </div>`;
      const busca = U.$("#pdvBusca", main);
      busca.addEventListener("input", U.debounce(desenharResultados, 120));
      busca.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); if (processarBusca(busca.value)) { busca.value = ""; desenharResultados(); } }
        if (e.key === "Escape" && !U.topModal()) { busca.value = ""; desenharResultados(); }
      });
      U.on(main, "click", "[data-add]", (e, t) => { adicionar(t.dataset.add); busca.focus(); });
      U.on(main, "click", "[data-mais]", (e, t) => { const i = car.itens[+t.dataset.mais]; i.qtd += Math.sign(i.qtd); salvar(); desenharCarrinho(); });
      U.on(main, "click", "[data-menos]", (e, t) => {
        const i = car.itens[+t.dataset.menos];
        i.qtd -= Math.sign(i.qtd);
        if (!i.qtd) car.itens.splice(+t.dataset.menos, 1);
        salvar(); desenharCarrinho();
      });
      U.on(main, "click", "[data-rm]", (e, t) => { car.itens.splice(+t.dataset.rm, 1); salvar(); desenharCarrinho(); });
      U.on(main, "click", "[data-preco]", (e, t) => editarPreco(+t.dataset.preco));
      U.on(main, "click", "[data-desc]", editarDesconto);
      U.on(main, "click", "[data-cli]", escolherCliente);
      U.on(main, "click", "[data-semcli]", () => { car.clienteId = null; salvar(); desenharCarrinho(); });
      U.on(main, "click", "[data-limpar]", async () => {
        if (await U.confirm("Tirar todos os produtos desta venda?", { ok: "Limpar", danger: true })) { car = vazio(); salvar(); desenharCarrinho(); busca.focus(); }
      });
      U.on(main, "click", "[data-fim]", finalizar);
      U.$("#pdvDev", main).addEventListener("click", () => { modoDev = !modoDev; App.rerender(); });

      teclas = (e) => {
        if (U.topModal()) return;
        if (e.key === "F2") { e.preventDefault(); finalizar(); }
        else if (e.key === "F4") { e.preventDefault(); escolherCliente(); }
        else if (e.key === "F8") { e.preventDefault(); modoDev = !modoDev; App.rerender(); }
        else if (e.target === document.body && /^[\w\d]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) busca.focus(); // leitor bipou sem foco
      };
      document.addEventListener("keydown", teclas);

      desenharResultados();
      desenharCarrinho();
      setTimeout(() => busca.focus(), 30);
    },
    destroy() { if (teclas) document.removeEventListener("keydown", teclas); teclas = null; },
  };
})();
