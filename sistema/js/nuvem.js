/* =====================================================================
   Nuvem (Firebase): login e sincronização entre aparelhos.

   Como funciona:
   - Cada aparelho continua com a cópia completa dos dados no navegador
     (js/db.js), então o sistema abre rápido e funciona sem internet.
   - Toda mudança também é enviada ao Firestore, em
     lojas/{loja}/{coleção}/{id} = { j: registro em JSON (null = apagado), t: hora do servidor, por: usuário }.
     Apagar grava j:null (em vez de remover), para os outros aparelhos
     ficarem sabendo.
   - Cada aparelho escuta só o que mudou desde a última vez (campo t), o que
     mantém o uso dentro do plano gratuito.
   - Se dois aparelhos venderem o mesmo produto ao mesmo tempo, o estoque é
     recalculado pelo histórico de movimentações (Loja.recalcularEstoque).

   Sem configuração (js/nuvem-config.js vazio e nada colado em Configurações), o
   sistema funciona como antes, só neste navegador.
   ===================================================================== */
(function () {
  const CHAVE_CFG = "mova-nuvem-config";
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } },
  };

  let fb = null; // { app, auth, db }
  let cfg = null;
  let loja = "mova";
  let pendentes = 0;
  let erroEnvio = null;
  let ouvindo = false;
  const paradas = [];

  const N = {
    usuario: null,
    /** Configuração do Firebase: a fixa (js/nuvem-config.js) ou a colada em Configurações neste aparelho */
    config() {
      if (window.NUVEM_CONFIG && window.NUVEM_CONFIG.apiKey) return { ...window.NUVEM_CONFIG, origem: "arquivo" };
      try { const c = JSON.parse(ls.get(CHAVE_CFG)); if (c && c.apiKey && c.projectId) return { ...c, origem: "aparelho" }; } catch (e) { /* inválida */ }
      return null;
    },
    configurada() { return !!N.config(); },
    ligada() { return ouvindo; },
    pendentes: () => pendentes,
    loja: () => loja,
  };

  // ---------------- Configuração colada (Configurações → Nuvem) ----------------
  /** Aceita o trecho que o Firebase mostra ("const firebaseConfig = { apiKey: "...", ... }") ou JSON */
  N.lerTrechoConfig = (txt) => {
    const out = {};
    for (const k of ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"]) {
      const m = new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`).exec(txt || "");
      if (m) out[k] = m[1].trim();
    }
    if (!out.apiKey || !out.projectId || !out.appId) throw new Error("Não encontrei apiKey, projectId e appId no texto colado.");
    return out;
  };
  N.salvarConfigAparelho = (c) => ls.set(CHAVE_CFG, JSON.stringify(c));
  N.esquecerConfigAparelho = () => ls.del(CHAVE_CFG);

  // ---------------- Firebase ----------------
  function abrirFirebase() {
    if (fb) return fb;
    cfg = N.config();
    loja = cfg.loja || "mova";
    const app = FB.initializeApp({ apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, storageBucket: cfg.storageBucket, messagingSenderId: cfg.messagingSenderId, appId: cfg.appId });
    const auth = FB.getAuth(app);
    let db;
    try { db = FB.initializeFirestore(app, { localCache: FB.persistentLocalCache({ tabManager: FB.persistentMultipleTabManager() }) }); }
    catch (e) { console.warn("nuvem: sem cache persistente", e); db = FB.initializeFirestore(app, { localCache: FB.memoryLocalCache() }); }
    if (cfg.emulador) { // só para testes
      FB.connectAuthEmulator(auth, `http://${cfg.emulador}:9099`, { disableWarnings: true });
      FB.connectFirestoreEmulator(db, cfg.emulador, 8080);
    }
    fb = { app, auth, db };
    return fb;
  }
  const refLoja = () => FB.doc(fb.db, "lojas", loja);
  const marcaAparelho = () => `mova-nuvem-loja:${cfg.projectId}/${loja}`;
  const chaveT = (c) => `mova-nuvem-t:${cfg.projectId}/${loja}/${c}`;

  const traduzErro = (e) => {
    const c = (e && e.code) || "";
    const m = {
      "auth/invalid-credential": "E-mail ou senha incorretos.",
      "auth/wrong-password": "E-mail ou senha incorretos.",
      "auth/user-not-found": "Não existe conta com esse e-mail. Use \"Criar conta\".",
      "auth/invalid-email": "E-mail inválido.",
      "auth/email-already-in-use": "Já existe uma conta com esse e-mail. Use \"Entrar\".",
      "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
      "auth/too-many-requests": "Muitas tentativas. Espere alguns minutos e tente de novo.",
      "auth/network-request-failed": "Sem internet. Conecte-se para entrar.",
      "auth/operation-not-allowed": "O login por e-mail e senha não está ligado no Firebase (Authentication → Sign-in method).",
      "permission-denied": "Este e-mail não tem acesso aos dados da loja.",
      "unavailable": "Sem conexão com a nuvem agora.",
    };
    return m[c] || (e && e.message) || String(e);
  };
  N.traduzErro = traduzErro;

  // ---------------- Tela de login ----------------
  function telaLogin(msg) {
    document.body.classList.add("sem-login");
    const main = U.$("#main");
    main.innerHTML = `<div class="login">
      <div class="login__marca"><div class="brand__word">mova<span>.</span></div><div class="brand__sub">sistema da loja</div></div>
      <form class="card login__card" id="fLogin" novalidate><div class="card__body stack">
        <h1 id="lTitulo">Entrar</h1>
        <p class="muted" id="lSub" style="margin:0">Use o mesmo e-mail e senha em qualquer aparelho: computador, celular ou tablet.</p>
        ${msg ? `<div class="alert alert--bad">${U.esc(msg)}</div>` : ""}
        <div id="lErro"></div>
        <label class="field">E-mail<input class="input" id="lEmail" type="email" autocomplete="username" inputmode="email" required></label>
        <label class="field">Senha<input class="input" id="lSenha" type="password" autocomplete="current-password" required minlength="6"></label>
        <button class="btn btn--primary btn--lg" id="lOk" type="submit">Entrar</button>
        <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
          <button class="btn btn--ghost btn--sm" type="button" id="lTroca">Primeiro acesso? Criar conta</button>
          <button class="btn btn--ghost btn--sm" type="button" id="lEsqueci">Esqueci a senha</button>
        </div>
      </div></form>
      <p class="muted login__rodape">Os dados ficam guardados na nuvem do Google (Firebase) e também neste aparelho, para funcionar sem internet.</p>
    </div>`;
    let criar = false;
    const erro = (t, tipo = "bad") => { U.$("#lErro").innerHTML = t ? `<div class="alert alert--${tipo}">${U.esc(t)}</div>` : ""; };
    U.$("#lTroca").addEventListener("click", () => {
      criar = !criar;
      U.$("#lTitulo").textContent = criar ? "Criar conta" : "Entrar";
      U.$("#lOk").textContent = criar ? "Criar conta e entrar" : "Entrar";
      U.$("#lTroca").textContent = criar ? "Já tenho conta: entrar" : "Primeiro acesso? Criar conta";
      U.$("#lSenha").autocomplete = criar ? "new-password" : "current-password";
      U.$("#lSub").textContent = criar
        ? "A primeira conta criada vira a dona da loja. As outras pessoas só acessam depois que a dona incluir o e-mail delas em Configurações → Nuvem."
        : "Use o mesmo e-mail e senha em qualquer aparelho: computador, celular ou tablet.";
      erro("");
    });
    U.$("#lEsqueci").addEventListener("click", async () => {
      const email = U.$("#lEmail").value.trim();
      if (!email) { erro("Digite seu e-mail acima e clique de novo em \"Esqueci a senha\"."); return; }
      try { await FB.sendPasswordResetEmail(fb.auth, email); erro("Enviamos um e-mail para criar uma nova senha. Veja também a caixa de spam.", "ok"); }
      catch (e) { erro(traduzErro(e)); }
    });
    U.$("#fLogin").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = U.$("#lEmail").value.trim();
      const senha = U.$("#lSenha").value;
      if (!email || !senha) { erro("Preencha e-mail e senha."); return; }
      const b = U.$("#lOk");
      b.disabled = true;
      try {
        if (criar) await FB.createUserWithEmailAndPassword(fb.auth, email, senha);
        else await FB.signInWithEmailAndPassword(fb.auth, email, senha);
        // onAuthStateChanged segue daqui
      } catch (err) { erro(traduzErro(err)); b.disabled = false; }
    });
    setTimeout(() => U.$("#lEmail") && U.$("#lEmail").focus(), 50);
  }

  function telaAviso(html, { sair = true, tentar = false } = {}) {
    document.body.classList.add("sem-login");
    U.$("#main").innerHTML = `<div class="login"><div class="card login__card"><div class="card__body stack">${html}
      <div class="row" style="gap:8px;flex-wrap:wrap">
        ${tentar ? `<button class="btn btn--primary" onclick="location.reload()">Tentar de novo</button>` : ""}
        ${sair ? `<button class="btn" id="avSair">Sair e entrar com outro e-mail</button>` : ""}
      </div></div></div></div>`;
    const b = U.$("#avSair");
    if (b) b.addEventListener("click", async () => { await FB.signOut(fb.auth); location.reload(); });
  }

  const esperarUsuario = () => new Promise((res) => {
    let primeiro = true;
    FB.onAuthStateChanged(fb.auth, (u) => {
      if (u && N.usuario && u.uid === N.usuario.uid) return;
      if (!u && !primeiro && N.usuario) { location.reload(); return; } // saiu em outra aba
      primeiro = false;
      if (u) { N.usuario = u; res(u); } else telaLogin();
    });
  });

  // ---------------- Envio ----------------
  const LOTE = 400; // o Firestore aceita até 500 gravações por lote
  function enviar(lista) {
    if (!fb || !N.usuario) return;
    const ult = new Map(); // a última operação de cada registro vale
    for (const o of lista) ult.set(o.c + "\u0000" + o.id, o);
    const ops = [...ult.values()];
    for (let i = 0; i < ops.length; i += LOTE) {
      const b = FB.writeBatch(fb.db);
      for (const o of ops.slice(i, i + LOTE)) {
        b.set(FB.doc(fb.db, "lojas", loja, o.c, String(o.id)), { j: o.obj ? JSON.stringify(o.obj) : null, t: FB.serverTimestamp(), por: N.usuario.uid });
      }
      pendentes++;
      atualizarEstado();
      b.commit().then(() => { erroEnvio = null; }, (e) => {
        console.error("nuvem:", e);
        erroEnvio = traduzErro(e);
        U.toast("Não foi possível salvar na nuvem: " + erroEnvio, "bad");
      }).finally(() => { pendentes--; atualizarEstado(); });
    }
  }
  /** Manda todos os registros deste aparelho para a nuvem (primeiro uso ou "juntar") */
  function enviarTudo() {
    const lista = [];
    for (const c of DB.COLECOES) for (const it of DB.all(c)) if (!DB.local(c, it.id)) lista.push({ c, id: it.id, obj: it });
    enviar(lista);
    return lista.length;
  }
  /** Espera os envios terminarem (no máximo `ms`) */
  N.esperarEnvio = (ms = 20000) => new Promise((res) => {
    const fim = Date.now() + ms;
    const ver = () => (pendentes === 0 || Date.now() > fim ? res(pendentes === 0) : setTimeout(ver, 200));
    ver();
  });

  // ---------------- Recebimento ----------------
  let paraRecalcular = new Set();
  let timerRecalc = null;
  function agendarRecalculo(ids) {
    ids.forEach((id) => paraRecalcular.add(id));
    clearTimeout(timerRecalc);
    timerRecalc = setTimeout(recalcular, 3000);
  }
  function recalcular() {
    if (!paraRecalcular.size) return;
    const ids = [...paraRecalcular];
    paraRecalcular = new Set();
    try {
      const prods = Loja.recalcularEstoque(ids);
      if (prods.length) {
        prods.forEach((p) => { p.atualizadoEm = U.now(); });
        DB.batch(prods.map((p) => ({ c: "produtos", put: p })));
      }
    } catch (e) { console.error("nuvem: recálculo de estoque", e); }
  }

  let primeiraCarga = null;
  function ouvir() {
    if (ouvindo) return;
    ouvindo = true;
    DB.conectar(enviar);
    const faltam = new Set(DB.COLECOES);
    let avisarCarga;
    primeiraCarga = new Promise((r) => { avisarCarga = r; });
    setTimeout(() => avisarCarga(), 8000); // sem internet: segue com o que tem
    for (const c of DB.COLECOES) {
      const desde = Number(ls.get(chaveT(c)) || 0);
      // 10 minutos de folga para diferenças de relógio e gravações que chegaram fora de ordem
      const q = FB.query(FB.collection(fb.db, "lojas", loja, c), FB.where("t", ">=", FB.Timestamp.fromMillis(Math.max(0, desde - 10 * 60 * 1000))));
      paradas.push(FB.onSnapshot(q, (snap) => {
        const lista = [];
        const vars = [];
        let maxT = 0;
        for (const ch of snap.docChanges()) {
          if (ch.type === "removed") continue;
          const d = ch.doc;
          if (d.metadata.hasPendingWrites) continue; // é gravação deste aparelho
          const data = d.data();
          const t = data.t && data.t.toMillis ? data.t.toMillis() : 0;
          if (t > maxT) maxT = t;
          const atual = DB.get(c, d.id);
          const j = data.j || null;
          if (j === (atual ? JSON.stringify(atual) : null)) continue; // já está igual aqui
          let obj = null;
          try { obj = j ? JSON.parse(j) : null; } catch (e) { console.warn("nuvem: registro ilegível", c, d.id); continue; }
          lista.push({ c, id: d.id, obj });
          if (c === "movimentos" && obj && obj.varianteId) vars.push(obj.varianteId);
        }
        if (lista.length) {
          DB.aplicarRemoto(lista);
          if (vars.length) agendarRecalculo(vars);
          App.atualizarSuave && App.atualizarSuave();
        }
        if (!snap.metadata.fromCache) {
          if (maxT) ls.set(chaveT(c), String(Math.max(maxT, Number(ls.get(chaveT(c)) || 0))));
          if (faltam.delete(c) && !faltam.size) avisarCarga();
        }
        atualizarEstado();
      }, (e) => {
        console.error("nuvem: escuta", c, e);
        if (e.code === "permission-denied") {
          telaAviso(`<div class="alert alert--bad"><b>Este e-mail (${U.esc(N.usuario.email)}) não tem mais acesso aos dados da loja.</b></div>
            <p style="margin:0">Peça à dona da loja para incluir seu e-mail em Configurações → Nuvem.</p>`);
        }
      }));
    }
  }

  // ---------------- Estado (selo no topo) ----------------
  let online = navigator.onLine !== false;
  window.addEventListener("online", () => { online = true; atualizarEstado(); });
  window.addEventListener("offline", () => { online = false; atualizarEstado(); });
  N.estado = () => {
    if (!ouvindo) return null;
    if (erroEnvio) return { cls: "pill--bad", txt: "Nuvem: erro ao salvar", dica: erroEnvio };
    if (!online) return { cls: "pill--warn", txt: pendentes ? "Sem internet · guardando no aparelho" : "Sem internet · tudo salvo aqui", dica: "As mudanças sobem sozinhas quando a internet voltar." };
    if (pendentes) return { cls: "", txt: "Enviando para a nuvem…", dica: "" };
    return { cls: "pill--ok", txt: "Nuvem em dia", dica: "Tudo salvo na nuvem." };
  };
  N.pill = () => {
    const e = N.estado();
    if (!e) return "";
    const dot = { "pill--ok": "dot--ok", "pill--warn": "dot--warn", "pill--bad": "dot--bad" }[e.cls] || "dot--off";
    return `<a class="nv-estado" href="#/config" title="${U.esc(e.dica)}"><span class="dot ${dot}"></span>${U.esc(e.txt)}</a>`;
  };
  const atualizarEstado = U.debounce(() => {
    const box = U.$("#estadoNuvem");
    if (box) box.innerHTML = N.pill();
  }, 150);

  // ---------------- Entrada (chamada ao abrir o sistema) ----------------
  /**
   * Faz login, confere o acesso e liga a sincronização.
   * Resolve true quando o sistema pode abrir; false se ficou parado numa tela (login, sem acesso…).
   */
  N.entrar = async () => {
    try { abrirFirebase(); }
    catch (e) {
      telaAviso(`<div class="alert alert--bad"><b>Não foi possível ligar a nuvem.</b><br>${U.esc(e.message)}</div>
        <p style="margin:0">Confira a configuração do Firebase em Configurações → Nuvem.</p>`, { sair: false, tentar: true });
      return false;
    }
    const u = await esperarUsuario();
    U.$("#main").innerHTML = `<div class="login"><p class="muted">Conectando à nuvem…</p></div>`;

    if (ls.get(marcaAparelho()) == null) {
      // primeira vez deste aparelho nesta loja: precisa de internet para conferir o acesso
      let snap;
      try { snap = await FB.getDoc(refLoja()); }
      catch (e) {
        if (e.code === "permission-denied") {
          telaAviso(`<div class="alert alert--bad"><b>O e-mail ${U.esc(u.email)} ainda não tem acesso aos dados da loja.</b></div>
            <p style="margin:0">A dona da loja precisa incluir este e-mail em <b>Configurações → Nuvem → Pessoas com acesso</b> (no aparelho dela). Depois clique em "Tentar de novo".</p>`, { tentar: true });
        } else {
          telaAviso(`<div class="alert alert--warn"><b>Na primeira vez em cada aparelho é preciso estar com internet.</b><br>${U.esc(traduzErro(e))}</div>`, { tentar: true });
        }
        return false;
      }
      if (!snap.exists()) {
        // primeira conta: cria a loja na nuvem com esta pessoa como dona
        try {
          await FB.setDoc(refLoja(), { nome: Loja.cfg().loja.nome || "mova.", dono: u.uid, emails: [u.email.toLowerCase()], criadaEm: FB.serverTimestamp() });
        } catch (e) {
          telaAviso(`<div class="alert alert--bad"><b>Não foi possível criar a loja na nuvem.</b><br>${U.esc(traduzErro(e))}</div>
            <p style="margin:0">Confira se as regras de segurança do Firestore foram publicadas (veja o guia NUVEM.md).</p>`, { tentar: true });
          return false;
        }
        ouvir();
        const n = enviarTudo();
        if (n) U.toast(`Enviando ${n} registros deste aparelho para a nuvem…`, "ok");
      } else if (DB.temDados()) {
        // este aparelho já tinha dados próprios, que nunca foram para a nuvem
        const escolha = await perguntarJuntar();
        if (escolha === "nuvem") {
          baixarBackupLocal();
          await DB.limparLocal();
          ouvir();
        } else {
          ouvir();
          enviarTudo();
        }
      } else ouvir();
      ls.set(marcaAparelho(), u.uid);
    } else {
      ouvir();
    }
    document.body.classList.remove("sem-login");
    await primeiraCarga;
    return true;
  };

  function perguntarJuntar() {
    return new Promise((res) => {
      let v = "nuvem";
      U.modal({
        title: "Dados deste aparelho",
        sticky: true,
        body: `<p style="margin-top:0">Este aparelho já tem produtos, vendas ou clientes cadastrados <b>antes</b> de ligar a nuvem, e a loja na nuvem também já tem dados.</p>
          <p><b>Usar só os dados da nuvem</b> (recomendado): os dados deste aparelho são guardados num arquivo de backup e trocados pelos da nuvem.</p>
          <p style="margin-bottom:0"><b>Juntar</b>: envia também o que está neste aparelho. Use só se este aparelho tem cadastros que não existem na nuvem — produtos iguais podem ficar repetidos.</p>`,
        foot: `<button class="btn" data-v="juntar">Juntar</button><button class="btn btn--primary" data-v="nuvem">Usar só os dados da nuvem</button>`,
        onOpen: (el, close) => U.on(el, "click", "[data-v]", (e, b) => { v = b.dataset.v; close(); }),
        onClose: () => res(v),
      });
    });
  }
  function baixarBackupLocal() {
    try {
      const blob = new Blob([JSON.stringify(DB.exportar())], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `backup-mova-antes-da-nuvem-${U.dayKey(new Date())}.json`;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { console.warn(e); }
  }

  // ---------------- Conta e pessoas com acesso (Configurações) ----------------
  N.lerLoja = async () => { const s = await FB.getDoc(refLoja()); return s.exists() ? s.data() : null; };
  N.souDona = (info) => !!(info && N.usuario && info.dono === N.usuario.uid);
  N.incluirEmail = (email) => FB.updateDoc(refLoja(), { emails: FB.arrayUnion(email.trim().toLowerCase()) });
  N.tirarEmail = (email) => FB.updateDoc(refLoja(), { emails: FB.arrayRemove(email) });
  N.trocarSenha = () => FB.sendPasswordResetEmail(fb.auth, N.usuario.email);
  /** Sai da conta e apaga a cópia deste aparelho (os dados continuam na nuvem) */
  N.sair = async () => {
    paradas.forEach((p) => p());
    DB.conectar(null);
    await DB.limparLocal();
    Object.keys(localStorage).filter((k) => k.startsWith("mova-nuvem-t:") || k.startsWith("mova-nuvem-loja:")).forEach((k) => ls.del(k));
    await FB.signOut(fb.auth);
    location.reload();
  };

  window.Nuvem = N;
})();
