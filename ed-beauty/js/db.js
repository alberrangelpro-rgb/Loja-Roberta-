/* =====================================================================
   Banco de dados local (IndexedDB) com cópia em memória.
   Sem a nuvem, os dados ficam só NO NAVEGADOR deste computador.
   Com a nuvem ligada (js/nuvem.js), cada mudança também é enviada ao
   Firestore e as mudanças dos outros aparelhos chegam por aplicarRemoto().
   ===================================================================== */
(function () {
  const NOME = "edbeauty-sistema";
  const VERSAO = 1;
  const COLECOES = ["produtos", "movimentos", "vendas", "caixas", "clientes", "recebimentos", "config", "log", "despesas"];
  // Chaves de config que pertencem só a este computador (não vão no backup nem são apagadas ao restaurar)
  const local = (c, id) => c === "config" && String(id).startsWith("local:");

  const mem = {};
  COLECOES.forEach((c) => (mem[c] = new Map()));
  let idb = null;
  let pendentes = 0;
  const ouvintes = new Set();
  let sync = null; // envia as mudanças para a nuvem (definido por Nuvem)
  const enviar = (lista) => { if (!sync) return; const l = lista.filter((o) => !local(o.c, o.id)); if (l.length) sync(l); };

  function abrir() {
    return new Promise((res, rej) => {
      if (!("indexedDB" in window)) return rej(new Error("Este navegador não tem IndexedDB."));
      const req = indexedDB.open(NOME, VERSAO);
      req.onupgradeneeded = () => {
        const db = req.result;
        COLECOES.forEach((c) => { if (!db.objectStoreNames.contains(c)) db.createObjectStore(c, { keyPath: "id" }); });
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
      req.onblocked = () => rej(new Error("Feche as outras abas do sistema e recarregue."));
    });
  }

  function lerTudo(colecao) {
    return new Promise((res, rej) => {
      const tx = idb.transaction(colecao, "readonly");
      const req = tx.objectStore(colecao).getAll();
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  }

  /** Grava várias operações numa transação só (tudo ou nada). ops: [{c, tipo:'put'|'del', v}] */
  function gravar(ops) {
    if (!ops.length) return Promise.resolve();
    pendentes++;
    const cols = [...new Set(ops.map((o) => o.c))];
    return new Promise((res, rej) => {
      const tx = idb.transaction(cols, "readwrite");
      ops.forEach((o) => {
        const st = tx.objectStore(o.c);
        if (o.tipo === "put") st.put(o.v); else st.delete(o.v);
      });
      tx.oncomplete = () => { pendentes--; res(); };
      tx.onerror = tx.onabort = () => {
        pendentes--;
        const err = tx.error || new Error("Falha ao gravar");
        console.error(err);
        U.toast("ATENÇÃO: não foi possível salvar no navegador. Faça um backup agora. (" + err.message + ")", "bad");
        rej(err);
      };
    });
  }

  const clone = (o) => (typeof structuredClone === "function" ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

  const DB = {
    COLECOES,
    async init() {
      idb = await abrir();
      for (const c of COLECOES) {
        const itens = await lerTudo(c);
        mem[c].clear();
        itens.forEach((it) => mem[c].set(it.id, it));
      }
      // Pede ao navegador para não apagar os dados quando faltar espaço
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    },
    all(c) { return [...mem[c].values()]; },
    get(c, id) { return mem[c].get(id); },
    count(c) { return mem[c].size; },
    /** Salva um registro (memória imediatamente, disco em seguida) */
    put(c, obj) {
      if (!obj.id) obj.id = U.uid();
      mem[c].set(obj.id, obj);
      DB.changed(c);
      const v = clone(obj);
      enviar([{ c, id: obj.id, obj: v }]);
      return gravar([{ c, tipo: "put", v }]);
    },
    del(c, id) {
      mem[c].delete(id);
      DB.changed(c);
      enviar([{ c, id, obj: null }]);
      return gravar([{ c, tipo: "del", v: id }]);
    },
    /** Lote atômico: [{c, put: obj}] ou [{c, del: id}] */
    batch(lista) {
      const ops = [];
      const cols = new Set();
      for (const it of lista) {
        if (it.put) { if (!it.put.id) it.put.id = U.uid(); mem[it.c].set(it.put.id, it.put); ops.push({ c: it.c, tipo: "put", v: clone(it.put) }); }
        else { mem[it.c].delete(it.del); ops.push({ c: it.c, tipo: "del", v: it.del }); }
        cols.add(it.c);
      }
      cols.forEach((c) => DB.changed(c));
      enviar(ops.map((o) => ({ c: o.c, id: o.tipo === "put" ? o.v.id : o.v, obj: o.tipo === "put" ? o.v : null })));
      return gravar(ops);
    },

    // ---- Nuvem ----
    /** Liga o envio de mudanças para a nuvem: fn([{c, id, obj|null}]) */
    conectar(fn) { sync = fn; },
    local,
    /** Mudanças que chegaram de outro aparelho: atualiza memória e disco sem mandar de volta. lista: [{c, id, obj|null}] */
    aplicarRemoto(lista) {
      const ops = [];
      const cols = new Set();
      for (const it of lista) {
        if (!mem[it.c] || local(it.c, it.id)) continue;
        if (it.obj) { mem[it.c].set(it.id, it.obj); ops.push({ c: it.c, tipo: "put", v: clone(it.obj) }); }
        else { if (!mem[it.c].has(it.id)) continue; mem[it.c].delete(it.id); ops.push({ c: it.c, tipo: "del", v: it.id }); }
        cols.add(it.c);
      }
      cols.forEach((c) => DB.changed(c));
      return gravar(ops);
    },
    /** Apaga os dados deste aparelho (menos os "local:") sem mandar nada para a nuvem */
    limparLocal() {
      const ops = [];
      for (const c of COLECOES) for (const id of [...mem[c].keys()]) if (!local(c, id)) { mem[c].delete(id); ops.push({ c, tipo: "del", v: id }); }
      COLECOES.forEach((c) => DB.changed(c));
      return gravar(ops);
    },
    temDados() { return COLECOES.some((c) => c !== "config" && c !== "log" && mem[c].size > 0); },
    // ---- Configurações (chave/valor na coleção config) ----
    cfg(chave, padrao) {
      const r = mem.config.get(chave);
      return r ? r.v : padrao;
    },
    setCfg(chave, v) { return DB.put("config", { id: chave, v }); },
    /** Próximo número de uma sequência (venda, código de barras...) */
    seq(nome, inicio = 1, maiorUsado = 0) {
      // maiorUsado: o maior número que já existe nos dados (evita repetir quando outro aparelho também está numerando)
      const atual = Math.max(DB.cfg("seq:" + nome, inicio - 1), maiorUsado);
      const prox = atual + 1;
      DB.setCfg("seq:" + nome, prox);
      return prox;
    },
    // ---- Eventos de mudança ----
    onChange(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    changed(c) { ouvintes.forEach((fn) => { try { fn(c); } catch (e) { console.error(e); } }); },
    pendentes: () => pendentes,

    // ---- Backup ----
    exportar() {
      const out = { app: "edbeauty-sistema", versao: VERSAO, exportadoEm: U.now(), dados: {} };
      COLECOES.forEach((c) => (out.dados[c] = DB.all(c).filter((it) => !local(c, it.id))));
      return out;
    },
    async importar(json, { substituir = true } = {}) {
      if (!json || json.app !== "edbeauty-sistema" || !json.dados) throw new Error("Arquivo de backup inválido.");
      const ops = [];
      for (const c of COLECOES) {
        if (substituir) { for (const id of mem[c].keys()) if (!local(c, id)) ops.push({ c, del: id }); }
        for (const it of json.dados[c] || []) if (!local(c, it.id)) ops.push({ c, put: it });
      }
      await DB.batch(ops);
    },
    async apagarTudo() {
      const ops = [];
      for (const c of COLECOES) for (const id of mem[c].keys()) if (!local(c, id)) ops.push({ c, del: id });
      await DB.batch(ops);
    },
  };

  window.addEventListener("beforeunload", (e) => {
    if (pendentes > 0) { e.preventDefault(); e.returnValue = ""; }
  });

  window.DB = DB;
})();
