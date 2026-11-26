import { getApp, getApps, initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// Chat lives in Firestore (project camp-for-english-4475e), the same rooms
// the current dashboard and the mobile app use. This is the public web
// config of that project, the same one the current dashboard ships with.
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDTfNFY9dJiy30k6P6aj0IfPgOcMfriROM",
  authDomain: "camp-for-english-4475e.firebaseapp.com",
  projectId: "camp-for-english-4475e",
  storageBucket: "camp-for-english-4475e.firebasestorage.app",
  messagingSenderId: "780607917855",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:780607917855:web:33af95ff9e90e174ccaa2a",
};

const app = getApps().length ? getApp() : initializeApp(config);
export const db = getFirestore(app);
