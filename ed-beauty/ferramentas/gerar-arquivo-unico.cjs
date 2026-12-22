// Junta o sistema inteiro (HTML, CSS, fontes, JS e logo) em um único arquivo:
//   ed-beauty/sistema-ed-beauty.html  — é só abrir no Chrome/Edge, sem precisar da pasta.
// Uso (na raiz do repositório):  node ed-beauty/ferramentas/gerar-arquivo-unico.cjs
const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..");
const ler = (p) => fs.readFileSync(path.join(dir, p), "utf8");
const b64 = (p) => fs.readFileSync(path.join(dir, p)).toString("base64");

let html = ler("index.html");

// CSS com as fontes embutidas
let css = ler("css/sistema.css").replace(/url\(\.\.\/fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${b64("fonts/" + f)})`);
html = html.replace(/<link rel="stylesheet" href="css\/sistema\.css" \/>/, () => `<style>\n${css}\n</style>`);

// Ícone da aba (símbolo da marca)
html = html.replace('href="img/marca.svg"', () => `href="data:image/svg+xml;base64,${b64("img/marca.svg")}"`);

// Scripts
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => `<script>\n${ler(src).replace(/<\/script/gi, "<\\/script")}\n</script>`);

fs.writeFileSync(path.join(dir, "sistema-ed-beauty.html"), html);
console.log(`ed-beauty/sistema-ed-beauty.html gerado (${(html.length / 1024).toFixed(0)} KB)`);
