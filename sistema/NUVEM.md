# Nuvem da mova. — usar o sistema em qualquer aparelho

Com a nuvem ligada, vocês entram com **e-mail e senha** no computador da loja, no celular ou no tablet e veem tudo igual: produtos, estoque, vendas, caixa, clientes e despesas.

- **Custo:** R$ 0. O plano gratuito do Firebase (Google), chamado *Spark*, não pede cartão. Ele permite por dia cerca de 50 mil leituras e 20 mil gravações, e guarda até 1 GB. Uma loja com dezenas de vendas por dia usa bem menos que isso.
- **Funciona sem internet.** Se a internet cair, o sistema continua vendendo normalmente. As mudanças ficam guardadas no aparelho e sobem sozinhas quando a conexão voltar. O selo no topo mostra **Nuvem em dia** ou **Sem internet · guardando no aparelho**.
- **Vendas ao mesmo tempo.** Se dois aparelhos venderem o mesmo produto ao mesmo tempo (mesmo sem internet), o estoque se acerta sozinho pelo histórico de movimentações.
- **Segurança.** Só os e-mails que a dona liberar conseguem ver ou mexer nos dados.

---

## Parte 1 — Criar o projeto no Firebase (uma vez só, cerca de 10 minutos)

Use a conta Google da loja (ou a da dona da loja).

### 1. Criar o projeto
1. Entre em **https://console.firebase.google.com** e faça login com a conta Google.
2. Clique em **Criar um projeto** (ou *Adicionar projeto*).
3. Nome: `mova` → Continuar.
4. **Desative o Google Analytics** (não é necessário) → **Criar projeto** → Continuar.

### 2. Ligar o login por e-mail e senha
1. No menu da esquerda: **Criação** (*Build*) → **Authentication** → **Vamos começar**.
2. Aba **Método de login** → **E-mail/senha** → ative a primeira chave (**E-mail/senha**) → **Salvar**.
3. Aba **Configurações** → **Domínios autorizados** → **Adicionar domínio** → `alberrangelpro-rgb.github.io` → Adicionar.

### 3. Criar o banco de dados
1. No menu: **Criação** → **Firestore Database** → **Criar banco de dados**.
2. Local: **southamerica-east1 (São Paulo)** → Avançar. O local não pode ser mudado depois.
3. Escolha **Iniciar no modo de produção** → **Criar**.

### 4. Colar as regras de segurança
1. Ainda no Firestore, abra a aba **Regras**.
2. Apague tudo o que estiver lá.
3. Cole o conteúdo do arquivo [`firebase/firestore.rules`](firebase/firestore.rules), inteiro.
4. Clique em **Publicar**.

### 5. Pegar a configuração do site
1. Clique na engrenagem ⚙️ ao lado de *Visão geral do projeto* → **Configurações do projeto**.
2. Em **Seus apps**, clique no ícone **Web** (`</>`).
3. Apelido: `sistema` → **não** marque *Firebase Hosting* → **Registrar app**.
4. Aparece um trecho assim. Copie só o bloco `firebaseConfig`:

```js
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "mova-xxxx.firebaseapp.com",
  projectId: "mova-xxxx",
  storageBucket: "mova-xxxx.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef"
};
```

Esses valores **não são senha**: servem só para o site encontrar o projeto. Quem protege os dados são o login e as regras do passo 4.

### 6. Ligar no sistema
Há dois jeitos:

- **Recomendado: fixo no site.** Mande o bloco para quem cuida do sistema, que coloca em `js/nuvem-config.js` e publica de novo. Assim todo aparelho que abrir o link já pede login.
- **Pelo próprio sistema.** Em **Configurações → Nuvem**, cole o bloco e clique em **Ligar a nuvem neste aparelho**. Isso precisa ser feito em cada aparelho.

---

## Parte 2 — Primeiro acesso

1. **Comece pelo computador que já tem os dados da loja.**
2. Abra o sistema. Na tela de login, clique em **Primeiro acesso? Criar conta**, use o e-mail da dona da loja e crie uma senha (mínimo 6 caracteres).
   - A **primeira conta** criada vira a **dona da loja**.
   - Os produtos, vendas e clientes que já estavam nesse computador sobem para a nuvem. Espere o selo ficar **Nuvem em dia**.
3. **Nos outros aparelhos** (celular, tablet), abra o mesmo link e clique em **Entrar** com o mesmo e-mail e senha.
   - Se o aparelho já tinha dados próprios, o sistema pergunta o que fazer. **Usar só os dados da nuvem** é o recomendado: os dados antigos do aparelho são salvos num arquivo de backup antes.

### Dar acesso a uma funcionária
1. No aparelho da dona: **Configurações → Nuvem → Pessoas com acesso**. Digite o e-mail da funcionária → **Dar acesso**.
2. A funcionária abre o link, clica em **Primeiro acesso? Criar conta** com **esse mesmo e-mail** e escolhe a senha dela.
3. Para tirar o acesso: **tirar acesso** ao lado do e-mail.

A senha de gerente (Configurações → Segurança) continua valendo em todos os aparelhos para ações sensíveis, como cancelar venda ou apagar produtos.

---

## Dúvidas comuns

**Esqueci a senha.** Na tela de login, digite o e-mail e clique em **Esqueci a senha**. Chega um e-mail do Firebase (veja também o spam).

**Preciso de internet?** Só no primeiro acesso de cada aparelho. Depois o sistema abre e vende sem internet e sincroniza quando ela voltar.

**Posso abrir em duas abas?** Use uma aba por aparelho. Aparelhos diferentes podem ficar abertos ao mesmo tempo.

**E o backup?** Os dados já ficam guardados no Google. O botão de backup em Configurações continua funcionando como cópia extra: vale baixar uma vez por mês.

**Restaurar backup ou "Apagar todos os dados"** com a nuvem ligada vale para **todos os aparelhos**.

**Sair da conta** (Configurações → Nuvem → Sair) apaga a cópia daquele aparelho. Os dados continuam na nuvem; para ver de novo, é só entrar. Use num aparelho que vai deixar de ser da loja.

**Passou do limite gratuito?** Muito improvável no tamanho da loja. Se acontecer, a nuvem para de sincronizar até o dia seguinte, mas o sistema continua funcionando no aparelho e envia tudo depois.

---

## Para quem mantém o sistema

- Configuração: `js/nuvem-config.js` (`window.NUVEM_CONFIG`). Com `null`, o sistema funciona só no navegador, como antes.
- Sincronização: `js/nuvem.js`. Cada registro fica em `lojas/mova/{coleção}/{id}` como `{ j: JSON, t: hora do servidor, por: uid }`. Exclusões gravam `j: null`. Cada aparelho escuta só o que mudou desde a última sincronização (`t`).
- Biblioteca: `js/vendor/firebase.js` (Firebase JS SDK 11, empacotado a partir de `ferramentas/firebase-entrada.mjs`).
- Regras: `firebase/firestore.rules`.
- Teste local com o emulador (`firebase/firebase.json`):

```bash
cd sistema/firebase && npx firebase-tools emulators:start --only auth,firestore --project demo-mova
```

No navegador, rode `localStorage.setItem("mova-nuvem-config", JSON.stringify({apiKey:"x",projectId:"demo-mova",appId:"x",emulador:"127.0.0.1"}))` e recarregue.
