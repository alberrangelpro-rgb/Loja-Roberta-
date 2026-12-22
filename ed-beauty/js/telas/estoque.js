/* =====================================================================
   Produtos e estoque (cosméticos): cadastro com variações (tom/cor ×
   tamanho/volume), validade e lote, entrada de mercadoria com rateio de
   frete/impostos, ajuste de contagem, saídas e histórico
   ===================================================================== */
(function () {
  const filtro = { q: "", cat: "", situacao: "", inativos: false, aba: "produtos", movQ: "", movTipo: "", val: "60" };
  const marcadas = new Set(); // produtos selecionados na lista (ações em massa)
  const marcadasLix = new Set(); // produtos selecionados na lixeira

  // ------------------------------------------------------------------
  // Excluir (lixeira), restaurar e apagar de vez
  // ------------------------------------------------------------------
  async function excluirPecas(ids, { depois } = {}) {
    const ps = ids.map((id) => Loja.produto(id)).filter((p) => p && !p.excluidoEm);
    if (!ps.length) return false;
    if (!(await App.autorizar("excluir produtos"))) return false;
    const un = ps.reduce((s, p) => s + Math.max(0, Loja.estoqueTotal(p)), 0);
    const nomes = ps.length === 1 ? `<b>${U.esc(ps[0].nome)}</b>` : `<b>${ps.length} produtos</b>`;
    const msg = `Excluir ${nomes}?<br><br>${un ? `⚠️ ${ps.length === 1 ? "Ele ainda tem" : "Eles ainda têm"} <b>${un} un. em estoque</b>, que deixam de contar no estoque.<br><br>` : ""}
      ${ps.length === 1 ? "O produto vai" : "Os produtos vão"} para a <b>Lixeira</b>: some${ps.length === 1 ? "" : "m"} do estoque, do Vender e das etiquetas.
      As vendas antigas continuam no histórico. Dá para restaurar pela aba Lixeira.`;
    if (!(await U.confirm(msg, { title: "Excluir produto" + (ps.length > 1 ? "s" : ""), ok: "Excluir", danger: true }))) return false;
    const n = await Loja.excluirProdutos(ps.map((p) => p.id));
    ps.forEach((p) => marcadas.delete(p.id));
    U.toast(n === 1 ? `${ps[0].nome} foi para a lixeira.` : `${n} produtos foram para a lixeira.`, "", {
      texto: "Desfazer", fn: async () => { await Loja.restaurarProdutos(ps.map((p) => p.id)); U.toast("Exclusão desfeita.", "ok"); App.rerender(); },
    });
    if (depois) depois(); else App.rerender();
    return true;
  }
  async function restaurarPecas(ids) {
    if (!(await App.autorizar("restaurar produtos"))) return;
    const n = await Loja.restaurarProdutos(ids);
    ids.forEach((id) => marcadasLix.delete(id));
    U.toast(n === 1 ? "Produto restaurado — voltou para o estoque com as quantidades que tinha." : `${n} produtos restaurados.`, "ok");
    App.rerender();
  }
  async function apagarDeVez(ids) {
    const ps = ids.map((id) => DB.get("produtos", id)).filter((p) => p && p.excluidoEm);
    if (!ps.length) return;
    if (!(await App.autorizar("apagar produtos definitivamente"))) return;
    const vendidas = ps.filter((p) => DB.all("vendas").some((v) => v.itens.some((i) => i.produtoId === p.id))).length;
    if (!(await U.confirm(`Apagar ${ps.length === 1 ? `<b>${U.esc(ps[0].nome)}</b>` : `<b>${ps.length} produtos</b>`} <b>definitivamente</b>? Isto não dá para desfazer.
      ${vendidas ? `<br><br>${vendidas === 1 && ps.length === 1 ? "Este produto já foi vendido" : `${vendidas} já foram vendidos`}: as vendas antigas continuam nos relatórios e no histórico, mas a ficha do produto e os códigos de barras deixam de existir.` : ""}`,
      { title: "Apagar de vez", ok: "Apagar definitivamente", danger: true }))) return;
    const n = await Loja.apagarDeVez(ps.map((p) => p.id));
    ps.forEach((p) => marcadasLix.delete(p.id));
    U.toast(`${n} produto(s) apagado(s) definitivamente.`);
    App.rerender();
  }
  App.excluirPecas = excluirPecas;

  // ------------------------------------------------------------------
  // Editor de produto
  // ------------------------------------------------------------------
  function editor(prod, { aposSalvar, modelo } = {}) {
    const cfg = Loja.cfg();
    const novo = !prod;
    const p = prod ? JSON.parse(JSON.stringify(prod)) : modelo ? modelo : {
      id: U.uid(), ref: "", nome: "", marca: "", categoria: "", preco: 0, custo: 0, custoExtra: 0, descricao: "", ativo: true, variantes: [], criadoEm: U.now(),
    };
    p.variantes = p.variantes || [];
    const existentes = new Set((prod ? prod.variantes : []).map((v) => v.id));
    const estoqueAoAbrir = new Map((prod ? prod.variantes : []).map((v) => [v.id, v.estoque || 0]));
    const cats = [...new Set([...cfg.categorias, ...DB.all("produtos").map((x) => x.categoria).filter(Boolean)])].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const marcas = [...new Set(DB.all("produtos").map((x) => x.marca).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    let cores = [...new Set(p.variantes.map((v) => v.cor || ""))].filter((c) => c !== "" || p.variantes.some((v) => !v.cor));
    let tams = [...new Set(p.variantes.map((v) => v.tamanho || ""))].filter(Boolean).sort(Loja.ordTam);
    const tamOpc = [...new Set([...cfg.tamanhos, ...tams])];

    const m = U.modal({
      title: novo ? "Novo produto" : "Editar produto",
      size: "xl",
      sticky: true,
      body: `
        <div class="form-grid form-grid-4">
          <label class="field" style="grid-column:span 2">Nome do produto<input class="input" id="pNome" value="${U.esc(p.nome)}" placeholder="Ex.: Base líquida matte" autofocus></label>
          <label class="field">Marca<input class="input" id="pMarca" list="listaMarcas" value="${U.esc(p.marca || "")}" placeholder="Ex.: Ruby Rose">
            <datalist id="listaMarcas">${marcas.map((c) => `<option value="${U.esc(c)}">`).join("")}</datalist></label>
          <label class="field">Categoria<input class="input" id="pCat" list="listaCats" value="${U.esc(p.categoria)}" placeholder="Ex.: Skincare">
            <datalist id="listaCats">${cats.map((c) => `<option value="${U.esc(c)}">`).join("")}</datalist></label>
          <label class="field">Preço de venda (R$)<input class="input num" id="pPreco" inputmode="decimal" value="${p.preco ? U.num2(p.preco) : ""}"></label>
          <label class="field">Custo do produto (R$)<input class="input num" id="pCusto" inputmode="decimal" value="${p.custo ? U.num2(p.custo) : ""}"><span class="hint">quanto pagou por unidade (com frete rateado)</span></label>
          <label class="field">Custo extra por unidade (R$)<input class="input num" id="pExtra" inputmode="decimal" value="${p.custoExtra ? U.num2(p.custoExtra) : ""}" placeholder="0,00"><span class="hint">embalagem, sacola, brinde, laço…</span></label>
          <label class="field">Referência<input class="input" id="pRef" value="${U.esc(p.ref)}" placeholder="automática"></label>
          <div class="full alert alert--info" id="pInfo"></div>
          <label class="field">Estoque mínimo<input class="input num" id="pMin" inputmode="numeric" value="${p.minimo ?? ""}" placeholder="${cfg.estoqueMinimo}"><span class="hint">avisa quando chegar nisso</span></label>
          <label class="field" style="justify-content:center"><span class="check"><input type="checkbox" id="pAtivo" ${p.ativo !== false ? "checked" : ""}> Produto ativo (aparece no Vender)</span></label>
          <label class="field" style="grid-column:span 2">Descrição / observações<input class="input" id="pDesc" value="${U.esc(p.descricao || "")}" placeholder="Tipo de pele, acabamento, fornecedor…"></label>
        </div>

        <h3 class="mt" style="font-size:15px;font-weight:600">Variações <span class="muted small" style="font-weight:400">— só se o produto tiver tons, cores, fragrâncias ou tamanhos diferentes</span></h3>
        <div class="grid grid-2 mt" style="gap:16px">
          <div class="stack" style="gap:8px">
            <div class="row"><input class="input grow" id="novaCor" placeholder="Tom / cor / fragrância e Enter (ex.: 120 Bege médio)"><button class="btn" id="addCor">${U.icon("plus")} Tom</button></div>
            <div class="chips" id="chipsCores"></div>
          </div>
          <div class="stack" style="gap:8px">
            <div class="chips" id="chipsTams"></div>
            <div class="row"><input class="input grow" id="novoTam" placeholder="Outro tamanho/volume (ex.: 250 ml, 1 kg)"><button class="btn" id="addTam">${U.icon("plus")} Tamanho</button></div>
          </div>
        </div>
        <div class="card mt"><div class="table-wrap" id="tabVars"></div></div>
        <p class="muted small">O código de barras interno é criado sozinho. Se o produto já vem com o código de barras do fabricante (EAN, o que vem impresso na caixa), coloque na coluna <b>EAN</b>: aí é só bipar a embalagem, sem precisar de etiqueta.
        Na coluna <b>Estoque</b> digite quantas unidades tem — e, se quiser controlar o vencimento, a <b>validade</b> e o <b>lote</b> delas. Toda mudança fica registrada no histórico.</p>`,
      foot: `${!novo ? `<button class="btn btn--danger" id="excluir" style="margin-right:auto">${U.icon("trash")} Excluir</button>` : ""}
        <button class="btn" data-close>Cancelar</button><button class="btn btn--primary" id="salvar">${U.icon("check")} Salvar produto</button>`,
    });
    const el = m.el;

    const sincronizarGrade = () => {
      // cria variantes que faltam para as combinações cor × tamanho
      const cs = cores.length ? cores : [""];
      const ts = tams.length ? tams : [""];
      for (const c of cs) for (const t of ts) {
        if (!p.variantes.some((v) => (v.cor || "") === c && (v.tamanho || "") === t)) {
          p.variantes.push({ id: U.uid(), cor: c, tamanho: t, codigo: "", estoque: 0, inicial: 0 });
        }
      }
      // remove (só as novas, sem estoque) que saíram da grade
      p.variantes = p.variantes.filter((v) => existentes.has(v.id) || (cs.includes(v.cor || "") && ts.includes(v.tamanho || "")));
    };

    const desenharChips = () => {
      U.$("#chipsCores", el).innerHTML = cores.length ? cores.map((c, i) => `<span class="chip">${U.esc(c || "(sem cor)")}<button class="x" data-rmcor="${i}" title="Tirar cor">×</button></span>`).join("")
        : `<span class="muted small">Sem tons/cores — o produto tem variação única.</span>`;
      U.$("#chipsTams", el).innerHTML = tamOpc.map((t) => `<button class="chip ${tams.includes(t) ? "on" : ""}" data-tam="${U.esc(t)}">${U.esc(t)}</button>`).join("");
    };

    const desenharVars = () => {
      const vs = Loja.variantesOrdenadas(p);
      U.$("#tabVars", el).innerHTML = `<table class="t compact"><thead><tr>
        <th>Tom / cor</th><th>Tamanho</th><th>Código de barras</th><th>EAN (fabricante)</th><th class="num">Preço próprio</th><th class="num">Estoque (qtd.)</th><th>Validade <span class="muted" title="das unidades que estão entrando agora">ⓘ</span></th><th>Lote</th><th></th></tr></thead><tbody>
        ${vs.map((v) => {
          const ex = existentes.has(v.id);
          return `<tr data-v="${v.id}">
            <td><input class="input" data-f="cor" value="${U.esc(v.cor || "")}" placeholder="único" style="width:120px"></td>
            <td><input class="input" data-f="tamanho" value="${U.esc(v.tamanho || "")}" placeholder="—" style="width:80px"></td>
            <td><input class="input mono" data-f="codigo" value="${U.esc(v.codigo || "")}" placeholder="automático" style="width:105px"></td>
            <td><input class="input mono" data-f="codigoFornecedor" value="${U.esc(v.codigoFornecedor || "")}" placeholder="bipe a caixa" style="width:135px"></td>
            <td><input class="input num" data-f="preco" inputmode="decimal" value="${v.preco ? U.num2(v.preco) : ""}" placeholder="igual" style="width:75px"></td>
            <td class="num"><input class="input num" data-f="qtd" inputmode="numeric" value="${ex ? (v.novoEstoque ?? v.estoque ?? 0) : v.inicial || ""}" placeholder="0" style="width:70px"></td>
            <td><input class="input" type="date" data-f="_val" value="${v._val || ""}" style="width:138px">${(() => { const l = Loja.proxValidade(v); return l ? `<div class="muted small">no estoque: ${U.fmtDate(U.fromInputDate(l.validade))}</div>` : ""; })()}</td>
            <td><input class="input" data-f="_lote" value="${U.esc(v._lote || "")}" style="width:72px"></td>
            <td><button class="iconbtn" data-rmvar="${v.id}" title="Remover">${U.icon("trash")}</button></td></tr>`;
        }).join("")}</tbody></table>`;
    };
    const tudo = () => { sincronizarGrade(); desenharChips(); desenharVars(); };
    const info = () => {
      const preco = U.parseMoney(U.$("#pPreco", el).value), custo = U.parseMoney(U.$("#pCusto", el).value), extra = U.parseMoney(U.$("#pExtra", el).value);
      const real = custo + extra, lucro = preco - real;
      U.$("#pInfo", el).innerHTML = !preco ? `${U.icon("sparkle")}<div>Coloque o preço e o custo para ver o lucro de cada unidade vendida.</div>`
        : `${U.icon("sparkle")}<div>Custo real por unidade <b>${U.money(real)}</b>${extra ? ` (${U.money(custo)} + ${U.money(extra)} de extras)` : ""} ·
          lucro por unidade <b>${U.money(lucro)}</b> · margem <b>${U.pct(preco ? (lucro / preco) * 100 : 0)}</b>${real ? ` · markup ${(preco / real).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}×` : ""}
          <span class="muted">(antes das taxas do cartão)</span></div>`;
    };
    ["#pPreco", "#pCusto", "#pExtra"].forEach((id) => U.$(id, el).addEventListener("input", info));
    info();

    const addCor = () => {
      const inp = U.$("#novaCor", el);
      inp.value.split(/[,;]/).map((s) => s.trim()).filter(Boolean).forEach((c) => {
        c = c.charAt(0).toUpperCase() + c.slice(1);
        if (!cores.some((x) => U.norm(x) === U.norm(c))) {
          // se o produto só tinha "sem cor" e nenhuma variante salva, troca
          cores = cores.filter((x) => x !== "" || p.variantes.some((v) => !v.cor && existentes.has(v.id)));
          cores.push(c);
        }
      });
      inp.value = ""; inp.focus(); tudo();
    };
    U.$("#addCor", el).addEventListener("click", addCor);
    U.$("#novaCor", el).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addCor(); } });
    const addTam = () => {
      const inp = U.$("#novoTam", el);
      const t = inp.value.trim();
      if (t && !tamOpc.includes(t)) tamOpc.push(t);
      if (t && !tams.includes(t)) tams.push(t);
      tams.sort(Loja.ordTam); inp.value = ""; tudo();
    };
    U.$("#addTam", el).addEventListener("click", addTam);
    U.$("#novoTam", el).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addTam(); } });
    U.on(el, "click", "[data-tam]", (e, t) => {
      const tam = t.dataset.tam;
      if (tams.includes(tam)) {
        if (p.variantes.some((v) => v.tamanho === tam && existentes.has(v.id))) { U.toast("Esse tamanho já tem estoque salvo. Remova pela lixeira na tabela.", "warn"); return; }
        tams = tams.filter((x) => x !== tam);
      } else { tams.push(tam); tams.sort(Loja.ordTam); }
      tudo();
    });
    U.on(el, "click", "[data-rmcor]", (e, t) => {
      const c = cores[+t.dataset.rmcor];
      if (p.variantes.some((v) => (v.cor || "") === c && existentes.has(v.id))) { U.toast("Esse tom já tem estoque salvo. Remova pela lixeira na tabela.", "warn"); return; }
      cores.splice(+t.dataset.rmcor, 1); tudo();
    });
    U.on(el, "click", "[data-rmvar]", async (e, t) => {
      const v = p.variantes.find((x) => x.id === t.dataset.rmvar);
      if (existentes.has(v.id)) {
        if ((v.estoque || 0) !== 0) { U.toast(`Esta variação tem ${v.estoque} un. em estoque. Zere com "Ajustar contagem" antes.`, "bad"); return; }
        if (!(await U.confirm(`Remover ${Loja.descVar(v) || "esta variação"}? O histórico de vendas continua guardado.`, { ok: "Remover", danger: true }))) return;
        existentes.delete(v.id);
      }
      p.variantes = p.variantes.filter((x) => x !== v);
      cores = cores.filter((c) => p.variantes.some((x) => (x.cor || "") === c));
      tams = tams.filter((tm) => p.variantes.some((x) => x.tamanho === tm));
      desenharChips(); desenharVars();
    });
    el.addEventListener("input", (e) => {
      const f = e.target.dataset.f;
      if (!f) return;
      const v = p.variantes.find((x) => x.id === e.target.closest("tr").dataset.v);
      if (f === "preco") v.preco = U.parseMoney(e.target.value) || null;
      else if (f === "qtd") {
        const q = Math.max(0, parseInt(e.target.value, 10) || 0);
        if (existentes.has(v.id)) v.novoEstoque = q; else v.inicial = q;
      }
      else v[f] = e.target.value.trim();
    });
    el.addEventListener("change", (e) => {
      // ao renomear cor/tamanho na tabela, atualiza chips
      if (["cor", "tamanho"].includes(e.target.dataset.f)) {
        cores = [...new Set(p.variantes.map((v) => v.cor || ""))];
        tams = [...new Set(p.variantes.map((v) => v.tamanho || ""))].filter(Boolean).sort(Loja.ordTam);
        tams.forEach((t) => !tamOpc.includes(t) && tamOpc.push(t));
        desenharChips();
      }
    });

    U.$("#salvar", el).addEventListener("click", async () => {
      p.nome = U.$("#pNome", el).value.trim();
      p.categoria = U.$("#pCat", el).value.trim();
      p.ref = U.$("#pRef", el).value.trim() || p.ref || Loja.novaRef();
      p.preco = U.round2(U.parseMoney(U.$("#pPreco", el).value));
      p.custo = U.round2(U.parseMoney(U.$("#pCusto", el).value));
      p.custoExtra = U.round2(U.parseMoney(U.$("#pExtra", el).value));
      p.marca = U.$("#pMarca", el).value.trim();
      const min = U.$("#pMin", el).value.trim();
      p.minimo = min === "" ? null : parseInt(min, 10) || 0;
      p.ativo = U.$("#pAtivo", el).checked;
      p.descricao = U.$("#pDesc", el).value.trim();
      if (!p.nome) { U.toast("Dê um nome para o produto.", "bad"); U.$("#pNome", el).focus(); return; }
      if (!p.variantes.length) { U.toast("O produto precisa de pelo menos uma variação.", "bad"); return; }
      // duplicadas
      const chaves = new Set();
      for (const v of p.variantes) {
        const k = U.norm(v.cor) + "|" + U.norm(v.tamanho);
        if (chaves.has(k)) { U.toast(`Variação repetida: ${Loja.descVar(v)}.`, "bad"); return; }
        chaves.add(k);
      }
      // códigos únicos
      const outros = new Map();
      DB.all("produtos").filter((x) => x.id !== p.id).forEach((x) => (x.variantes || []).forEach((v) => { if (v.codigo) outros.set(String(v.codigo).toUpperCase(), x.nome); if (v.codigoFornecedor) outros.set(String(v.codigoFornecedor).toUpperCase(), x.nome); }));
      const aqui = new Set();
      for (const v of p.variantes) {
        for (const c of [v.codigo, v.codigoFornecedor].filter(Boolean).map((s) => String(s).toUpperCase())) {
          if (outros.has(c)) { U.toast(`O código ${c} já é usado em "${outros.get(c)}".`, "bad"); return; }
          if (aqui.has(c)) { U.toast(`O código ${c} está repetido neste produto.`, "bad"); return; }
          aqui.add(c);
        }
      }
      const mudouEstoque = p.variantes.some((v) => existentes.has(v.id) && v.novoEstoque != null && v.novoEstoque !== estoqueAoAbrir.get(v.id));
      if (mudouEstoque && !(await App.autorizar("alterar o estoque"))) return;
      if (!p.preco) U.toast("Produto salvo sem preço de venda.", "warn");
      for (const v of p.variantes) if (!v.codigo) v.codigo = Loja.novoCodigo();
      const iniciais = p.variantes.filter((v) => !existentes.has(v.id) && v.inicial > 0).map((v) => ({ varianteId: v.id, qtd: v.inicial, tipo: "cadastro", obs: "Estoque inicial", custo: p.custo || null, validade: v._val || null, lote: v._lote || "" }));
      // Mudanças de quantidade em produtos que já existiam viram "ajuste" (aplicado como diferença, para não apagar vendas feitas enquanto a janela estava aberta)
      const ajustes = p.variantes.filter((v) => existentes.has(v.id) && v.novoEstoque != null && v.novoEstoque !== estoqueAoAbrir.get(v.id))
        .map((v) => ({ varianteId: v.id, qtd: v.novoEstoque - estoqueAoAbrir.get(v.id), tipo: "ajuste", obs: "Ajustado no cadastro do produto", validade: v._val || null, lote: v._lote || "" }));
      p.variantes.forEach((v) => { if (!existentes.has(v.id)) { v.estoque = 0; v.lotes = []; } delete v.inicial; delete v.novoEstoque; delete v._val; delete v._lote; });
      p.atualizadoEm = U.now();
      const original = DB.get("produtos", p.id);
      if (original) {
        // preserva o estoque atual (pode ter mudado com uma venda enquanto a janela estava aberta)
        p.variantes.forEach((v) => { const o = original.variantes.find((x) => x.id === v.id); if (o) { v.estoque = o.estoque; v.lotes = o.lotes || []; } });
      }
      await DB.put("produtos", p);
      if (iniciais.length || ajustes.length) await Loja.movimentar([...iniciais, ...ajustes]);
      m.close();
      U.toast(novo ? "Produto cadastrado!" : "Produto atualizado.", "ok");
      if (aposSalvar) { aposSalvar(p, iniciais); return; }
      const novas = [...iniciais, ...ajustes].filter((i) => i.qtd > 0);
      const qtdNovas = novas.reduce((s, i) => s + i.qtd, 0);
      if (qtdNovas && (await U.confirm(`Imprimir etiquetas para as ${qtdNovas} unidade(s) que entraram agora?<br><span class="muted small">Se elas já têm código de barras do fabricante (EAN) cadastrado, não precisa.</span>`, { title: "Etiquetas", ok: "Sim, ir para etiquetas" }))) {
        App.Etiquetas.adicionar(novas.map((i) => ({ varianteId: i.varianteId, qtd: i.qtd })));
        App.ir("etiquetas");
      } else App.rerender();
    });

    const exc = U.$("#excluir", el);
    if (exc) exc.addEventListener("click", () => excluirPecas([p.id], { depois: () => { m.close(); App.rerender(); } }));

    tudo();
  }

  // ------------------------------------------------------------------
  // Movimentação em grade (entrada / saída / ajuste) para vários produtos
  // ------------------------------------------------------------------
  const TITULOS = {
    entrada: ["Entrada de mercadoria", "Produtos que chegaram (compra da distribuidora, fornecedor…). Bipe o código de barras da caixa ou busque o produto, digite as quantidades e, se tiver, a validade e o lote."],
    saida: ["Saída de estoque", "Produtos que saíram sem venda: vencido, avariado, tester/amostra, brinde, uso próprio… Sai primeiro do lote que vence antes."],
    ajuste: ["Ajustar contagem (inventário)", "Digite quanto tem de verdade na loja. O sistema corrige a diferença e registra no histórico."],
  };
  async function movimentoGrade(tipo, produtoIds = []) {
    if (tipo !== "entrada" && !(await App.autorizar(tipo === "saida" ? "dar saída no estoque" : "ajustar o estoque"))) return;
    const qtds = new Map(); // varianteId -> número digitado
    const lista = [];
    const custos = new Map(); // produtoId -> custo unitário
    const vals = new Map(), lotes = new Map(); // varianteId -> validade / lote (entrada)
    const extras = { frete: 0, impostos: 0, outros: 0 }; // custos extras da compra (rateados no custo)
    const addProd = (id) => {
      if (!lista.includes(id)) lista.unshift(id);
      if (tipo === "ajuste") { const p = Loja.produto(id); p.variantes.forEach((v) => !qtds.has(v.id) && qtds.set(v.id, v.estoque || 0)); }
    };
    produtoIds.forEach(addProd);

    const m = U.modal({
      title: TITULOS[tipo][0],
      size: "xl",
      sticky: true,
      body: `<p class="muted" style="margin-top:0">${TITULOS[tipo][1]}</p>
        <div class="search" style="position:relative"><span>${U.icon("search")}</span><input class="input input--lg" id="mvBusca" placeholder="Bipe o código ou digite o nome do produto…" autocomplete="off"></div>
        <div id="mvSug" class="card" style="position:absolute;z-index:5;width:min(600px,80vw);display:none;max-height:300px;overflow:auto"></div>
        <div id="mvGrades" class="stack mt"></div>
        ${tipo === "entrada" ? `<div class="card mt"><div class="card__head"><h3>Custos extras desta compra</h3><span class="muted small">opcional — entram no custo de cada produto</span></div>
          <div class="card__body"><div class="form-grid form-grid-3">
            <label class="field">Frete (R$)<input class="input num" data-extra="frete" inputmode="decimal" placeholder="0,00"></label>
            <label class="field">Impostos / DIFAL / taxas (R$)<input class="input num" data-extra="impostos" inputmode="decimal" placeholder="0,00"></label>
            <label class="field">Outros (embalagem do envio, seguro…) (R$)<input class="input num" data-extra="outros" inputmode="decimal" placeholder="0,00"></label>
          </div><div class="muted small mt" id="mvRateio"></div></div></div>` : ""}
        <label class="field mt">${tipo === "entrada" ? "Fornecedor / nota (opcional)" : "Motivo"}<input class="input" id="mvObs" placeholder="${tipo === "entrada" ? "Ex.: Distribuidora X, NF 1234" : tipo === "saida" ? "Ex.: produto vencido / tester" : "Ex.: inventário de dezembro"}"></label>`,
      foot: `<span id="mvTot" class="muted" style="margin-right:auto"></span><button class="btn" data-close>Cancelar</button><button class="btn btn--primary" id="mvOk">${U.icon("check")} Confirmar</button>`,
    });
    const el = m.el;
    const busca = U.$("#mvBusca", el);
    const sug = U.$("#mvSug", el);

    const total = () => {
      let pecas = 0;
      for (const id of lista) for (const v of Loja.produto(id).variantes) {
        const q = qtds.get(v.id);
        if (q == null) continue;
        pecas += tipo === "ajuste" ? Math.abs(q - (v.estoque || 0)) : q;
      }
      return pecas;
    };
    // Rateio: os custos extras se dividem entre os produtos na proporção do valor (custo × qtd.)
    const rateio = () => {
      const extra = extras.frete + extras.impostos + extras.outros;
      let valor = 0, un = 0;
      for (const id of lista) {
        const p = Loja.produto(id);
        const c = custos.has(id) ? custos.get(id) : p.custo || 0;
        for (const v of p.variantes) { const q = qtds.get(v.id) || 0; valor += c * q; un += q; }
      }
      const custoNovo = (id) => {
        const c = custos.has(id) ? custos.get(id) : Loja.produto(id).custo || 0;
        if (!extra || !un) return c;
        return U.round2(valor > 0 ? c * (1 + extra / valor) : c + extra / un);
      };
      return { extra, valor, un, custoNovo };
    };
    const atualizarTotal = () => {
      U.$("#mvTot", el).textContent = tipo === "ajuste" ? `${total()} un. de diferença` : `${total()} unidade(s)`;
      const box = U.$("#mvRateio", el);
      if (!box) return;
      const r = rateio();
      box.innerHTML = !r.extra ? "Frete e impostos da nota são divididos entre os produtos (proporcional ao valor de cada um), para o lucro mostrar a verdade."
        : !r.un ? "Digite as quantidades para ver o rateio."
        : `Mercadoria ${U.money(r.valor)} + extras ${U.money(r.extra)} = <b>${U.money(r.valor + r.extra)}</b>${r.valor ? ` · cada produto fica <b>${U.pct((r.extra / r.valor) * 100)}</b> mais caro` : ` · ${U.money(r.extra / r.un)} a mais por unidade`}:
          ${lista.map((id) => { const p = Loja.produto(id); return `${U.esc(p.nome)} → <b>${U.money(r.custoNovo(id))}</b>`; }).join(" · ")}`;
    };

    const desenhar = () => {
      U.$("#mvGrades", el).innerHTML = lista.map((id) => {
        const p = Loja.produto(id);
        const cs = [...new Set(Loja.variantesOrdenadas(p).map((v) => v.cor || ""))];
        const ts = [...new Set(p.variantes.map((v) => v.tamanho || ""))].sort(Loja.ordTam);
        return `<div class="card"><div class="card__head"><h3>${U.esc(Loja.nomeCompleto(p))}</h3><span class="muted small">${U.esc(p.ref || "")}</span><span class="spacer"></span>
            ${tipo === "entrada" ? `<label class="row small">Custo un. R$ <input class="input num" data-custo="${p.id}" style="width:90px" inputmode="decimal" value="${custos.has(p.id) ? U.num2(custos.get(p.id)) : p.custo ? U.num2(p.custo) : ""}"></label>` : ""}
            <button class="iconbtn" data-tirar="${p.id}" title="Tirar da lista">${U.icon("x")}</button></div>
          <div class="table-wrap"><table class="t compact"><thead><tr><th>Tom / cor</th>${ts.map((t) => `<th class="center">${U.esc(t || "Qtd.")}</th>`).join("")}</tr></thead><tbody>
          ${cs.map((c) => `<tr><td>${U.esc(c || "—")}</td>${ts.map((t) => {
            const v = p.variantes.find((x) => (x.cor || "") === c && (x.tamanho || "") === t);
            if (!v) return `<td class="center muted">—</td>`;
            const q = qtds.get(v.id);
            return `<td class="center"><input class="input num" data-q="${v.id}" inputmode="numeric" style="width:64px;margin:auto" value="${q ?? ""}" placeholder="0">
              <div class="muted small" style="margin-top:2px">tem ${v.estoque || 0}${tipo === "ajuste" && q != null && q !== (v.estoque || 0) ? ` → <b style="color:var(--mauve-700)">${q > (v.estoque || 0) ? "+" : ""}${q - (v.estoque || 0)}</b>` : ""}</div>
              ${tipo === "entrada" ? `<input class="input" type="date" data-val="${v.id}" value="${vals.get(v.id) || ""}" title="Validade" style="width:140px;margin:4px auto 0">
                <input class="input" data-lote="${v.id}" value="${U.esc(lotes.get(v.id) || "")}" placeholder="lote" style="width:140px;margin:4px auto 0">` : ""}</td>`;
          }).join("")}</tr>`).join("")}</tbody></table></div></div>`;
      }).join("") || `<div class="empty">Nenhum produto na lista ainda.</div>`;
      atualizarTotal();
    };

    const mostrarSug = () => {
      const q = busca.value.trim();
      if (!q) { sug.style.display = "none"; return; }
      const res = Loja.buscarProdutos(q, { inativos: true }).slice(0, 12);
      sug.innerHTML = res.length ? res.map((p) => `<div class="prod-hit click" data-pick="${p.id}" style="cursor:pointer"><b>${U.esc(Loja.nomeCompleto(p))}</b> <span class="muted small">${U.esc(p.ref || "")} · ${Loja.estoqueTotal(p)} un</span></div>`).join("")
        : `<div class="empty">Nada encontrado. <a href="#" data-novo>Cadastrar novo produto</a></div>`;
      sug.style.display = "block";
    };
    busca.addEventListener("input", U.debounce(mostrarSug, 100));
    busca.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const cod = Loja.porCodigo(busca.value);
      if (cod) {
        addProd(cod.p.id);
        if (tipo !== "ajuste") qtds.set(cod.v.id, (qtds.get(cod.v.id) || 0) + 1);
        busca.value = ""; sug.style.display = "none"; desenhar();
        if (tipo !== "ajuste") U.toast(`+1 ${cod.p.nome} ${Loja.descVar(cod.v)}`);
        return;
      }
      const res = Loja.buscarProdutos(busca.value, { inativos: true });
      if (res.length === 1) { addProd(res[0].id); busca.value = ""; sug.style.display = "none"; desenhar(); }
    });
    U.on(el, "click", "[data-pick]", (e, t) => { addProd(t.dataset.pick); busca.value = ""; sug.style.display = "none"; desenhar(); busca.focus(); });
    U.on(el, "click", "[data-novo]", (e) => {
      e.preventDefault(); sug.style.display = "none";
      editor(null, { aposSalvar: (p) => { addProd(p.id); desenhar(); } });
    });
    U.on(el, "click", "[data-tirar]", (e, t) => { lista.splice(lista.indexOf(t.dataset.tirar), 1); desenhar(); });
    el.addEventListener("input", (e) => {
      if (e.target.dataset.q) {
        const s = e.target.value.trim();
        if (s === "") qtds.delete(e.target.dataset.q); else qtds.set(e.target.dataset.q, Math.max(0, parseInt(s, 10) || 0));
        atualizarTotal();
      }
      if (e.target.dataset.custo) { custos.set(e.target.dataset.custo, U.parseMoney(e.target.value)); atualizarTotal(); }
      if (e.target.dataset.extra) { extras[e.target.dataset.extra] = U.parseMoney(e.target.value); atualizarTotal(); }
      if (e.target.dataset.val) vals.set(e.target.dataset.val, e.target.value);
      if (e.target.dataset.lote) lotes.set(e.target.dataset.lote, e.target.value.trim());
    });
    el.addEventListener("change", (e) => { if (e.target.dataset.q && tipo === "ajuste") setTimeout(desenhar, 0); });

    U.$("#mvOk", el).addEventListener("click", async () => {
      let obs = U.$("#mvObs", el).value.trim();
      const itens = [];
      const etiquetas = [];
      const r = rateio();
      if (tipo === "entrada" && r.extra) obs = [obs, `extras da compra ${U.money(r.extra)} rateados no custo`].filter(Boolean).join(" · ");
      for (const id of lista) {
        const p = Loja.produto(id);
        const custo = tipo === "entrada" && r.extra ? r.custoNovo(id) || null : custos.has(id) ? custos.get(id) : null;
        for (const v of p.variantes) {
          const q = qtds.get(v.id);
          if (q == null) continue;
          let delta = tipo === "entrada" ? q : tipo === "saida" ? -q : q - (v.estoque || 0);
          if (!delta) continue;
          itens.push({ varianteId: v.id, qtd: delta, tipo, obs, custo: tipo === "entrada" && custo ? custo : null,
            validade: tipo === "entrada" ? vals.get(v.id) || null : null, lote: tipo === "entrada" ? lotes.get(v.id) || "" : "" });
          if (tipo === "entrada") etiquetas.push({ varianteId: v.id, qtd: q });
        }
        if (tipo === "entrada" && custo && custo !== p.custo) { p.custo = custo; await DB.put("produtos", p); }
      }
      if (!itens.length) { U.toast("Nenhuma quantidade informada.", "bad"); return; }
      await Loja.movimentar(itens);
      m.close();
      U.toast(`${TITULOS[tipo][0]} registrada: ${itens.reduce((s, i) => s + Math.abs(i.qtd), 0)} unidade(s).`, "ok");
      if (tipo === "entrada" && (await U.confirm(`Imprimir etiquetas para estas ${etiquetas.reduce((s, i) => s + i.qtd, 0)} unidades?<br><span class="muted small">Produtos com EAN do fabricante cadastrado já podem ser bipados pela caixa.</span>`, { title: "Etiquetas", ok: "Sim, ir para etiquetas" }))) {
        App.Etiquetas.adicionar(etiquetas);
        App.ir("etiquetas");
      } else App.rerender();
    });

    desenhar();
    setTimeout(() => busca.focus(), 40);
  }
  App.movimentoGrade = movimentoGrade;
  App.estoqueAba = (aba) => { filtro.aba = aba; };

  // ------------------------------------------------------------------
  // Ficha do produto
  // ------------------------------------------------------------------
  function ficha(id) {
    const p = Loja.produto(id);
    if (!p) { U.toast("Produto não encontrado.", "bad"); return; }
    if (p.excluidoEm) { U.toast(`${p.nome} está na lixeira. Restaure pela aba Lixeira para abrir a ficha.`, "warn"); return; }
    const cs = [...new Set(Loja.variantesOrdenadas(p).map((v) => v.cor || ""))];
    const ts = [...new Set(p.variantes.map((v) => v.tamanho || ""))].sort(Loja.ordTam);
    const movs = DB.all("movimentos").filter((mv) => mv.produtoId === id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 30);
    const vendidas = DB.all("vendas").filter((v) => v.status !== "cancelada").reduce((s, v) => s + v.itens.filter((i) => i.produtoId === id).reduce((a, i) => a + i.qtd, 0), 0);
    const real = Loja.custoTotal(p, null);
    const margem = p.preco && real ? ((p.preco - real) / p.preco) * 100 : null;
    const todosLotes = Loja.variantesOrdenadas(p).flatMap((v) => (v.lotes || []).filter((l) => l.qtd > 0).map((l) => ({ v, ...l, dias: Loja.diasPara(l.validade) })))
      .sort((a, b) => a.validade.localeCompare(b.validade));
    U.modal({
      title: Loja.nomeCompleto(p),
      size: "xl",
      body: `<div class="row mb">
          ${p.ativo === false ? '<span class="badge badge--bad">inativo</span>' : ""}
          ${p.marca ? `<span class="badge">${U.esc(p.marca)}</span>` : ""}
          <span class="badge">${U.esc(p.categoria || "sem categoria")}</span><span class="badge">Ref. ${U.esc(p.ref || "—")}</span>
          <span class="badge badge--dark">${U.money(p.preco)}</span>
          ${real ? `<span class="badge">custo ${U.money(p.custo || 0)}${p.custoExtra ? ` + ${U.money(p.custoExtra)} extra` : ""}${margem != null ? ` · margem ${U.pct(margem)}` : ""}</span>` : ""}
          <span class="badge badge--info">${vendidas} vendido(s)</span></div>
        ${p.descricao ? `<p class="muted" style="margin-top:0">${U.esc(p.descricao)}</p>` : ""}
        <div class="card"><div class="table-wrap"><table class="t"><thead><tr><th>Tom / cor</th>${ts.map((t) => `<th class="center">${U.esc(t || "Estoque")}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>
          ${cs.map((c) => {
            const vs = p.variantes.filter((v) => (v.cor || "") === c);
            return `<tr><td><b>${U.esc(c || "—")}</b></td>${ts.map((t) => {
              const v = vs.find((x) => (x.tamanho || "") === t);
              if (!v) return '<td class="center muted">—</td>';
              const e = v.estoque || 0, min = Loja.minimo(p, v);
              return `<td class="center"><span class="badge ${e <= 0 ? "badge--bad" : e <= min ? "badge--warn" : "badge--ok"}" style="font-size:14px">${e}</span>
                <div class="muted small mono" title="código de barras">${U.esc(v.codigo)}${v.codigoFornecedor ? `<br>EAN ${U.esc(v.codigoFornecedor)}` : ""}${v.preco ? `<br>${U.money(v.preco)}` : ""}</div></td>`;
            }).join("")}<td class="num"><b>${vs.reduce((s, v) => s + (v.estoque || 0), 0)}</b></td></tr>`;
          }).join("")}</tbody>
          <tfoot><tr><td>Total</td>${ts.map((t) => `<td class="center">${p.variantes.filter((v) => (v.tamanho || "") === t).reduce((s, v) => s + (v.estoque || 0), 0)}</td>`).join("")}<td class="num">${Loja.estoqueTotal(p)}</td></tr></tfoot></table></div></div>
        ${todosLotes.length ? `<h3 class="mt mb" style="font-size:15px;font-weight:600">Validades no estoque</h3>
        <div class="card mb"><table class="t compact"><thead><tr><th>Variação</th><th>Lote</th><th>Validade</th><th class="num">Qtd.</th><th></th></tr></thead><tbody>
          ${todosLotes.map((l) => `<tr><td>${U.esc(Loja.descVar(l.v) || "—")}</td><td>${U.esc(l.lote || "—")}</td><td>${U.fmtDate(U.fromInputDate(l.validade))}</td><td class="num">${l.qtd}</td><td>${App.badgeValidade(l.dias)}</td></tr>`).join("")}
        </tbody></table></div>` : ""}
        <h3 class="mt mb" style="font-size:15px;font-weight:600">Últimas movimentações</h3>
        <div class="card">${movs.length ? `<table class="t compact"><thead><tr><th>Data</th><th>Tipo</th><th>Variação</th><th class="num">Qtd.</th><th class="num">Saldo</th><th>Obs.</th></tr></thead><tbody>
          ${movs.map((mv) => `<tr><td class="nowrap">${U.fmtDateTime(mv.data)}</td><td><span class="badge badge--${(Loja.TIPOS_MOV[mv.tipo] || {}).badge || ""}">${(Loja.TIPOS_MOV[mv.tipo] || {}).nome || mv.tipo}</span></td>
            <td>${U.esc(mv.variante)}</td><td class="num">${mv.qtd > 0 ? "+" : ""}${mv.qtd}</td><td class="num">${mv.saldo}</td><td class="small">${U.esc(mv.obs)}</td></tr>`).join("")}
          </tbody></table>` : `<div class="empty">Sem movimentações.</div>`}</div>`,
      foot: `<button class="btn btn--danger" data-a="excluir" style="margin-right:auto">${U.icon("trash")} Excluir</button>
        <button class="btn" data-a="duplicar">${U.icon("copy")} Duplicar</button>
        <button class="btn" data-a="etiquetas">${U.icon("tag")} Etiquetas</button>
        <button class="btn" data-a="saida">${U.icon("up")} Saída</button>
        <button class="btn" data-a="ajuste">${U.icon("swap")} Ajustar contagem</button>
        <button class="btn" data-a="entrada">${U.icon("in")} Entrada</button>
        <button class="btn btn--primary" data-a="editar">${U.icon("edit")} Editar</button>`,
      onOpen: (el, close) => U.on(el, "click", "[data-a]", (e, t) => {
        close();
        const a = t.dataset.a;
        if (a === "editar") editor(p);
        else if (a === "excluir") excluirPecas([p.id]);
        else if (a === "etiquetas") { App.Etiquetas.adicionar(p.variantes.map((v) => ({ varianteId: v.id, qtd: Math.max(1, v.estoque || 0) }))); App.ir("etiquetas"); }
        else if (a === "duplicar") {
          const copia = JSON.parse(JSON.stringify(p));
          copia.id = U.uid(); copia.ref = ""; copia.nome = p.nome + " (cópia)"; copia.criadoEm = U.now();
          copia.variantes = copia.variantes.map((v) => ({ ...v, id: U.uid(), codigo: "", codigoFornecedor: "", estoque: 0, lotes: [] }));
          editor(null, { modelo: copia });
        } else movimentoGrade(a, [p.id]);
      }),
    });
  }
  // ------------------------------------------------------------------
  // Tela
  // ------------------------------------------------------------------
  function linhasProdutos() {
    let lista = Loja.buscarProdutos(filtro.q, { inativos: filtro.inativos });
    if (filtro.cat) lista = lista.filter((p) => p.categoria === filtro.cat);
    if (filtro.situacao === "baixo") lista = lista.filter((p) => p.variantes.some((v) => (v.estoque || 0) <= Loja.minimo(p, v)));
    if (filtro.situacao === "zerado") lista = lista.filter((p) => Loja.estoqueTotal(p) <= 0);
    if (filtro.situacao === "com") lista = lista.filter((p) => Loja.estoqueTotal(p) > 0);
    if (filtro.situacao === "semPreco") lista = lista.filter((p) => !p.preco);
    if (filtro.situacao === "vencendo") { const ids = new Set(Loja.lotesVencendo().map((l) => l.p.id)); lista = lista.filter((p) => ids.has(p.id)); }
    return lista;
  }

  function desenharLista(el) {
    const lista = linhasProdutos();
    const tot = lista.reduce((s, p) => s + Loja.estoqueTotal(p), 0);
    for (const id of [...marcadas]) if (!lista.some((p) => p.id === id)) marcadas.delete(id); // tira da seleção o que saiu do filtro
    const todas = lista.length && lista.every((p) => marcadas.has(p.id));
    U.$("#listaProd", el).innerHTML = lista.length ? `<table class="t"><thead><tr><th class="chk"><input type="checkbox" id="selTodas" title="Selecionar todas" ${todas ? "checked" : ""}></th><th>Ref.</th><th>Produto</th><th>Variações</th><th>Próx. validade</th><th class="num">Preço</th><th class="num">Estoque</th><th></th></tr></thead><tbody>
      ${lista.map((p) => {
        const e = Loja.estoqueTotal(p);
        const baixo = p.variantes.filter((v) => (v.estoque || 0) <= Loja.minimo(p, v) && (v.estoque || 0) > 0).length;
        const zer = p.variantes.filter((v) => (v.estoque || 0) <= 0).length;
        const cores = [...new Set(p.variantes.map((v) => v.cor).filter(Boolean))];
        const tams = [...new Set(p.variantes.map((v) => v.tamanho).filter(Boolean))].sort(Loja.ordTam);
        const prox = p.variantes.map(Loja.proxValidade).filter(Boolean).sort((a, b) => a.validade.localeCompare(b.validade))[0];
        return `<tr class="click ${marcadas.has(p.id) ? "marcada" : ""}" data-ficha="${p.id}">
          <td class="chk"><input type="checkbox" data-sel="${p.id}" ${marcadas.has(p.id) ? "checked" : ""} aria-label="Selecionar ${U.esc(p.nome)}"></td>
          <td class="muted mono small">${U.esc(p.ref || "")}</td>
          <td>${p.marca ? `<div class="muted small" style="text-transform:uppercase;letter-spacing:.06em">${U.esc(p.marca)}</div>` : ""}<b style="font-weight:600">${U.esc(p.nome)}</b>${p.ativo === false ? ' <span class="badge badge--bad">inativo</span>' : ""}<div class="muted small">${U.esc(p.categoria || "")}</div></td>
          <td class="small">${cores.length || tams.length ? `${U.esc(cores.slice(0, 3).join(", "))}${cores.length > 3 ? ` +${cores.length - 3}` : ""}${cores.length && tams.length ? " · " : ""}${U.esc(tams.join(" "))}` : '<span class="muted">única</span>'}</td>
          <td class="small nowrap">${prox ? `${U.fmtDate(U.fromInputDate(prox.validade))} ${App.badgeValidade(Loja.diasPara(prox.validade), true)}` : '<span class="muted">—</span>'}</td>
          <td class="num">${p.preco ? U.money(p.preco) : '<span class="badge badge--warn">sem preço</span>'}</td>
          <td class="num"><b>${e}</b>${zer && e > 0 ? ` <span class="badge badge--bad" title="variações esgotadas">${zer} esg.</span>` : ""}${baixo ? ` <span class="badge badge--warn" title="variações com estoque baixo">${baixo} baixo</span>` : ""}</td>
          <td class="right nowrap"><button class="btn btn--sm" data-etq="${p.id}" title="Imprimir etiquetas">${U.icon("tag")}</button>
            <button class="btn btn--sm" data-entrada="${p.id}" title="Entrada">${U.icon("in")}</button>
            <button class="btn btn--sm" data-editar="${p.id}" title="Editar">${U.icon("edit")}</button>
            <button class="btn btn--sm btn--danger" data-excluir="${p.id}" title="Excluir produto">${U.icon("trash")}</button></td></tr>`;
      }).join("")}</tbody><tfoot><tr><td></td><td></td><td>${lista.length} produto(s)</td><td colspan="3"></td><td class="num">${tot}</td><td></td></tr></tfoot></table>`
      : `<div class="empty"><b>${DB.count("produtos") ? "Nenhum produto com esse filtro" : "Nenhum produto cadastrado ainda"}</b>
        ${DB.count("produtos") ? "" : `Clique em <b>Novo produto</b> ou importe uma planilha em <a href="#/config">Ajustes</a>.`}</div>`;
    desenharBulk(el);
  }

  function desenharBulk(el) {
    const box = U.$("#bulk", el);
    if (!box) return;
    if (!marcadas.size) { box.innerHTML = ""; box.hidden = true; return; }
    const ps = [...marcadas].map((id) => Loja.produto(id)).filter(Boolean);
    const algumaInativa = ps.some((p) => p.ativo === false), algumaAtiva = ps.some((p) => p.ativo !== false);
    box.hidden = false;
    box.innerHTML = `<b>${marcadas.size} selecionado(s)</b>
      <button class="btn btn--sm" data-bulk="etq">${U.icon("tag")} Etiquetas</button>
      ${algumaAtiva ? `<button class="btn btn--sm" data-bulk="desativar" title="Some do Vender, mas continua no cadastro">Desativar</button>` : ""}
      ${algumaInativa ? `<button class="btn btn--sm" data-bulk="ativar">Ativar</button>` : ""}
      <button class="btn btn--sm btn--danger" data-bulk="excluir">${U.icon("trash")} Excluir</button>
      <span class="spacer"></span><button class="btn btn--sm" data-bulk="limpar">Limpar seleção</button>`;
  }

  function desenharLixeira(el) {
    const lista = Loja.lixeira();
    for (const id of [...marcadasLix]) if (!lista.some((p) => p.id === id)) marcadasLix.delete(id);
    const todas = lista.length && lista.every((p) => marcadasLix.has(p.id));
    U.$("#listaLix", el).innerHTML = lista.length ? `
      <div class="card__body row" style="border-bottom:1px solid var(--line)">
        <span class="muted small grow">Produtos excluídos ficam aqui até você apagar de vez. Restaurar devolve o produto com o estoque que ele tinha.</span>
        ${marcadasLix.size ? `<button class="btn btn--sm" data-lix="restaurar">${U.icon("history")} Restaurar ${marcadasLix.size}</button>
          <button class="btn btn--sm btn--danger" data-lix="apagar">${U.icon("trash")} Apagar ${marcadasLix.size} de vez</button>`
          : `<button class="btn btn--sm btn--danger" data-lix="esvaziar">${U.icon("trash")} Esvaziar lixeira</button>`}
      </div>
      <table class="t"><thead><tr><th class="chk"><input type="checkbox" id="selTodasLix" ${todas ? "checked" : ""}></th><th>Ref.</th><th>Produto</th><th>Excluído em</th><th class="num">Estoque que tinha</th><th></th></tr></thead><tbody>
      ${lista.map((p) => `<tr class="${marcadasLix.has(p.id) ? "marcada" : ""}">
        <td class="chk"><input type="checkbox" data-sellix="${p.id}" ${marcadasLix.has(p.id) ? "checked" : ""}></td>
        <td class="muted mono small">${U.esc(p.ref || "")}</td>
        <td><b style="font-weight:500">${U.esc(p.nome)}</b><div class="muted small">${U.esc(p.categoria || "")}</div></td>
        <td class="nowrap">${U.fmtDateTime(p.excluidoEm)}</td>
        <td class="num">${Loja.estoqueTotal(p)}</td>
        <td class="right nowrap"><button class="btn btn--sm" data-restaurar="${p.id}">${U.icon("history")} Restaurar</button>
          <button class="btn btn--sm btn--danger" data-apagar="${p.id}" title="Apagar definitivamente">${U.icon("trash")}</button></td></tr>`).join("")}
      </tbody></table>`
      : `<div class="empty"><b>A lixeira está vazia</b>Os produtos excluídos aparecem aqui e podem ser restaurados.</div>`;
  }

  function desenharValidades(el) {
    const dias = filtro.val === "todos" ? 100000 : filtro.val === "vencidos" ? -1 : +filtro.val;
    const lista = Loja.lotesVencendo(dias);
    const un = lista.reduce((s, l) => s + l.qtd, 0);
    const custo = lista.reduce((s, l) => s + l.qtd * Loja.custoTotal(l.p, l.v), 0);
    U.$("#listaVal", el).innerHTML = `<div class="card__body row" style="border-bottom:1px solid var(--line)">
        <div class="seg">${[["vencidos", "Vencidos"], ["30", "Até 30 dias"], ["60", "Até 60 dias"], ["90", "Até 90 dias"], ["todos", "Todos os lotes"]].map(([k, n]) => `<button data-val="${k}" class="${filtro.val === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <span class="spacer"></span><span class="muted small">${un} un. · ${U.money(custo)} em custo</span></div>
      ${lista.length ? `<table class="t"><thead><tr><th>Validade</th><th></th><th>Produto</th><th>Variação</th><th>Lote</th><th class="num">Qtd.</th><th></th></tr></thead><tbody>
        ${lista.map((l) => `<tr class="click" data-ficha="${l.p.id}"><td class="nowrap"><b>${U.fmtDate(U.fromInputDate(l.validade))}</b></td><td>${App.badgeValidade(l.dias)}</td>
          <td>${U.esc(Loja.nomeCompleto(l.p))}</td><td>${U.esc(Loja.descVar(l.v) || "—")}</td><td>${U.esc(l.lote || "—")}</td><td class="num">${l.qtd}</td>
          <td class="right"><button class="btn btn--sm" data-baixa="${l.p.id}" title="Dar saída (vencido, tester, brinde…)">${U.icon("up")} Saída</button></td></tr>`).join("")}
      </tbody></table><div class="card__body muted small">Dica: produtos perto do vencimento são ótimos para kits, brindes ou promoção relâmpago. 💜 Ao vender, o sistema tira sempre do lote que vence primeiro.</div>`
      : `<div class="empty"><b>${filtro.val === "vencidos" ? "Nada vencido" : "Nenhum lote nesse prazo"}</b>Para controlar a validade, informe a data na entrada de mercadoria ou no cadastro.</div>`}`;
  }

  function exportarEstoque() {
    const rows = [["Ref", "Marca", "Produto", "Categoria", "Tom/cor", "Tamanho", "Código de barras", "EAN", "Estoque", "Mínimo", "Próx. validade", "Preço", "Custo", "Custo extra", "Valor em estoque (venda)", "Valor em estoque (custo)", "Situação"]];
    for (const p of Loja.produtos({ inativos: true })) for (const v of Loja.variantesOrdenadas(p)) {
      const e = v.estoque || 0, preco = Loja.precoVar(p, v), custo = Loja.custoVar(p, v), prox = Loja.proxValidade(v);
      rows.push([p.ref || "", p.marca || "", p.nome, p.categoria || "", v.cor || "", v.tamanho || "", v.codigo || "", v.codigoFornecedor || "", e, Loja.minimo(p, v),
        prox ? U.fmtDate(U.fromInputDate(prox.validade)) : "", preco, custo, p.custoExtra || 0, U.round2(Math.max(0, e) * preco), U.round2(Math.max(0, e) * custo), p.ativo === false ? "inativo" : "ativo"]);
    }
    U.download(`estoque-${U.dayKey(new Date())}.csv`, U.csv(rows), "text/csv;charset=utf-8");
  }

  function desenharMovs(el) {
    let movs = DB.all("movimentos").sort((a, b) => b.data.localeCompare(a.data));
    if (filtro.movTipo) movs = movs.filter((m) => m.tipo === filtro.movTipo);
    if (filtro.movQ) movs = movs.filter((m) => U.match(filtro.movQ, m.nome, m.variante, m.obs, m.lote));
    const mostrar = movs.slice(0, 400);
    U.$("#listaMov", el).innerHTML = mostrar.length ? `<table class="t compact"><thead><tr><th>Data</th><th>Tipo</th><th>Produto</th><th>Variação</th><th class="num">Qtd.</th><th class="num">Saldo</th><th>Validade / lote</th><th>Obs.</th></tr></thead><tbody>
      ${mostrar.map((m) => `<tr class="click" data-ficha="${m.produtoId}"><td class="nowrap">${U.fmtDateTime(m.data)}</td>
        <td><span class="badge badge--${(Loja.TIPOS_MOV[m.tipo] || {}).badge || ""}">${(Loja.TIPOS_MOV[m.tipo] || {}).nome || m.tipo}</span></td>
        <td>${U.esc(m.nome)}</td><td>${U.esc(m.variante)}</td><td class="num">${m.qtd > 0 ? "+" : ""}${m.qtd}</td><td class="num">${m.saldo}</td>
        <td class="small nowrap">${m.validade ? U.fmtDate(U.fromInputDate(m.validade)) : ""}${m.lote ? ` · ${U.esc(m.lote)}` : ""}</td><td class="small">${U.esc(m.obs)}</td></tr>`).join("")}
      </tbody></table>${movs.length > 400 ? `<div class="card__body muted small">Mostrando as 400 mais recentes de ${movs.length}.</div>` : ""}`
      : `<div class="empty">Nenhuma movimentação.</div>`;
  }

  App.views.estoque = {
    render(el, abrirId) {
      const cats = [...new Set(DB.all("produtos").map((p) => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
      const ve = Loja.valorEstoque();
      const nVenc = Loja.lotesVencendo().length;
      el.innerHTML = `${App.head("Produtos e estoque", `${ve.pecas} unidades em estoque · ${U.money(ve.venda)} em preço de venda${ve.custo ? ` · ${U.money(ve.custo)} de custo` : ""}`,
        `<button class="btn" id="bCsv" title="Planilha com todas as variações">${U.icon("down")} Exportar estoque</button>
         <button class="btn" id="bAjuste">${U.icon("swap")} Inventário</button>
         <button class="btn" id="bSaida">${U.icon("up")} Saída</button>
         <button class="btn" id="bEntrada">${U.icon("in")} Entrada de mercadoria</button>
         <button class="btn btn--primary" id="bNova">${U.icon("plus")} Novo produto</button>`)}
        <div class="tabs"><button data-aba="produtos" class="${filtro.aba === "produtos" ? "on" : ""}">Produtos</button>
          <button data-aba="validade" class="${filtro.aba === "validade" ? "on" : ""}">${U.icon("clock")} Validades${nVenc ? ` <span class="count">${nVenc}</span>` : ""}</button>
          <button data-aba="movs" class="${filtro.aba === "movs" ? "on" : ""}">Histórico de movimentações</button>
          <button data-aba="lixeira" class="${filtro.aba === "lixeira" ? "on" : ""}">${U.icon("trash")} Lixeira${Loja.lixeira().length ? ` <span class="count">${Loja.lixeira().length}</span>` : ""}</button></div>
        <div ${filtro.aba !== "produtos" ? "hidden" : ""} id="abaProd">
          <div class="row mb">
            <div class="search grow" style="max-width:420px"><span>${U.icon("search")}</span><input class="input" id="fQ" placeholder="Buscar por nome, marca, tom, ref. ou código/EAN" value="${U.esc(filtro.q)}"></div>
            <select class="input" id="fCat" style="width:auto"><option value="">Todas as categorias</option>${cats.map((c) => `<option ${filtro.cat === c ? "selected" : ""}>${U.esc(c)}</option>`).join("")}</select>
            <select class="input" id="fSit" style="width:auto">
              ${[["", "Todas"], ["com", "Com estoque"], ["baixo", "Estoque baixo/esgotado"], ["zerado", "Sem estoque"], ["semPreco", "Sem preço"], ["vencendo", "Vencidos / vencendo"]].map(([v, n]) => `<option value="${v}" ${filtro.situacao === v ? "selected" : ""}>${n}</option>`).join("")}</select>
            <label class="check"><input type="checkbox" id="fIn" ${filtro.inativos ? "checked" : ""}> Mostrar inativos</label>
          </div>
          <div class="bulk" id="bulk" hidden></div>
          <div class="card table-wrap" id="listaProd"></div>
        </div>
        <div ${filtro.aba !== "lixeira" ? "hidden" : ""} id="abaLix"><div class="card table-wrap" id="listaLix"></div></div>
        <div ${filtro.aba !== "validade" ? "hidden" : ""} id="abaVal"><div class="card table-wrap" id="listaVal"></div></div>
        <div ${filtro.aba !== "movs" ? "hidden" : ""} id="abaMov">
          <div class="row mb">
            <div class="search grow" style="max-width:420px"><span>${U.icon("search")}</span><input class="input" id="mQ" placeholder="Buscar produto, lote ou observação" value="${U.esc(filtro.movQ)}"></div>
            <select class="input" id="mTipo" style="width:auto"><option value="">Todos os tipos</option>${Object.entries(Loja.TIPOS_MOV).map(([k, t]) => `<option value="${k}" ${filtro.movTipo === k ? "selected" : ""}>${t.nome}</option>`).join("")}</select>
          </div>
          <div class="card table-wrap" id="listaMov"></div>
        </div>`;

      const redesenhar = () => (filtro.aba === "produtos" ? desenharLista(el) : filtro.aba === "lixeira" ? desenharLixeira(el) : filtro.aba === "validade" ? desenharValidades(el) : desenharMovs(el));
      U.on(el, "click", "[data-val]", (e, t) => { filtro.val = t.dataset.val; desenharValidades(el); });
      U.on(el, "click", "[data-baixa]", (e, t) => { e.stopPropagation(); movimentoGrade("saida", [t.dataset.baixa]); });
      U.on(el, "click", "[data-aba]", (e, t) => { filtro.aba = t.dataset.aba; App.rerender(); });
      U.$("#fQ", el).addEventListener("input", U.debounce((e) => { filtro.q = e.target.value; desenharLista(el); }, 150));
      U.$("#fCat", el).addEventListener("change", (e) => { filtro.cat = e.target.value; desenharLista(el); });
      U.$("#fSit", el).addEventListener("change", (e) => { filtro.situacao = e.target.value; desenharLista(el); });
      U.$("#fIn", el).addEventListener("change", (e) => { filtro.inativos = e.target.checked; desenharLista(el); });
      U.$("#mQ", el).addEventListener("input", U.debounce((e) => { filtro.movQ = e.target.value; desenharMovs(el); }, 150));
      U.$("#mTipo", el).addEventListener("change", (e) => { filtro.movTipo = e.target.value; desenharMovs(el); });
      U.$("#bNova", el).addEventListener("click", () => editor(null));
      U.$("#bEntrada", el).addEventListener("click", () => movimentoGrade("entrada"));
      U.$("#bSaida", el).addEventListener("click", () => movimentoGrade("saida"));
      U.$("#bAjuste", el).addEventListener("click", () => movimentoGrade("ajuste"));
      U.on(el, "click", "[data-entrada]", (e, t) => { e.stopPropagation(); movimentoGrade("entrada", [t.dataset.entrada]); });
      U.on(el, "click", "[data-editar]", (e, t) => { e.stopPropagation(); editor(Loja.produto(t.dataset.editar)); });
      U.on(el, "click", "[data-etq]", (e, t) => {
        const p = Loja.produto(t.dataset.etq);
        App.Etiquetas.adicionar(p.variantes.map((v) => ({ varianteId: v.id, qtd: Math.max(1, v.estoque || 0) })));
        App.ir("etiquetas");
      });
      U.on(el, "click", "[data-ficha]", (e, t) => { if (!e.target.closest("button, input, .chk")) ficha(t.dataset.ficha); });
      U.$("#bCsv", el).addEventListener("click", exportarEstoque);
      U.on(el, "click", "[data-excluir]", (e, t) => { e.stopPropagation(); excluirPecas([t.dataset.excluir]); });
      // seleção
      el.addEventListener("change", (e) => {
        const t = e.target;
        if (t.dataset.sel) { t.checked ? marcadas.add(t.dataset.sel) : marcadas.delete(t.dataset.sel); t.closest("tr").classList.toggle("marcada", t.checked); desenharBulk(el);
          const todas = U.$("#selTodas", el); if (todas) todas.checked = U.$$("[data-sel]", el).every((c) => c.checked); }
        else if (t.id === "selTodas") { U.$$("[data-sel]", el).forEach((c) => (t.checked ? marcadas.add(c.dataset.sel) : marcadas.delete(c.dataset.sel))); desenharLista(el); }
        else if (t.dataset.sellix) { t.checked ? marcadasLix.add(t.dataset.sellix) : marcadasLix.delete(t.dataset.sellix); desenharLixeira(el); }
        else if (t.id === "selTodasLix") { Loja.lixeira().forEach((p) => (t.checked ? marcadasLix.add(p.id) : marcadasLix.delete(p.id))); desenharLixeira(el); }
      });
      U.on(el, "click", "td.chk", (e, t) => { if (e.target === t) { const c = U.$("input", t); c.click(); } }); // clicar na célula marca também
      U.on(el, "click", "[data-bulk]", async (e, t) => {
        const ids = [...marcadas];
        const a = t.dataset.bulk;
        if (a === "limpar") { marcadas.clear(); desenharLista(el); }
        else if (a === "excluir") excluirPecas(ids);
        else if (a === "etq") {
          App.Etiquetas.adicionar(ids.flatMap((id) => Loja.produto(id).variantes.map((v) => ({ varianteId: v.id, qtd: Math.max(1, v.estoque || 0) }))));
          marcadas.clear(); App.ir("etiquetas");
        } else if (a === "desativar" || a === "ativar") {
          const ps = ids.map((id) => Loja.produto(id));
          ps.forEach((p) => (p.ativo = a === "ativar"));
          await DB.batch(ps.map((p) => ({ c: "produtos", put: p })));
          U.toast(`${ps.length} produto(s) ${a === "ativar" ? "ativado(s)" : "desativado(s) — não aparecem mais no Vender"}.`, "ok");
          desenharLista(el);
        }
      });
      U.on(el, "click", "[data-restaurar]", (e, t) => restaurarPecas([t.dataset.restaurar]));
      U.on(el, "click", "[data-apagar]", (e, t) => apagarDeVez([t.dataset.apagar]));
      U.on(el, "click", "[data-lix]", (e, t) => {
        const a = t.dataset.lix;
        if (a === "restaurar") restaurarPecas([...marcadasLix]);
        else if (a === "apagar") apagarDeVez([...marcadasLix]);
        else if (a === "esvaziar") apagarDeVez(Loja.lixeira().map((p) => p.id));
      });
      redesenhar();
      if (abrirId) { history.replaceState(null, "", "#/estoque"); ficha(abrirId); }
    },
  };
})();
