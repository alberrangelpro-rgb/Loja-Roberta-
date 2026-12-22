/* =====================================================================
   Utilitários: formatação, datas, HTML, modal, toast, ícones, impressão
   ===================================================================== */
(function () {
  const U = {};

  // ---------- Dinheiro / números ----------
  const fmtBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const fmtNum = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  U.money = (v) => fmtBRL.format(Number(v) || 0);
  U.num2 = (v) => fmtNum.format(Number(v) || 0);
  U.int = (v) => new Intl.NumberFormat("pt-BR").format(Number(v) || 0);
  U.round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  /** Lê "1.234,56", "1234.56", "R$ 12,90" → número */
  U.parseMoney = (s) => {
    if (typeof s === "number") return s;
    s = String(s || "").replace(/[^\d,.\-]/g, "");
    if (!s) return 0;
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  };
  U.pct = (v) => (Number(v) || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";

  // ---------- Datas ----------
  U.now = () => new Date().toISOString();
  U.pad = (n) => String(n).padStart(2, "0");
  U.dayKey = (d) => { d = new Date(d); return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`; };
  U.fmtDate = (d) => (d ? new Date(d).toLocaleDateString("pt-BR") : "");
  U.fmtTime = (d) => (d ? new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
  U.fmtDateTime = (d) => (d ? `${U.fmtDate(d)} ${U.fmtTime(d)}` : "");
  U.startOfDay = (d) => { d = new Date(d); d.setHours(0, 0, 0, 0); return d; };
  U.endOfDay = (d) => { d = new Date(d); d.setHours(23, 59, 59, 999); return d; };
  U.addDays = (d, n) => { d = new Date(d); d.setDate(d.getDate() + n); return d; };
  /** "2026-12-06" (input date) → Date local */
  U.fromInputDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  U.toInputDate = (d) => U.dayKey(d);
  U.weekday = (d) => new Date(d).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");

  // ---------- Texto ----------
  U.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  U.norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  /** Busca: todas as palavras de q aparecem em algum dos textos */
  U.match = (q, ...txt) => {
    const words = U.norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    const hay = U.norm(txt.join(" "));
    return words.every((w) => hay.includes(w));
  };
  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  U.onlyDigits = (s) => String(s || "").replace(/\D/g, "");
  U.fmtPhone = (s) => {
    const d = U.onlyDigits(s);
    if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return s || "";
  };
  U.waLink = (tel, msg) => {
    let d = U.onlyDigits(tel);
    if (d.length <= 11) d = "55" + d;
    return `https://wa.me/${d}` + (msg ? `?text=${encodeURIComponent(msg)}` : "");
  };

  // ---------- DOM ----------
  U.$ = (sel, el = document) => el.querySelector(sel);
  U.$$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  U.h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  /** Delegação de eventos: on(el, "click", "[data-act]", fn) */
  U.on = (el, ev, sel, fn) => el.addEventListener(ev, (e) => {
    const t = e.target.closest(sel);
    if (t && el.contains(t)) fn(e, t);
  });
  U.debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  U.download = (name, content, type = "application/json") => {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  /** CSV com ; (abre certo no Excel em português) */
  U.csv = (rows) => "﻿" + rows.map((r) => r.map((c) => {
    if (typeof c === "number") c = String(c).replace(".", ",");
    c = String(c ?? "");
    return /[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c;
  }).join(";")).join("\r\n");

  // ---------- Toast ----------
  /** acao: { texto: "Desfazer", fn } mostra um botão no aviso (que fica mais tempo na tela) */
  U.toast = (msg, type = "", acao = null) => {
    let box = U.$(".toasts");
    if (!box) { box = U.h('<div class="toasts"></div>'); document.body.appendChild(box); }
    const t = U.h(`<div class="toast ${type ? "toast--" + type : ""}">${U.esc(msg)}${acao ? ` <button class="toast__acao">${U.esc(acao.texto)}</button>` : ""}</div>`);
    if (acao) t.querySelector("button").addEventListener("click", () => { t.remove(); acao.fn(); });
    box.appendChild(t);
    setTimeout(() => t.remove(), acao ? 9000 : type === "bad" ? 6000 : 3200);
  };

  // ---------- Modal ----------
  const modalStack = [];
  /**
   * U.modal({ title, body (html), foot (html), size: 'wide'|'xl', onOpen(el, close), onClose })
   * Retorna { el, close }
   */
  U.modal = (opt) => {
    const back = U.h(`<div class="modal-back">
      <div class="modal ${opt.size ? "modal--" + opt.size : ""}" role="dialog" aria-modal="true">
        <div class="modal__head"><h2>${U.esc(opt.title || "")}</h2><span class="spacer"></span>
          <button class="iconbtn" data-close aria-label="Fechar">${U.icon("x")}</button></div>
        <div class="modal__body">${opt.body || ""}</div>
        ${opt.foot ? `<div class="modal__foot">${opt.foot}</div>` : ""}
      </div></div>`);
    let closed = false;
    const close = (val) => {
      if (closed) return;
      closed = true;
      back.remove();
      modalStack.splice(modalStack.indexOf(api), 1);
      opt.onClose && opt.onClose(val);
    };
    const api = { el: back.querySelector(".modal"), close };
    back.addEventListener("mousedown", (e) => { if (e.target === back && !opt.sticky) close(); });
    U.on(back, "click", "[data-close]", () => close());
    U.on(back, "click", 'a[href^="#/"]', () => close()); // link para outra tela fecha a janela
    document.body.appendChild(back);
    modalStack.push(api);
    opt.onOpen && opt.onOpen(api.el, close);
    const first = api.el.querySelector("[autofocus]") || api.el.querySelector(".modal__body input:not([type=checkbox]), .modal__body select, .modal__body textarea");
    if (first) setTimeout(() => {
      // não rouba o foco se a pessoa já clicou em outro campo da janela
      if (api.el.contains(document.activeElement) && document.activeElement !== first && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      first.focus(); first.select && first.select();
    }, 30);
    return api;
  };
  U.topModal = () => modalStack[modalStack.length - 1];
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modalStack.length) { e.preventDefault(); e.stopPropagation(); modalStack[modalStack.length - 1].close(); }
  }, true);

  U.confirm = (msg, { title = "Confirmar", ok = "Confirmar", danger = false } = {}) => new Promise((res) => {
    let val = false;
    U.modal({
      title,
      body: `<p style="margin:0">${msg}</p>`,
      foot: `<button class="btn" data-close>Voltar</button><button class="btn ${danger ? "btn--danger" : "btn--primary"}" data-ok>${U.esc(ok)}</button>`,
      onOpen: (el, close) => {
        const b = el.querySelector("[data-ok]");
        b.addEventListener("click", () => { val = true; close(); });
        setTimeout(() => b.focus(), 30);
      },
      onClose: () => res(val),
    });
  });

  U.prompt = (msg, { title = "", value = "", type = "text", ok = "OK", hint = "" } = {}) => new Promise((res) => {
    let val = null;
    U.modal({
      title,
      body: `<label class="field">${msg}<input class="input ${type === "money" ? "num" : ""}" data-v value="${U.esc(value)}" ${type === "money" ? 'inputmode="decimal"' : ""} ${type === "password" ? 'type="password" autocomplete="off"' : ""}>${hint ? `<span class="hint">${hint}</span>` : ""}</label>`,
      foot: `<button class="btn" data-close>Cancelar</button><button class="btn btn--primary" data-ok>${U.esc(ok)}</button>`,
      onOpen: (el, close) => {
        const inp = el.querySelector("[data-v]");
        const go = () => { val = inp.value; close(); };
        el.querySelector("[data-ok]").addEventListener("click", go);
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
      },
      onClose: () => res(val),
    });
  });

  // ---------- Impressão ----------
  /**
   * Imprime um HTML isolado. pageCss: ex. "size: 80mm auto; margin: 0"
   */
  U.print = (html, pageCss) => {
    let root = U.$("#print-root");
    if (!root) { root = document.createElement("div"); root.id = "print-root"; document.body.appendChild(root); }
    let st = U.$("#print-page-style");
    if (!st) { st = document.createElement("style"); st.id = "print-page-style"; document.head.appendChild(st); }
    st.textContent = `@media print { @page { ${pageCss} } html, body { margin: 0 !important; padding: 0 !important; } }`;
    root.innerHTML = html;
    document.body.classList.add("printing");
    const done = () => { document.body.classList.remove("printing"); root.innerHTML = ""; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    // Espera fontes e imagens antes de abrir a janela de impressão
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(() => {
      window.print();
      setTimeout(() => { if (document.body.classList.contains("printing")) done(); }, 1500);
    }, 60));
  };

  // ---------- Ícones (traço fino, estilo Lucide) ----------
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21.5 8H6"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    receipt: '<path d="M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 16v-4M11 16V8M15 16v-6M19 16V5"/>',
    cloud: '<path d="M17.5 19H8a5 5 0 1 1 1.3-9.8A6 6 0 0 1 20.8 12 3.5 3.5 0 0 1 17.5 19z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 15H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 9.7 4.4V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
    print: '<path d="M6 9V2h12v7"/><rect x="2" y="9" width="20" height="9" rx="2"/><path d="M6 14h12v8H6z"/>',
    down: '<path d="M12 3v13M6 10l6 6 6-6M4 21h16"/>',
    up: '<path d="M12 21V8M6 14l6-6 6 6M4 3h16"/>',
    in: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 15v5h16v-5"/>',
    swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
    pix: '<path d="m12 2.5 4.2 4.2-4.2 4.2-4.2-4.2zM12 13.1l4.2 4.2-4.2 4.2-4.2-4.2zM2.5 12l4.2-4.2 4.2 4.2-4.2 4.2zM13.1 12l4.2-4.2 4.2 4.2-4.2 4.2z"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    whats: '<path d="M3 21l1.6-4.6A9 9 0 1 1 8 20z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-2-1-1 .8a4 4 0 0 1-2.1-2.1l.8-1-1-2z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.3"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
    barcode: '<path d="M3 5v14M6 5v14M10 5v14M13 5v14M17 5v14M21 5v14"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    gift: '<rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9M12 8v13M12 8S10.5 3 8 4s0 4 4 4zm0 0s1.5-5 4-4 0 4-4 4z"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 1-.3"/><path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2"/><path d="M21 12h-4a2 2 0 0 0 0 4h4z"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  };
  U.icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;

  window.U = U;
})();
