import { auth, db } from "../config/firebase.js";

import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  doc,
  getDoc,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// ==========================================
// DOM ELEMENT
// ==========================================

const adminName = document.getElementById("admin-name");
const adminEmail = document.getElementById("admin-email");

const headerAdminName = document.getElementById("header-admin-name");
const headerAdminEmail = document.getElementById("header-admin-email");
const headerAdminAvatar = document.getElementById("header-admin-avatar");

const logoutButton = document.getElementById("logout-button");

// ==========================================
// AUTHENTICATION & ADMIN VALIDATION
// ==========================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  try {
    const adminRef = doc(db, "admins", user.uid);
    const adminSnap = await getDoc(adminRef);

    if (!adminSnap.exists()) {
      await signOut(auth);
      window.location.href = "login.html";
      return;
    }

    const adminData = adminSnap.data();

    const isValidAdmin =
      adminData.role === "admin" &&
      adminData.active === true &&
      adminData.email === user.email;

    if (!isValidAdmin) {
      await signOut(auth);
      window.location.href = "login.html";
      return;
    }

    // ======================================
    // IDENTITAS ADMIN DASHBOARD
    // ======================================

    const name = adminData.name || "Admin";
    const email = user.email || "-";

    if (adminName) {
      adminName.textContent = name;
    }

    if (adminEmail) {
      adminEmail.textContent = email;
    }

    if (headerAdminName) {
      headerAdminName.textContent = name;
    }

    if (headerAdminEmail) {
      headerAdminEmail.textContent = email;
    }

    if (headerAdminAvatar) {
      headerAdminAvatar.textContent = name.trim().charAt(0).toUpperCase();
    }
  } catch (error) {
    console.error("Gagal memeriksa administrator:", error);

    if (adminName) {
      adminName.textContent = "Gagal memuat akun";
    }

    if (headerAdminName) {
      headerAdminName.textContent = "Gagal memuat akun";
    }

    if (error.code === "permission-denied") {
      alert("Akses ditolak. Periksa Firestore Security Rules.");
    }
  }
});

// ==========================================
// LOGOUT
// ==========================================

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    const confirmation = confirm("Apakah Anda yakin ingin keluar dari halaman Admin SIPJUT?");

    if (!confirmation) return;

    try {
      await signOut(auth);
      window.location.href = "login.html";
    } catch (error) {
      console.error("Logout gagal:", error);
      alert("Gagal logout. Silakan coba kembali.");
    }
  });
}
