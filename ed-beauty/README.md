# ED Beauty — Sistema da loja (cosméticos)

Sistema de uso diário da **ED Beauty — por Eduarda Dias**: vendas (caixa/PDV), estoque com **validade e lote**,
**despesas da loja**, resultado com **lucro líquido**, etiquetas com código de barras, clientes e backup.
Funciona **offline**, direto no Google Chrome ou Microsoft Edge, sem instalar nada.

## Como abrir

Pelo link do site, ou abrindo o arquivo **`sistema-ed-beauty.html`** no Chrome ou Edge (duplo clique). É um arquivo só, com tudo dentro.

- **Sem a nuvem:** os dados ficam no navegador daquele computador. Faça **backup** (Ajustes → Backup).
- **Com a nuvem (Firebase, gratuito):** login com e-mail e senha e os mesmos dados em qualquer aparelho, inclusive sem internet. Veja o passo a passo em **[NUVEM.md](NUVEM.md)**.

> É um sistema separado do sistema da mova.: banco de dados, carrinho, fila de etiquetas e backups próprios.
> Os dois podem ficar abertos no mesmo computador sem misturar nada.

## O que tem

### Produtos e estoque
- Cadastro com **marca**, categoria (maquiagem, skincare, cabelo, perfumaria…), preço e custo.
- **Variações opcionais**: tom/cor/fragrância × tamanho/volume (ex.: base em 6 tons). Sem variação, o produto tem variação única.
- **EAN do fabricante**: cadastre o código impresso na caixa e é só bipar a embalagem — não precisa de etiqueta.
- **Validade e lote** por variação. Ao vender ou dar saída, sai sempre **o lote que vence primeiro**.
  Aba **Validades** (vencidos, 30/60/90 dias), aviso no Painel e aviso no Vender se o lote estiver vencendo.
- **Custo extra por unidade** (embalagem, sacola, brinde, laço): entra no custo de cada venda.
- **Entrada de mercadoria com frete e impostos**: o valor do frete/DIFAL/taxas da nota é **rateado** no custo dos produtos
  (proporcional ao valor), para o lucro mostrar a verdade.
- Inventário, saídas (vencido, tester, brinde, uso próprio), histórico, lixeira, exportar estoque (CSV).
- **Importar planilha** (CSV do Excel/Google Planilhas) — Ajustes → Importar produtos. Tem planilha modelo.

### Despesas da loja
- Lance aluguel, energia, internet, funcionária, contador, DAS/MEI, anúncios, embalagens, frete…
- **Conta fixa**: marque “repete todo mês” e o sistema lança os próximos meses sozinho.
- Contas **a pagar / pagas / atrasadas**, aviso no Painel e no topo da tela.
- **“Paguei com o dinheiro do caixa”**: a saída é lançada no caixa aberto automaticamente.
- Resumo por categoria, navegação mês a mês, exportar CSV.

### Resultados
- **DRE simplificado**: faturamento − custo dos produtos (com frete e extras) − taxas do cartão = **lucro bruto**;
  lucro bruto − despesas = **lucro líquido**.
- **Ponto de equilíbrio**: quanto precisa vender no período para pagar todas as despesas.
- Últimos 6 meses, vendas por categoria e **por marca**, produtos mais vendidos e parados.

### Vender, caixa, clientes, etiquetas
- Bipar (etiqueta ou EAN), `3*código` para várias unidades, desconto, várias formas de pagamento, troca/devolução, fiado, vale-troca.
- Comprovante em **folha A4** (com o logo, 1 ou 2 vias) ou pelo **WhatsApp**; térmica 80/58 mm opcional.
- Etiquetas com logo, marca, tom, preço, **validade** (opcional) e código de barras; rolo térmico ou folha A4/Carta.
- Abertura/fechamento de caixa, sangria, suprimento; senha de gerente e registro de atividades.

## Para quem for mexer no código

```
ed-beauty/
  index.html            estrutura (topo com marca + menu em pílulas)
  css/sistema.css       visual (paleta lilás/roxo, fontes Josefin Sans + Nunito embutidas)
  js/                   util, db (IndexedDB "edbeauty-sistema"), loja (regras), app (navegação)
  js/nuvem.js           login e sincronização com o Firebase (veja NUVEM.md)
  js/nuvem-config.js    configuração do projeto Firebase (null = sem nuvem)
  js/vendor/firebase.js Firebase JS SDK empacotado (ferramentas/firebase-entrada.mjs)
  firebase/             regras de segurança do Firestore e configuração do emulador
  js/telas/             painel, vender, caixa, estoque, etiquetas, vendas, clientes, despesas, relatorios, config
  img/marca.svg         símbolo da marca (ícone da aba)
  ferramentas/gerar-arquivo-unico.cjs
```

Depois de alterar qualquer arquivo, gere de novo o arquivo único (na raiz do repositório):

```bash
node ed-beauty/ferramentas/gerar-arquivo-unico.cjs
```
