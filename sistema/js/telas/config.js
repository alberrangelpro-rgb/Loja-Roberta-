/* =====================================================================
   Configurações: dados da loja, comprovante, taxas, estoque,
   importar catálogo, backup e restauração
   ===================================================================== */
(function () {
  async function importarCatalogo(el) {
    const cat = window.CATALOGO_INICIAL || [];
    const existentes = new Set(DB.all("produtos").map((p) => U.norm(p.nome)));
    const novos = cat.filter((c) => !existentes.has(U.norm(c.nome)));
    if (!novos.length) { U.toast("As peças do catálogo já estão cadastradas.", "warn"); return; }
    const tams = await U.prompt(`Vou cadastrar ${novos.length} peças do catálogo 2026, com estoque zerado. Quais tamanhos criar em cada cor?`,
      { title: "Importar catálogo", value: "P, M, G", ok: "Importar", hint: "Depois você ajusta peça por peça e dá entrada nas quantidades." });
    if (tams == null) return;
    const lista = tams.split(/[,;\s]+/).map((t) => t.trim().toUpperCase()).filter(Boolean);
    if (!lista.length) return;
    const ops = [];
    for (const c of novos) {
      const cores = c.cores.length ? c.cores : [{ cor: "", preco: null }];
      const p = {
        id: U.uid(), ref: Loja.novaRef(), nome: c.nome, categoria: c.categoria, preco: c.preco || 0, custo: 0,
        descricao: c.descricao || "", ativo: true, criadoEm: U.now(), variantes: [],
      };
      for (const cor of cores) for (const t of lista) {
        p.variantes.push({ id: U.uid(), cor: cor.cor, tamanho: t, codigo: "", estoque: 0, preco: cor.preco || null });
      }
      ops.push(p);
    }
    for (const p of ops) for (const v of p.variantes) v.codigo = Loja.novoCodigo(); // sequência garante códigos únicos
    await DB.batch(ops.map((p) => ({ c: "produtos", put: p })));
    U.toast(`${ops.length} peças importadas! Confira os preços marcados como "sem preço".`, "ok");
    App.ir("estoque");
  }

  App.views.config = {
    render(el) {
      const c = Loja.cfg();
      const lj = c.loja;
      const dias = Loja.diasSemBackup();
      const uso = navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : null;
      el.innerHTML = `${App.head("Configurações")}
        <div class="grid grid-2" style="align-items:start">
          <div class="stack">
            <div class="card"><div class="card__head"><h2>Dados da loja</h2><span class="spacer"></span><span class="muted small">saem no comprovante e nas etiquetas</span></div>
              <div class="card__body"><div class="form-grid">
                <label class="field">Nome da loja<input class="input" data-l="nome" value="${U.esc(lj.nome)}"></label>
                <label class="field">CNPJ / CPF<input class="input" data-l="documento" value="${U.esc(lj.documento)}"></label>
                <label class="field full">Razão social (opcional)<input class="input" data-l="razao" value="${U.esc(lj.razao)}"></label>
                <label class="field full">Endereço<input class="input" data-l="endereco" value="${U.esc(lj.endereco)}"></label>
                <label class="field">Cidade / UF<input class="input" data-l="cidade" value="${U.esc(lj.cidade)}"></label>
                <label class="field">Telefone / WhatsApp<input class="input" data-l="telefone" value="${U.esc(lj.telefone)}"></label>
                <label class="field">Instagram<input class="input" data-l="instagram" value="${U.esc(lj.instagram)}"></label>
                <label class="field full">Mensagem no fim do comprovante<textarea class="input" data-l="rodape" rows="2">${U.esc(lj.rodape)}</textarea></label>
              </div></div></div>

            <div class="card"><div class="card__head"><h2>Comprovante de venda</h2></div><div class="card__body stack">
              <div class="row"><span>Largura do papel da impressora térmica:</span>
                <div class="seg">${[80, 58].map((w) => `<button data-larg="${w}" class="${c.cupom.largura === w ? "on" : ""}">${w} mm</button>`).join("")}</div></div>
              <label class="check"><input type="checkbox" id="cAuto" ${c.cupom.auto ? "checked" : ""}> Já deixar marcado "imprimir comprovante" ao finalizar a venda</label>
              <label class="field" style="max-width:220px">Vias por venda<select class="input" id="cVias">${[1, 2].map((n) => `<option ${c.cupom.vias === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
              <div class="alert alert--info small">O comprovante <b>não é cupom fiscal</b>. Se a loja precisar emitir NFC-e, é preciso um emissor autorizado (muitos bancos e maquininhas oferecem). Como MEI, a venda para consumidor final pessoa física normalmente dispensa nota — confirme com sua contadora.</div>
            </div></div>

            <div class="card"><div class="card__head"><h2>Cartão e parcelamento</h2><span class="spacer"></span><span class="muted small">usado para calcular o lucro</span></div>
              <div class="card__body"><div class="form-grid form-grid-3">
                ${[["debito", "Taxa débito %"], ["credito", "Crédito à vista %"], ["creditoParcelado", "Crédito parcelado %"], ["pix", "Taxa Pix %"]].map(([k, n]) => `
                  <label class="field">${n}<input class="input num" data-tx="${k}" value="${U.num2(c.taxas[k]).replace(/,00$/, "")}" inputmode="decimal"></label>`).join("")}
                <label class="field">Máximo de parcelas<input class="input num" id="cParc" value="${c.parcelasMax}" inputmode="numeric"></label>
              </div></div></div>
          </div>

          <div class="stack">
            <div class="card"><div class="card__head"><h2>Estoque</h2></div><div class="card__body stack">
              <label class="field">Tamanhos que você usa<input class="input" id="cTams" value="${U.esc(c.tamanhos.join(", "))}"><span class="hint">Separados por vírgula, na ordem.</span></label>
              <label class="field">Categorias<input class="input" id="cCats" value="${U.esc(c.categorias.join(", "))}"></label>
              <label class="field" style="max-width:260px">Estoque mínimo padrão<input class="input num" id="cMin" value="${c.estoqueMinimo}" inputmode="numeric"><span class="hint">Avisa quando uma cor/tamanho chegar nisso.</span></label>
              <label class="check"><input type="checkbox" id="cNeg" ${c.permitirNegativo ? "checked" : ""}> Deixar vender mesmo quando o sistema mostra estoque zerado (só avisa)</label>
            </div></div>

            <div class="card"><div class="card__head"><h2>Catálogo 2026</h2></div><div class="card__body stack">
              <p style="margin:0">Cadastra de uma vez as <b>${(window.CATALOGO_INICIAL || []).length} peças</b> do catálogo (nomes, cores e preços), com estoque zerado. Peças que já existirem com o mesmo nome são puladas.</p>
              <div><button class="btn btn--brand" id="imp">${U.icon("in")} Importar peças do catálogo</button></div>
            </div></div>

            <div class="card"><div class="card__head"><h2>Backup dos dados</h2></div><div class="card__body stack">
              <div class="alert ${dias >= 7 ? "alert--warn" : "alert--ok"}">${dias === Infinity ? "Nenhum backup feito ainda." : dias === 0 ? "Último backup: hoje." : `Último backup: há ${dias} dia(s).`}</div>
              <p style="margin:0" class="small">Tudo fica salvo <b>neste navegador, neste computador</b>. Se o computador quebrar ou o histórico do navegador for apagado, os dados se perdem. Baixe um backup toda semana (o fechamento de caixa já oferece) e guarde no Google Drive, e-mail ou WhatsApp.</p>
              <div class="row"><button class="btn btn--primary" id="bk">${U.icon("down")} Baixar backup</button>
                <label class="btn">${U.icon("up")} Restaurar backup<input type="file" id="rest" accept=".json,application/json" hidden></label></div>
              <p class="muted small" style="margin:0" id="uso"></p>
              <p class="small" style="margin:0">Para usar em <b>outro computador</b>: baixe o backup aqui e restaure lá.</p>
              <details><summary class="small muted" style="cursor:pointer">Zona de perigo</summary>
                <div class="mt"><button class="btn btn--danger" id="zerar">${U.icon("trash")} Apagar todos os dados</button></div></details>
            </div></div>

            <div class="card"><div class="card__head"><h2>Equipamentos</h2></div><div class="card__body small" style="line-height:1.6">
              <b>Leitor de código de barras:</b> qualquer leitor USB ou sem fio que funcione como teclado. É só bipar com a tela Vender aberta.<br>
              <b>Impressora de etiquetas:</b> térmica (Elgin L42 Pro, Argox OS-214, Zebra…) instalada no Windows com o tamanho do rolo; ou impressora comum com folha A4 de etiquetas.<br>
              <b>Impressora de comprovante:</b> térmica 80 mm ou 58 mm (Elgin i9, Epson TM-T20, Bematech…) ou qualquer impressora.<br>
              Na janela de impressão do Chrome: escolha a impressora, <b>Margens: Nenhuma</b>, <b>Escala: 100%</b> e desmarque <b>Cabeçalhos e rodapés</b>.
            </div></div>
          </div>
        </div>`;

      const salvarLoja = () => {
        const nova = {};
        U.$$("[data-l]", el).forEach((i) => (nova[i.dataset.l] = i.value.trim()));
        Loja.salvarCfg({ loja: nova });
        U.toast("Dados da loja salvos.", "ok");
      };
      U.$$("[data-l]", el).forEach((i) => i.addEventListener("change", salvarLoja));
      U.on(el, "click", "[data-larg]", (e, t) => { Loja.salvarCfg({ cupom: { ...Loja.cfg().cupom, largura: +t.dataset.larg } }); App.rerender(); });
      U.$("#cAuto", el).addEventListener("change", (e) => Loja.salvarCfg({ cupom: { ...Loja.cfg().cupom, auto: e.target.checked } }));
      U.$("#cVias", el).addEventListener("change", (e) => Loja.salvarCfg({ cupom: { ...Loja.cfg().cupom, vias: +e.target.value } }));
      U.$$("[data-tx]", el).forEach((i) => i.addEventListener("change", () => {
        Loja.salvarCfg({ taxas: { ...Loja.cfg().taxas, [i.dataset.tx]: U.parseMoney(i.value) } }); U.toast("Taxa salva.", "ok");
      }));
      U.$("#cParc", el).addEventListener("change", (e) => Loja.salvarCfg({ parcelasMax: Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 1)) }));
      const lista = (s) => [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))];
      U.$("#cTams", el).addEventListener("change", (e) => { Loja.salvarCfg({ tamanhos: lista(e.target.value).map((t) => t.toUpperCase()) }); U.toast("Tamanhos salvos.", "ok"); });
      U.$("#cCats", el).addEventListener("change", (e) => { Loja.salvarCfg({ categorias: lista(e.target.value) }); U.toast("Categorias salvas.", "ok"); });
      U.$("#cMin", el).addEventListener("change", (e) => Loja.salvarCfg({ estoqueMinimo: Math.max(0, parseInt(e.target.value, 10) || 0) }));
      U.$("#cNeg", el).addEventListener("change", (e) => Loja.salvarCfg({ permitirNegativo: e.target.checked }));
      U.$("#imp", el).addEventListener("click", () => importarCatalogo(el));
      U.$("#bk", el).addEventListener("click", () => { Loja.baixarBackup(); App.rerender(); });
      U.$("#rest", el).addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const json = JSON.parse(await file.text());
          if (json.app !== "mova-sistema") throw new Error("Este arquivo não é um backup do sistema.");
          const n = json.dados;
          if (!(await U.confirm(`Restaurar o backup de <b>${U.fmtDateTime(json.exportadoEm)}</b>?<br><br>
            Ele tem ${(n.produtos || []).length} peças, ${(n.vendas || []).length} vendas e ${(n.clientes || []).length} clientes.<br>
            <b>Os dados atuais deste computador serão substituídos.</b>`, { ok: "Restaurar", danger: true }))) return;
          await DB.importar(json);
          U.toast("Backup restaurado!", "ok");
          App.ir("painel"); App.rerender();
        } catch (err) { U.toast("Não foi possível restaurar: " + err.message, "bad"); }
        e.target.value = "";
      });
      U.$("#zerar", el).addEventListener("click", async () => {
        const t = await U.prompt('Isto apaga peças, vendas, clientes e caixas deste computador. Para confirmar, digite APAGAR.', { title: "Apagar tudo", ok: "Apagar" });
        if (t !== "APAGAR") return;
        await DB.apagarTudo();
        localStorage.removeItem("mova-carrinho"); localStorage.removeItem("mova-fila-etiquetas");
        U.toast("Todos os dados foram apagados.");
        App.ir("painel"); App.rerender();
      });
      if (uso) uso.then((u) => { const x = U.$("#uso", el); if (x) x.textContent = `Espaço usado no navegador: ${(u.usage / 1048576).toFixed(1)} MB.`; });
    },
  };
})();
