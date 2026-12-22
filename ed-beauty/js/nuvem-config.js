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
window.NUVEM_CONFIG = {
  apiKey: "AIzaSyABSKznyIGlqFsGF6hT7XFhd1n4jRDBN5k",
  authDomain: "ed-beauty.firebaseapp.com",
  projectId: "ed-beauty",
  storageBucket: "ed-beauty.firebasestorage.app",
  messagingSenderId: "572543665539",
  appId: "1:572543665539:web:adf9720675b2e15d6162b6",
};
