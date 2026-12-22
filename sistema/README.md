# Sistema da loja mova. 💜

Sistema para o dia a dia da loja física: **estoque**, **caixa (PDV)**, **etiquetas com código de barras**,
clientes com **crediário (fiado)** e **vale-troca**, e **relatórios**.

Funciona **no navegador, sem internet e sem instalar nada**. Feito em HTML, CSS e JavaScript puro.

---

## Como abrir

**Jeito mais fácil:** baixe só o arquivo **`sistema/sistema-mova.html`** (tem tudo dentro) e abra no Chrome ou Edge.

Ou, com a pasta inteira:

1. Baixe a pasta do projeto no computador da loja (no GitHub: *Code → Download ZIP*, e descompacte).
2. Abra a pasta `sistema` e dê dois cliques em **`index.html`** — use o **Google Chrome** ou o **Microsoft Edge**.
3. Dica: arraste o endereço da barra do navegador para a área de trabalho para criar um atalho.

> ⚠️ **Sempre abra do mesmo jeito, no mesmo navegador e no mesmo computador.** Os dados ficam guardados
> dentro do navegador. Se abrir por outro navegador (ou pelo site publicado em vez do arquivo), ele aparece vazio.
> Não use janela anônima.

## Nuvem: usar em qualquer aparelho

Com a nuvem (Firebase, gratuito) ligada, o sistema pede **e-mail e senha** e mostra os mesmos dados no computador,
no celular e no tablet, funcionando também sem internet. Passo a passo em **[NUVEM.md](NUVEM.md)**.
Com a nuvem ligada, o aviso abaixo de "sempre abrir no mesmo computador" deixa de valer.

## Primeiro dia

1. **Configurações** → confira nome, telefone e Instagram da loja (saem no comprovante e nas etiquetas).
2. **Configurações → Importar peças do catálogo**: cadastra de uma vez as 44 peças do catálogo 2026
   (nomes, cores e preços) com estoque zerado. Revise as que aparecem como "sem preço".
3. **Produtos e estoque → Entrada de mercadoria**: busque a peça e digite quantas chegaram de cada cor/tamanho.
   No final o sistema pergunta se quer imprimir as etiquetas.
4. **Etiquetas**: escolha o tamanho da etiqueta e clique em **Imprimir 1 de teste** antes de imprimir tudo.
5. **Caixa → Abrir caixa** com o dinheiro de troco da gaveta, e vá para **Vender** (tecla **F9**).

## No dia a dia

| Tela | Para quê |
| --- | --- |
| **Vender** | Bipe o código de barras (ou clique no tamanho da peça). **F2** finaliza, **F4** escolhe a cliente, **F8** liga o modo troca. Desconto em % ou R$, preço editável, pagamento dividido (Pix + cartão…), troco automático, parcelas no crédito. |
| **Troca** | Aperte **F8**, bipe a peça que voltou (ela volta para o estoque), aperte **F8** de novo e bipe a peça nova. O sistema calcula a diferença. Se sobrar valor para a cliente, devolva em dinheiro/Pix ou gere **vale-troca**. |
| **Caixa** | Abertura, **sangria** (retirada), **suprimento** (reforço de troco), resumo por forma de pagamento e **fechamento** com conferência do dinheiro (mostra se sobrou ou faltou). |
| **Produtos e estoque** | Cadastro com grade **cor × tamanho**, custo, estoque mínimo, código do fornecedor. Entrada, saída (defeito, brinde…), **inventário** e histórico de tudo que entrou e saiu. **Excluir peças** (lixeirinha na linha ou várias de uma vez marcando as caixinhas) — vão para a **Lixeira**, de onde dá para restaurar. **Exportar estoque** em planilha. |
| **Etiquetas** | Térmica (40×25, 50×30, 60×40, rolos de 2 e 3 colunas, tag vertical) ou **folha de etiquetas adesivas** A4/Carta (tipo Pimaco) em impressora comum — dá para colar no tag da gráfica. Dá para pular etiquetas já usadas da folha e **mudar o lugar de uma etiqueta só** (clique nela na prévia ou na linha da fila — o número é o mesmo nos dois). |
| **Vendas** | Histórico, reimpressão do comprovante, cancelamento (devolve as peças ao estoque), exportar planilha. |
| **Clientes** | Cadastro, compras, tamanho que costuma levar, **fiado** (receber e lembrar no WhatsApp), **vale-troca** e aniversariantes do mês. |
| **Relatórios** | Faturamento, **lucro estimado** (com custo das peças e taxas da maquininha), formas de pagamento, vendas por categoria e por **tamanho**, peças mais vendidas e **peças paradas**. |

## Segurança

- **Senha de gerente** (Configurações → Segurança, opcional): pedida antes de cancelar venda, dar desconto ou mudar
  preço no Vender, excluir/restaurar peças, saída e ajuste de estoque, sangria, restaurar backup e apagar dados.
  Depois de digitada, não é pedida de novo por 3 minutos.
- **Registro de atividades** (Configurações → Segurança → Ver registro): anota cancelamentos, exclusões, ajustes de
  estoque, descontos, preços alterados no caixa, sangrias, abertura e fechamento de caixa.
- **Uma aba só**: se o sistema for aberto duas vezes, a segunda aba fica bloqueada (duas abertas ao mesmo tempo
  poderiam gravar uma por cima da outra).
- Venda cancelada de um caixa **já fechado**: o dinheiro devolvido sai do caixa de hoje como **estorno**.

## Backup (importante!)

Os dados ficam **só neste computador**. Se ele quebrar ou o histórico do navegador for apagado, eles se perdem.

- **Backup automático (recomendado):** em Configurações → Backup, clique em **Escolher pasta** e escolha a pasta do
  **Google Drive para computador** (ou OneDrive). O sistema grava o backup sozinho alguns segundos depois de cada venda,
  entrada ou cadastro — um arquivo por dia. Ao reabrir o navegador, se aparecer "Backup automático pausado" no canto
  inferior esquerdo, é só clicar para liberar.
- No **fechamento do caixa** o sistema também faz um backup.
- Ou em **Configurações → Baixar backup**.
- Guarde o arquivo no Google Drive, e-mail ou mande para você no WhatsApp.
- Para trocar de computador: baixe o backup no antigo e use **Restaurar backup** no novo.

O painel avisa quando o último backup tem mais de 7 dias.

## Equipamentos

- **Leitor de código de barras**: qualquer leitor USB/sem fio que funcione "como teclado". Não precisa configurar.
- **Impressora de etiquetas**: térmica (Elgin L42 Pro, Argox, Zebra…) instalada no Windows com o tamanho do rolo,
  ou impressora comum com folha A4 de etiquetas.
- **Comprovante**: não precisa de impressora térmica. No fim da venda, **Enviar no WhatsApp** manda o comprovante
  já escrito (se a cliente não tiver número cadastrado, o sistema pergunta e pode salvar). Para papel, ele sai em
  **qualquer impressora comum** ocupando meia folha A4 — com 2 vias, sai a via da loja e a da cliente na mesma folha.
  Também dá para reenviar ou reimprimir depois pela tela **Vendas**. Se um dia comprar uma térmica, escolha 80 ou 58 mm
  em Configurações → Comprovante.
- Na janela de impressão do Chrome use: **Margens: Nenhuma**, **Escala: 100%** e desmarque **Cabeçalhos e rodapés**.
  Se a impressão inteira sair deslocada, use o "Ajuste fino de todas"; se for só uma etiqueta, clique nela na prévia e ajuste só ela.

## Avisos

- O comprovante impresso **não é cupom fiscal**. Se a loja precisar emitir NFC-e, use um emissor autorizado
  (confirme com a contadora; como MEI, venda para consumidor pessoa física normalmente dispensa nota).
- O sistema é para **um computador**. Para usar em vários aparelhos ao mesmo tempo com os dados sincronizados
  seria preciso um servidor/banco de dados online.

---

## Para quem for mexer no código

```
sistema/
├── index.html              # casca da aplicação (menu + área das telas)
├── css/sistema.css         # visual (cores da marca no :root) + regras de impressão
├── fonts/                  # Jost e Cormorant Garamond embutidas (funciona offline)
├── js/
│   ├── util.js             # formatação, modal, avisos, impressão, ícones
│   ├── db.js               # banco local (IndexedDB) + backup/restauração
│   ├── barcode.js          # gerador de código de barras Code 128 (SVG)
│   ├── loja.js             # regras: estoque, vendas, caixa, fiado, vale-troca, comprovante
│   ├── catalogo-inicial.js # peças do catálogo 2026 (gerado)
│   ├── app.js              # navegação entre telas
│   └── telas/              # uma tela por arquivo (painel, vender, caixa, estoque, ...)
└── ferramentas/gerar-catalogo-inicial.cjs  # recria catalogo-inicial.js a partir de catalogo/dados.json
```

Sem dependências e sem build. Para atualizar as peças importáveis depois de mudar o catálogo:

```bash
node sistema/ferramentas/gerar-catalogo-inicial.cjs
```

Depois de mudar qualquer arquivo do sistema, gere de novo o arquivo único:

```bash
node sistema/ferramentas/gerar-arquivo-unico.cjs
```

Os códigos de barras internos têm 8 dígitos começando com `2` (faixa reservada para uso interno da loja)
e são gerados em sequência, sem repetir.
