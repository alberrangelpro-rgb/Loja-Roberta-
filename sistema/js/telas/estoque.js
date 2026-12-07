/* =====================================================================
   Produtos e estoque: cadastro com grade (cor × tamanho), entrada de
   mercadoria, ajuste de contagem, saídas e histórico de movimentações
   ===================================================================== */
(function () {
  const filtro = { q: "", cat: "", situacao: "", inativos: false, aba: "produtos", movQ: "", movTipo: "" };

  // ------------------------------------------------------------------
  // Editor de produto
  // ------------------------------------------------------------------
  function editor(prod, { aposSalvar, modelo } = {}) {
    const cfg = Loja.cfg();
    const novo = !prod;
    const p = prod ? JSON.parse(JSON.stringify(prod)) : modelo ? modelo : {
      id: U.uid(), ref: "", nome: "", categoria: "", preco: 0, custo: 0, descricao: "", ativo: true, variantes: [], criadoEm: U.now(),
    };
    p.variantes = p.variantes || [];
    const existentes = new Set((prod ? prod.variantes : []).map((v) => v.id));
    const estoqueAoAbrir = new Map((prod ? prod.variantes : []).map((v) => [v.id, v.estoque || 0]));
    const cats = [...new Set([...cfg.categorias, ...DB.all("produtos").map((x) => x.categoria).filter(Boolean)])].sort((a, b) => a.localeCompare(b, "pt-BR"));
    let cores = [...new Set(p.variantes.map((v) => v.cor || ""))].filter((c) => c !== "" || p.variantes.some((v) => !v.cor));
    let tams = [...new Set(p.variantes.map((v) => v.tamanho || ""))].filter(Boolean).sort(Loja.ordTam);
    if (novo && !modelo) tams = ["P", "M", "G"];
    const tamOpc = [...new Set([...cfg.tamanhos, ...tams])];

    const m = U.modal({
      title: novo ? "Nova peça" : "Editar peça",
      size: "xl",
      sticky: true,
      body: `
        <div class="form-grid form-grid-4">
          <label class="field full" style="grid-column:span 2">Nome da peça<input class="input" id="pNome" value="${U.esc(p.nome)}" placeholder="Ex.: Legging Isabela" autofocus></label>
          <label class="field">Categoria<input class="input" id="pCat" list="listaCats" value="${U.esc(p.categoria)}" placeholder="Ex.: Legging">
            <datalist id="listaCats">${cats.map((c) => `<option value="${U.esc(c)}">`).join("")}</datalist></label>
          <label class="field">Referência<input class="input" id="pRef" value="${U.esc(p.ref)}" placeholder="automática"></label>
          <label class="field">Preço de venda (R$)<input class="input num" id="pPreco" inputmode="decimal" value="${p.preco ? U.num2(p.preco) : ""}"></label>
          <label class="field">Custo (R$)<input class="input num" id="pCusto" inputmode="decimal" value="${p.custo ? U.num2(p.custo) : ""}"><span class="hint">quanto você pagou (para o lucro)</span></label>
          <label class="field">Estoque mínimo<input class="input num" id="pMin" inputmode="numeric" value="${p.minimo ?? ""}" placeholder="${cfg.estoqueMinimo}"><span class="hint">avisa quando chegar nisso</span></label>
          <label class="field" style="justify-content:center"><span class="check"><input type="checkbox" id="pAtivo" ${p.ativo !== false ? "checked" : ""}> Peça ativa (aparece no Vender)</span></label>
          <label class="field full">Descrição / observações<input class="input" id="pDesc" value="${U.esc(p.descricao || "")}" placeholder="Tecido, modelagem, fornecedor…"></label>
        </div>

        <h3 class="mt" style="font-size:15px;font-weight:600">Grade: cores e tamanhos</h3>
        <div class="grid grid-2 mt" style="gap:16px">
          <div class="stack" style="gap:8px">
            <div class="row"><input class="input grow" id="novaCor" placeholder="Digite uma cor e Enter (ex.: Preto)"><button class="btn" id="addCor">${U.icon("plus")} Cor</button></div>
            <div class="chips" id="chipsCores"></div>
          </div>
          <div class="stack" style="gap:8px">
            <div class="chips" id="chipsTams"></div>
            <div class="row"><input class="input grow" id="novoTam" placeholder="Outro tamanho (ex.: 38, XG)"><button class="btn" id="addTam">${U.icon("plus")} Tamanho</button></div>
          </div>
        </div>
        <div class="card mt"><div class="table-wrap" id="tabVars"></div></div>
        <p class="muted small">O código de barras é criado sozinho. Se a peça já vem com código do fornecedor, coloque em "Cód. fornecedor" que o leitor também reconhece.
        Na coluna <b>Estoque</b> digite quantas peças tem de cada cor/tamanho — toda mudança fica registrada no histórico.</p>`,
      foot: `${!novo ? `<button class="btn btn--danger" id="excluir" style="margin-right:auto">${U.icon("trash")} Excluir</button>` : ""}
        <button class="btn" data-close>Cancelar</button><button class="btn btn--primary" id="salvar">${U.icon("check")} Salvar peça</button>`,
    });
    const el = m.el;

    const sincronizarGrade = () => {
      // cria variantes que faltam para as combinações cor × tamanho
      const cs = cores.length ? cores : [""];
      const ts = tams.length ? tams : ["U"];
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
        : `<span class="muted small">Sem cores cadastradas — a peça fica com cor única.</span>`;
      U.$("#chipsTams", el).innerHTML = tamOpc.map((t) => `<button class="chip ${tams.includes(t) ? "on" : ""}" data-tam="${U.esc(t)}">${U.esc(t)}</button>`).join("");
    };

    const desenharVars = () => {
      const vs = Loja.variantesOrdenadas(p);
      U.$("#tabVars", el).innerHTML = `<table class="t compact"><thead><tr>
        <th>Cor</th><th>Tamanho</th><th>Código de barras</th><th>Cód. fornecedor</th><th class="num">Preço próprio</th><th class="num">Estoque (qtd.)</th><th></th></tr></thead><tbody>
        ${vs.map((v) => {
          const ex = existentes.has(v.id);
          return `<tr data-v="${v.id}">
            <td><input class="input" data-f="cor" value="${U.esc(v.cor || "")}" style="min-width:110px"></td>
            <td><input class="input" data-f="tamanho" value="${U.esc(v.tamanho || "")}" style="width:70px"></td>
            <td><input class="input mono" data-f="codigo" value="${U.esc(v.codigo || "")}" placeholder="automático" style="width:120px"></td>
            <td><input class="input mono" data-f="codigoFornecedor" value="${U.esc(v.codigoFornecedor || "")}" style="width:130px"></td>
            <td><input class="input num" data-f="preco" inputmode="decimal" value="${v.preco ? U.num2(v.preco) : ""}" placeholder="igual" style="width:90px"></td>
            <td class="num"><input class="input num" data-f="qtd" inputmode="numeric" value="${ex ? (v.novoEstoque ?? v.estoque ?? 0) : v.inicial || ""}" placeholder="0" style="width:70px"></td>
            <td><button class="iconbtn" data-rmvar="${v.id}" title="Remover">${U.icon("trash")}</button></td></tr>`;
        }).join("") || `<tr><td colspan="7" class="muted">Escolha os tamanhos (e as cores, se tiver).</td></tr>`}</tbody></table>`;
    };
    const tudo = () => { sincronizarGrade(); desenharChips(); desenharVars(); };

    const addCor = () => {
      const inp = U.$("#novaCor", el);
      inp.value.split(/[,;]/).map((s) => s.trim()).filter(Boolean).forEach((c) => {
        c = c.charAt(0).toUpperCase() + c.slice(1);
        if (!cores.some((x) => U.norm(x) === U.norm(c))) {
          // se a peça só tinha "sem cor" e nenhuma variante salva, troca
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
      const t = inp.value.trim().toUpperCase();
      if (t && !tamOpc.includes(t)) tamOpc.push(t);
      if (t && !tams.includes(t)) tams.push(t);
      tams.sort(Loja.ordTam); inp.value = ""; tudo();
    };
    U.$("#addTam", el).addEventListener("click", addTam);
    U.$("#novoTam", el).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addTam(); } });
    U.on(el, "click", "[data-tam]", (e, t) => {
      const tam = t.dataset.tam;
      if (tams.includes(tam)) {
        if (p.variantes.some((v) => v.tamanho === tam && existentes.has(v.id))) { U.toast("Esse tamanho já tem peças salvas. Remova pela lixeira na tabela.", "warn"); return; }
        tams = tams.filter((x) => x !== tam);
      } else { tams.push(tam); tams.sort(Loja.ordTam); }
      tudo();
    });
    U.on(el, "click", "[data-rmcor]", (e, t) => {
      const c = cores[+t.dataset.rmcor];
      if (p.variantes.some((v) => (v.cor || "") === c && existentes.has(v.id))) { U.toast("Essa cor já tem peças salvas. Remova pela lixeira na tabela.", "warn"); return; }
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
      const min = U.$("#pMin", el).value.trim();
      p.minimo = min === "" ? null : parseInt(min, 10) || 0;
      p.ativo = U.$("#pAtivo", el).checked;
      p.descricao = U.$("#pDesc", el).value.trim();
      if (!p.nome) { U.toast("Dê um nome para a peça.", "bad"); U.$("#pNome", el).focus(); return; }
      if (!p.variantes.length) { U.toast("Escolha pelo menos um tamanho.", "bad"); return; }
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
          if (aqui.has(c)) { U.toast(`O código ${c} está repetido nesta peça.`, "bad"); return; }
          aqui.add(c);
        }
      }
      if (!p.preco) U.toast("Peça salva sem preço de venda.", "warn");
      for (const v of p.variantes) if (!v.codigo) v.codigo = Loja.novoCodigo();
      const iniciais = p.variantes.filter((v) => !existentes.has(v.id) && v.inicial > 0).map((v) => ({ varianteId: v.id, qtd: v.inicial, tipo: "cadastro", obs: "Estoque inicial", custo: p.custo || null }));
      // Mudanças de quantidade em peças que já existiam viram "ajuste" (aplicado como diferença, para não apagar vendas feitas enquanto a janela estava aberta)
      const ajustes = p.variantes.filter((v) => existentes.has(v.id) && v.novoEstoque != null && v.novoEstoque !== estoqueAoAbrir.get(v.id))
        .map((v) => ({ varianteId: v.id, qtd: v.novoEstoque - estoqueAoAbrir.get(v.id), tipo: "ajuste", obs: "Ajustado no cadastro da peça" }));
      p.variantes.forEach((v) => { if (!existentes.has(v.id)) v.estoque = 0; delete v.inicial; delete v.novoEstoque; });
      p.atualizadoEm = U.now();
      const original = DB.get("produtos", p.id);
      if (original) {
        // preserva o estoque atual (pode ter mudado com uma venda enquanto a janela estava aberta)
        p.variantes.forEach((v) => { const o = original.variantes.find((x) => x.id === v.id); if (o) v.estoque = o.estoque; });
      }
      await DB.put("produtos", p);
      if (iniciais.length || ajustes.length) await Loja.movimentar([...iniciais, ...ajustes]);
      m.close();
      U.toast(novo ? "Peça cadastrada!" : "Peça atualizada.", "ok");
      if (aposSalvar) { aposSalvar(p, iniciais); return; }
      const novas = [...iniciais, ...ajustes].filter((i) => i.qtd > 0);
      const qtdNovas = novas.reduce((s, i) => s + i.qtd, 0);
      if (qtdNovas && (await U.confirm(`Imprimir as etiquetas das ${qtdNovas} peça(s) que entraram agora?`, { title: "Etiquetas", ok: "Sim, ir para etiquetas" }))) {
        App.Etiquetas.adicionar(novas.map((i) => ({ varianteId: i.varianteId, qtd: i.qtd })));
        App.ir("etiquetas");
      } else App.rerender();
    });

    const exc = U.$("#excluir", el);
    if (exc) exc.addEventListener("click", async () => {
      const vendida = DB.all("vendas").some((v) => v.itens.some((i) => i.produtoId === p.id));
      if (vendida) {
        if (await U.confirm("Esta peça já foi vendida, então não pode ser apagada (o histórico precisa dela). Quer <b>desativar</b>? Ela some do Vender mas continua nos relatórios.", { ok: "Desativar" })) {
          const o = DB.get("produtos", p.id); o.ativo = false; await DB.put("produtos", o); m.close(); App.rerender();
        }
        return;
      }
      if (!(await U.confirm(`Apagar <b>${U.esc(p.nome)}</b> e todas as variações? Não dá para desfazer.`, { ok: "Apagar", danger: true }))) return;
      await DB.del("produtos", p.id);
      m.close(); U.toast("Peça apagada."); App.ir("estoque");
    });

    tudo();
  }

  // ------------------------------------------------------------------
  // Movimentação em grade (entrada / saída / ajuste) para várias peças
  // ------------------------------------------------------------------
  const TITULOS = {
    entrada: ["Entrada de mercadoria", "Peças que chegaram (compra do fornecedor, produção…). Bipe o código ou busque a peça e digite as quantidades em cada cor/tamanho."],
    saida: ["Saída de estoque", "Peças que saíram sem venda: defeito, perda, brinde, uso próprio, consignado…"],
    ajuste: ["Ajustar contagem (inventário)", "Digite quanto tem de verdade na loja. O sistema corrige a diferença e registra no histórico."],
  };
  function movimentoGrade(tipo, produtoIds = []) {
    const qtds = new Map(); // varianteId -> número digitado
    const lista = [];
    const custos = new Map(); // produtoId -> custo unitário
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
        <div class="search" style="position:relative"><span>${U.icon("search")}</span><input class="input input--lg" id="mvBusca" placeholder="Bipe o código ou digite o nome da peça…" autocomplete="off"></div>
        <div id="mvSug" class="card" style="position:absolute;z-index:5;width:min(600px,80vw);display:none;max-height:300px;overflow:auto"></div>
        <div id="mvGrades" class="stack mt"></div>
        <label class="field mt">${tipo === "entrada" ? "Fornecedor / nota (opcional)" : "Motivo"}<input class="input" id="mvObs" placeholder="${tipo === "entrada" ? "Ex.: Fornecedor X, NF 1234" : tipo === "saida" ? "Ex.: peça com defeito" : "Ex.: inventário de dezembro"}"></label>`,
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
    const atualizarTotal = () => { U.$("#mvTot", el).textContent = tipo === "ajuste" ? `${total()} peça(s) de diferença` : `${total()} peça(s)`; };

    const desenhar = () => {
      U.$("#mvGrades", el).innerHTML = lista.map((id) => {
        const p = Loja.produto(id);
        const cs = [...new Set(Loja.variantesOrdenadas(p).map((v) => v.cor || ""))];
        const ts = [...new Set(p.variantes.map((v) => v.tamanho || ""))].sort(Loja.ordTam);
        return `<div class="card"><div class="card__head"><h3>${U.esc(p.nome)}</h3><span class="muted small">${U.esc(p.ref || "")}</span><span class="spacer"></span>
            ${tipo === "entrada" ? `<label class="row small">Custo un. R$ <input class="input num" data-custo="${p.id}" style="width:90px" inputmode="decimal" value="${custos.has(p.id) ? U.num2(custos.get(p.id)) : p.custo ? U.num2(p.custo) : ""}"></label>` : ""}
            <button class="iconbtn" data-tirar="${p.id}" title="Tirar da lista">${U.icon("x")}</button></div>
          <div class="table-wrap"><table class="t compact"><thead><tr><th>Cor</th>${ts.map((t) => `<th class="center">${U.esc(t)}</th>`).join("")}</tr></thead><tbody>
          ${cs.map((c) => `<tr><td>${U.esc(c || "—")}</td>${ts.map((t) => {
            const v = p.variantes.find((x) => (x.cor || "") === c && (x.tamanho || "") === t);
            if (!v) return `<td class="center muted">—</td>`;
            const q = qtds.get(v.id);
            return `<td class="center"><input class="input num" data-q="${v.id}" inputmode="numeric" style="width:64px;margin:auto" value="${q ?? ""}" placeholder="0">
              <div class="muted small" style="margin-top:2px">tem ${v.estoque || 0}${tipo === "ajuste" && q != null && q !== (v.estoque || 0) ? ` → <b style="color:var(--mauve-700)">${q > (v.estoque || 0) ? "+" : ""}${q - (v.estoque || 0)}</b>` : ""}</div></td>`;
          }).join("")}</tr>`).join("")}</tbody></table></div></div>`;
      }).join("") || `<div class="empty">Nenhuma peça na lista ainda.</div>`;
      atualizarTotal();
    };

    const mostrarSug = () => {
      const q = busca.value.trim();
      if (!q) { sug.style.display = "none"; return; }
      const res = Loja.buscarProdutos(q, { inativos: true }).slice(0, 12);
      sug.innerHTML = res.length ? res.map((p) => `<div class="prod-hit click" data-pick="${p.id}" style="cursor:pointer"><b>${U.esc(p.nome)}</b> <span class="muted small">${U.esc(p.ref || "")} · ${Loja.estoqueTotal(p)} un</span></div>`).join("")
        : `<div class="empty">Nada encontrado. <a href="#" data-novo>Cadastrar nova peça</a></div>`;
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
      if (e.target.dataset.custo) custos.set(e.target.dataset.custo, U.parseMoney(e.target.value));
    });
    el.addEventListener("change", (e) => { if (e.target.dataset.q && tipo === "ajuste") setTimeout(desenhar, 0); });

    U.$("#mvOk", el).addEventListener("click", async () => {
      const obs = U.$("#mvObs", el).value.trim();
      const itens = [];
      const etiquetas = [];
      for (const id of lista) {
        const p = Loja.produto(id);
        const custo = custos.has(id) ? custos.get(id) : null;
        for (const v of p.variantes) {
          const q = qtds.get(v.id);
          if (q == null) continue;
          let delta = tipo === "entrada" ? q : tipo === "saida" ? -q : q - (v.estoque || 0);
          if (!delta) continue;
          itens.push({ varianteId: v.id, qtd: delta, tipo, obs, custo: tipo === "entrada" && custo ? custo : null });
          if (tipo === "entrada") etiquetas.push({ varianteId: v.id, qtd: q });
        }
        if (tipo === "entrada" && custo && custo !== p.custo) { p.custo = custo; await DB.put("produtos", p); }
      }
      if (!itens.length) { U.toast("Nenhuma quantidade informada.", "bad"); return; }
      await Loja.movimentar(itens);
      m.close();
      U.toast(`${TITULOS[tipo][0]} registrada: ${itens.reduce((s, i) => s + Math.abs(i.qtd), 0)} peça(s).`, "ok");
      if (tipo === "entrada" && (await U.confirm(`Imprimir as etiquetas destas ${etiquetas.reduce((s, i) => s + i.qtd, 0)} peças?`, { title: "Etiquetas", ok: "Sim, ir para etiquetas" }))) {
        App.Etiquetas.adicionar(etiquetas);
        App.ir("etiquetas");
      } else App.rerender();
    });

    desenhar();
    setTimeout(() => busca.focus(), 40);
  }
  App.movimentoGrade = movimentoGrade;

  // ------------------------------------------------------------------
  // Ficha da peça
  // ------------------------------------------------------------------
  function ficha(id) {
    const p = Loja.produto(id);
    if (!p) { U.toast("Peça não encontrada.", "bad"); return; }
    const cs = [...new Set(Loja.variantesOrdenadas(p).map((v) => v.cor || ""))];
    const ts = [...new Set(p.variantes.map((v) => v.tamanho || ""))].sort(Loja.ordTam);
    const movs = DB.all("movimentos").filter((mv) => mv.produtoId === id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 30);
    const vendidas = DB.all("vendas").filter((v) => v.status !== "cancelada").reduce((s, v) => s + v.itens.filter((i) => i.produtoId === id).reduce((a, i) => a + i.qtd, 0), 0);
    const margem = p.preco && p.custo ? ((p.preco - p.custo) / p.preco) * 100 : null;
    U.modal({
      title: p.nome,
      size: "xl",
      body: `<div class="row mb">
          ${p.ativo === false ? '<span class="badge badge--bad">inativa</span>' : ""}
          <span class="badge">${U.esc(p.categoria || "sem categoria")}</span><span class="badge">Ref. ${U.esc(p.ref || "—")}</span>
          <span class="badge badge--dark">${U.money(p.preco)}</span>
          ${p.custo ? `<span class="badge">custo ${U.money(p.custo)}${margem != null ? ` · margem ${U.pct(margem)}` : ""}</span>` : ""}
          <span class="badge badge--info">${vendidas} vendida(s)</span></div>
        ${p.descricao ? `<p class="muted" style="margin-top:0">${U.esc(p.descricao)}</p>` : ""}
        <div class="card"><div class="table-wrap"><table class="t"><thead><tr><th>Cor</th>${ts.map((t) => `<th class="center">${U.esc(t)}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>
          ${cs.map((c) => {
            const vs = p.variantes.filter((v) => (v.cor || "") === c);
            return `<tr><td><b>${U.esc(c || "—")}</b></td>${ts.map((t) => {
              const v = vs.find((x) => (x.tamanho || "") === t);
              if (!v) return '<td class="center muted">—</td>';
              const e = v.estoque || 0, min = Loja.minimo(p, v);
              return `<td class="center"><span class="badge ${e <= 0 ? "badge--bad" : e <= min ? "badge--warn" : "badge--ok"}" style="font-size:14px">${e}</span>
                <div class="muted small mono" title="código de barras">${U.esc(v.codigo)}${v.preco ? `<br>${U.money(v.preco)}` : ""}</div></td>`;
            }).join("")}<td class="num"><b>${vs.reduce((s, v) => s + (v.estoque || 0), 0)}</b></td></tr>`;
          }).join("")}</tbody>
          <tfoot><tr><td>Total</td>${ts.map((t) => `<td class="center">${p.variantes.filter((v) => (v.tamanho || "") === t).reduce((s, v) => s + (v.estoque || 0), 0)}</td>`).join("")}<td class="num">${Loja.estoqueTotal(p)}</td></tr></tfoot></table></div></div>
        <h3 class="mt mb" style="font-size:15px;font-weight:600">Últimas movimentações</h3>
        <div class="card">${movs.length ? `<table class="t compact"><thead><tr><th>Data</th><th>Tipo</th><th>Variação</th><th class="num">Qtd.</th><th class="num">Saldo</th><th>Obs.</th></tr></thead><tbody>
          ${movs.map((mv) => `<tr><td class="nowrap">${U.fmtDateTime(mv.data)}</td><td><span class="badge badge--${(Loja.TIPOS_MOV[mv.tipo] || {}).badge || ""}">${(Loja.TIPOS_MOV[mv.tipo] || {}).nome || mv.tipo}</span></td>
            <td>${U.esc(mv.variante)}</td><td class="num">${mv.qtd > 0 ? "+" : ""}${mv.qtd}</td><td class="num">${mv.saldo}</td><td class="small">${U.esc(mv.obs)}</td></tr>`).join("")}
          </tbody></table>` : `<div class="empty">Sem movimentações.</div>`}</div>`,
      foot: `<button class="btn" data-a="duplicar">${U.icon("copy")} Duplicar</button>
        <button class="btn" data-a="etiquetas">${U.icon("tag")} Etiquetas</button>
        <button class="btn" data-a="saida">${U.icon("up")} Saída</button>
        <button class="btn" data-a="ajuste">${U.icon("swap")} Ajustar contagem</button>
        <button class="btn" data-a="entrada">${U.icon("in")} Entrada</button>
        <button class="btn btn--primary" data-a="editar">${U.icon("edit")} Editar</button>`,
      onOpen: (el, close) => U.on(el, "click", "[data-a]", (e, t) => {
        close();
        const a = t.dataset.a;
        if (a === "editar") editor(p);
        else if (a === "etiquetas") { App.Etiquetas.adicionar(p.variantes.map((v) => ({ varianteId: v.id, qtd: Math.max(1, v.estoque || 0) }))); App.ir("etiquetas"); }
        else if (a === "duplicar") {
          const copia = JSON.parse(JSON.stringify(p));
          copia.id = U.uid(); copia.ref = ""; copia.nome = p.nome + " (cópia)"; copia.criadoEm = U.now();
          copia.variantes = copia.variantes.map((v) => ({ ...v, id: U.uid(), codigo: "", codigoFornecedor: "", estoque: 0 }));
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
    return lista;
  }

  function desenharLista(el) {
    const lista = linhasProdutos();
    const tot = lista.reduce((s, p) => s + Loja.estoqueTotal(p), 0);
    U.$("#listaProd", el).innerHTML = lista.length ? `<table class="t"><thead><tr><th>Ref.</th><th>Peça</th><th>Cores</th><th>Tamanhos</th><th class="num">Preço</th><th class="num">Estoque</th><th></th></tr></thead><tbody>
      ${lista.map((p) => {
        const e = Loja.estoqueTotal(p);
        const baixo = p.variantes.filter((v) => (v.estoque || 0) <= Loja.minimo(p, v) && (v.estoque || 0) > 0).length;
        const zer = p.variantes.filter((v) => (v.estoque || 0) <= 0).length;
        const cores = [...new Set(p.variantes.map((v) => v.cor).filter(Boolean))];
        const tams = [...new Set(p.variantes.map((v) => v.tamanho).filter(Boolean))].sort(Loja.ordTam);
        return `<tr class="click" data-ficha="${p.id}">
          <td class="muted mono small">${U.esc(p.ref || "")}</td>
          <td><b style="font-weight:500">${U.esc(p.nome)}</b>${p.ativo === false ? ' <span class="badge badge--bad">inativa</span>' : ""}<div class="muted small">${U.esc(p.categoria || "")}</div></td>
          <td class="small">${U.esc(cores.slice(0, 4).join(", "))}${cores.length > 4 ? ` +${cores.length - 4}` : ""}</td>
          <td class="small">${U.esc(tams.join(" "))}</td>
          <td class="num">${p.preco ? U.money(p.preco) : '<span class="badge badge--warn">sem preço</span>'}</td>
          <td class="num"><b>${e}</b>${zer && e > 0 ? ` <span class="badge badge--bad" title="variações esgotadas">${zer} esg.</span>` : ""}${baixo ? ` <span class="badge badge--warn" title="variações com estoque baixo">${baixo} baixo</span>` : ""}</td>
          <td class="right nowrap"><button class="btn btn--sm" data-etq="${p.id}" title="Imprimir etiquetas">${U.icon("tag")}</button>
            <button class="btn btn--sm" data-entrada="${p.id}" title="Entrada">${U.icon("in")}</button>
            <button class="btn btn--sm" data-editar="${p.id}" title="Editar">${U.icon("edit")}</button></td></tr>`;
      }).join("")}</tbody><tfoot><tr><td></td><td>${lista.length} peça(s)</td><td colspan="3"></td><td class="num">${tot}</td><td></td></tr></tfoot></table>`
      : `<div class="empty"><b>${DB.count("produtos") ? "Nenhuma peça com esse filtro" : "Nenhuma peça cadastrada ainda"}</b>
        ${DB.count("produtos") ? "" : `Clique em <b>Nova peça</b> ou <a href="#/config">importe o catálogo 2026</a>.`}</div>`;
  }

  function desenharMovs(el) {
    let movs = DB.all("movimentos").sort((a, b) => b.data.localeCompare(a.data));
    if (filtro.movTipo) movs = movs.filter((m) => m.tipo === filtro.movTipo);
    if (filtro.movQ) movs = movs.filter((m) => U.match(filtro.movQ, m.nome, m.variante, m.obs));
    const mostrar = movs.slice(0, 400);
    U.$("#listaMov", el).innerHTML = mostrar.length ? `<table class="t compact"><thead><tr><th>Data</th><th>Tipo</th><th>Peça</th><th>Variação</th><th class="num">Qtd.</th><th class="num">Saldo</th><th>Obs.</th></tr></thead><tbody>
      ${mostrar.map((m) => `<tr class="click" data-ficha="${m.produtoId}"><td class="nowrap">${U.fmtDateTime(m.data)}</td>
        <td><span class="badge badge--${(Loja.TIPOS_MOV[m.tipo] || {}).badge || ""}">${(Loja.TIPOS_MOV[m.tipo] || {}).nome || m.tipo}</span></td>
        <td>${U.esc(m.nome)}</td><td>${U.esc(m.variante)}</td><td class="num">${m.qtd > 0 ? "+" : ""}${m.qtd}</td><td class="num">${m.saldo}</td><td class="small">${U.esc(m.obs)}</td></tr>`).join("")}
      </tbody></table>${movs.length > 400 ? `<div class="card__body muted small">Mostrando as 400 mais recentes de ${movs.length}.</div>` : ""}`
      : `<div class="empty">Nenhuma movimentação.</div>`;
  }

  App.views.estoque = {
    render(el, abrirId) {
      const cats = [...new Set(DB.all("produtos").map((p) => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
      const ve = Loja.valorEstoque();
      el.innerHTML = `${App.head("Produtos e estoque", `${ve.pecas} peças em estoque · ${U.money(ve.venda)} em preço de venda${ve.custo ? ` · ${U.money(ve.custo)} de custo` : ""}`,
        `<button class="btn" id="bAjuste">${U.icon("swap")} Inventário</button>
         <button class="btn" id="bSaida">${U.icon("up")} Saída</button>
         <button class="btn" id="bEntrada">${U.icon("in")} Entrada de mercadoria</button>
         <button class="btn btn--primary" id="bNova">${U.icon("plus")} Nova peça</button>`)}
        <div class="tabs"><button data-aba="produtos" class="${filtro.aba === "produtos" ? "on" : ""}">Peças</button><button data-aba="movs" class="${filtro.aba === "movs" ? "on" : ""}">Histórico de movimentações</button></div>
        <div ${filtro.aba !== "produtos" ? "hidden" : ""} id="abaProd">
          <div class="row mb">
            <div class="search grow" style="max-width:420px"><span>${U.icon("search")}</span><input class="input" id="fQ" placeholder="Buscar por nome, cor, ref. ou código" value="${U.esc(filtro.q)}"></div>
            <select class="input" id="fCat" style="width:auto"><option value="">Todas as categorias</option>${cats.map((c) => `<option ${filtro.cat === c ? "selected" : ""}>${U.esc(c)}</option>`).join("")}</select>
            <select class="input" id="fSit" style="width:auto">
              ${[["", "Todas"], ["com", "Com estoque"], ["baixo", "Estoque baixo/esgotado"], ["zerado", "Sem estoque"], ["semPreco", "Sem preço"]].map(([v, n]) => `<option value="${v}" ${filtro.situacao === v ? "selected" : ""}>${n}</option>`).join("")}</select>
            <label class="check"><input type="checkbox" id="fIn" ${filtro.inativos ? "checked" : ""}> Mostrar inativas</label>
          </div>
          <div class="card table-wrap" id="listaProd"></div>
        </div>
        <div ${filtro.aba !== "movs" ? "hidden" : ""} id="abaMov">
          <div class="row mb">
            <div class="search grow" style="max-width:420px"><span>${U.icon("search")}</span><input class="input" id="mQ" placeholder="Buscar peça ou observação" value="${U.esc(filtro.movQ)}"></div>
            <select class="input" id="mTipo" style="width:auto"><option value="">Todos os tipos</option>${Object.entries(Loja.TIPOS_MOV).map(([k, t]) => `<option value="${k}" ${filtro.movTipo === k ? "selected" : ""}>${t.nome}</option>`).join("")}</select>
          </div>
          <div class="card table-wrap" id="listaMov"></div>
        </div>`;

      const redesenhar = () => (filtro.aba === "produtos" ? desenharLista(el) : desenharMovs(el));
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
      U.on(el, "click", "[data-ficha]", (e, t) => { if (!e.target.closest("button")) ficha(t.dataset.ficha); });
      redesenhar();
      if (abrirId) { history.replaceState(null, "", "#/estoque"); ficha(abrirId); }
    },
  };
})();
