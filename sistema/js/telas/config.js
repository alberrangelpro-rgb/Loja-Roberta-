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

  // ---------------- Nuvem ----------------
  function cartaoNuvem() {
    const cfg = Nuvem.config();
    if (!Nuvem.ligada()) {
      return `<div class="card card--nuvem"><div class="card__head"><h2>${U.icon("cloud")} Nuvem: usar em qualquer aparelho</h2></div><div class="card__body stack">
        <p style="margin:0" class="small">Hoje os dados ficam só neste navegador. Ligando a nuvem (Firebase, do Google — gratuito para o tamanho da loja), vocês entram com <b>e-mail e senha</b> no computador, celular ou tablet e veem tudo igual e atualizado. Continua funcionando sem internet.</p>
        <p style="margin:0" class="small">Siga o guia <b>NUVEM.md</b> (na pasta do sistema) para criar o projeto no Firebase. No fim, cole aqui a configuração que o Firebase mostra (o trecho <code>const firebaseConfig = {…}</code>):</p>
        <textarea class="input" id="nvCfg" rows="5" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;…&quot;,&#10;  authDomain: &quot;…&quot;,&#10;  projectId: &quot;…&quot;,&#10;  …&#10;};"></textarea>
        <div><button class="btn btn--brand" id="nvLigar">${U.icon("cloud")} Ligar a nuvem neste aparelho</button></div>
        <p class="muted small" style="margin:0">Os dados que já estão neste computador vão junto para a nuvem no primeiro acesso.</p>
      </div></div>`;
    }
    const u = Nuvem.usuario;
    const e = Nuvem.estado();
    return `<div class="card card--nuvem"><div class="card__head"><h2>${U.icon("cloud")} Nuvem</h2><span class="spacer"></span><span class="badge ${e.cls.replace("pill", "badge")}">${U.esc(e.txt)}</span></div><div class="card__body stack">
      <div class="small">Conectada como <b>${U.esc(u.email)}</b> · projeto <span class="mono">${U.esc(cfg.projectId)}</span></div>
      <div id="nvPessoas" class="small muted">Carregando pessoas com acesso…</div>
      <div class="row" style="flex-wrap:wrap">
        <button class="btn btn--sm" id="nvSenha">Trocar minha senha</button>
        <button class="btn btn--sm" id="nvSair">Sair desta conta</button>
        ${cfg.origem === "aparelho" ? `<button class="btn btn--sm btn--ghost" id="nvDesligar">Desligar a nuvem neste aparelho</button>` : ""}
      </div>
    </div></div>`;
  }

  function ligarNuvem(el) {
    const bl = U.$("#nvLigar", el);
    if (bl) bl.addEventListener("click", async () => {
      let c;
      try { c = Nuvem.lerTrechoConfig(U.$("#nvCfg", el).value); }
      catch (err) { U.toast(err.message, "bad"); return; }
      if (!(await App.autorizar("ligar a nuvem"))) return;
      if (!(await U.confirm(`Ligar a nuvem com o projeto <b>${U.esc(c.projectId)}</b>?<br><br>O sistema vai recarregar e pedir para entrar com e-mail e senha.`, { ok: "Ligar" }))) return;
      Nuvem.salvarConfigAparelho(c);
      location.reload();
    });
    if (!Nuvem.ligada()) return;
    const pessoas = async () => {
      const box = U.$("#nvPessoas", el);
      if (!box) return;
      let info;
      try { info = await Nuvem.lerLoja(); } catch (err) { box.textContent = "Sem conexão para ver as pessoas com acesso: " + Nuvem.traduzErro(err); return; }
      if (!info) { box.textContent = ""; return; }
      const dona = Nuvem.souDona(info);
      box.classList.remove("muted");
      box.innerHTML = `<b style="font-weight:600">Pessoas com acesso</b>
        <ul class="nv-lista">${(info.emails || []).map((m) => `<li><span>${U.esc(m)}</span>${m === Nuvem.usuario.email.toLowerCase() ? ` <span class="badge">você</span>` : dona ? ` <button class="btn btn--ghost btn--sm" data-tirar="${U.esc(m)}">tirar acesso</button>` : ""}</li>`).join("")}</ul>
        ${dona ? `<div class="row"><input class="input" id="nvEmail" type="email" placeholder="e-mail da funcionária" style="flex:1;min-width:180px"><button class="btn btn--sm btn--brand" id="nvIncluir">Dar acesso</button></div>
          <div class="muted small">Depois de dar acesso, a pessoa abre o link do sistema, clica em <b>Criar conta</b> com esse mesmo e-mail e escolhe a senha dela.</div>`
        : `<div class="muted small">Só a dona da loja pode dar ou tirar acesso.</div>`}`;
      const inc = U.$("#nvIncluir", el);
      if (inc) inc.addEventListener("click", async () => {
        const m = U.$("#nvEmail", el).value.trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { U.toast("Digite um e-mail válido.", "bad"); return; }
        try { await Nuvem.incluirEmail(m); Loja.log("nuvem_acesso", `Acesso dado para ${m}`); U.toast(`Acesso dado para ${m}.`, "ok"); pessoas(); }
        catch (err) { U.toast("Não foi possível: " + Nuvem.traduzErro(err), "bad"); }
      });
      U.on(box, "click", "[data-tirar]", async (ev, b) => {
        const m = b.dataset.tirar;
        if (!(await U.confirm(`Tirar o acesso de <b>${U.esc(m)}</b>? A pessoa não vai mais conseguir ver nem mexer nos dados da loja.`, { ok: "Tirar acesso", danger: true }))) return;
        try { await Nuvem.tirarEmail(m); Loja.log("nuvem_acesso", `Acesso retirado de ${m}`); U.toast("Acesso retirado.", "ok"); pessoas(); }
        catch (err) { U.toast("Não foi possível: " + Nuvem.traduzErro(err), "bad"); }
      });
    };
    pessoas();
    U.$("#nvSenha", el).addEventListener("click", async () => {
      try { await Nuvem.trocarSenha(); U.toast(`Enviamos um e-mail para ${Nuvem.usuario.email} com o link para criar uma nova senha.`, "ok"); }
      catch (err) { U.toast("Não foi possível: " + Nuvem.traduzErro(err), "bad"); }
    });
    U.$("#nvSair", el).addEventListener("click", async () => {
      if (Nuvem.pendentes()) { U.toast("Ainda há mudanças esperando internet para subir. Conecte-se e espere o selo \"Nuvem em dia\" antes de sair.", "bad"); return; }
      if (!(await U.confirm("Sair desta conta neste aparelho? Os dados continuam guardados na nuvem; para ver de novo, é só entrar.", { ok: "Sair" }))) return;
      await Nuvem.sair();
    });
    const bd = U.$("#nvDesligar", el);
    if (bd) bd.addEventListener("click", async () => {
      if (Nuvem.pendentes()) { U.toast("Ainda há mudanças esperando internet para subir. Espere o selo \"Nuvem em dia\".", "bad"); return; }
      if (!(await U.confirm("Desligar a nuvem neste aparelho? Ele sai da conta e volta a funcionar sozinho, sem os dados da nuvem. Os dados continuam guardados na nuvem.", { ok: "Desligar", danger: true }))) return;
      Nuvem.esquecerConfigAparelho();
      await Nuvem.sair();
    });
  }

  async function definirSenha() {
    if (Loja.temSenha()) {
      const atual = await U.prompt("Senha atual", { title: "Alterar senha de gerente", type: "password", ok: "Continuar" });
      if (atual == null) return;
      if (!(await Loja.conferirSenha(atual))) { U.toast("Senha atual incorreta.", "bad"); return; }
    }
    const nova = await U.prompt("Nova senha (mínimo 4 números ou letras)", { title: "Senha de gerente", type: "password", ok: "Continuar" });
    if (nova == null) return;
    if (nova.trim().length < 4) { U.toast("A senha precisa ter pelo menos 4 caracteres.", "bad"); return; }
    const conf = await U.prompt("Digite a nova senha de novo", { title: "Confirmar senha", type: "password", ok: "Salvar senha" });
    if (conf == null) return;
    if (conf !== nova) { U.toast("As senhas não são iguais.", "bad"); return; }
    await Loja.definirSenha(nova.trim());
    U.toast("Senha de gerente salva.", "ok");
    App.rerender();
  }
  async function removerSenha() {
    const atual = await U.prompt("Senha atual", { title: "Remover senha de gerente", type: "password", ok: "Remover senha" });
    if (atual == null) return;
    if (!(await Loja.conferirSenha(atual))) { U.toast("Senha incorreta.", "bad"); return; }
    await Loja.definirSenha(null);
    U.toast("Senha removida.", "ok");
    App.rerender();
  }

  function atividades() {
    let q = "";
    const desenhar = (m) => {
      const lista = Loja.atividades().filter((a) => U.match(q, Loja.ACOES[a.acao] || a.acao, a.detalhe));
      U.$("#atvLista", m).innerHTML = lista.length ? `<table class="t compact"><thead><tr><th>Data</th><th>O quê</th><th>Detalhes</th></tr></thead><tbody>
        ${lista.slice(0, 500).map((a) => `<tr><td class="nowrap">${U.fmtDateTime(a.data)}</td><td class="nowrap"><span class="badge">${U.esc(Loja.ACOES[a.acao] || a.acao)}</span></td><td class="small">${U.esc(a.detalhe)}</td></tr>`).join("")}
        </tbody></table>` : `<div class="empty">Nada registrado${q ? " com essa busca" : " ainda"}.</div>`;
    };
    U.modal({
      title: "Registro de atividades",
      size: "xl",
      body: `<p class="muted" style="margin-top:0">Tudo o que mexe em dinheiro ou estoque fora de uma venda normal fica anotado aqui: exclusões, cancelamentos, ajustes de estoque, preços alterados no caixa, descontos, sangrias, abertura e fechamento de caixa.</p>
        <div class="search mb"><span>${U.icon("search")}</span><input class="input" id="atvQ" placeholder="Buscar (ex.: cancelada, desconto, nome da peça)"></div>
        <div class="card table-wrap" id="atvLista" style="max-height:60vh;overflow:auto"></div>`,
      foot: `<button class="btn" id="atvCsv">${U.icon("down")} Exportar planilha</button><button class="btn btn--primary" data-close>Fechar</button>`,
      onOpen: (m) => {
        U.$("#atvQ", m).addEventListener("input", U.debounce((e) => { q = e.target.value; desenhar(m); }, 120));
        U.$("#atvCsv", m).addEventListener("click", () => {
          const rows = [["Data", "Hora", "Ação", "Detalhes"], ...Loja.atividades().map((a) => [U.fmtDate(a.data), U.fmtTime(a.data), Loja.ACOES[a.acao] || a.acao, a.detalhe])];
          U.download(`atividades-${U.dayKey(new Date())}.csv`, U.csv(rows), "text/csv;charset=utf-8");
        });
        desenhar(m);
      },
    });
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
            ${cartaoNuvem()}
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
              <div class="row"><span>Impressora do comprovante:</span>
                <div class="seg">${[["a4", "Comum (folha A4)"], [80, "Térmica 80 mm"], [58, "Térmica 58 mm"]].map(([w, n]) => `<button data-larg="${w}" class="${c.cupom.largura === w ? "on" : ""}">${n}</button>`).join("")}</div></div>
              ${c.cupom.largura === "a4" ? `<p class="muted small" style="margin:0">Na impressora comum o comprovante ocupa meia folha. Com <b>2 vias</b>, sai a via da loja e a via da cliente na mesma folha, com linha de corte. Dica: o mais prático é mandar pelo <b>WhatsApp</b> no fim da venda — não gasta papel.</p>` : ""}
              <label class="check"><input type="checkbox" id="cAuto" ${c.cupom.auto ? "checked" : ""}> Já deixar marcado "imprimir comprovante" ao finalizar a venda</label>
              <div class="row" style="align-items:flex-end"><button class="btn" id="cTeste">${U.icon("print")} Imprimir comprovante de exemplo</button></div>
              <label class="field" style="max-width:220px">Vias por venda<select class="input" id="cVias">${[1, 2].map((n) => `<option ${c.cupom.vias === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
              <div class="alert alert--info small">O comprovante <b>não é cupom fiscal</b>. Se a loja precisar emitir NFC-e, é preciso um emissor autorizado (muitos bancos e maquininhas oferecem). Como MEI, a venda para consumidor final pessoa física normalmente dispensa nota — confirme com sua contadora.</div>
            </div></div>

            <div class="card"><div class="card__head"><h2>Cartão e parcelamento</h2><span class="spacer"></span><span class="muted small">usado para calcular o lucro</span></div>
              <div class="card__body"><div class="form-grid form-grid-3">
                ${[["debito", "Taxa débito %"], ["credito", "Crédito à vista %"], ["creditoParcelado", "Crédito parcelado %"], ["pix", "Taxa Pix %"]].map(([k, n]) => `
                  <label class="field">${n}<input class="input num" data-tx="${k}" value="${U.num2(c.taxas[k]).replace(/,00$/, "")}" inputmode="decimal"></label>`).join("")}
                <label class="field">Máximo de parcelas<input class="input num" id="cParc" value="${c.parcelasMax}" inputmode="numeric"></label>
              </div></div></div>
            <div class="card"><div class="card__head"><h2>Segurança</h2></div><div class="card__body stack">
              <div class="alert ${Loja.temSenha() ? "alert--ok" : "alert--info"}">${U.icon("lock")}<div>${Loja.temSenha()
                ? "<b>Senha de gerente ligada.</b> O sistema pede a senha antes de:"
                : "<b>Sem senha de gerente.</b> Se outra pessoa for usar o caixa, crie uma senha. Ela será pedida antes de:"}
                <div class="small" style="margin-top:4px">cancelar venda · dar desconto ou mudar preço no Vender · excluir/restaurar peças · saída e ajuste de estoque · sangria · restaurar backup · apagar dados</div></div></div>
              <div class="row"><button class="btn btn--primary" id="sSenha">${U.icon("lock")} ${Loja.temSenha() ? "Alterar senha" : "Criar senha de gerente"}</button>
                ${Loja.temSenha() ? `<button class="btn" id="sSemSenha">Remover senha</button>` : ""}</div>
              <p class="muted small" style="margin:0">Depois de digitar a senha, ela não é pedida de novo por 3 minutos.</p>
              <hr style="border:none;border-top:1px solid var(--line);margin:4px 0">
              <div class="row"><div class="grow"><b style="font-weight:500">Registro de atividades</b><div class="muted small">${DB.count("log")} registro(s): cancelamentos, exclusões, ajustes, descontos, sangrias…</div></div>
                <button class="btn" id="sLog">${U.icon("history")} Ver registro</button></div>
            </div></div>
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
              ${Nuvem.ligada() ? `<p style="margin:0" class="small">Com a nuvem ligada, os dados já ficam guardados no Google. O backup em arquivo é uma <b>cópia extra</b>, para guardar de tempos em tempos.</p>`
                : `<p style="margin:0" class="small">Tudo fica salvo <b>neste navegador, neste computador</b>. Se o computador quebrar ou o histórico do navegador for apagado, os dados se perdem. Baixe um backup toda semana (o fechamento de caixa já oferece) e guarde no Google Drive, e-mail ou WhatsApp.</p>`}
              ${Loja.podePasta() ? `<div class="card" style="box-shadow:none"><div class="card__body stack" style="gap:8px">
                <b style="font-weight:500">Backup automático numa pasta</b>
                ${Loja.pastaBackup() ? `<div class="small">Salvando na pasta <b>${U.esc(Loja.pastaBackup().name)}</b> alguns segundos depois de cada venda, entrada ou cadastro (um arquivo por dia).</div>
                  <div class="row"><button class="btn btn--sm" id="pTrocar">Trocar pasta</button><button class="btn btn--sm" id="pParar">Desligar</button></div>`
                : `<div class="small muted">Escolha uma pasta — de preferência a do <b>Google Drive para computador</b> ou OneDrive — e o sistema grava o backup sozinho, sem precisar lembrar.</div>
                  <div><button class="btn btn--brand btn--sm" id="pEscolher">Escolher pasta</button></div>`}
              </div></div>` : ""}
              <div class="row"><button class="btn btn--primary" id="bk">${U.icon("down")} ${Loja.pastaBackup() ? "Fazer backup agora" : "Baixar backup"}</button>
                <label class="btn">${U.icon("up")} Restaurar backup<input type="file" id="rest" accept=".json,application/json" hidden></label></div>
              <p class="muted small" style="margin:0" id="uso"></p>
              ${Nuvem.ligada() ? `<p class="small" style="margin:0"><b>Atenção:</b> com a nuvem ligada, restaurar um backup ou apagar os dados vale para <b>todos os aparelhos</b>.</p>`
                : `<p class="small" style="margin:0">Para usar em <b>outro computador</b>: baixe o backup aqui e restaure lá — ou ligue a nuvem.</p>`}
              <details><summary class="small muted" style="cursor:pointer">Zona de perigo</summary>
                <div class="mt"><button class="btn btn--danger" id="zerar">${U.icon("trash")} Apagar todos os dados</button></div></details>
            </div></div>

            <div class="card"><div class="card__head"><h2>Equipamentos</h2></div><div class="card__body small" style="line-height:1.6">
              <b>Leitor de código de barras:</b> qualquer leitor USB ou sem fio que funcione como teclado. É só bipar com a tela Vender aberta.<br>
              <b>Impressora de etiquetas:</b> térmica (Elgin L42 Pro, Argox OS-214, Zebra…) instalada no Windows com o tamanho do rolo; ou impressora comum com folha A4 de etiquetas.<br>
              <b>Comprovante:</b> pelo WhatsApp (sem papel) ou em qualquer impressora comum (meia folha A4). Térmica 80/58 mm é opcional.<br>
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
      U.on(el, "click", "[data-larg]", (e, t) => { const w = t.dataset.larg; Loja.salvarCfg({ cupom: { ...Loja.cfg().cupom, largura: w === "a4" ? "a4" : +w } }); App.rerender(); });
      U.$("#cTeste", el).addEventListener("click", () => {
        const ult = Loja.vendas()[0];
        Loja.imprimirCupom(ult || { numero: 0, data: U.now(), itens: [{ nome: "Legging Exemplo", cor: "Preto", tamanho: "M", qtd: 1, preco: 139.9 }, { nome: "Top Exemplo", cor: "Preto", tamanho: "M", qtd: 1, preco: 99.9 }],
          subtotal: 239.8, desconto: 0, total: 239.8, pagamentos: [{ forma: "pix", valor: 239.8, parcelas: 1 }], troco: 0, status: "concluida", obs: "" });
      });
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
      U.$("#bk", el).addEventListener("click", async () => { await Loja.baixarBackup(); App.rerender(); });
      U.$("#sSenha", el).addEventListener("click", definirSenha);
      const ss = U.$("#sSemSenha", el); if (ss) ss.addEventListener("click", removerSenha);
      U.$("#sLog", el).addEventListener("click", atividades);
      const escolher = async () => {
        try { await Loja.escolherPastaBackup(); U.toast(`Backup automático ligado na pasta "${Loja.pastaBackup().name}".`, "ok"); }
        catch (e) { if (e.name !== "AbortError") U.toast("Não foi possível usar essa pasta: " + e.message, "bad"); }
        App.rerender();
      };
      [U.$("#pEscolher", el), U.$("#pTrocar", el)].forEach((b) => b && b.addEventListener("click", escolher));
      const pp = U.$("#pParar", el); if (pp) pp.addEventListener("click", async () => { await Loja.pararPastaBackup(); U.toast("Backup automático desligado."); App.rerender(); });
      U.$("#rest", el).addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const json = JSON.parse(await file.text());
          if (json.app !== "mova-sistema") throw new Error("Este arquivo não é um backup do sistema.");
          if (!(await App.autorizar("restaurar backup"))) { e.target.value = ""; return; }
          const n = json.dados;
          if (!(await U.confirm(`Restaurar o backup de <b>${U.fmtDateTime(json.exportadoEm)}</b>?<br><br>
            Ele tem ${(n.produtos || []).length} peças, ${(n.vendas || []).length} vendas e ${(n.clientes || []).length} clientes.<br>
            <b>Os dados atuais ${Nuvem.ligada() ? "de todos os aparelhos" : "deste computador"} serão substituídos.</b>`, { ok: "Restaurar", danger: true }))) return;
          await DB.importar(json);
          Loja.log("backup_restaurado", `Backup de ${U.fmtDateTime(json.exportadoEm)} restaurado`);
          U.toast("Backup restaurado!", "ok");
          App.ir("painel"); App.rerender();
        } catch (err) { U.toast("Não foi possível restaurar: " + err.message, "bad"); }
        e.target.value = "";
      });
      U.$("#zerar", el).addEventListener("click", async () => {
        if (!(await App.autorizar("apagar todos os dados"))) return;
        const t = await U.prompt('Isto apaga peças, vendas, clientes e caixas deste computador. Para confirmar, digite APAGAR.', { title: "Apagar tudo", ok: "Apagar" });
        if (t !== "APAGAR") return;
        await DB.apagarTudo();
        Loja.log("dados_apagados", "Todos os dados foram apagados");
        localStorage.removeItem("mova-carrinho"); localStorage.removeItem("mova-fila-etiquetas");
        U.toast("Todos os dados foram apagados.");
        App.ir("painel"); App.rerender();
      });
      ligarNuvem(el);
      if (uso) uso.then((u) => { const x = U.$("#uso", el); if (x) x.textContent = `Espaço usado no navegador: ${(u.usage / 1048576).toFixed(1)} MB.`; });
    },
  };
})();
