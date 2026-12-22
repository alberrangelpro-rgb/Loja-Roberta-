// Entrada para empacotar o Firebase (login + banco Firestore) num arquivo só, sem depender de CDN.
// Gerar de novo (numa pasta com `npm install firebase@11 esbuild`):
//   npx esbuild firebase-entrada.mjs --bundle --format=iife --global-name=FB --minify --target=es2020 --outfile=../js/vendor/firebase.js
export { initializeApp } from "firebase/app";
export {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail,
  signOut, connectAuthEmulator, setPersistence, browserLocalPersistence,
} from "firebase/auth";
export {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, connectFirestoreEmulator,
  collection, doc, query, where, onSnapshot, onSnapshotsInSync, writeBatch, serverTimestamp, Timestamp, getDoc, setDoc, getDocs, updateDoc, arrayUnion, arrayRemove,
} from "firebase/firestore";
