/* =====================================================================
   Etiquetas com código de barras: impressora térmica (rolo) ou folha A4
   ===================================================================== */
(function () {
  const CHAVE = "mova-fila-etiquetas";
  let fila = (() => { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return []; } })();
  const salvarFila = () => localStorage.setItem(CHAVE, JSON.stringify(fila));

  // Medidas em mm. pagL/pagA = página; cols × lins etiquetas; mTopo/mEsq = margens; gapX/gapY = espaço entre etiquetas
  const PRESETS = {
    t40x25: { nome: "Térmica 40 × 25 mm (1 coluna)", pagL: 40, pagA: 25, cols: 1, lins: 1, etqL: 40, etqA: 25, mTopo: 0, mEsq: 0, gapX: 0, gapY: 0 },
    t50x30: { nome: "Térmica 50 × 30 mm (1 coluna)", pagL: 50, pagA: 30, cols: 1, lins: 1, etqL: 50, etqA: 30, mTopo: 0, mEsq: 0, gapX: 0, gapY: 0 },
    t60x40: { nome: "Térmica 60 × 40 mm (1 coluna)", pagL: 60, pagA: 40, cols: 1, lins: 1, etqL: 60, etqA: 40, mTopo: 0, mEsq: 0, gapX: 0, gapY: 0 },
    t40x25x2: { nome: "Térmica 40 × 25 mm (2 colunas)", pagL: 84, pagA: 25, cols: 2, lins: 1, etqL: 40, etqA: 25, mTopo: 0, mEsq: 1, gapX: 2, gapY: 0 },
    t33x22x3: { nome: "Térmica 33 × 22 mm (3 colunas)", pagL: 106, pagA: 22, cols: 3, lins: 1, etqL: 33, etqA: 22, mTopo: 0, mEsq: 1.5, gapX: 3, gapY: 0 },
    tag35x60: { nome: "Tag vertical 35 × 60 mm (térmica)", pagL: 35, pagA: 60, cols: 1, lins: 1, etqL: 35, etqA: 60, mTopo: 0, mEsq: 0, gapX: 0, gapY: 0 },
    a4_21: { nome: "Folha A4 — 21 etiquetas 63,5 × 38,1 mm (tipo Pimaco A4260)", pagL: 210, pagA: 297, cols: 3, lins: 7, etqL: 63.5, etqA: 38.1, mTopo: 15.15, mEsq: 7.2, gapX: 2.5, gapY: 0 },
    a4_24: { nome: "Folha A4 — 24 etiquetas 63,5 × 33,9 mm", pagL: 210, pagA: 297, cols: 3, lins: 8, etqL: 63.5, etqA: 33.9, mTopo: 12.9, mEsq: 7.2, gapX: 2.5, gapY: 0 },
    a4_65: { nome: "Folha A4 — 65 etiquetas 38,1 × 21,2 mm (tipo Pimaco A4251)", pagL: 210, pagA: 297, cols: 5, lins: 13, etqL: 38.1, etqA: 21.2, mTopo: 10.7, mEsq: 4.75, gapX: 2.5, gapY: 0 },
    carta_30: { nome: "Folha Carta — 30 etiquetas 25,4 × 66,7 mm (tipo Pimaco 6180)", pagL: 215.9, pagA: 279.4, cols: 3, lins: 10, etqL: 66.7, etqA: 25.4, mTopo: 12.7, mEsq: 4.76, gapX: 3.17, gapY: 0 },
    custom: { nome: "Personalizado…" },
  };
  const CAMPOS = [
    ["loja", "Nome da loja"], ["nome", "Nome da peça"], ["tamanho", "Tamanho"], ["cor", "Cor"],
    ["preco", "Preço"], ["barras", "Código de barras"], ["ref", "Referência"],
  ];
  const padrao = () => ({
    preset: "t40x25", custom: { ...PRESETS.a4_21 }, pular: 0,
    campos: { loja: true, nome: true, tamanho: true, cor: true, preco: true, barras: true, ref: false },
    deslocX: 0, deslocY: 0,
  });
  const conf = () => {
    const c = DB.cfg("etiqueta", {});
    const p = padrao();
    return { ...p, ...c, campos: { ...p.campos, ...(c.campos || {}) }, custom: { ...p.custom, ...(c.custom || {}) } };
  };
  const salvarConf = (c) => DB.setCfg("etiqueta", c);
  const layout = (c) => {
    const l = c.preset === "custom" ? c.custom : PRESETS[c.preset] || PRESETS.t40x25;
    return { ...l, ...(c.preset === "custom" ? {} : {}) };
  };

  // ---------- Desenho de uma etiqueta ----------
  function etiquetaHTML(item, L, campos) {
    const { p, v } = item;
    const k = Math.max(0.7, Math.min(1.9, Math.min(L.etqA / 25, L.etqL / 40)));
    const lojaNome = Loja.cfg().loja.nome;
    const larguraBarra = Math.min(L.etqL - 3, Barcode.largura(v.codigo) * 0.5);
    const altBarra = Math.max(5, Math.min(L.etqA * 0.3, 14));
    const vertical = L.etqA > L.etqL * 1.3;
    const fs = (mm) => `font-size:${(mm * k).toFixed(2)}mm`;
    return `
      ${campos.loja ? `<div class="lbl__loja" style="${fs(vertical ? 3.6 : 2.7)}">${U.esc(lojaNome)}</div>` : ""}
      ${campos.nome ? `<div class="lbl__nome" style="${fs(2.6)}">${U.esc(p.nome)}</div>` : ""}
      ${campos.tamanho || campos.cor ? `<div class="lbl__mid" style="${fs(2.4)}">
        ${campos.tamanho && v.tamanho ? `<span class="lbl__tam" style="${fs(vertical ? 4.4 : 3)}">${U.esc(v.tamanho)}</span>` : ""}
        ${campos.cor && v.cor ? `<span class="lbl__cor">${U.esc(v.cor)}</span>` : ""}</div>` : ""}
      ${campos.preco ? `<div class="lbl__preco" style="${fs(vertical ? 5 : 3.8)}">${U.money(Loja.precoVar(p, v))}</div>` : ""}
      ${campos.barras ? `<div class="lbl__bar">${Barcode.svg(v.codigo, { widthMm: larguraBarra, heightMm: altBarra })}
        <div class="lbl__cod" style="${fs(1.9)}">${U.esc(v.codigo)}${campos.ref && p.ref ? ` · ${U.esc(p.ref)}` : ""}</div></div>`
        : campos.ref && p.ref ? `<div class="lbl__cod" style="${fs(1.9)}">${U.esc(p.ref)}</div>` : ""}`;
  }

  /** Monta as páginas (HTML) com as etiquetas da fila */
  function paginasHTML(c, { teste = false } = {}) {
    const L = layout(c);
    const porPag = Math.max(1, L.cols * L.lins);
    const itens = [];
    const fonte = teste ? fila.slice(0, 1).map((f) => ({ ...f, qtd: 1 })) : fila;
    for (const f of fonte) {
      const a = Loja.variante(f.varianteId);
      if (!a) continue;
      for (let i = 0; i < f.qtd; i++) itens.push(a);
    }
    if (!itens.length) return { html: "", paginas: 0, total: 0 };
    const pular = porPag > 1 && !teste ? Math.min(porPag - 1, Math.max(0, c.pular | 0)) : 0;
    const slots = [...Array(pular).fill(null), ...itens];
    const paginas = [];
    for (let i = 0; i < slots.length; i += porPag) paginas.push(slots.slice(i, i + porPag));
    const pad = Math.max(0.8, Math.min(2, L.etqA * 0.05));
    const html = paginas.map((pg) => `<div class="lbl-page" style="width:${L.pagL}mm;height:${L.pagA}mm">
      ${pg.map((it, idx) => {
        if (!it) return "";
        const col = idx % L.cols, lin = Math.floor(idx / L.cols);
        const x = L.mEsq + col * (L.etqL + L.gapX) + (c.deslocX || 0);
        const y = L.mTopo + lin * (L.etqA + L.gapY) + (c.deslocY || 0);
        return `<div class="lbl" style="left:${x}mm;top:${y}mm;width:${L.etqL}mm;height:${L.etqA}mm;padding:${pad}mm">${etiquetaHTML(it, L, c.campos)}</div>`;
      }).join("")}</div>`).join("");
    return { html, paginas: paginas.length, total: itens.length, L };
  }

  function imprimir(teste) {
    const c = conf();
    const r = paginasHTML(c, { teste });
    if (!r.total) { U.toast("A fila de etiquetas está vazia.", "bad"); return; }
    U.print(r.html, `size: ${r.L.pagL}mm ${r.L.pagA}mm; margin: 0`);
  }

  App.Etiquetas = {
    adicionar(lista) {
      for (const it of lista) {
        if (!it.qtd) continue;
        const ex = fila.find((f) => f.varianteId === it.varianteId);
        if (ex) ex.qtd += it.qtd; else fila.push({ varianteId: it.varianteId, qtd: it.qtd });
      }
      salvarFila();
      U.toast(`${lista.reduce((s, i) => s + i.qtd, 0)} etiqueta(s) na fila de impressão.`, "ok");
    },
  };

  // ---------- Tela ----------
  App.views.etiquetas = {
    render(el) {
      el.innerHTML = `${App.head("Etiquetas", "Bipe ou busque as peças, escolha o modelo de etiqueta e imprima",
        `<button class="btn" id="eTeste">${U.icon("print")} Imprimir 1 de teste</button>
         <button class="btn btn--brand" id="eImp">${U.icon("print")} Imprimir etiquetas</button>`)}
        <div class="grid" style="grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start">
          <div class="stack">
            <div class="search" style="position:relative"><span>${U.icon("barcode")}</span><input class="input input--lg" id="eBusca" placeholder="Bipe o código ou busque a peça…" autocomplete="off"></div>
            <div id="eSug"></div>
            <div class="card">
              <div class="card__head"><h2>Fila de impressão</h2><span class="spacer"></span>
                <button class="btn btn--sm" id="eTodas">Todas as peças com estoque</button>
                <button class="btn btn--sm btn--danger" id="eLimpar">Limpar</button></div>
              <div class="table-wrap" id="eFila"></div>
            </div>
          </div>
          <div class="stack">
            <div class="card"><div class="card__head"><h2>Modelo da etiqueta</h2></div><div class="card__body stack" id="eConf"></div></div>
            <div class="card"><div class="card__head"><h2>Prévia</h2><span class="spacer"></span><span class="muted small" id="eInfo"></span></div>
              <div class="card__body"><div class="label-preview-wrap" id="ePrev"></div></div></div>
          </div>
        </div>`;

      const desenharFila = () => {
        fila = fila.filter((f) => Loja.variante(f.varianteId));
        const total = fila.reduce((s, f) => s + f.qtd, 0);
        U.$("#eFila", el).innerHTML = fila.length ? `<table class="t compact"><thead><tr><th>Peça</th><th>Variação</th><th class="num">Preço</th><th class="num">Qtd.</th><th></th></tr></thead><tbody>
          ${fila.map((f, i) => {
            const { p, v } = Loja.variante(f.varianteId);
            return `<tr><td>${U.esc(p.nome)}<div class="muted small mono">${U.esc(v.codigo)}</div></td><td>${U.esc(Loja.descVar(v))}</td><td class="num">${U.money(Loja.precoVar(p, v))}</td>
              <td class="num"><input class="input num" data-qf="${i}" value="${f.qtd}" inputmode="numeric" style="width:64px;margin-left:auto"></td>
              <td><button class="iconbtn" data-rmf="${i}">${U.icon("x")}</button></td></tr>`;
          }).join("")}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${total}</td><td></td></tr></tfoot></table>`
          : `<div class="empty"><b>Fila vazia</b>Busque a peça no campo acima e clique no tamanho (ou em "+ todas as cores/tamanhos"). Também dá para bipar, ou use o botão "Etiquetas" na ficha da peça. Depois de uma entrada de mercadoria o sistema oferece imprimir as etiquetas.</div>`;
        salvarFila();
        desenharPrevia();
      };

      const desenharConf = () => {
        const c = conf();
        const L = layout(c);
        const porPag = L.cols * L.lins;
        U.$("#eConf", el).innerHTML = `
          <label class="field">Tamanho / papel<select class="input" id="cPreset">${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}" ${c.preset === k ? "selected" : ""}>${p.nome}</option>`).join("")}</select></label>
          ${c.preset === "custom" ? `<div class="form-grid form-grid-4">
            ${[["pagL", "Largura página"], ["pagA", "Altura página"], ["cols", "Colunas"], ["lins", "Linhas"], ["etqL", "Largura etiqueta"], ["etqA", "Altura etiqueta"], ["mEsq", "Margem esquerda"], ["mTopo", "Margem topo"], ["gapX", "Espaço horizontal"], ["gapY", "Espaço vertical"]]
              .map(([k, n]) => `<label class="field">${n}<input class="input num" data-cust="${k}" value="${String(c.custom[k]).replace(".", ",")}" inputmode="decimal"></label>`).join("")}
            </div><p class="muted small" style="margin:0">Medidas em milímetros. Elas vêm escritas na caixa das etiquetas.</p>` : ""}
          <div><div class="muted small" style="margin-bottom:6px">O que aparece na etiqueta</div>
            <div class="chips">${CAMPOS.map(([k, n]) => `<button class="chip ${c.campos[k] ? "on" : ""}" data-campo="${k}">${n}</button>`).join("")}</div></div>
          ${porPag > 1 ? `<label class="field">Pular etiquetas já usadas na 1ª folha <span class="hint">para reaproveitar folha começada (0 a ${porPag - 1})</span>
            <input class="input num" id="cPular" value="${c.pular || 0}" inputmode="numeric" style="max-width:120px"></label>` : ""}
          <details><summary class="small muted" style="cursor:pointer">Ajuste fino (se a impressão sair deslocada)</summary>
            <div class="form-grid mt"><label class="field">Mover → (mm)<input class="input num" id="cDx" value="${String(c.deslocX || 0).replace(".", ",")}"></label>
            <label class="field">Mover ↓ (mm)<input class="input num" id="cDy" value="${String(c.deslocY || 0).replace(".", ",")}"></label></div></details>`;
      };

      const desenharPrevia = () => {
        const c = conf();
        const r = paginasHTML(c);
        const box = U.$("#ePrev", el);
        if (!r.total) {
          // mostra exemplo
          const exemplo = { p: { nome: "Legging Isabela", ref: "MV0001", preco: 210 }, v: { cor: "Preto", tamanho: "M", codigo: "20000001" } };
          const L = layout(c);
          box.innerHTML = `<div class="lbl-page" style="width:${L.etqL}mm;height:${L.etqA}mm;position:relative;margin:auto"><div class="lbl" style="left:0;top:0;width:${L.etqL}mm;height:${L.etqA}mm;padding:1mm">${etiquetaHTML(exemplo, L, c.campos)}</div></div>`;
          const pg = box.firstElementChild;
          pg.style.zoom = Math.min(2.5, (box.clientWidth - 40) / (L.etqL * 3.78)).toFixed(2);
          U.$("#eInfo", el).textContent = "exemplo";
          return;
        }
        box.innerHTML = r.html;
        const zoom = Math.min(r.L.pagL > 100 ? 1 : 2.5, (box.clientWidth - 40) / (r.L.pagL * 3.78));
        U.$$(".lbl-page", box).slice(0, 30).forEach((pg) => (pg.style.zoom = zoom.toFixed(2)));
        U.$$(".lbl-page", box).slice(30).forEach((pg) => pg.remove());
        U.$("#eInfo", el).textContent = `${r.total} etiqueta(s) · ${r.paginas} ${r.L.pagA > 100 ? "folha(s)" : "página(s)"}${r.paginas > 30 ? " (prévia das 30 primeiras)" : ""}`;
      };

      const atualizarConf = (fn) => { const c = conf(); fn(c); salvarConf(c); setTimeout(() => { desenharConf(); desenharPrevia(); }, 0); };
      U.$("#eConf", el).addEventListener("change", (e) => {
        const t = e.target;
        if (t.id === "cPreset") atualizarConf((c) => (c.preset = t.value));
        else if (t.dataset.cust) atualizarConf((c) => (c.custom[t.dataset.cust] = U.parseMoney(t.value)));
        else if (t.id === "cPular") atualizarConf((c) => (c.pular = parseInt(t.value, 10) || 0));
        else if (t.id === "cDx") atualizarConf((c) => (c.deslocX = U.parseMoney(t.value)));
        else if (t.id === "cDy") atualizarConf((c) => (c.deslocY = U.parseMoney(t.value)));
      });
      U.on(el, "click", "[data-campo]", (e, t) => atualizarConf((c) => (c.campos[t.dataset.campo] = !c.campos[t.dataset.campo])));

      // Busca / bipe
      const busca = U.$("#eBusca", el);
      const sug = U.$("#eSug", el);
      const mostrarSug = () => {
        const q = busca.value.trim();
        if (!q) { sug.innerHTML = ""; return; }
        const res = Loja.buscarProdutos(q, { inativos: true }).slice(0, 8);
        sug.innerHTML = res.length ? `<div class="card">${res.map((p) => `<div class="prod-hit"><div class="prod-hit__top"><b>${U.esc(p.nome)}</b><span class="spacer"></span>
          <button class="btn btn--sm" data-addprod="${p.id}">+ todas as cores/tamanhos</button></div>
          <div class="grade">${Loja.grade(p).map((g) => `<div class="grade__row"><div class="grade__cor">${U.esc(g.cor || "—")}</div>
            ${g.vars.map((v) => `<button class="var-btn" data-addv="${v.id}"><b>${U.esc(v.tamanho || "U")}</b><small>${v.estoque || 0} un</small></button>`).join("")}</div>`).join("")}</div></div>`).join("")}</div>`
          : `<div class="muted small">Nada encontrado.</div>`;
      };
      busca.addEventListener("input", U.debounce(mostrarSug, 120));
      busca.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        const a = Loja.porCodigo(busca.value);
        if (a) { App.Etiquetas.adicionar([{ varianteId: a.v.id, qtd: 1 }]); busca.value = ""; sug.innerHTML = ""; desenharFila(); }
      });
      U.on(el, "click", "[data-addv]", (e, t) => { App.Etiquetas.adicionar([{ varianteId: t.dataset.addv, qtd: 1 }]); desenharFila(); });
      U.on(el, "click", "[data-addprod]", (e, t) => {
        const p = Loja.produto(t.dataset.addprod);
        const comEstoque = p.variantes.filter((v) => (v.estoque || 0) > 0);
        if (comEstoque.length) App.Etiquetas.adicionar(comEstoque.map((v) => ({ varianteId: v.id, qtd: v.estoque })));
        else {
          App.Etiquetas.adicionar(p.variantes.map((v) => ({ varianteId: v.id, qtd: 1 })));
          U.toast("Esta peça está sem estoque: coloquei 1 etiqueta de cada. Ajuste a quantidade na fila.", "warn");
        }
        desenharFila();
      });
      U.on(el, "click", "[data-rmf]", (e, t) => { fila.splice(+t.dataset.rmf, 1); desenharFila(); });
      el.addEventListener("change", (e) => {
        if (e.target.dataset.qf == null) return;
        const q = parseInt(e.target.value, 10) || 0;
        if (q <= 0) fila.splice(+e.target.dataset.qf, 1); else fila[+e.target.dataset.qf].qtd = q;
        setTimeout(desenharFila, 0); // fora do evento, para não apagar o campo que está perdendo o foco
      });
      U.$("#eTodas", el).addEventListener("click", async () => {
        const lista = [];
        Loja.produtos().forEach((p) => p.variantes.forEach((v) => v.estoque > 0 && lista.push({ varianteId: v.id, qtd: v.estoque })));
        if (!lista.length) return U.toast("Nenhuma peça com estoque.", "bad");
        if (!(await U.confirm(`Colocar ${lista.reduce((s, i) => s + i.qtd, 0)} etiquetas na fila (uma para cada peça em estoque)?`))) return;
        fila = []; App.Etiquetas.adicionar(lista); desenharFila();
      });
      U.$("#eLimpar", el).addEventListener("click", () => { fila = []; desenharFila(); });
      U.$("#eImp", el).addEventListener("click", () => imprimir(false));
      U.$("#eTeste", el).addEventListener("click", () => imprimir(true));

      desenharConf();
      desenharFila();
      setTimeout(() => busca.focus(), 30);
    },
  };
})();
