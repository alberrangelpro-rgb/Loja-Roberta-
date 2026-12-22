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
    // largura: "a4" (impressora comum) | 80 | 58 (térmica, em mm)
    cupom: { largura: "a4", auto: false, vias: 1 },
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
  /** Peças cadastradas (sem as que estão na lixeira) */
  L.produtos = ({ inativos = false } = {}) =>
    DB.all("produtos").filter((p) => !p.excluidoEm && (inativos || p.ativo !== false)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  /** Peças na lixeira, as excluídas mais recentemente primeiro */
  L.lixeira = () => DB.all("produtos").filter((p) => p.excluidoEm).sort((a, b) => b.excluidoEm.localeCompare(a.excluidoEm));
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
  L.porCodigo = (cod, { lixeira = false } = {}) => {
    cod = String(cod || "").trim().toUpperCase();
    if (!cod) return null;
    for (const p of DB.all("produtos")) {
      if (p.excluidoEm && !lixeira) continue;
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
    const maior = Math.max(0, ...[...usados].filter((c) => /^2\d{7}$/.test(c)).map((c) => +c.slice(1)));
    do { cod = "2" + String(DB.seq("codigo", 1, maior)).padStart(7, "0"); } while (usados.has(cod));
    return cod;
  };
  L.novaRef = () => "MV" + String(DB.seq("ref", 1, Math.max(0, ...DB.all("produtos").map((p) => (/^MV(\d+)$/.exec(p.ref || "") || [])[1] | 0)))).padStart(4, "0");

  L.buscarProdutos = (q, { inativos = false } = {}) => L.produtos({ inativos }).filter((p) =>
    U.match(q, p.nome, p.ref, p.categoria, (p.variantes || []).map((v) => `${v.cor} ${v.codigo} ${v.codigoFornecedor || ""}`).join(" ")));

  /** Manda peças para a lixeira (somem do estoque, do Vender e das buscas; o histórico continua) */
  L.excluirProdutos = async (ids) => {
    const data = U.now();
    const ps = ids.map((id) => DB.get("produtos", id)).filter((p) => p && !p.excluidoEm);
    ps.forEach((p) => { p.excluidoEm = data; });
    await DB.batch(ps.map((p) => ({ c: "produtos", put: p })));
    ps.forEach((p) => L.log("peca_excluida", `${p.nome} (${p.ref || "sem ref."}) foi para a lixeira com ${L.estoqueTotal(p)} un. em estoque`));
    return ps.length;
  };
  L.restaurarProdutos = async (ids) => {
    const ps = ids.map((id) => DB.get("produtos", id)).filter((p) => p && p.excluidoEm);
    ps.forEach((p) => { delete p.excluidoEm; });
    await DB.batch(ps.map((p) => ({ c: "produtos", put: p })));
    ps.forEach((p) => L.log("peca_restaurada", `${p.nome} voltou da lixeira`));
    return ps.length;
  };
  /** Apaga de vez (só peças que já estão na lixeira). Vendas e movimentações antigas guardam nome, cor e tamanho. */
  L.apagarDeVez = async (ids) => {
    const ps = ids.map((id) => DB.get("produtos", id)).filter((p) => p && p.excluidoEm);
    await DB.batch(ps.map((p) => ({ c: "produtos", del: p.id })));
    ps.forEach((p) => L.log("peca_apagada", `${p.nome} (${p.ref || "sem ref."}) foi apagada definitivamente`));
    return ps.length;
  };

  // ---------------- Registro de atividades (auditoria) ----------------
  L.ACOES = {
    peca_excluida: "Peça para a lixeira", peca_restaurada: "Peça restaurada", peca_apagada: "Peça apagada de vez",
    venda_cancelada: "Venda cancelada", estoque: "Estoque alterado", caixa_aberto: "Caixa aberto", caixa_fechado: "Caixa fechado",
    sangria: "Sangria", suprimento: "Suprimento", estorno: "Estorno no caixa", preco_alterado: "Preço alterado na venda",
    desconto: "Desconto na venda", senha: "Senha de gerente", backup_restaurado: "Backup restaurado", dados_apagados: "Dados apagados",
    fiado_recebido: "Fiado recebido",
  };
  L.log = (acao, detalhe) => DB.put("log", { id: U.uid(), data: U.now(), acao, detalhe: String(detalhe || "") }).catch(() => {});
  L.atividades = () => DB.all("log").sort((a, b) => b.data.localeCompare(a.data));

  // ---------------- Senha de gerente ----------------
  const hashSenha = async (pin) => {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("mova-sistema:" + pin));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  };
  L.temSenha = () => !!DB.cfg("geral", {}).senhaHash;
  L.conferirSenha = async (pin) => (await hashSenha(String(pin || ""))) === DB.cfg("geral", {}).senhaHash;
  L.definirSenha = async (pin) => {
    await L.salvarCfg({ senhaHash: pin ? await hashSenha(String(pin)) : null });
    L.log("senha", pin ? "Senha de gerente definida/alterada" : "Senha de gerente removida");
  };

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
    let ord = 0;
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
        id: U.uid(), data, ord: ord++, produtoId: p.id, varianteId: v.id, nome: p.nome, variante: L.descVar(v),
        tipo: it.tipo, qtd: it.qtd, saldo: v.estoque, obs: it.obs || "", vendaId: it.vendaId || null, custo: it.custo || null,
      } });
    }
    alterados.forEach((p) => { p.atualizadoEm = data; ops.unshift({ c: "produtos", put: p }); });
    return ops;
  };
  /**
   * Refaz o estoque de cada variação somando o histórico de movimentações (o "livro" do estoque).
   * Usado pela nuvem: se dois aparelhos venderem a mesma peça ao mesmo tempo, o estoque se corrige sozinho.
   * Retorna os produtos que precisaram de correção (já corrigidos na memória, falta gravar).
   */
  L.recalcularEstoque = (varianteIds) => {
    const alvo = new Set(varianteIds);
    const soma = new Map();
    for (const m of DB.all("movimentos")) if (alvo.has(m.varianteId)) soma.set(m.varianteId, (soma.get(m.varianteId) || 0) + m.qtd);
    const corrigidos = new Map();
    for (const [vid, total] of soma) {
      const achado = L.variante(vid);
      if (!achado || (achado.v.estoque || 0) === total) continue;
      achado.v.estoque = total;
      corrigidos.set(achado.p.id, achado.p);
    }
    return [...corrigidos.values()];
  };

  L.movimentar = async (itens, opts) => {
    await DB.batch(L.opsMovimento(itens, opts));
    // ajustes e saídas manuais ficam no registro de atividades
    const manuais = itens.filter((i) => ["ajuste", "saida"].includes(i.tipo));
    if (manuais.length) L.log("estoque", `${manuais[0].tipo === "saida" ? "Saída" : "Ajuste"} de ${manuais.length} variação(ões), ${manuais.reduce((s, i) => s + i.qtd, 0) > 0 ? "+" : ""}${manuais.reduce((s, i) => s + i.qtd, 0)} peça(s)${manuais[0].obs ? ` — ${manuais[0].obs}` : ""}`);
  };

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
    const cx = { id: U.uid(), numero: DB.seq("caixa", 1, Math.max(0, ...DB.all("caixas").map((c) => c.numero | 0))), abertura: U.now(), fundo: U.round2(fundo), fechamento: null, movimentos: [], obs };
    await DB.put("caixas", cx);
    L.log("caixa_aberto", `Caixa nº ${cx.numero} aberto com ${U.money(cx.fundo)} de troco`);
    return cx;
  };
  /** Caixa aberto num dia anterior (esqueceram de fechar) */
  L.caixaEsquecido = () => {
    const cx = L.caixaAberto();
    return cx && U.dayKey(cx.abertura) !== U.dayKey(new Date()) ? cx : null;
  };
  L.movCaixa = async (tipo, valor, obs) => {
    const cx = L.caixaAberto();
    if (!cx) throw new Error("Abra o caixa primeiro.");
    cx.movimentos.push({ id: U.uid(), data: U.now(), tipo, valor: U.round2(valor), obs: obs || "" });
    await DB.put("caixas", cx);
    L.log(tipo, `${U.money(valor)} no caixa nº ${cx.numero}${obs ? ` — ${obs}` : ""}`);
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
    const sangrias = cx.movimentos.filter((m) => m.tipo === "sangria" || m.tipo === "estorno").reduce((s, m) => s + m.valor, 0);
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
    L.log("caixa_fechado", `Caixa nº ${cx.numero}: vendido ${U.money(r.total)}, esperado ${U.money(r.esperadoDinheiro)}, contado ${U.money(cx.contado)} (diferença ${U.money(cx.diferenca)})`);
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
    for (const it of dados.itens) {
      const a = L.variante(it.varianteId);
      if (!a) throw new Error("Há uma peça que foi apagada do cadastro. Tire-a da venda.");
      if (a.p.excluidoEm) throw new Error(`${a.p.nome} está na lixeira. Restaure a peça ou tire-a da venda.`);
      if (!(U.round2(it.preco) > 0)) throw new Error(`${a.p.nome} (${L.descVar(a.v)}) está sem preço. Clique no valor no carrinho para informar.`);
    }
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
      id: U.uid(), numero: DB.seq("venda", 1, Math.max(0, ...DB.all("vendas").map((v) => v.numero | 0))), data, caixaId: cx.id, clienteId: dados.clienteId || null,
      itens, subtotal, desconto, total, pagamentos: dados.pagamentos.map((p) => ({ ...p, valor: U.round2(p.valor) })),
      troco, status: "concluida", obs: dados.obs || "",
    };
    const movs = itens.map((it) => ({
      varianteId: it.varianteId, qtd: -it.qtd, tipo: it.qtd > 0 ? "venda" : "devolucao",
      obs: `Venda nº ${venda.numero}`, vendaId: venda.id,
    }));
    await DB.batch([{ c: "vendas", put: venda }, ...L.opsMovimento(movs, { data })]);
    for (const it of itens) if (it.precoOriginal && it.preco !== it.precoOriginal)
      L.log("preco_alterado", `Venda nº ${venda.numero}: ${it.nome} ${[it.cor, it.tamanho].filter(Boolean).join(" ")} de ${U.money(it.precoOriginal)} por ${U.money(it.preco)}`);
    if (desconto) L.log("desconto", `Venda nº ${venda.numero}: desconto de ${U.money(desconto)} (${U.pct((desconto / (subtotal || 1)) * 100)})`);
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
    // Venda de um caixa que já foi fechado: o dinheiro devolvido sai do caixa de hoje
    const ops = [{ c: "vendas", put: v }, ...L.opsMovimento(movs)];
    const cxAtual = L.caixaAberto();
    const dinheiro = U.round2(v.pagamentos.filter((p) => p.forma === "dinheiro").reduce((s, p) => s + p.valor, 0) - (v.troco || 0));
    let estorno = null;
    if (v.caixaId !== (cxAtual && cxAtual.id) && dinheiro !== 0 && cxAtual) {
      estorno = { id: U.uid(), data: U.now(), tipo: dinheiro > 0 ? "estorno" : "suprimento", valor: Math.abs(dinheiro), obs: `Cancelamento da venda nº ${v.numero}` };
      cxAtual.movimentos.push(estorno);
      ops.push({ c: "caixas", put: cxAtual });
    }
    await DB.batch(ops);
    L.log("venda_cancelada", `Venda nº ${v.numero} (${U.money(v.total)}) cancelada${motivo ? ` — ${motivo}` : ""}${estorno ? `; ${U.money(estorno.valor)} em dinheiro lançado no caixa de hoje` : ""}`);
    return { estorno, semCaixa: v.caixaId !== (cxAtual && cxAtual.id) && dinheiro !== 0 && !cxAtual, dinheiro };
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
    L.log("fiado_recebido", `${L.nomeCliente(clienteId)}: ${U.money(r.valor)} em ${L.forma(forma).curto}`);
    return r;
  };
  L.comprasCliente = (clienteId) => L.vendas().filter((v) => v.clienteId === clienteId);

  // ---------------- Cupom (comprovante não fiscal) ----------------
  /** Comprovante para impressora comum (folha A4): ocupa meia folha, com espaço para a 2ª via embaixo */
  L.cupomA4HTML = (v, via = "") => {
    const lj = L.cfg().loja;
    const cli = v.clienteId ? L.cliente(v.clienteId) : null;
    const pecas = v.itens.reduce((s, it) => s + it.qtd, 0);
    const vale = v.clienteId && v.pagamentos.some((p) => p.forma === "vale") ? L.creditoVale(v.clienteId) : null;
    const contato = [lj.endereco, lj.cidade].filter(Boolean).join(" · ");
    const contato2 = [lj.telefone, lj.instagram, lj.documento ? `CNPJ/CPF ${lj.documento}` : ""].filter(Boolean).join(" · ");
    return `<div class="recibo">
      <div class="recibo__topo">
        <div><div class="recibo__loja">${U.esc(lj.nome)}</div>
          ${lj.razao ? `<div>${U.esc(lj.razao)}</div>` : ""}${contato ? `<div>${U.esc(contato)}</div>` : ""}${contato2 ? `<div>${U.esc(contato2)}</div>` : ""}</div>
        <div class="recibo__num"><div class="recibo__tit">Comprovante de venda</div><div class="recibo__n">Nº ${v.numero}</div><div>${U.fmtDateTime(v.data)}</div></div>
      </div>
      <div class="recibo__linha"><span>${cli ? `Cliente: <b>${U.esc(cli.nome)}</b>${cli.telefone ? ` · ${U.esc(cli.telefone)}` : ""}` : "&nbsp;"}</span><span class="recibo__aviso">Não é documento fiscal</span></div>
      ${v.status === "cancelada" ? `<div class="recibo__cancelada">VENDA CANCELADA</div>` : ""}
      <table class="recibo__itens"><thead><tr><th>Peça</th><th>Cor / tamanho</th><th class="r">Qtd.</th><th class="r">Unitário</th><th class="r">Total</th></tr></thead><tbody>
        ${v.itens.map((it) => `<tr><td>${U.esc(it.nome)}${it.qtd < 0 ? " <b>(devolução)</b>" : ""}</td><td>${U.esc([it.cor, it.tamanho].filter(Boolean).join(" · "))}</td>
          <td class="r">${it.qtd}</td><td class="r">${U.money(it.preco)}</td><td class="r">${U.money(it.qtd * it.preco)}</td></tr>`).join("")}
      </tbody></table>
      <div class="recibo__baixo">
        <div class="recibo__pags"><div class="recibo__sub">Pagamento</div>
          ${v.pagamentos.map((p) => `<div>${U.esc(p.valor < 0 ? (p.forma === "vale" ? "Vale-troca gerado" : `Devolvido (${L.forma(p.forma).curto})`) : L.forma(p.forma).nome)}${p.parcelas > 1 ? ` em ${p.parcelas}x` : ""}: <b>${U.money(Math.abs(p.valor))}</b></div>`).join("")}
          ${v.troco ? `<div>Troco: <b>${U.money(v.troco)}</b></div>` : ""}
          ${vale != null ? `<div>Saldo de vale-troca: <b>${U.money(vale)}</b></div>` : ""}</div>
        <table class="recibo__tot">
          <tr><td>${pecas} peça(s) · Subtotal</td><td class="r">${U.money(v.subtotal)}</td></tr>
          ${v.desconto ? `<tr><td>Desconto</td><td class="r">− ${U.money(v.desconto)}</td></tr>` : ""}
          <tr class="recibo__total"><td>${v.total < 0 ? "A devolver" : "Total"}</td><td class="r">${U.money(Math.abs(v.total))}</td></tr>
        </table>
      </div>
      ${v.obs ? `<div class="recibo__obs">${U.esc(v.obs)}</div>` : ""}
      <div class="recibo__rodape"><span>${U.esc(lj.rodape)}</span>${via ? `<span class="recibo__via">${via}</span>` : ""}</div>
    </div>`;
  };

  L.cupomHTML = (v) => {
    const c = L.cfg();
    if (c.cupom.largura === "a4") return L.cupomA4HTML(v);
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
    if (c.cupom.largura === "a4") {
      // 1 via = meia folha; 2 vias = via da loja e via da cliente na mesma folha, com linha de corte
      const html = vias > 1 ? `${L.cupomA4HTML(v, "Via da loja")}<div class="recibo__corte">✂ corte aqui</div>${L.cupomA4HTML(v, "Via da cliente")}` : L.cupomA4HTML(v);
      U.print(html, "size: A4; margin: 12mm");
      return;
    }
    const html = Array.from({ length: vias }, () => L.cupomHTML(v)).join('<div style="page-break-after:always"></div>');
    U.print(html, `size: ${c.cupom.largura}mm auto; margin: 0`);
  };

  /** Texto do comprovante para mandar no WhatsApp */
  L.textoWhats = (v) => {
    const lj = L.cfg().loja;
    const cli = v.clienteId ? L.cliente(v.clienteId) : null;
    const vale = v.clienteId && v.pagamentos.some((p) => p.forma === "vale") ? L.creditoVale(v.clienteId) : null;
    return `*${lj.nome}*\n${cli ? `Oi, ${cli.nome.split(" ")[0]}! ` : ""}Segue o comprovante da sua compra 💜\n\n` +
      `*Venda nº ${v.numero}* — ${U.fmtDateTime(v.data)}${v.status === "cancelada" ? " (CANCELADA)" : ""}\n` +
      v.itens.map((i) => `${i.qtd}x ${i.nome} ${[i.cor, i.tamanho].filter(Boolean).join(" ")}${i.qtd < 0 ? " (devolução)" : ""} — ${U.money(i.qtd * i.preco)}`).join("\n") +
      (v.desconto ? `\nDesconto: −${U.money(v.desconto)}` : "") +
      `\n*${v.total < 0 ? "A devolver" : "Total"}: ${U.money(Math.abs(v.total))}*\n` +
      v.pagamentos.map((p) => `${p.valor < 0 ? (p.forma === "vale" ? "Vale-troca gerado" : `Devolvido (${L.forma(p.forma).curto})`) : L.forma(p.forma).nome}${p.parcelas > 1 ? ` ${p.parcelas}x` : ""}: ${U.money(Math.abs(p.valor))}`).join("\n") +
      (v.troco ? `\nTroco: ${U.money(v.troco)}` : "") +
      (vale != null ? `\nSaldo de vale-troca: ${U.money(vale)}` : "") +
      `\n\n${lj.rodape}${lj.instagram ? `\n${lj.instagram}` : ""}\n_Comprovante não fiscal_`;
  };

  // ---------------- Backup ----------------
  L.diasSemBackup = () => {
    const ult = DB.cfg("ultimoBackup", null);
    if (!ult) return DB.count("vendas") || DB.count("produtos") ? Infinity : 0;
    return Math.floor((Date.now() - new Date(ult).getTime()) / 86400000);
  };
  /** Baixa o backup como arquivo (vai para a pasta Downloads) */
  L.downloadBackup = () => {
    const d = new Date();
    U.download(`backup-mova-${U.dayKey(d)}-${U.pad(d.getHours())}h${U.pad(d.getMinutes())}.json`, JSON.stringify(DB.exportar()));
    DB.setCfg("ultimoBackup", U.now());
  };

  // ---- Backup automático numa pasta do computador (ex.: pasta do Google Drive) ----
  L.podePasta = () => typeof window.showDirectoryPicker === "function";
  L.pastaBackup = () => DB.cfg("local:pastaBackup", null);
  L.escolherPastaBackup = async () => {
    const h = await window.showDirectoryPicker({ id: "mova-backup", mode: "readwrite" });
    await DB.setCfg("local:pastaBackup", h);
    await L.salvarNaPasta({ pedir: true });
    return h;
  };
  L.pararPastaBackup = () => DB.setCfg("local:pastaBackup", null);
  /** "granted" | "prompt" | "denied" | null (sem pasta) */
  L.permissaoPasta = async () => {
    const h = L.pastaBackup();
    if (!h) return null;
    try { return await h.queryPermission({ mode: "readwrite" }); } catch { return "denied"; }
  };
  /** Grava o backup do dia na pasta (um arquivo por dia, atualizado a cada mudança). pedir: pode abrir o pedido de permissão (precisa de clique). */
  L.salvarNaPasta = async ({ pedir = false } = {}) => {
    const h = L.pastaBackup();
    if (!h) return null;
    let perm = await h.queryPermission({ mode: "readwrite" });
    if (perm !== "granted" && pedir) perm = await h.requestPermission({ mode: "readwrite" });
    if (perm !== "granted") return null;
    const nome = `backup-mova-${U.dayKey(new Date())}.json`;
    const fh = await h.getFileHandle(nome, { create: true });
    const w = await fh.createWritable();
    await w.write(JSON.stringify(DB.exportar()));
    await w.close();
    await DB.setCfg("ultimoBackup", U.now());
    return nome;
  };
  /** Backup pelo botão: na pasta escolhida (se tiver) ou baixando o arquivo */
  L.baixarBackup = async () => {
    if (L.pastaBackup()) {
      try {
        const nome = await L.salvarNaPasta({ pedir: true });
        if (nome) { U.toast(`Backup salvo na pasta "${L.pastaBackup().name}" (${nome}).`, "ok"); return; }
      } catch (e) { console.warn(e); }
      U.toast("Não consegui gravar na pasta de backup — baixando o arquivo.", "warn");
    }
    L.downloadBackup();
  };

  window.Loja = L;
})();
