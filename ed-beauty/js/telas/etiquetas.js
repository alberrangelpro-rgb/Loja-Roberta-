/* =====================================================================
   Etiquetas com código de barras: impressora térmica (rolo) ou folha A4
   ===================================================================== */
(function () {
  const CHAVE = "edb-fila-etiquetas";
  let fila = (() => { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; } catch { return []; } })();
  const salvarFila = () => localStorage.setItem(CHAVE, JSON.stringify(fila));

  // Posições individuais na folha: etiquetas fixadas num lugar, espaços marcados como já usados
  // e ajuste fino (mm) de uma etiqueta só. Cada etiqueta da fila tem uma chave "varianteId#n".
  const CHAVE_POS = "edb-posicoes-etiquetas";
  const posVazio = () => ({ fixos: {}, bloq: [], ajuste: {} });
  let pos = (() => { try { return { ...posVazio(), ...JSON.parse(localStorage.getItem(CHAVE_POS)) }; } catch { return posVazio(); } })();
  const salvarPos = () => localStorage.setItem(CHAVE_POS, JSON.stringify(pos));
  const limparPos = () => { pos = posVazio(); salvarPos(); };
  const temPos = () => Object.keys(pos.fixos).length || pos.bloq.length || Object.keys(pos.ajuste).length;
  let sel = null; // etiqueta selecionada na prévia
  const varDe = (chave) => chave.slice(0, chave.lastIndexOf("#"));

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
    ["loja", "Nome da loja"], ["marca", "Marca"], ["nome", "Nome do produto"], ["tamanho", "Tamanho/volume"], ["cor", "Tom/cor"],
    ["preco", "Preço"], ["validade", "Validade"], ["barras", "Código de barras"], ["ref", "Referência"],
  ];
  const padrao = () => ({
    preset: "t40x25", custom: { ...PRESETS.a4_21 }, pular: 0,
    campos: { loja: true, marca: true, nome: true, tamanho: true, cor: true, preco: true, validade: false, barras: true, ref: false },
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
    const lv = v.lotes ? Loja.proxValidade(v) : v.validadeEx ? { validade: v.validadeEx } : null;
    const val = lv ? `${lv.validade.slice(5, 7)}/${lv.validade.slice(0, 4)}` : "";
    return `
      ${campos.loja ? `<div class="lbl__loja" style="${fs(vertical ? 3.6 : 2.7)}">${U.esc(lojaNome)}</div>` : ""}
      ${campos.marca && p.marca ? `<div class="lbl__marca" style="${fs(1.9)}">${U.esc(p.marca)}</div>` : ""}
      ${campos.nome ? `<div class="lbl__nome" style="${fs(2.6)}">${U.esc(p.nome)}</div>` : ""}
      ${campos.tamanho || campos.cor ? `<div class="lbl__mid" style="${fs(2.4)}">
        ${campos.tamanho && v.tamanho ? `<span class="lbl__tam" style="${fs(vertical ? 4.4 : 3)}">${U.esc(v.tamanho)}</span>` : ""}
        ${campos.cor && v.cor ? `<span class="lbl__cor">${U.esc(v.cor)}</span>` : ""}</div>` : ""}
      ${campos.preco || (campos.validade && val) ? `<div class="lbl__mid" style="${fs(2)}">
        ${campos.preco ? `<span class="lbl__preco" style="${fs(vertical ? 5 : 3.8)}">${U.money(Loja.precoVar(p, v))}</span>` : ""}
        ${campos.validade && val ? `<span class="lbl__val">VAL ${val}</span>` : ""}</div>` : ""}
      ${campos.barras ? `<div class="lbl__bar">${Barcode.svg(v.codigo, { widthMm: larguraBarra, heightMm: altBarra })}
        <div class="lbl__cod" style="${fs(1.9)}">${U.esc(v.codigo)}${campos.ref && p.ref ? ` · ${U.esc(p.ref)}` : ""}</div></div>`
        : campos.ref && p.ref ? `<div class="lbl__cod" style="${fs(1.9)}">${U.esc(p.ref)}</div>` : ""}`;
  }

  /** Distribui as etiquetas da fila pelos espaços da folha. Retorna { L, porPag, ocupado: Map(slot → item), total, paginas } */
  function distribuir(c, { teste = false } = {}) {
    const L = layout(c);
    const porPag = Math.max(1, L.cols * L.lins);
    const itens = [];
    const fonte = teste ? fila.slice(0, 1).map((f) => ({ ...f, qtd: 1 })) : fila;
    fonte.forEach((f, n) => {
      const a = Loja.variante(f.varianteId);
      if (!a || a.p.excluidoEm) return;
      for (let i = 0; i < f.qtd; i++) itens.push({ ...a, chave: `${f.varianteId}#${i}`, num: f.qtd > 1 ? `${n + 1}.${i + 1}` : `${n + 1}`, de: f.qtd, k: i + 1 });
    });
    const ocupado = new Map();
    const usarPos = !teste && porPag > 1;
    const pular = usarPos ? Math.min(porPag - 1, Math.max(0, c.pular | 0)) : 0;
    const bloq = new Set(usarPos ? pos.bloq : []);
    for (let i = 0; i < pular; i++) bloq.add(i);
    const livres = [];
    for (const it of itens) {
      const s = usarPos ? pos.fixos[it.chave] : undefined;
      if (s != null && !bloq.has(s) && !ocupado.has(s)) ocupado.set(s, it); else livres.push(it);
    }
    let prox = 0;
    for (const it of livres) {
      while (bloq.has(prox) || ocupado.has(prox)) prox++;
      ocupado.set(prox, it);
    }
    const maxSlot = Math.max(-1, ...ocupado.keys());
    const paginas = itens.length ? Math.floor(maxSlot / porPag) + 1 : 0;
    return { L, porPag, ocupado, bloq, total: itens.length, paginas };
  }

  /** Monta as páginas (HTML). Na prévia, também desenha os espaços vazios (clicáveis). */
  function paginasHTML(c, { teste = false, previa = false } = {}) {
    const d = distribuir(c, { teste });
    const { L, porPag } = d;
    if (!d.total) return { html: "", paginas: 0, total: 0, L };
    const pad = Math.max(0.8, Math.min(2, L.etqA * 0.05));
    let html = "";
    for (let pg = 0; pg < d.paginas; pg++) {
      html += `<div class="lbl-page" style="width:${L.pagL}mm;height:${L.pagA}mm">`;
      for (let idx = 0; idx < porPag; idx++) {
        const slot = pg * porPag + idx;
        const it = d.ocupado.get(slot);
        const col = idx % L.cols, lin = Math.floor(idx / L.cols);
        const aj = it && !teste ? pos.ajuste[it.chave] || {} : {};
        const x = L.mEsq + col * (L.etqL + L.gapX) + (c.deslocX || 0) + (aj.dx || 0);
        const y = L.mTopo + lin * (L.etqA + L.gapY) + (c.deslocY || 0) + (aj.dy || 0);
        const caixa = `left:${x}mm;top:${y}mm;width:${L.etqL}mm;height:${L.etqA}mm`;
        if (it) {
          const cls = !previa || !sel ? "" : sel === it.chave ? "sel" : varDe(sel) === varDe(it.chave) ? "irma" : "";
          html += `<div class="lbl ${cls}" ${previa ? `data-inst="${it.chave}" data-slot="${slot}" title="Nº ${it.num} da fila · clique para ajustar esta etiqueta"` : ""} style="${caixa};padding:${pad}mm">${previa ? `<span class="lbl-num">${it.num}</span>` : ""}${etiquetaHTML(it, L, c.campos)}</div>`;
        } else if (previa && porPag > 1) {
          const usado = d.bloq.has(slot);
          html += `<div class="slot ${usado ? "usado" : ""}" data-slot="${slot}" style="${caixa}" title="${sel ? "Mover a etiqueta selecionada para cá" : usado ? "Espaço marcado como já usado — clique para liberar" : "Clique para marcar como já usado"}">${usado ? "já usada" : ""}</div>`;
        }
      }
      html += `</div>`;
    }
    return { html, paginas: d.paginas, total: d.total, L, d };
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
      el.innerHTML = `${App.head("Etiquetas", "Bipe ou busque os produtos, escolha o modelo de etiqueta e imprima",
        `<button class="btn" id="eTeste">${U.icon("print")} Imprimir 1 de teste</button>
         <button class="btn btn--brand" id="eImp">${U.icon("print")} Imprimir etiquetas</button>`)}
        <div class="grid" style="grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start">
          <div class="stack">
            <div class="search" style="position:relative"><span>${U.icon("barcode")}</span><input class="input input--lg" id="eBusca" placeholder="Bipe o código ou busque o produto…" autocomplete="off"></div>
            <div id="eSug"></div>
            <div class="card">
              <div class="card__head"><h2>Fila de impressão</h2><span class="spacer"></span>
                <button class="btn btn--sm" id="eTodas">Todos os produtos com estoque</button>
                <button class="btn btn--sm btn--danger" id="eLimpar">Limpar</button></div>
              <div class="table-wrap" id="eFila"></div>
            </div>
          </div>
          <div class="stack">
            <div class="card"><div class="card__head"><h2>Modelo da etiqueta</h2></div><div class="card__body stack" id="eConf"></div></div>
            <div class="card"><div class="card__head"><h2>Prévia</h2><span class="spacer"></span><span class="muted small" id="eInfo"></span></div>
              <div class="card__body stack"><div id="ePos"></div><div class="label-preview-wrap" id="ePrev"></div></div></div>
          </div>
        </div>`;

      const desenharFila = () => {
        fila = fila.filter((f) => { const a = Loja.variante(f.varianteId); return a && !a.p.excluidoEm; });
        const total = fila.reduce((s, f) => s + f.qtd, 0);
        U.$("#eFila", el).innerHTML = fila.length ? `<table class="t compact fila-etq"><thead><tr><th class="center">Nº</th><th>Produto</th><th>Variação</th><th class="num">Preço</th><th class="num">Qtd.</th><th></th></tr></thead><tbody>
          ${fila.map((f, i) => {
            const { p, v } = Loja.variante(f.varianteId);
            return `<tr data-fi="${i}" title="Clique para ver esta etiqueta na folha"><td class="center"><span class="fila-num">${i + 1}</span></td><td>${U.esc(Loja.nomeCompleto(p))}<div class="muted small mono">${U.esc(v.codigo)}</div></td><td>${U.esc(Loja.descVar(v))}</td><td class="num">${U.money(Loja.precoVar(p, v))}</td>
              <td class="num"><input class="input num" data-qf="${i}" value="${f.qtd}" inputmode="numeric" style="width:64px;margin-left:auto"></td>
              <td><button class="iconbtn" data-rmf="${i}">${U.icon("x")}</button></td></tr>`;
          }).join("")}</tbody><tfoot><tr><td colspan="4">Total</td><td class="num">${total}</td><td></td></tr></tfoot></table>`
          : `<div class="empty"><b>Fila vazia</b>Busque o produto no campo acima e clique na variação (ou em "+ todas as variações"). Também dá para bipar, ou use o botão "Etiquetas" na ficha do produto. Depois de uma entrada de mercadoria o sistema oferece imprimir as etiquetas.</div>`;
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
          <details><summary class="small muted" style="cursor:pointer">Ajuste fino de todas (se a impressão inteira sair deslocada)</summary>
            <div class="form-grid mt"><label class="field">Mover → (mm)<input class="input num" id="cDx" value="${String(c.deslocX || 0).replace(".", ",")}"></label>
            <label class="field">Mover ↓ (mm)<input class="input num" id="cDy" value="${String(c.deslocY || 0).replace(".", ",")}"></label></div></details>`;
      };

      const desenharPrevia = () => {
        const c = conf();
        const r = paginasHTML(c, { previa: true });
        const box = U.$("#ePrev", el);
        desenharPainelPos(r);
        if (!r.total) {
          marcarFila();
          // mostra exemplo
          const exemplo = { p: { nome: "Base Líquida Matte", marca: "Ruby Rose", ref: "ED0001", preco: 49.9 }, v: { cor: "120 Bege", tamanho: "30 ml", codigo: "20000001", validadeEx: "2027-12-31" } };
          const L = layout(c);
          box.innerHTML = `<div class="lbl-page" style="width:${L.etqL}mm;height:${L.etqA}mm;position:relative;margin:auto"><div class="lbl" style="left:0;top:0;width:${L.etqL}mm;height:${L.etqA}mm;padding:1mm">${etiquetaHTML(exemplo, L, c.campos)}</div></div>`;
          const pg = box.firstElementChild;
          pg.style.zoom = Math.min(2.5, (box.clientWidth - 40) / (L.etqL * 3.78)).toFixed(2);
          U.$("#eInfo", el).textContent = "exemplo";
          return;
        }
        box.innerHTML = r.html;
        marcarFila();
        if (rolarAteSel) { rolarAteSel = false; const s2 = U.$(".lbl.sel", box); if (s2) s2.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
        const zoom = Math.min(r.L.pagL > 100 ? 1 : 2.5, (box.clientWidth - 40) / (r.L.pagL * 3.78));
        U.$$(".lbl-page", box).slice(0, 30).forEach((pg) => { pg.style.zoom = zoom.toFixed(2); pg.style.setProperty("--bz", (1 / zoom).toFixed(3)); });
        U.$$(".lbl-page", box).slice(30).forEach((pg) => pg.remove());
        U.$("#eInfo", el).textContent = `${r.total} etiqueta(s) · ${r.paginas} ${r.L.pagA > 100 ? "folha(s)" : "página(s)"}${r.paginas > 30 ? " (prévia das 30 primeiras)" : ""}`;
      };

      // Destaca na fila a linha da etiqueta selecionada
      let rolarAteSel = false;
      let trocando = false; // próximo clique numa etiqueta troca as duas de lugar
      const marcarFila = () => {
        const v = sel ? varDe(sel) : null;
        U.$$("#eFila tr[data-fi]", el).forEach((tr) => tr.classList.toggle("sel", !!v && fila[+tr.dataset.fi]?.varianteId === v));
      };
      U.on(el, "click", "#eFila tr[data-fi]", (e, tr) => {
        if (e.target.closest("input,button")) return;
        const f = fila[+tr.dataset.fi];
        if (!f) return;
        // clicando de novo na mesma linha, passa para a próxima etiqueta dela (quando tem mais de uma)
        let k = 0;
        if (sel && varDe(sel) === f.varianteId) {
          k = +sel.slice(sel.lastIndexOf("#") + 1) + 1;
          if (k >= f.qtd) { sel = null; desenharPrevia(); return; }
        }
        sel = `${f.varianteId}#${k}`;
        rolarAteSel = true;
        desenharPrevia();
      });

      // Painel do ajuste individual
      const desenharPainelPos = (r) => {
        const painel = U.$("#ePos", el);
        if (!r.total) { painel.innerHTML = ""; return; }
        const multi = r.L.cols * r.L.lins > 1;
        let itSel = null, slotSel = null;
        if (sel && r.d) for (const [s, it] of r.d.ocupado) if (it.chave === sel) { itSel = it; slotSel = s; }
        if (sel && !itSel) sel = null;
        if (!itSel) {
          painel.innerHTML = `<div class="alert alert--info small">${U.icon("tag")}<div>
            <b>Ajustar uma etiqueta só:</b> clique nela na prévia ou na linha dela na fila (o número é o mesmo nos dois lugares).${multi ? " Clique num espaço vazio da folha para marcar como <b>já usado</b>." : ""}
            ${temPos() ? `<br><button class="linkbtn" data-pos="limpar">Desfazer todos os ajustes individuais</button>` : ""}</div></div>`;
          return;
        }
        const porPag = r.L.cols * r.L.lins;
        const idx = slotSel % porPag;
        const aj = pos.ajuste[sel] || {};
        painel.innerHTML = `<div class="card" style="box-shadow:none;border-color:var(--mauve)"><div class="card__body stack" style="gap:10px">
          <div class="row"><span class="fila-num on">${itSel.num}</span><b>${U.esc(itSel.p.nome)}</b><span class="muted">${U.esc(Loja.descVar(itSel.v))}${itSel.de > 1 ? ` · etiqueta ${itSel.k} de ${itSel.de}` : ""}</span><span class="spacer"></span>
            <button class="iconbtn" data-pos="fechar" title="Cancelar seleção">${U.icon("x")}</button></div>
          ${multi ? `<div class="small">Está na <b>folha ${Math.floor(slotSel / porPag) + 1}</b>, linha ${Math.floor(idx / r.L.cols) + 1}, coluna ${(idx % r.L.cols) + 1}.
            ${trocando ? `<b>Agora clique na etiqueta com que ela vai trocar de lugar.</b>` : `Para mudar de lugar, <b>clique num espaço vazio da folha</b> ou use “Trocar de lugar”.`}</div>` : ""}
          <div class="row">
            <label class="field" style="width:130px">Mover só esta → (mm)<input class="input num" id="pDx" value="${String(aj.dx || 0).replace(".", ",")}" inputmode="decimal"></label>
            <label class="field" style="width:130px">Mover só esta ↓ (mm)<input class="input num" id="pDy" value="${String(aj.dy || 0).replace(".", ",")}" inputmode="decimal"></label>
            <span class="spacer"></span>
            ${multi ? `<button class="btn btn--sm" data-pos="usado" title="Use se este adesivo da folha já foi usado ou está estragado">Este lugar da folha já foi usado</button>` : ""}
            ${multi && r.total > 1 ? `<button class="btn btn--sm ${trocando ? "btn--primary" : ""}" data-pos="trocar">${trocando ? "Cancelar troca" : "Trocar de lugar com outra"}</button>` : ""}
            <button class="btn btn--sm" data-pos="normal">Voltar ao normal</button>
          </div></div></div>`;
      };
      U.$("#ePos", el).addEventListener("change", (e) => {
        if (!sel || !["pDx", "pDy"].includes(e.target.id)) return;
        const aj = pos.ajuste[sel] || {};
        aj[e.target.id === "pDx" ? "dx" : "dy"] = U.parseMoney(e.target.value);
        if (!aj.dx && !aj.dy) delete pos.ajuste[sel]; else pos.ajuste[sel] = aj;
        salvarPos(); setTimeout(desenharPrevia, 0);
      });
      U.on(el, "click", "[data-pos]", (e, t) => {
        const a = t.dataset.pos;
        if (a === "limpar") { limparPos(); sel = null; U.toast("Ajustes individuais desfeitos."); }
        else if (a === "fechar") { sel = null; trocando = false; }
        else if (a === "trocar") { trocando = !trocando; desenharPrevia(); return; }
        else if (a === "normal" && sel) { delete pos.fixos[sel]; delete pos.ajuste[sel]; salvarPos(); sel = null; }
        else if (a === "usado" && sel) {
          const r = paginasHTML(conf(), { previa: true });
          for (const [s2, it] of r.d.ocupado) if (it.chave === sel && !pos.bloq.includes(s2)) pos.bloq.push(s2);
          delete pos.fixos[sel]; salvarPos(); sel = null;
        }
        trocando = false;
        desenharPrevia();
      });
      U.on(el, "click", "#ePrev [data-slot]", (e, t) => {
        const slot = +t.dataset.slot;
        const inst = t.dataset.inst;
        if (inst) {
          if (!sel || sel === inst || !trocando) { sel = sel === inst ? null : inst; trocando = false; desenharPrevia(); return; }
          // modo troca: a selecionada troca de lugar com esta
          const r = paginasHTML(conf(), { previa: true });
          let slotSel = null;
          for (const [s2, it] of r.d.ocupado) if (it.chave === sel) slotSel = s2;
          pos.fixos[sel] = slot;
          if (slotSel != null) pos.fixos[inst] = slotSel;
        } else if (sel) {
          pos.fixos[sel] = slot;
          pos.bloq = pos.bloq.filter((b) => b !== slot);
        } else {
          pos.bloq = pos.bloq.includes(slot) ? pos.bloq.filter((b) => b !== slot) : [...pos.bloq, slot];
          // quem estava fixado nesse espaço volta para a ordem normal
          for (const k of Object.keys(pos.fixos)) if (pos.fixos[k] === slot) delete pos.fixos[k];
        }
        sel = null; trocando = false; salvarPos(); desenharPrevia();
      });

      const atualizarConf = (fn) => { const c = conf(); fn(c); salvarConf(c); setTimeout(() => { desenharConf(); desenharPrevia(); }, 0); };
      U.$("#eConf", el).addEventListener("change", (e) => {
        const t = e.target;
        if (t.id === "cPreset") { limparPos(); sel = null; atualizarConf((c) => (c.preset = t.value)); }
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
        sug.innerHTML = res.length ? `<div class="card">${res.map((p) => `<div class="prod-hit"><div class="prod-hit__top"><b>${U.esc(Loja.nomeCompleto(p))}</b><span class="spacer"></span>
          <button class="btn btn--sm" data-addprod="${p.id}">+ todas as variações</button></div>
          <div class="grade">${Loja.grade(p).map((g) => `<div class="grade__row"><div class="grade__cor">${U.esc(g.cor || "—")}</div>
            ${g.vars.map((v) => `<button class="var-btn" data-addv="${v.id}"><b>${U.esc(v.tamanho || "único")}</b><small>${v.estoque || 0} un</small></button>`).join("")}</div>`).join("")}</div></div>`).join("")}</div>`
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
          U.toast("Este produto está sem estoque: coloquei 1 etiqueta de cada. Ajuste a quantidade na fila.", "warn");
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
        if (!lista.length) return U.toast("Nenhum produto com estoque.", "bad");
        if (!(await U.confirm(`Colocar ${lista.reduce((s, i) => s + i.qtd, 0)} etiquetas na fila (uma para cada unidade em estoque)?`))) return;
        fila = []; App.Etiquetas.adicionar(lista); desenharFila();
      });
      U.$("#eLimpar", el).addEventListener("click", () => { fila = []; limparPos(); sel = null; desenharFila(); });
      U.$("#eImp", el).addEventListener("click", () => imprimir(false));
      U.$("#eTeste", el).addEventListener("click", () => imprimir(true));

      desenharConf();
      desenharFila();
      setTimeout(() => busca.focus(), 30);
    },
  };
})();
