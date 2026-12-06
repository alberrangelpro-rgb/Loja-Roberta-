// Gera sistema/js/catalogo-inicial.js a partir de catalogo/dados.json.
// Uso (na raiz do repositório):  node sistema/ferramentas/gerar-catalogo-inicial.cjs
const fs = require("fs");
const path = require("path");

const raiz = path.join(__dirname, "..", "..");
const dados = JSON.parse(fs.readFileSync(path.join(raiz, "catalogo", "dados.json"), "utf8"));

const num = (s) => (s ? Number(String(s).replace(/\./g, "").replace(",", ".")) : 0);
const mapa = new Map(); // "tipo|nome" -> produto

function add(tipo, nome, cor, preco, detalhe) {
  if (!tipo || !nome) return;
  const chave = `${tipo}|${nome}`.toLowerCase();
  let p = mapa.get(chave);
  if (!p) {
    p = { categoria: tipo, nome: `${tipo} ${nome}`, preco: 0, descricao: detalhe || "", cores: [] };
    mapa.set(chave, p);
  }
  const v = num(preco);
  if (!p.preco && v) p.preco = v;
  const c = (cor || "").trim();
  if (c && !p.cores.some((x) => x.cor.toLowerCase() === c.toLowerCase())) {
    p.cores.push({ cor: c, preco: v && p.preco && v !== p.preco ? v : null });
  }
}

for (const s of dados.secoes) {
  for (const pr of s.produtos || []) {
    const cores = new Set();
    if (pr.cor) cores.add(pr.cor);
    for (const f of pr.fotos || []) if (f.cor) cores.add(f.cor);
    if (!cores.size) cores.add("");
    if (pr.pecas && pr.pecas.length) {
      for (const pc of pr.pecas) for (const c of cores) add(pc.tipo, pc.nome, c, pc.preco, "");
    } else if (pr.tipo && pr.tipo !== "Look" && pr.nome) {
      for (const c of cores) add(pr.tipo, pr.nome, c, pr.preco, pr.detalhe);
    }
  }
}

const lista = [...mapa.values()];
const out =
  "/* Gerado por sistema/ferramentas/gerar-catalogo-inicial.cjs a partir de catalogo/dados.json.\n" +
  "   Usado em Configurações → \"Importar peças do catálogo 2026\". Não precisa editar. */\n" +
  "window.CATALOGO_INICIAL = " + JSON.stringify(lista, null, 1) + ";\n";
fs.writeFileSync(path.join(raiz, "sistema", "js", "catalogo-inicial.js"), out);
console.log(`${lista.length} peças, ${lista.reduce((a, p) => a + Math.max(1, p.cores.length), 0)} cores`);
