/* =====================================================================
   Código de barras Code 128 (B e C automáticos) desenhado em SVG.
   Lido por qualquer leitor USB comum (que "digita" o código).
   ===================================================================== */
(function () {
  // Padrões (larguras barra/espaço) dos símbolos 0..106
  const PAT = [
    "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
    "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
    "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
    "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
    "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
    "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
    "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
    "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
    "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
    "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
    "114131","311141","411131","211412","211214","211232","2331112",
  ];
  const START_B = 104, START_C = 105, CODE_B = 100, CODE_C = 99, STOP = 106;

  /** Converte texto em lista de símbolos Code128 (com checksum e stop) */
  function encode(text) {
    text = String(text);
    const codes = [];
    const isDigits = (s) => /^\d+$/.test(s);
    let i = 0;
    let set = null;
    const runDigits = (pos) => { let n = 0; while (pos + n < text.length && /\d/.test(text[pos + n])) n++; return n; };

    // Escolhe o conjunto inicial
    if (runDigits(0) >= 4 || (isDigits(text) && text.length % 2 === 0 && text.length >= 2)) { set = "C"; codes.push(START_C); }
    else { set = "B"; codes.push(START_B); }

    while (i < text.length) {
      if (set === "C") {
        const n = runDigits(i);
        if (n >= 2) { codes.push(parseInt(text.substr(i, 2), 10)); i += 2; continue; }
        set = "B"; codes.push(CODE_B); continue;
      }
      // set B
      const n = runDigits(i);
      if (n >= 4) {
        // Passa para C quando compensa (C codifica 2 dígitos por símbolo; sobra ímpar vai em B)
        if (n % 2 === 1) { codes.push(text.charCodeAt(i) - 32); i++; }
        set = "C"; codes.push(CODE_C); continue;
      }
      const ch = text.charCodeAt(i);
      if (ch < 32 || ch > 126) throw new Error("Caractere não suportado no código de barras: " + text[i]);
      codes.push(ch - 32); i++;
    }
    let sum = codes[0];
    for (let k = 1; k < codes.length; k++) sum += codes[k] * k;
    codes.push(sum % 103);
    codes.push(STOP);
    return codes;
  }

  /** Retorna lista de módulos: [{bar:true,w:2}, ...] e largura total em módulos */
  function modules(text) {
    const out = [];
    let total = 0;
    for (const c of encode(text)) {
      const p = PAT[c];
      for (let k = 0; k < p.length; k++) { const w = +p[k]; out.push({ bar: k % 2 === 0, w }); total += w; }
    }
    return { mods: out, total };
  }

  /**
   * SVG do código. Opções: widthMm (largura total incluindo zona de silêncio),
   * heightMm, quiet (módulos de margem, padrão 10).
   */
  function svg(text, { widthMm = 36, heightMm = 10, quiet = 8 } = {}) {
    if (!text) return "";
    let m;
    try { m = modules(text); } catch (e) { return `<span style="color:#b23a48;font-size:9px">${U.esc(e.message)}</span>`; }
    const total = m.total + quiet * 2;
    let x = quiet;
    let rects = "";
    for (const it of m.mods) {
      if (it.bar) rects += `<rect x="${x}" y="0" width="${it.w}" height="1"/>`;
      x += it.w;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} 1" preserveAspectRatio="none" width="${widthMm}mm" height="${heightMm}mm" shape-rendering="crispEdges" fill="#000">${rects}</svg>`;
  }

  /** Quantos módulos o código ocupa (para calcular se cabe na etiqueta) */
  function largura(text, quiet = 8) { try { return modules(text).total + quiet * 2; } catch { return 0; } }

  window.Barcode = { encode, svg, largura };
})();
