import { auth, db } from "../config/firebase.js";

import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  doc,
  getDoc,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("login-button");
const messageBox = document.getElementById("message");

let verificationInProgress = false;

function showMessage(message, type = "error") {
  messageBox.textContent = message;
  messageBox.classList.remove(
    "hidden",
    "bg-red-50",
    "text-red-700",
    "bg-green-50",
    "text-green-700",
    "bg-blue-50",
    "text-blue-700",
  );

  if (type === "success") {
    messageBox.classList.add("bg-green-50", "text-green-700");
  } else if (type === "info") {
    messageBox.classList.add("bg-blue-50", "text-blue-700");
  } else {
    messageBox.classList.add("bg-red-50", "text-red-700");
  }
}

function hideMessage() {
  messageBox.classList.add("hidden");
}

function setLoading(loading) {
  loginButton.disabled = loading;
  loginButton.textContent = loading
    ? "Memeriksa akun..."
    : "Masuk ke Dashboard";
}

function getLoginError(error) {
  switch (error.code) {
    case "auth/invalid-email":
      return "Format email tidak valid.";

    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email atau password tidak sesuai.";

    case "auth/too-many-requests":
      return "Terlalu banyak percobaan. Silakan coba kembali nanti.";

    case "auth/network-request-failed":
      return "Koneksi internet bermasalah.";

    default:
      return "Login gagal. Silakan periksa kembali akun Anda.";
  }
}

async function verifyAdmin(user) {
  const adminRef = doc(db, "admins", user.uid);
  const adminSnapshot = await getDoc(adminRef);

  if (!adminSnapshot.exists()) {
    throw new Error("Akun ini tidak terdaftar sebagai Admin SIPJUT.");
  }

  const adminData = adminSnapshot.data();

  if (
    adminData.role !== "admin" ||
    adminData.active !== true ||
    adminData.email !== user.email
  ) {
    throw new Error("Akun Admin tidak aktif atau data tidak valid.");
  }

  return adminData;
}

// Memeriksa sesi login yang sudah tersimpan
onAuthStateChanged(auth, async (user) => {
  if (!user || verificationInProgress) {
    if (!user) {
      setLoading(false);
    }
    return;
  }

  verificationInProgress = true;
  setLoading(true);

  try {
    await verifyAdmin(user);

    window.location.replace("dashboard.html");
  } catch (error) {
    console.error("Verifikasi Admin:", error);

    await signOut(auth);

    showMessage(error.message || "Akses Admin ditolak.", "error");

    setLoading(false);
  } finally {
    verificationInProgress = false;
  }
});

// Proses login
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  hideMessage();
  setLoading(true);

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  try {
    await signInWithEmailAndPassword(auth, email, password);

    showMessage(
      "Login berhasil. Sedang memeriksa hak akses Admin...",
      "success",
    );
  } catch (error) {
    console.error("Login:", error);

    showMessage(getLoginError(error));

    setLoading(false);
  }
});
