/* =====================================================================
   Aplicativo: navegação entre telas e inicialização
   ===================================================================== */
(function () {
  const App = { views: {}, atual: null };

  const MENU = [
    { id: "painel", nome: "Painel", icon: "home" },
    { id: "vender", nome: "Vender", icon: "cart", kbd: "F9" },
    { id: "caixa", nome: "Caixa", icon: "cash" },
    { id: "estoque", nome: "Produtos", icon: "box" },
    { id: "etiquetas", nome: "Etiquetas", icon: "tag" },
    { id: "vendas", nome: "Vendas", icon: "receipt" },
    { id: "clientes", nome: "Clientes", icon: "users" },
    { id: "despesas", nome: "Despesas", icon: "wallet" },
    { id: "relatorios", nome: "Resultados", icon: "chart" },
    { id: "config", nome: "Ajustes", icon: "gear" },
  ];

  function montarMenu() {
    U.$("#nav").innerHTML = MENU.map((m) =>
      `<a href="#/${m.id}" data-view="${m.id}" title="${m.nome}${m.kbd ? " (" + m.kbd + ")" : ""}">${U.icon(m.icon)}<span>${m.nome}</span></a>`).join("");
  }

  function rodape() {
    const cx = Loja.caixaAberto();
    const dias = Loja.diasSemBackup();
    const contas = Loja.contasAVencer(0).length;
    U.$("#sidebarFoot").innerHTML = `
      <a class="pill ${cx ? (Loja.caixaEsquecido() ? "pill--warn" : "pill--ok") : ""}" href="#/caixa"><span class="dot ${cx ? "dot--ok" : "dot--off"}"></span>${cx ? (Loja.caixaEsquecido() ? `Caixa aberto desde ${U.fmtDate(cx.abertura)}` : `Caixa aberto · ${U.fmtTime(cx.abertura)}`) : "Caixa fechado"}</a>
      ${contas ? `<a class="pill pill--bad" href="#/despesas">${U.icon("wallet")} ${contas} conta${contas > 1 ? "s" : ""} vencendo hoje/atrasada${contas > 1 ? "s" : ""}</a>` : ""}
      ${Nuvem.ligada() ? "" : `<a class="pill ${dias > 7 ? "pill--warn" : ""}" href="#/config">${dias === Infinity ? "Nenhum backup ainda" : dias === 0 ? "Backup feito hoje" : `Backup há ${dias} dia${dias > 1 ? "s" : ""}`}</a>`}
      <span id="estadoNuvem">${Nuvem.pill()}</span>
      <span id="estadoPasta"></span>`;
    // backup automático na pasta: avisa quando o navegador pede permissão de novo (acontece ao reabrir)
    Loja.permissaoPasta().then((p) => {
      const box = U.$("#estadoPasta");
      if (!box || !p) return;
      box.innerHTML = p === "granted" ? `<span class="pill pill--ok"><span class="dot dot--ok"></span>Backup automático ligado</span>`
        : `<button class="pill pill--warn" id="liberarPasta">⚠️ Backup automático pausado — clique para liberar</button>`;
      const b = U.$("#liberarPasta");
      if (b) b.addEventListener("click", async () => {
        try { if (await Loja.salvarNaPasta({ pedir: true })) U.toast("Backup automático liberado.", "ok"); } catch (e) { U.toast("Não foi possível usar a pasta: " + e.message, "bad"); }
        rodape();
      });
    });
  }

  // Grava o backup na pasta alguns segundos depois de cada mudança (venda, entrada, cadastro…)
  let timerBackup = null;
  const agendarBackup = (colecao) => {
    if (colecao === "config" || colecao === "log" || !Loja.pastaBackup()) return;
    clearTimeout(timerBackup);
    timerBackup = setTimeout(() => Loja.salvarNaPasta().catch((e) => console.warn("backup automático:", e)), 8000);
  };

  App.ir = (rota) => { location.hash = "#/" + rota; };

  function render() {
    const [nome, ...args] = (location.hash.replace(/^#\/?/, "") || "painel").split("/");
    const view = App.views[nome] || App.views.painel;
    if (App.atual && App.atual.destroy) App.atual.destroy();
    App.atual = view;
    U.$$("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.view === nome));
    // Troca o <main> por um novo a cada tela: assim os eventos da tela anterior não se acumulam
    const antigo = U.$("#main");
    const main = antigo.cloneNode(false);
    antigo.replaceWith(main);
    window.scrollTo(0, 0);
    try { view.render(main, ...args.map(decodeURIComponent)); }
    catch (e) { console.error(e); main.innerHTML = `<div class="alert alert--bad">Erro ao abrir a tela: ${U.esc(e.message)}</div>`; }
    rodape();
  }
  App.rerender = render;

  /**
   * Chegaram mudanças de outro aparelho: redesenha a tela atual sem atrapalhar quem está digitando.
   * Espera se houver janela aberta, campo em uso ou se a tela é de trabalho contínuo (venda, etiquetas, ajustes).
   */
  let atualizarDepois = false;
  const tentarAtualizar = () => {
    if (!atualizarDepois) return;
    const nome = (location.hash.replace(/^#\/?/, "") || "painel").split("/")[0];
    const ativo = document.activeElement;
    if (U.topModal() || ["vender", "etiquetas", "config"].includes(nome) || (ativo && /INPUT|SELECT|TEXTAREA/.test(ativo.tagName))) return;
    atualizarDepois = false;
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  };
  App.atualizarSuave = U.debounce(() => { atualizarDepois = true; tentarAtualizar(); }, 700);
  setInterval(tentarAtualizar, 3000);

  /**
   * Pede a senha de gerente antes de uma ação sensível (se houver senha cadastrada).
   * Depois de digitar certo, não pede de novo por 3 minutos.
   */
  let autorizadoAte = 0;
  App.autorizar = async (acao) => {
    if (!Loja.temSenha() || Date.now() < autorizadoAte) return true;
    const pin = await U.prompt(`Senha de gerente para <b>${U.esc(acao)}</b>`, { title: "Senha de gerente", type: "password", ok: "Liberar" });
    if (pin == null) return false;
    if (await Loja.conferirSenha(pin)) { autorizadoAte = Date.now() + 3 * 60 * 1000; return true; }
    U.toast("Senha incorreta.", "bad");
    return false;
  };

  /** Selo da validade: vencido / vence em N dias / ok. `curto` = só quando precisa de atenção */
  App.badgeValidade = (dias, curto) => {
    const lim = Loja.cfg().diasValidade;
    if (dias < 0) return `<span class="badge badge--bad">vencido${dias < -1 ? ` há ${-dias} dias` : ""}</span>`;
    if (dias === 0) return `<span class="badge badge--bad">vence hoje</span>`;
    if (dias <= 30) return `<span class="badge badge--bad">vence em ${dias} dia${dias > 1 ? "s" : ""}</span>`;
    if (dias <= lim) return `<span class="badge badge--warn">vence em ${dias} dias</span>`;
    return curto ? "" : `<span class="badge badge--ok">ok</span>`;
  };

  /** Cabeçalho padrão de página */
  App.head = (titulo, sub = "", acoes = "") =>
    `<div class="page-head"><div><h1>${titulo}</h1>${sub ? `<div class="sub">${sub}</div>` : ""}</div><div class="actions">${acoes}</div></div>`;

  /**
   * Só uma aba do sistema pode ficar aberta: duas abas ao mesmo tempo guardariam dados por cima uma da outra.
   * Resolve quando esta aba pode usar o sistema.
   */
  function travaUmaAba() {
    if (!navigator.locks) return Promise.resolve();
    return new Promise((pronto) => {
      const pegar = (roubar) => navigator.locks.request("edbeauty-sistema-aba", roubar ? { steal: true } : { ifAvailable: true }, (lock) => {
        if (!lock) { // outra aba está usando
          U.$("#main").innerHTML = `<div class="card" style="max-width:560px;margin:40px auto"><div class="card__body stack">
            <div class="alert alert--warn">${U.icon("alert")}<div><b>O sistema já está aberto em outra aba ou janela.</b><br>
              Use só uma de cada vez — duas abertas ao mesmo tempo podem apagar vendas uma da outra.</div></div>
            <p class="muted" style="margin:0">Feche esta aba e volte para a outra. Se a outra foi fechada ou travou, clique abaixo.</p>
            <div><button class="btn btn--primary" id="usarAqui">Usar nesta aba</button></div></div></div>`;
          U.$("#usarAqui").addEventListener("click", () => { sessionStorage.setItem("edb-roubar", "1"); location.reload(); });
          return;
        }
        pronto();
        return new Promise(() => {}); // segura a trava enquanto a aba estiver aberta
      }).catch(() => {
        // outra aba pediu para usar: esta para de gravar
        document.body.innerHTML = `<div class="card" style="max-width:560px;margin:60px auto"><div class="card__body stack">
          <div class="alert alert--info"><b>O sistema foi aberto em outra aba.</b> Esta aba foi desligada para não misturar os dados.</div>
          <div><button class="btn" onclick="location.reload()">Usar nesta aba de novo</button></div></div></div>`;
      });
      const roubar = sessionStorage.getItem("edb-roubar") === "1";
      sessionStorage.removeItem("edb-roubar");
      pegar(roubar);
    });
  }

  async function iniciar() {
    montarMenu();
    await travaUmaAba();
    try {
      await DB.init();
    } catch (e) {
      U.$("#main").innerHTML = `<div class="alert alert--bad">Não foi possível abrir o banco de dados do navegador: ${U.esc(e.message)}.<br>
        Use o Google Chrome ou o Microsoft Edge atualizados e não use janela anônima.</div>`;
      return;
    }
    // Nuvem ligada: login e sincronização antes de abrir as telas
    if (Nuvem.configurada()) {
      try { if (!(await Nuvem.entrar())) return; }
      catch (e) { console.error(e); U.$("#main").innerHTML = `<div class="alert alert--bad">Erro ao ligar a nuvem: ${U.esc(e.message)}</div>`; return; }
    }
    try { await Loja.gerarRecorrentes(); } catch (e) { console.warn("contas fixas:", e); }
    DB.onChange(U.debounce(rodape, 100));
    DB.onChange(agendarBackup);
    window.addEventListener("hashchange", render);
    document.addEventListener("keydown", (e) => {
      if (e.key === "F9") { e.preventDefault(); App.ir("vender"); }
    });
    render();
  }

  window.App = App;
  document.addEventListener("DOMContentLoaded", iniciar);
})();
