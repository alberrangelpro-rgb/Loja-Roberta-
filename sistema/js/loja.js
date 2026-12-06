/* =====================================================================
   Regras da loja: produtos/variantes, estoque, vendas, caixa, clientes.
   As telas (views) usam só estas funções para mexer nos dados.
   ===================================================================== */
(function () {
  const L = {};

  // ---------------- Configurações ----------------
  L.FORMAS = [
    { id: "dinheiro", nome: "Dinheiro", curto: "Dinheiro", icon: "cash" },
    { id: "pix", nome: "Pix", curto: "Pix", icon: "pix" },
    { id: "debito", nome: "Cartão de débito", curto: "Débito", icon: "card" },
    { id: "credito", nome: "Cartão de crédito", curto: "Crédito", icon: "card" },
    { id: "fiado", nome: "Crediário (fiado)", curto: "Fiado", icon: "note" },
    { id: "vale", nome: "Vale-troca", curto: "Vale-troca", icon: "gift" },
  ];
  L.forma = (id) => L.FORMAS.find((f) => f.id === id) || { id, nome: id, curto: id };

  const PADRAO = {
    loja: {
      nome: "mova. action",
      razao: "",
      documento: "",
      endereco: "",
      cidade: "",
      telefone: "(88) 99453-2797",
      instagram: "@movaactiion",
      rodape: "Obrigada pela preferência! Trocas em até 30 dias com a etiqueta e este comprovante.",
    },
    cupom: { largura: 80, auto: false, vias: 1 },
    taxas: { dinheiro: 0, pix: 0, debito: 1.5, credito: 3.2, creditoParcelado: 4.9, fiado: 0 },
    parcelasMax: 6,
    tamanhos: ["PP", "P", "M", "G", "GG", "U"],
    categorias: ["Legging", "Short", "Top", "Cropped", "Regata", "Macacão", "Macaquinho", "Conjunto", "Blusa", "Camiseta", "Jaqueta", "Acessório"],
    permitirNegativo: true,
    estoqueMinimo: 1,
  };
  L.cfg = () => {
    const c = DB.cfg("geral", {});
    return {
      ...PADRAO, ...c,
      loja: { ...PADRAO.loja, ...(c.loja || {}) },
      cupom: { ...PADRAO.cupom, ...(c.cupom || {}) },
      taxas: { ...PADRAO.taxas, ...(c.taxas || {}) },
    };
  };
  L.salvarCfg = (parcial) => DB.setCfg("geral", { ...DB.cfg("geral", {}), ...parcial });

  // ---------------- Produtos e variantes ----------------
  L.produtos = ({ inativos = false } = {}) =>
    DB.all("produtos").filter((p) => inativos || p.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  L.produto = (id) => DB.get("produtos", id);

  const ORD_TAM = ["RN", "PP", "P", "M", "G", "GG", "XG", "XGG", "EG", "EGG", "G1", "G2", "G3", "U", "ÚNICO"];
  L.ordTam = (a, b) => {
    const ia = ORD_TAM.indexOf(String(a).toUpperCase()), ib = ORD_TAM.indexOf(String(b).toUpperCase());
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return String(a).localeCompare(String(b), "pt-BR", { numeric: true });
  };
  L.variantesOrdenadas = (p) => [...(p.variantes || [])].sort((a, b) =>
    (a.cor || "").localeCompare(b.cor || "", "pt-BR") || L.ordTam(a.tamanho, b.tamanho));
  /** Agrupa variantes por cor: [{cor, vars:[...]}] */
  L.grade = (p) => {
    const m = new Map();
    for (const v of L.variantesOrdenadas(p)) {
      const k = v.cor || "";
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(v);
    }
    return [...m.entries()].map(([cor, vars]) => ({ cor, vars }));
  };
  L.precoVar = (p, v) => (v && v.preco ? v.preco : p.preco) || 0;
  L.custoVar = (p, v) => (v && v.custo ? v.custo : p.custo) || 0;
  L.estoqueTotal = (p) => (p.variantes || []).reduce((s, v) => s + (v.estoque || 0), 0);
  L.minimo = (p, v) => (v.minimo ?? p.minimo ?? L.cfg().estoqueMinimo) || 0;
  L.descVar = (v) => [v.cor, v.tamanho].filter(Boolean).join(" · ");

  /** Acha {p, v} pela id da variante */
  L.variante = (varId) => {
    for (const p of DB.all("produtos")) {
      const v = (p.variantes || []).find((x) => x.id === varId);
      if (v) return { p, v };
    }
    return null;
  };
  /** Acha {p, v} pelo código de barras / código da variante */
  L.porCodigo = (cod) => {
    cod = String(cod || "").trim().toUpperCase();
    if (!cod) return null;
    for (const p of DB.all("produtos")) {
      const v = (p.variantes || []).find((x) => String(x.codigo || "").toUpperCase() === cod || String(x.codigoFornecedor || "").toUpperCase() === cod);
      if (v) return { p, v };
    }
    return null;
  };
  /** Gera código de barras interno único: 8 dígitos começando com 2 */
  L.novoCodigo = () => {
    const usados = new Set();
    DB.all("produtos").forEach((p) => (p.variantes || []).forEach((v) => usados.add(String(v.codigo))));
    let cod;
    do { cod = "2" + String(DB.seq("codigo")).padStart(7, "0"); } while (usados.has(cod));
    return cod;
  };
  L.novaRef = () => "MV" + String(DB.seq("ref")).padStart(4, "0");

  L.buscarProdutos = (q, { inativos = false } = {}) => L.produtos({ inativos }).filter((p) =>
    U.match(q, p.nome, p.ref, p.categoria, (p.variantes || []).map((v) => `${v.cor} ${v.codigo} ${v.codigoFornecedor || ""}`).join(" ")));

  // ---------------- Estoque ----------------
  L.TIPOS_MOV = {
    entrada: { nome: "Entrada", badge: "ok" },
    saida: { nome: "Saída", badge: "warn" },
    ajuste: { nome: "Ajuste/inventário", badge: "info" },
    venda: { nome: "Venda", badge: "" },
    devolucao: { nome: "Devolução/troca", badge: "ok" },
    cancelamento: { nome: "Venda cancelada", badge: "bad" },
    cadastro: { nome: "Estoque inicial", badge: "ok" },
  };
  /**
   * Monta as operações de banco para movimentar estoque.
   * itens: [{varianteId, qtd (+ entra / − sai), tipo, obs, vendaId, custo}]
   * Retorna lista de ops para DB.batch (produtos alterados + movimentos).
   */
  L.opsMovimento = (itens, { data = U.now() } = {}) => {
    const alterados = new Map();
    const ops = [];
    for (const it of itens) {
      if (!it.qtd) continue;
      const achado = L.variante(it.varianteId);
      if (!achado) continue;
      const p = alterados.get(achado.p.id) || achado.p;
      const v = p.variantes.find((x) => x.id === it.varianteId);
      v.estoque = (v.estoque || 0) + it.qtd;
      if (it.custo) v.custo = it.custo;
      alterados.set(p.id, p);
      ops.push({ c: "movimentos", put: {
        id: U.uid(), data, produtoId: p.id, varianteId: v.id, nome: p.nome, variante: L.descVar(v),
        tipo: it.tipo, qtd: it.qtd, saldo: v.estoque, obs: it.obs || "", vendaId: it.vendaId || null, custo: it.custo || null,
      } });
    }
    alterados.forEach((p) => { p.atualizadoEm = data; ops.unshift({ c: "produtos", put: p }); });
    return ops;
  };
  L.movimentar = (itens, opts) => DB.batch(L.opsMovimento(itens, opts));

  L.estoqueBaixo = () => {
    // Só avisa de peças que já tiveram estoque alguma vez (evita lista cheia de itens recém-cadastrados zerados)
    const comHistorico = new Set(DB.all("movimentos").map((m) => m.varianteId));
    const out = [];
    for (const p of L.produtos()) for (const v of p.variantes || []) {
      const min = L.minimo(p, v);
      if ((v.estoque || 0) <= min && comHistorico.has(v.id)) out.push({ p, v, min });
    }
    return out.sort((a, b) => (a.v.estoque || 0) - (b.v.estoque || 0));
  };

  L.valorEstoque = () => {
    let pecas = 0, custo = 0, venda = 0;
    for (const p of L.produtos()) for (const v of p.variantes || []) {
      const q = Math.max(0, v.estoque || 0);
      pecas += q; custo += q * L.custoVar(p, v); venda += q * L.precoVar(p, v);
    }
    return { pecas, custo, venda };
  };

  // ---------------- Caixa ----------------
  L.caixaAberto = () => DB.all("caixas").find((c) => !c.fechamento) || null;
  L.caixas = () => DB.all("caixas").sort((a, b) => b.abertura.localeCompare(a.abertura));
  L.abrirCaixa = async (fundo, obs = "") => {
    if (L.caixaAberto()) throw new Error("Já existe um caixa aberto.");
    const cx = { id: U.uid(), numero: DB.seq("caixa"), abertura: U.now(), fundo: U.round2(fundo), fechamento: null, movimentos: [], obs };
    await DB.put("caixas", cx);
    return cx;
  };
  L.movCaixa = async (tipo, valor, obs) => {
    const cx = L.caixaAberto();
    if (!cx) throw new Error("Abra o caixa primeiro.");
    cx.movimentos.push({ id: U.uid(), data: U.now(), tipo, valor: U.round2(valor), obs: obs || "" });
    await DB.put("caixas", cx);
  };
  /** Resumo de um caixa: totais por forma, vendas, sangrias, dinheiro esperado na gaveta */
  L.resumoCaixa = (cx) => {
    const vendas = DB.all("vendas").filter((v) => v.caixaId === cx.id);
    const validas = vendas.filter((v) => v.status !== "cancelada");
    const porForma = {};
    L.FORMAS.forEach((f) => (porForma[f.id] = 0));
    let troco = 0, total = 0, pecas = 0;
    for (const v of validas) {
      total += v.total;
      troco += v.troco || 0;
      for (const pg of v.pagamentos) porForma[pg.forma] = (porForma[pg.forma] || 0) + pg.valor;
      for (const it of v.itens) pecas += it.qtd;
    }
    const receb = DB.all("recebimentos").filter((r) => r.caixaId === cx.id);
    const recebPorForma = {};
    receb.forEach((r) => (recebPorForma[r.forma] = (recebPorForma[r.forma] || 0) + r.valor));
    const suprimentos = cx.movimentos.filter((m) => m.tipo === "suprimento").reduce((s, m) => s + m.valor, 0);
    const sangrias = cx.movimentos.filter((m) => m.tipo === "sangria").reduce((s, m) => s + m.valor, 0);
    const dinheiroVendas = (porForma.dinheiro || 0) - troco;
    const esperadoDinheiro = U.round2(cx.fundo + dinheiroVendas + (recebPorForma.dinheiro || 0) + suprimentos - sangrias);
    return {
      vendas: validas, canceladas: vendas.length - validas.length, total: U.round2(total), pecas,
      porForma, troco, recebPorForma, recebimentos: receb, suprimentos, sangrias, dinheiroVendas, esperadoDinheiro,
      ticket: validas.length ? total / validas.length : 0,
    };
  };
  L.fecharCaixa = async (contado, obs) => {
    const cx = L.caixaAberto();
    if (!cx) throw new Error("Nenhum caixa aberto.");
    const r = L.resumoCaixa(cx);
    cx.fechamento = U.now();
    cx.contado = U.round2(contado);
    cx.esperado = r.esperadoDinheiro;
    cx.diferenca = U.round2(contado - r.esperadoDinheiro);
    cx.totalVendas = r.total;
    cx.obsFechamento = obs || "";
    await DB.put("caixas", cx);
    return cx;
  };

  // ---------------- Vendas ----------------
  /**
   * venda: { itens:[{varianteId, qtd, preco}], desconto, pagamentos:[{forma, valor, parcelas}], clienteId, obs }
   */
  L.registrarVenda = async (dados) => {
    const cx = L.caixaAberto();
    if (!cx) throw new Error("Abra o caixa antes de vender.");
    const data = U.now();
    const itens = dados.itens.map((it) => {
      const { p, v } = L.variante(it.varianteId);
      return {
        produtoId: p.id, varianteId: v.id, nome: p.nome, ref: p.ref || "", categoria: p.categoria || "",
        cor: v.cor || "", tamanho: v.tamanho || "", codigo: v.codigo || "",
        qtd: it.qtd, preco: U.round2(it.preco), precoOriginal: L.precoVar(p, v), custo: L.custoVar(p, v),
      };
    });
    const subtotal = U.round2(itens.reduce((s, it) => s + it.qtd * it.preco, 0));
    const desconto = U.round2(dados.desconto || 0);
    const total = U.round2(subtotal - desconto);
    const pago = U.round2(dados.pagamentos.reduce((s, p) => s + p.valor, 0));
    const troco = total >= 0 ? U.round2(Math.max(0, pago - total)) : 0;
    if (total >= 0 && pago + 0.004 < total) throw new Error("Pagamento menor que o total.");
    if (dados.pagamentos.some((p) => p.forma === "fiado") && !dados.clienteId) throw new Error("Para vender no crediário, escolha a cliente.");
    if (dados.pagamentos.some((p) => p.forma === "vale")) {
      if (!dados.clienteId) throw new Error("Para usar ou gerar vale-troca, escolha a cliente.");
      const usado = dados.pagamentos.filter((p) => p.forma === "vale" && p.valor > 0).reduce((s, p) => s + p.valor, 0);
      if (usado > L.creditoVale(dados.clienteId) + 0.004) throw new Error("O vale-troca da cliente não cobre esse valor.");
    }
    const venda = {
      id: U.uid(), numero: DB.seq("venda"), data, caixaId: cx.id, clienteId: dados.clienteId || null,
      itens, subtotal, desconto, total, pagamentos: dados.pagamentos.map((p) => ({ ...p, valor: U.round2(p.valor) })),
      troco, status: "concluida", obs: dados.obs || "",
    };
    const movs = itens.map((it) => ({
      varianteId: it.varianteId, qtd: -it.qtd, tipo: it.qtd > 0 ? "venda" : "devolucao",
      obs: `Venda nº ${venda.numero}`, vendaId: venda.id,
    }));
    await DB.batch([{ c: "vendas", put: venda }, ...L.opsMovimento(movs, { data })]);
    return venda;
  };
  L.cancelarVenda = async (id, motivo) => {
    const v = DB.get("vendas", id);
    if (!v || v.status === "cancelada") return;
    v.status = "cancelada";
    v.canceladaEm = U.now();
    v.motivoCancelamento = motivo || "";
    const movs = v.itens.filter((it) => L.variante(it.varianteId)).map((it) => ({
      varianteId: it.varianteId, qtd: it.qtd, tipo: "cancelamento", obs: `Cancelamento da venda nº ${v.numero}`, vendaId: v.id,
    }));
    await DB.batch([{ c: "vendas", put: v }, ...L.opsMovimento(movs)]);
  };
  L.vendas = () => DB.all("vendas").sort((a, b) => b.data.localeCompare(a.data));
  L.vendasPeriodo = (ini, fim, { canceladas = false } = {}) => {
    const a = ini.toISOString(), b = fim.toISOString();
    return L.vendas().filter((v) => v.data >= a && v.data <= b && (canceladas || v.status !== "cancelada"));
  };
  L.taxaPagamento = (pg) => {
    const t = L.cfg().taxas;
    if (pg.forma === "credito") return (pg.parcelas > 1 ? t.creditoParcelado : t.credito) / 100 * pg.valor;
    return ((t[pg.forma] || 0) / 100) * pg.valor;
  };

  // ---------------- Clientes ----------------
  L.clientes = () => DB.all("clientes").sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  L.cliente = (id) => DB.get("clientes", id);
  L.nomeCliente = (id) => (id && DB.get("clientes", id) ? DB.get("clientes", id).nome : "");
  L.saldoFiado = (clienteId) => {
    let deve = 0;
    for (const v of DB.all("vendas")) {
      if (v.clienteId !== clienteId || v.status === "cancelada") continue;
      for (const p of v.pagamentos) if (p.forma === "fiado") deve += p.valor;
    }
    for (const r of DB.all("recebimentos")) if (r.clienteId === clienteId) deve -= r.valor;
    return U.round2(deve);
  };
  /** Crédito de vale-troca da cliente (gerado em devoluções, usado em compras) */
  L.creditoVale = (clienteId) => {
    let c = 0;
    for (const v of DB.all("vendas")) {
      if (v.clienteId !== clienteId || v.status === "cancelada") continue;
      for (const p of v.pagamentos) if (p.forma === "vale") c -= p.valor;
    }
    return U.round2(c);
  };
  L.receberFiado = async (clienteId, valor, forma) => {
    const cx = L.caixaAberto();
    const r = { id: U.uid(), data: U.now(), clienteId, valor: U.round2(valor), forma, caixaId: cx ? cx.id : null };
    await DB.put("recebimentos", r);
    return r;
  };
  L.comprasCliente = (clienteId) => L.vendas().filter((v) => v.clienteId === clienteId);

  // ---------------- Cupom (comprovante não fiscal) ----------------
  L.cupomHTML = (v) => {
    const c = L.cfg();
    const lj = c.loja;
    const cli = v.clienteId ? L.cliente(v.clienteId) : null;
    const linhas = v.itens.map((it) => `
      <tr><td colspan="2">${U.esc(it.nome)}${it.cor || it.tamanho ? ` <span>${U.esc([it.cor, it.tamanho].filter(Boolean).join(" "))}</span>` : ""}${it.qtd < 0 ? " <b>(DEVOLUÇÃO)</b>" : ""}</td></tr>
      <tr><td>&nbsp;&nbsp;${it.qtd} x ${U.num2(it.preco)}</td><td class="r">${U.num2(it.qtd * it.preco)}</td></tr>`).join("");
    const pags = v.pagamentos.map((p) => {
      const nome = p.valor < 0 ? (p.forma === "vale" ? "Vale-troca gerado" : `Devolvido (${L.forma(p.forma).curto})`) : L.forma(p.forma).nome;
      return `<tr><td>${U.esc(nome)}${p.parcelas > 1 ? ` ${p.parcelas}x` : ""}</td><td class="r">${U.num2(Math.abs(p.valor))}</td></tr>`;
    }).join("");
    const vale = v.clienteId && v.pagamentos.some((p) => p.forma === "vale") ? L.creditoVale(v.clienteId) : null;
    const pecas = v.itens.reduce((s, it) => s + it.qtd, 0);
    return `<div class="cupom" style="width:${c.cupom.largura === 58 ? 48 : 72}mm;padding:2mm ${c.cupom.largura === 58 ? 2 : 4}mm">
      <div class="c loja">${U.esc(lj.nome)}</div>
      ${lj.razao ? `<div class="c">${U.esc(lj.razao)}</div>` : ""}
      ${lj.documento ? `<div class="c">CNPJ/CPF ${U.esc(lj.documento)}</div>` : ""}
      ${lj.endereco ? `<div class="c">${U.esc(lj.endereco)}</div>` : ""}
      ${lj.cidade ? `<div class="c">${U.esc(lj.cidade)}</div>` : ""}
      ${lj.telefone || lj.instagram ? `<div class="c">${U.esc([lj.telefone, lj.instagram].filter(Boolean).join(" · "))}</div>` : ""}
      <hr><div class="c b">COMPROVANTE DE VENDA<br>NÃO É DOCUMENTO FISCAL</div><hr>
      <table><tr><td>Venda nº ${v.numero}</td><td class="r">${U.fmtDateTime(v.data)}</td></tr></table>
      ${cli ? `<div>Cliente: ${U.esc(cli.nome)}</div>` : ""}
      ${v.status === "cancelada" ? `<div class="c b big">*** VENDA CANCELADA ***</div>` : ""}
      <hr><table>${linhas}</table><hr>
      <table>
        <tr><td>Peças</td><td class="r">${pecas}</td></tr>
        <tr><td>Subtotal</td><td class="r">${U.num2(v.subtotal)}</td></tr>
        ${v.desconto ? `<tr><td>Desconto</td><td class="r">-${U.num2(v.desconto)}</td></tr>` : ""}
        <tr class="b big"><td>${v.total < 0 ? "A DEVOLVER" : "TOTAL"}</td><td class="r">R$ ${U.num2(Math.abs(v.total))}</td></tr>
      </table><hr>
      <table>${pags}${v.troco ? `<tr><td>Troco</td><td class="r">${U.num2(v.troco)}</td></tr>` : ""}</table>
      ${vale != null ? `<div>Saldo de vale-troca: R$ ${U.num2(vale)}</div>` : ""}
      ${v.obs ? `<hr><div>${U.esc(v.obs)}</div>` : ""}
      <hr><div class="c">${U.esc(lj.rodape)}</div>
      <div class="c" style="margin-top:4mm">.</div>
    </div>`;
  };
  L.imprimirCupom = (v) => {
    const c = L.cfg();
    const vias = Math.max(1, c.cupom.vias || 1);
    const html = Array.from({ length: vias }, () => L.cupomHTML(v)).join('<div style="page-break-after:always"></div>');
    U.print(html, `size: ${c.cupom.largura}mm auto; margin: 0`);
  };

  // ---------------- Backup ----------------
  L.diasSemBackup = () => {
    const ult = DB.cfg("ultimoBackup", null);
    if (!ult) return DB.count("vendas") || DB.count("produtos") ? Infinity : 0;
    return Math.floor((Date.now() - new Date(ult).getTime()) / 86400000);
  };
  L.baixarBackup = () => {
    const d = new Date();
    U.download(`backup-mova-${U.dayKey(d)}-${U.pad(d.getHours())}h${U.pad(d.getMinutes())}.json`, JSON.stringify(DB.exportar()));
    DB.setCfg("ultimoBackup", U.now());
  };

  window.Loja = L;
})();
