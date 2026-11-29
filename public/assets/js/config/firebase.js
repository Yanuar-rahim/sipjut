import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// Konfigurasi Firebase Web App
const firebaseConfig = {
  apiKey: "AIzaSyDzNyt7CfsYHwVpLBkueSVrJIUdKtMLBp4",
  authDomain: "sipjut.firebaseapp.com",
  projectId: "sipjut",
  storageBucket: "sipjut.firebasestorage.app",
  messagingSenderId: "881894692443",
  appId: "1:881894692443:web:a2968fa88520f19076117e",
};

// Inisialisasi Firebase
const app = initializeApp(firebaseConfig);

// Inisialisasi layanan
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };
