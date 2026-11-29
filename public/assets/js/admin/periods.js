import { auth, db } from "../config/firebase.js";

import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  collection,
  getDocs,
  addDoc,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// =====================================
// ELEMENT
// =====================================

// PROFIL ADMIN
const adminNameElement = document.getElementById("admin-name");
const adminEmailElement = document.getElementById("admin-email");
const adminAvatarElement = document.getElementById("admin-avatar");
const logoutButton = document.getElementById("logout-button");

// PERIODE
const periodModal = document.getElementById("period-modal");
const periodForm = document.getElementById("period-form");
const tableBody = document.getElementById("periods-table-body");

const addButton = document.getElementById("add-period-button");
const closeButton = document.getElementById("close-modal");
const cancelButton = document.getElementById("cancel-modal");
const saveButton = document.getElementById("save-period-button");

const periodIdInput = document.getElementById("period-id");
const periodNameInput = document.getElementById("period-name");
const startDateInput = document.getElementById("start-date");
const endDateInput = document.getElementById("end-date");
const statusInput = document.getElementById("period-status");

const searchInput = document.getElementById("search-period");
const formError = document.getElementById("form-error");
const notification = document.getElementById("notification");

const totalPeriods = document.getElementById("total-periods");
const activePeriods = document.getElementById("active-periods");
const inactivePeriods = document.getElementById("inactive-periods");

// =====================================
// STATE
// =====================================

let periods = [];
let notificationTimer = null;
let isLoggingOut = false;
let isSaving = false;
let currentAdmin = null;

// =====================================
// HELPER
// =====================================

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    }[char];
  });
}

function formatDate(dateString) {
  if (!dateString) return "-";

  const date = new Date(`${dateString}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function showNotification(message, type = "success") {
  if (!notification) return;

  notification.textContent = message;

  notification.className =
    "fixed bottom-5 right-5 z-[70] max-w-sm rounded-xl px-5 py-4 text-xs shadow-lg text-white";

  notification.classList.add(
    type === "success" ? "bg-emerald-600" : "bg-red-600",
  );

  notification.classList.remove("hidden");

  clearTimeout(notificationTimer);

  notificationTimer = setTimeout(() => {
    notification.classList.add("hidden");
  }, 3000);
}

function showFormError(message) {
  if (!formError) return;

  formError.textContent = message;
  formError.classList.remove("hidden");
}

function hideFormError() {
  if (!formError) return;

  formError.textContent = "";
  formError.classList.add("hidden");
}

// =====================================
// PROFIL ADMIN
// =====================================

function renderAdminProfile(adminData, user) {
  const adminName = String(adminData.name || "Admin Utama").trim();

  const adminEmail = user.email || adminData.email || "-";

  if (adminNameElement) {
    adminNameElement.textContent = adminName;
  }

  if (adminEmailElement) {
    adminEmailElement.textContent = adminEmail;
  }

  // Avatar hanya menggunakan satu huruf awal nama
  const initial = adminName.charAt(0).toUpperCase() || "A";

  if (adminAvatarElement) {
    adminAvatarElement.textContent = initial;
  }
}

// =====================================
// LOGOUT
// =====================================

logoutButton?.addEventListener("click", async () => {
  if (isLoggingOut) return;

  const confirmed = window.confirm(
    "Apakah Anda yakin ingin keluar dari halaman Admin SIPJUT?",
  );

  if (!confirmed) return;

  isLoggingOut = true;
  logoutButton.disabled = true;

  try {
    await signOut(auth);
    window.location.href = "./login.html";
  } catch (error) {
    console.error("Gagal logout:", error);

    showNotification("Gagal keluar dari akun. Silakan coba lagi.", "error");

    isLoggingOut = false;
    logoutButton.disabled = false;
  }
});

// =====================================
// AUTHENTICATION
// =====================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "./login.html";
    return;
  }

  try {
    const adminRef = doc(db, "admins", user.uid);
    const adminSnapshot = await getDoc(adminRef);

    if (!adminSnapshot.exists()) {
      await signOut(auth);
      window.location.href = "./login.html";
      return;
    }

    const adminData = adminSnapshot.data();

    const isValidAdmin =
      adminData.role === "admin" &&
      adminData.active === true &&
      adminData.email === user.email;

    if (!isValidAdmin) {
      await signOut(auth);
      window.location.href = "./login.html";
      return;
    }

    currentAdmin = user;

    // Tampilkan profil admin
    renderAdminProfile(adminData, user);

    // Muat data periode
    await loadPeriods();
  } catch (error) {
    console.error("Gagal memverifikasi admin:", error);

    showNotification("Gagal memverifikasi administrator.", "error");
  }
});

// =====================================
// LOAD DATA PERIODE
// =====================================

async function loadPeriods() {
  try {
    const snapshot = await getDocs(collection(db, "periods"));

    periods = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data(),
    }));

    periods.sort((a, b) => {
      return (b.start_date || "").localeCompare(a.start_date || "");
    });

    renderPeriods(searchInput.value);
    updateStatistics();
  } catch (error) {
    console.error("Gagal mengambil data periode:", error);

    tableBody.innerHTML = `
      <tr>
        <td colspan="6" class="px-5 py-12 text-center text-red-500">
          Gagal memuat data periode. Silakan muat ulang halaman.
        </td>
      </tr>
    `;

    showNotification("Gagal mengambil data periode.", "error");
  }
}

// =====================================
// RENDER TABLE
// =====================================

function renderPeriods(keyword = "") {
  const search = keyword.trim().toLowerCase();

  const filteredPeriods = periods.filter((period) => {
    return (period.period_name || "").toLowerCase().includes(search);
  });

  if (filteredPeriods.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="6" class="px-5 py-12 text-center text-slate-400">
          ${search ? "Periode tidak ditemukan." : "Belum ada data periode."}
        </td>
      </tr>
    `;
    return;
  }

  tableBody.innerHTML = filteredPeriods
    .map((period, index) => {
      const isActive = period.active === true;

      return `
        <tr class="transition hover:bg-slate-50">

          <td class="px-5 py-4 text-slate-500">
            ${index + 1}
          </td>

          <td class="px-5 py-4">
            <p class="font-medium text-slate-800">
              ${escapeHTML(period.period_name || "-")}
            </p>
          </td>

          <td class="px-5 py-4 text-slate-600">
            ${formatDate(period.start_date)}
          </td>

          <td class="px-5 py-4 text-slate-600">
            ${formatDate(period.end_date)}
          </td>

          <td class="px-5 py-4">
            <span class="inline-flex rounded-full px-3 py-1 text-[11px] font-medium ${
              isActive
                ? "bg-emerald-50 text-emerald-600"
                : "bg-slate-100 text-slate-500"
            }">
              ${isActive ? "Aktif" : "Tidak Aktif"}
            </span>
          </td>

          <td class="px-5 py-4">
            <div class="flex justify-center gap-2">

              <button
                type="button"
                data-action="edit"
                data-id="${escapeHTML(period.id)}"
                title="Edit Periode"
                aria-label="Edit Periode"
                class="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition hover:bg-blue-100"
              >
                <i data-lucide="pencil" class="h-4 w-4"></i>
              </button>

              <button
                type="button"
                data-action="delete"
                data-id="${escapeHTML(period.id)}"
                title="Hapus Periode"
                aria-label="Hapus Periode"
                class="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-600 transition hover:bg-red-100"
              >
                <i data-lucide="trash-2" class="h-4 w-4"></i>
              </button>

            </div>
          </td>

        </tr>
      `;
    })
    .join("");

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// =====================================
// STATISTICS
// =====================================

function updateStatistics() {
  const total = periods.length;

  const active = periods.filter((period) => period.active === true).length;

  const inactive = total - active;

  totalPeriods.textContent = total;
  activePeriods.textContent = active;
  inactivePeriods.textContent = inactive;
}

// =====================================
// MODAL
// =====================================

function openModal() {
  periodModal.classList.remove("hidden");
  periodModal.classList.add("show");

  hideFormError();
}

function closeModal() {
  periodModal.classList.remove("show");
  periodModal.classList.add("hidden");

  periodForm.reset();
  periodIdInput.value = "";

  document.getElementById("modal-title").textContent = "Tambah Periode";

  saveButton.textContent = "Simpan Periode";
  saveButton.disabled = false;

  isSaving = false;

  hideFormError();
}

addButton.addEventListener("click", () => {
  periodForm.reset();
  periodIdInput.value = "";

  document.getElementById("modal-title").textContent = "Tambah Periode";

  saveButton.textContent = "Simpan Periode";

  openModal();
});

closeButton.addEventListener("click", closeModal);
cancelButton.addEventListener("click", closeModal);

// Tutup modal dengan Escape
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && periodModal.classList.contains("show")) {
    closeModal();
  }
});

// Tutup modal ketika klik area luar
periodModal.addEventListener("click", (event) => {
  if (event.target === periodModal) {
    closeModal();
  }
});

// =====================================
// TAMBAH DAN EDIT PERIODE
// =====================================

periodForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (isSaving) return;

  hideFormError();

  const periodId = periodIdInput.value.trim();
  const periodName = periodNameInput.value.trim();
  const startDate = startDateInput.value;
  const endDate = endDateInput.value;
  const active = statusInput.value === "true";

  if (!periodName || !startDate || !endDate) {
    showFormError("Semua kolom wajib diisi.");
    return;
  }

  if (endDate < startDate) {
    showFormError(
      "Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.",
    );
    return;
  }

  const duplicate = periods.some((period) => {
    return (
      period.period_name?.trim().toLowerCase() === periodName.toLowerCase() &&
      period.id !== periodId
    );
  });

  if (duplicate) {
    showFormError("Nama periode tersebut sudah digunakan.");
    return;
  }

  const periodData = {
    period_name: periodName,
    start_date: startDate,
    end_date: endDate,
    active,
    updated_at: serverTimestamp(),
  };

  isSaving = true;
  saveButton.disabled = true;
  saveButton.textContent = "Menyimpan...";

  try {
    if (periodId) {
      await updateDoc(doc(db, "periods", periodId), periodData);

      showNotification("Periode berhasil diperbarui.");
    } else {
      await addDoc(collection(db, "periods"), {
        ...periodData,
        created_at: serverTimestamp(),
      });

      showNotification("Periode berhasil ditambahkan.");
    }

    closeModal();
    await loadPeriods();
  } catch (error) {
    console.error("Gagal menyimpan periode:", error);

    showFormError(
      "Gagal menyimpan data. Periksa koneksi dan aturan Firestore.",
    );
  } finally {
    isSaving = false;
    saveButton.disabled = false;

    saveButton.textContent = periodId ? "Simpan Perubahan" : "Simpan Periode";
  }
});

// =====================================
// EDIT DAN HAPUS
// =====================================

tableBody.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");

  if (!button) return;

  const periodId = button.dataset.id;
  const action = button.dataset.action;

  const period = periods.find((item) => item.id === periodId);

  if (!period) return;

  // EDIT
  if (action === "edit") {
    periodIdInput.value = period.id;
    periodNameInput.value = period.period_name || "";
    startDateInput.value = period.start_date || "";
    endDateInput.value = period.end_date || "";
    statusInput.value = String(period.active === true);

    document.getElementById("modal-title").textContent = "Edit Periode";

    saveButton.textContent = "Simpan Perubahan";

    openModal();
  }

  // DELETE
  if (action === "delete") {
    const confirmed = window.confirm(
      `Apakah Anda yakin ingin menghapus periode "${period.period_name}"?`,
    );

    if (!confirmed) return;

    button.disabled = true;

    try {
      await deleteDoc(doc(db, "periods", periodId));

      showNotification("Periode berhasil dihapus.");

      await loadPeriods();
    } catch (error) {
      console.error("Gagal menghapus periode:", error);

      showNotification("Gagal menghapus periode.", "error");

      button.disabled = false;
    }
  }
});

// =====================================
// SEARCH
// =====================================

searchInput.addEventListener("input", () => {
  renderPeriods(searchInput.value);
});
