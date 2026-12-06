/* =====================================================================
   Aplicativo: navegação entre telas e inicialização
   ===================================================================== */
(function () {
  const App = { views: {}, atual: null };

  const MENU = [
    { id: "painel", nome: "Painel", icon: "home" },
    { id: "vender", nome: "Vender", icon: "cart", kbd: "F9" },
    { id: "caixa", nome: "Caixa", icon: "cash" },
    { id: "estoque", nome: "Produtos e estoque", icon: "box" },
    { id: "etiquetas", nome: "Etiquetas", icon: "tag" },
    { id: "vendas", nome: "Vendas", icon: "receipt" },
    { id: "clientes", nome: "Clientes", icon: "users" },
    { id: "relatorios", nome: "Relatórios", icon: "chart" },
    { id: "config", nome: "Configurações", icon: "gear" },
  ];

  function montarMenu() {
    U.$("#nav").innerHTML = MENU.map((m) =>
      `<a href="#/${m.id}" data-view="${m.id}">${U.icon(m.icon)}<span>${m.nome}</span>${m.kbd ? `<span class="kbd">${m.kbd}</span>` : ""}</a>`).join("");
  }

  function rodape() {
    const cx = Loja.caixaAberto();
    const dias = Loja.diasSemBackup();
    U.$("#sidebarFoot").innerHTML = `
      <div>${cx ? `<span class="dot dot--ok"></span>Caixa <b>aberto</b> desde ${U.fmtTime(cx.abertura)}` : `<span class="dot dot--off"></span>Caixa fechado`}</div>
      <div style="margin-top:6px">${dias === Infinity ? "Nenhum backup feito ainda" : dias === 0 ? "Backup feito hoje" : `Último backup há ${dias} dia${dias > 1 ? "s" : ""}`}</div>`;
  }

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

  /** Cabeçalho padrão de página */
  App.head = (titulo, sub = "", acoes = "") =>
    `<div class="page-head"><div><h1>${titulo}</h1>${sub ? `<div class="sub">${sub}</div>` : ""}</div><div class="actions">${acoes}</div></div>`;

  async function iniciar() {
    montarMenu();
    try {
      await DB.init();
    } catch (e) {
      U.$("#main").innerHTML = `<div class="alert alert--bad">Não foi possível abrir o banco de dados do navegador: ${U.esc(e.message)}.<br>
        Use o Google Chrome ou o Microsoft Edge atualizados e não use janela anônima.</div>`;
      return;
    }
    DB.onChange(U.debounce(rodape, 100));
    window.addEventListener("hashchange", render);
    document.addEventListener("keydown", (e) => {
      if (e.key === "F9") { e.preventDefault(); App.ir("vender"); }
    });
    render();
  }

  window.App = App;
  document.addEventListener("DOMContentLoaded", iniciar);
})();
