import { auth, db } from "../config/firebase.js";

import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// ==========================================
// ELEMENT
// ==========================================

// Modal
const classModal = document.getElementById("class-modal");
const classForm = document.getElementById("class-form");
const classTableBody = document.getElementById("classes-table-body");

// Tombol modal
const addClassButton = document.getElementById("add-class-button");
const closeModalButton = document.getElementById("close-modal");
const cancelModalButton = document.getElementById("cancel-modal");

// Form
const searchInput = document.getElementById("search-class");
const saveButton = document.getElementById("save-class-button");

const classIdInput = document.getElementById("class-id");
const classNameInput = document.getElementById("class-name");
const classCourseInput = document.getElementById("class-course");
const academicYearInput = document.getElementById("academic-year");
const classStatusInput = document.getElementById("class-status");

// Pesan
const formError = document.getElementById("form-error");
const notification = document.getElementById("notification");
const modalTitle = document.getElementById("modal-title");

// Statistik
const totalClassesElement = document.getElementById("total-classes");
const activeClassesElement = document.getElementById("active-classes");
const inactiveClassesElement = document.getElementById("inactive-classes");

// Profil admin
const adminNameElement = document.getElementById("admin-name");
const adminEmailElement = document.getElementById("admin-email");
const adminAvatarElement = document.getElementById("admin-avatar");

// Logout
const logoutButton = document.getElementById("logout-button");

// ==========================================
// STATE
// ==========================================

let classes = [];
let courses = [];
let currentAdmin = null;

let isSaving = false;
let isLoading = false;
let isLoggingOut = false;

const classesCollection = collection(db, "classes");
const coursesCollection = collection(db, "courses");

// ==========================================
// NOTIFICATION
// ==========================================

let notificationTimer = null;

function showNotification(message, type = "success") {
  if (!notification) return;

  notification.textContent = message;

  notification.className =
    "fixed right-5 top-5 z-[100] rounded-lg px-5 py-3 text-sm font-medium shadow-lg";

  if (type === "success") {
    notification.classList.add("bg-green-600", "text-white");
  } else {
    notification.classList.add("bg-red-600", "text-white");
  }

  notification.classList.remove("hidden");

  clearTimeout(notificationTimer);

  notificationTimer = setTimeout(() => {
    notification.classList.add("hidden");
  }, 3000);
}

// ==========================================
// FORM ERROR
// ==========================================

function showFormError(message) {
  if (!formError) return;

  formError.textContent = message;
  formError.classList.remove("hidden");
}

function clearFormError() {
  if (!formError) return;

  formError.textContent = "";
  formError.classList.add("hidden");
}

// ==========================================
// ERROR MESSAGE
// ==========================================

function getErrorMessage(error) {
  console.error(error);

  switch (error.code) {
    case "permission-denied":
      return "Akses ditolak oleh Firestore. Periksa akun Admin dan Security Rules.";

    case "unavailable":
      return "Layanan Firebase tidak tersedia. Periksa koneksi internet.";

    case "failed-precondition":
      return "Operasi tidak dapat dilakukan karena kondisi database belum terpenuhi.";

    case "unauthenticated":
      return "Sesi login telah berakhir. Silakan login kembali.";

    default:
      return error.message || "Terjadi kesalahan yang tidak diketahui.";
  }
}

// ==========================================
// ESCAPE HTML
// ==========================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[character];
  });
}

// ==========================================
// RENDER LUCIDE ICONS
// ==========================================

function renderIcons() {
  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  }
}

// ==========================================
// ADMIN PROFILE
// ==========================================

function renderAdminProfile(adminData, user) {
  const adminName = String(adminData.name || "Admin Utama").trim();
  const adminEmail = user.email || adminData.email || "-";

  // Tampilkan nama admin
  if (adminNameElement) {
    adminNameElement.textContent = adminName;
  }

  // Tampilkan email admin
  if (adminEmailElement) {
    adminEmailElement.textContent = adminEmail;
  }

  // Ambil satu huruf pertama dari nama admin
  const initial = adminName.charAt(0).toUpperCase() || "A";

  // Tampilkan inisial pada avatar
  if (adminAvatarElement) {
    adminAvatarElement.textContent = initial;
  }

  console.log("Profil admin berhasil ditampilkan:", {
    name: adminName,
    email: adminEmail,
    initial: initial,
  });
}

// ==========================================
// LOAD COURSES FROM FIRESTORE
// ==========================================

async function loadCourses() {
  try {
    const snapshot = await getDocs(coursesCollection);

    courses = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data(),
    }));

    courses.sort((a, b) =>
      String(a.course_code || "").localeCompare(String(b.course_code || "")),
    );

    populateCourseOptions();

    return true;
  } catch (error) {
    console.error("Gagal mengambil data mata kuliah:", error);

    courses = [];
    populateCourseOptions();

    showNotification(
      "Gagal memuat mata kuliah: " + getErrorMessage(error),
      "error",
    );

    return false;
  }
}

// ==========================================
// POPULATE COURSE SELECT
// ==========================================

function populateCourseOptions(selectedCourseId = "") {
  if (!classCourseInput) return;

  if (courses.length === 0) {
    classCourseInput.innerHTML = `
      <option value="">Belum ada data mata kuliah</option>
    `;

    classCourseInput.value = "";
    classCourseInput.disabled = true;

    return;
  }

  classCourseInput.disabled = false;

  classCourseInput.innerHTML = `
    <option value="">Pilih Mata Kuliah</option>

    ${courses
      .map((course) => {
        const status = course.status === "inactive" ? " (Nonaktif)" : "";

        const label =
          `${course.course_code || "-"} - ${course.course_name || "-"}` +
          status;

        return `
          <option value="${escapeHTML(course.id)}">
            ${escapeHTML(label)}
          </option>
        `;
      })
      .join("")}
  `;

  classCourseInput.value = selectedCourseId;
}

// ==========================================
// GET COURSE BY ID
// ==========================================

function getCourseById(courseId) {
  return courses.find((course) => course.id === courseId);
}

// ==========================================
// MODAL
// ==========================================

function openModal(editing = false) {
  if (!classModal || !classForm) return;

  if (!editing) {
    classForm.reset();

    classIdInput.value = "";
    classStatusInput.value = "true";

    modalTitle.textContent = "Tambah Kelas";

    populateCourseOptions();
  }

  clearFormError();

  classModal.classList.add("show");
}

function closeModal() {
  if (!classModal || !classForm) return;

  classModal.classList.remove("show");

  classForm.reset();

  classIdInput.value = "";
  classStatusInput.value = "true";

  clearFormError();

  modalTitle.textContent = "Tambah Kelas";
}

addClassButton?.addEventListener("click", () => {
  openModal(false);
});

closeModalButton?.addEventListener("click", closeModal);
cancelModalButton?.addEventListener("click", closeModal);

classModal?.addEventListener("click", (event) => {
  if (event.target === classModal) {
    closeModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && classModal?.classList.contains("show")) {
    closeModal();
  }
});

// ==========================================
// AUTHENTICATION & ADMIN VALIDATION
// ==========================================

onAuthStateChanged(auth, async (user) => {
  currentAdmin = null;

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

    const validAdmin =
      adminData.role === "admin" &&
      adminData.active === true &&
      adminData.email === user.email;

    if (!validAdmin) {
      await signOut(auth);
      window.location.href = "./login.html";
      return;
    }

    // Simpan sesi admin
    currentAdmin = user;

    // Tampilkan profil admin
    renderAdminProfile(adminData, user);

    // Muat data Firebase
    await loadCourses();
    await loadClasses();
  } catch (error) {
    console.error("Validasi admin gagal:", error);

    showNotification(
      "Gagal memverifikasi akses admin: " + getErrorMessage(error),
      "error",
    );
  }
});

// ==========================================
// LOAD CLASSES
// ==========================================

async function loadClasses() {
  if (!currentAdmin || isLoading) return false;

  isLoading = true;

  try {
    const snapshot = await getDocs(classesCollection);

    classes = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data(),
    }));

    classes.sort((a, b) =>
      String(a.class_name || "").localeCompare(String(b.class_name || "")),
    );

    renderClasses();
    updateStatistics();

    return true;
  } catch (error) {
    console.error("Gagal mengambil data kelas:", error);

    showNotification(
      "Gagal memuat data kelas: " + getErrorMessage(error),
      "error",
    );

    return false;
  } finally {
    isLoading = false;
  }
}

// ==========================================
// RENDER TABLE
// ==========================================

function renderClasses(data = classes) {
  if (!classTableBody) return;

  if (data.length === 0) {
    const message =
      classes.length === 0 ? "Belum ada data kelas." : "Kelas tidak ditemukan.";

    classTableBody.innerHTML = `
      <tr>
        <td colspan="6"
            class="px-5 py-12 text-center text-slate-400">
          ${message}
        </td>
      </tr>
    `;

    return;
  }

  classTableBody.innerHTML = data
    .map((item, index) => {
      const course = getCourseById(item.course_id);

      const courseLabel = course
        ? `${course.course_code || "-"} - ${course.course_name || "-"}`
        : "Mata kuliah tidak ditemukan";

      const isActive = item.active === true;

      return `
        <tr class="border-b border-slate-100 transition hover:bg-slate-50">

          <td class="px-5 py-4 text-xs text-slate-500">
            ${index + 1}
          </td>

          <td class="px-5 py-4 text-xs font-semibold text-slate-800">
            ${escapeHTML(item.class_name || "-")}
          </td>

          <td class="px-5 py-4 text-xs text-slate-700">
            ${escapeHTML(courseLabel)}
          </td>

          <td class="px-5 py-4 text-xs text-slate-600">
            ${escapeHTML(item.academic_year || "-")}
          </td>

          <td class="px-5 py-4">
            <span class="inline-flex rounded-full px-3 py-1 text-[11px] font-medium ${
              isActive
                ? "bg-green-100 text-green-700"
                : "bg-slate-100 text-slate-600"
            }">
              ${isActive ? "Aktif" : "Nonaktif"}
            </span>
          </td>

          <td class="px-5 py-4">
            <div class="flex items-center justify-center gap-2">

              <button
                type="button"
                data-action="edit"
                data-id="${escapeHTML(item.id)}"
                title="Edit kelas"
                aria-label="Edit kelas"
                class="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition hover:bg-blue-100"
              >
                <i data-lucide="pencil" class="h-4 w-4"></i>
              </button>

              <button
                type="button"
                data-action="delete"
                data-id="${escapeHTML(item.id)}"
                title="Hapus kelas"
                aria-label="Hapus kelas"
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

  renderIcons();
}

// ==========================================
// STATISTICS
// ==========================================

function updateStatistics() {
  const total = classes.length;

  const active = classes.filter((item) => item.active === true).length;

  const inactive = classes.filter((item) => item.active === false).length;

  if (totalClassesElement) {
    totalClassesElement.textContent = total;
  }

  if (activeClassesElement) {
    activeClassesElement.textContent = active;
  }

  if (inactiveClassesElement) {
    inactiveClassesElement.textContent = inactive;
  }
}

// ==========================================
// SEARCH
// ==========================================

searchInput?.addEventListener("input", (event) => {
  const keyword = event.target.value.toLowerCase().trim();

  const filteredClasses = classes.filter((item) => {
    const course = getCourseById(item.course_id);

    const className = String(item.class_name || "").toLowerCase();
    const academicYear = String(item.academic_year || "").toLowerCase();
    const courseCode = String(course?.course_code || "").toLowerCase();
    const courseName = String(course?.course_name || "").toLowerCase();

    return (
      className.includes(keyword) ||
      academicYear.includes(keyword) ||
      courseCode.includes(keyword) ||
      courseName.includes(keyword)
    );
  });

  renderClasses(filteredClasses);
});

// ==========================================
// CHECK DUPLICATE CLASS
// ==========================================

function isDuplicateClass(className, courseId, academicYear, currentId = null) {
  return classes.some((item) => {
    return (
      item.id !== currentId &&
      String(item.class_name || "").toLowerCase() === className.toLowerCase() &&
      item.course_id === courseId &&
      item.academic_year === academicYear
    );
  });
}

// ==========================================
// SAVE BUTTON STATE
// ==========================================

function setSavingState(saving) {
  if (!saveButton) return;

  saveButton.disabled = saving;

  saveButton.textContent = saving ? "Menyimpan..." : "Simpan Data";

  saveButton.classList.toggle("opacity-60", saving);
  saveButton.classList.toggle("cursor-not-allowed", saving);
}

// ==========================================
// SAVE CLASS
// ==========================================

classForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (isSaving) return;

  clearFormError();

  if (!currentAdmin) {
    showNotification("Sesi Admin tidak valid. Silakan login kembali.", "error");
    return;
  }

  const id = classIdInput.value.trim();

  const className = classNameInput.value.trim().toUpperCase();
  const courseId = classCourseInput.value;
  const academicYear = academicYearInput.value.trim();
  const active = classStatusInput.value === "true";

  if (!className) {
    showFormError("Nama kelas wajib diisi.");
    return;
  }

  if (!courseId || !getCourseById(courseId)) {
    showFormError(
      "Silakan pilih mata kuliah yang tersedia. Tambahkan mata kuliah terlebih dahulu jika belum ada.",
    );
    return;
  }

  if (!/^\d{4}\/\d{4}$/.test(academicYear)) {
    showFormError("Format tahun akademik tidak valid. Contoh: 2026/2027.");
    return;
  }

  const [startYear, endYear] = academicYear.split("/").map(Number);

  if (endYear !== startYear + 1) {
    showFormError("Tahun akademik harus berurutan, misalnya 2026/2027.");
    return;
  }

  if (isDuplicateClass(className, courseId, academicYear, id || null)) {
    showFormError(
      "Kelas dengan nama, mata kuliah, dan tahun akademik tersebut sudah tersedia.",
    );
    return;
  }

  isSaving = true;
  setSavingState(true);

  try {
    const classData = {
      class_name: className,
      course_id: courseId,
      academic_year: academicYear,
      active,
      updated_at: serverTimestamp(),
    };

    if (id) {
      await updateDoc(doc(db, "classes", id), classData);

      showNotification("Data kelas berhasil diperbarui.");
    } else {
      await addDoc(classesCollection, {
        ...classData,
        created_at: serverTimestamp(),
      });

      showNotification("Kelas berhasil ditambahkan.");
    }

    closeModal();

    await loadClasses();
  } catch (error) {
    console.error("Gagal menyimpan data kelas:", error);

    showFormError("Gagal menyimpan data: " + getErrorMessage(error));
  } finally {
    isSaving = false;
    setSavingState(false);
  }
});

// ==========================================
// EDIT CLASS
// ==========================================

function editClass(id) {
  const item = classes.find((data) => data.id === id);

  if (!item) {
    showNotification("Data kelas tidak ditemukan.", "error");
    return;
  }

  classIdInput.value = item.id;
  classNameInput.value = item.class_name || "";
  academicYearInput.value = item.academic_year || "";

  classStatusInput.value = item.active === false ? "false" : "true";

  populateCourseOptions(item.course_id || "");

  modalTitle.textContent = "Edit Kelas";

  openModal(true);

  classCourseInput.value = item.course_id || "";
}

// ==========================================
// DELETE CLASS
// ==========================================

async function deleteClass(id) {
  if (!currentAdmin) {
    showNotification("Sesi Admin tidak valid.", "error");
    return;
  }

  const item = classes.find((data) => data.id === id);

  if (!item) {
    showNotification("Data kelas tidak ditemukan.", "error");
    return;
  }

  const confirmed = window.confirm(
    `Apakah Anda yakin ingin menghapus kelas "${item.class_name}"?`,
  );

  if (!confirmed) return;

  try {
    // Periksa apakah kelas digunakan dalam pengajuan
    const linkedSubmissions = await getDocs(
      query(collection(db, "submissions"), where("class_id", "==", id)),
    );

    if (!linkedSubmissions.empty) {
      showNotification(
        "Kelas sudah digunakan dalam pengajuan. Nonaktifkan saja.",
        "error",
      );
      return;
    }

    await deleteDoc(doc(db, "classes", id));

    showNotification("Data kelas berhasil dihapus.");

    await loadClasses();
  } catch (error) {
    console.error("Gagal menghapus kelas:", error);

    showNotification(
      "Gagal menghapus kelas: " + getErrorMessage(error),
      "error",
    );
  }
}

// ==========================================
// TABLE ACTIONS
// ==========================================

classTableBody?.addEventListener("click", (event) => {
  const target = event.target;

  if (!(target instanceof Element)) return;

  const button = target.closest("button[data-action]");

  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "edit") {
    editClass(id);
  }

  if (action === "delete") {
    deleteClass(id);
  }
});

// ==========================================
// LOGOUT ADMIN
// ==========================================

logoutButton?.addEventListener("click", async () => {
  if (!currentAdmin || isLoggingOut) {
    return;
  }

  const confirmed = window.confirm(
    "Apakah Anda yakin ingin keluar dari halaman Admin SIPJUT?",
  );

  if (!confirmed) {
    return;
  }

  try {
    isLoggingOut = true;

    logoutButton.disabled = true;

    await signOut(auth);

    window.location.href = "./login.html";
  } catch (error) {
    console.error("Gagal logout:", error);

    showNotification(
      "Gagal keluar dari akun: " + getErrorMessage(error),
      "error",
    );

    isLoggingOut = false;
    logoutButton.disabled = false;
  }
});
