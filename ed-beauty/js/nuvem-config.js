/* =====================================================================
   Configuração da nuvem (Firebase) da ED Beauty.
   Deixe null para usar o sistema só neste navegador, sem login.
   Para ligar, troque null pela configuração do app Web do Firebase
   (Console do Firebase → Configurações do projeto → Seus apps), assim:

   window.NUVEM_CONFIG = {
     apiKey: "...",
     authDomain: "....firebaseapp.com",
     projectId: "...",
     storageBucket: "....firebasestorage.app",
     messagingSenderId: "...",
     appId: "...",
   };

   Esses valores não são senha: servem só para o site encontrar o projeto.
   Quem protege os dados são o login e as regras em firebase/firestore.rules.
   ===================================================================== */
window.NUVEM_CONFIG = null;
