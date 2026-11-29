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

const courseModal = document.getElementById("course-modal");
const courseForm = document.getElementById("course-form");
const courseTableBody = document.getElementById("courses-table-body");

const addCourseButton = document.getElementById("add-course-button");
const closeModalButton = document.getElementById("close-modal");
const cancelModalButton = document.getElementById("cancel-modal");

const searchInput = document.getElementById("search-course");
const saveButton = document.getElementById("save-course-button");

const courseIdInput = document.getElementById("course-id");
const courseCodeInput = document.getElementById("course-code");
const courseNameInput = document.getElementById("course-name");
const courseSksInput = document.getElementById("course-sks");
const courseSemesterInput = document.getElementById("course-semester");
const courseStatusInput = document.getElementById("course-status");

const formError = document.getElementById("form-error");
const notification = document.getElementById("notification");
const modalTitle = document.getElementById("modal-title");

const totalCoursesElement = document.getElementById("total-courses");
const activeCoursesElement = document.getElementById("active-courses");
const inactiveCoursesElement = document.getElementById("inactive-courses");

// Admin Profile
const adminNameElement = document.getElementById("admin-name");
const adminEmailElement = document.getElementById("admin-email");
const adminAvatarElement = document.getElementById("admin-avatar");
const logoutButton = document.getElementById("logout-button");

// ==========================================
// STATE
// ==========================================

let courses = [];
let currentAdmin = null;
let isSaving = false;
let isLoading = false;
let isLoggingOut = false;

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
// RENDER ICON LUCIDE
// ==========================================

function renderIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// ==========================================
// ADMIN PROFILE
// ==========================================

function renderAdminProfile(adminData, user) {
  const adminName = String(adminData.name || "Admin Utama").trim();
  const adminEmail = user.email || adminData.email || "-";

  if (adminNameElement) {
    adminNameElement.textContent = adminName;
  }

  if (adminEmailElement) {
    adminEmailElement.textContent = adminEmail;
  }

  // Avatar hanya menggunakan satu huruf pertama.
  const initial = adminName.charAt(0).toUpperCase() || "A";

  if (adminAvatarElement) {
    adminAvatarElement.textContent = initial;
  }
}

// ==========================================
// LOGOUT ADMIN
// ==========================================

logoutButton?.addEventListener("click", async () => {
  if (!currentAdmin || isLoggingOut) {
    if (!currentAdmin) {
      showNotification("Sesi Admin tidak valid.", "error");
    }

    return;
  }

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

    showNotification(
      "Gagal keluar dari akun: " + getErrorMessage(error),
      "error",
    );

    isLoggingOut = false;
    logoutButton.disabled = false;
  }
});

// ==========================================
// MODAL
// ==========================================

function openModal(editing = false) {
  if (!courseModal || !courseForm) return;

  if (!editing) {
    courseForm.reset();

    if (courseIdInput) courseIdInput.value = "";
    if (courseStatusInput) courseStatusInput.value = "active";

    if (modalTitle) {
      modalTitle.textContent = "Tambah Mata Kuliah";
    }
  }

  clearFormError();
  courseModal.classList.add("show");
}

function closeModal() {
  if (!courseModal || !courseForm) return;

  courseModal.classList.remove("show");

  courseForm.reset();

  if (courseIdInput) courseIdInput.value = "";
  if (courseStatusInput) courseStatusInput.value = "active";

  clearFormError();

  if (modalTitle) {
    modalTitle.textContent = "Tambah Mata Kuliah";
  }
}

addCourseButton?.addEventListener("click", () => {
  openModal(false);
});

closeModalButton?.addEventListener("click", closeModal);
cancelModalButton?.addEventListener("click", closeModal);

courseModal?.addEventListener("click", (event) => {
  if (event.target === courseModal) {
    closeModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && courseModal?.classList.contains("show")) {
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
      window.location.href = "./login.html";
      return;
    }

    const adminData = adminSnapshot.data();

    const validAdmin =
      adminData.role === "admin" &&
      adminData.active === true &&
      adminData.email === user.email;

    if (!validAdmin) {
      window.location.href = "./login.html";
      return;
    }

    currentAdmin = user;

    // Tampilkan profil Admin Utama.
    renderAdminProfile(adminData, user);

    // Muat data mata kuliah.
    await loadCourses();
  } catch (error) {
    console.error("Validasi admin gagal:", error);

    showNotification(
      "Gagal memverifikasi akses admin: " + getErrorMessage(error),
      "error",
    );
  }
});

// ==========================================
// LOAD COURSES
// ==========================================

async function loadCourses() {
  if (!currentAdmin || isLoading) return false;

  isLoading = true;

  try {
    const snapshot = await getDocs(coursesCollection);

    courses = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data(),
    }));

    // Urutkan berdasarkan kode mata kuliah.
    courses.sort((a, b) =>
      String(a.course_code || "").localeCompare(String(b.course_code || "")),
    );

    // Terapkan kembali pencarian setelah data dimuat.
    const keyword = searchInput?.value.toLowerCase().trim() || "";

    const filteredCourses = courses.filter((course) => {
      const code = String(course.course_code || "").toLowerCase();
      const name = String(course.course_name || "").toLowerCase();

      return code.includes(keyword) || name.includes(keyword);
    });

    renderCourses(filteredCourses);
    updateStatistics();

    return true;
  } catch (error) {
    console.error("Gagal mengambil data mata kuliah:", error);

    showNotification(
      "Gagal memuat data mata kuliah: " + getErrorMessage(error),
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

function renderCourses(data = courses) {
  if (!courseTableBody) return;

  if (data.length === 0) {
    const message =
      courses.length === 0
        ? "Belum ada data mata kuliah."
        : "Mata kuliah tidak ditemukan.";

    courseTableBody.innerHTML = `
      <tr>
        <td colspan="7" class="px-5 py-12 text-center text-slate-400">
          ${message}
        </td>
      </tr>
    `;

    return;
  }

  courseTableBody.innerHTML = data
    .map((course, index) => {
      const statusActive = course.status === "active";

      return `
        <tr class="border-b border-slate-100 transition hover:bg-slate-50">

          <td class="px-5 py-4 text-xs text-slate-500">
            ${index + 1}
          </td>

          <td class="px-5 py-4 text-xs font-semibold text-slate-800">
            ${escapeHTML(course.course_code || "-")}
          </td>

          <td class="px-5 py-4 text-xs text-slate-700">
            ${escapeHTML(course.course_name || "-")}
          </td>

          <td class="px-5 py-4 text-xs text-slate-600">
            ${Number(course.sks) || 0} SKS
          </td>

          <td class="px-5 py-4 text-xs text-slate-600">
            Semester ${Number(course.semester) || "-"}
          </td>

          <td class="px-5 py-4">
            <span class="inline-flex rounded-full px-3 py-1 text-[11px] font-medium ${
              statusActive
                ? "bg-green-100 text-green-700"
                : "bg-slate-100 text-slate-600"
            }">
              ${statusActive ? "Aktif" : "Nonaktif"}
            </span>
          </td>

          <td class="px-5 py-4">
            <div class="flex items-center justify-center gap-2">

              <button
                type="button"
                data-action="edit"
                data-id="${escapeHTML(course.id)}"
                title="Edit Mata Kuliah"
                aria-label="Edit Mata Kuliah"
                class="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition hover:bg-blue-100"
              >
                <i data-lucide="pencil" class="h-4 w-4 pointer-events-none"></i>
              </button>

              <button
                type="button"
                data-action="delete"
                data-id="${escapeHTML(course.id)}"
                title="Hapus Mata Kuliah"
                aria-label="Hapus Mata Kuliah"
                class="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-600 transition hover:bg-red-100"
              >
                <i data-lucide="trash-2" class="h-4 w-4 pointer-events-none"></i>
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
  const total = courses.length;

  const active = courses.filter((course) => course.status === "active").length;

  const inactive = courses.filter(
    (course) => course.status === "inactive",
  ).length;

  if (totalCoursesElement) {
    totalCoursesElement.textContent = total;
  }

  if (activeCoursesElement) {
    activeCoursesElement.textContent = active;
  }

  if (inactiveCoursesElement) {
    inactiveCoursesElement.textContent = inactive;
  }
}

// ==========================================
// SEARCH
// ==========================================

searchInput?.addEventListener("input", (event) => {
  const keyword = event.target.value.toLowerCase().trim();

  const filteredCourses = courses.filter((course) => {
    const code = String(course.course_code || "").toLowerCase();
    const name = String(course.course_name || "").toLowerCase();

    return code.includes(keyword) || name.includes(keyword);
  });

  renderCourses(filteredCourses);
});

// ==========================================
// CHECK DUPLICATE COURSE CODE
// ==========================================

async function isDuplicateCourseCode(code, currentId = null) {
  const courseQuery = query(
    coursesCollection,
    where("course_code", "==", code),
  );

  const snapshot = await getDocs(courseQuery);

  return snapshot.docs.some((document) => document.id !== currentId);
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
// SAVE COURSE
// ==========================================

courseForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (isSaving) return;

  clearFormError();

  if (!currentAdmin) {
    showNotification("Sesi Admin tidak valid. Silakan login kembali.", "error");
    return;
  }

  const id = courseIdInput.value.trim();

  const courseCode = courseCodeInput.value.trim().toUpperCase();
  const courseName = courseNameInput.value.trim();

  const sks = Number(courseSksInput.value);
  const semester = Number(courseSemesterInput.value);

  const status = courseStatusInput.value;

  // Validasi kode dan nama.
  if (!courseCode || !courseName) {
    showFormError("Kode dan nama mata kuliah wajib diisi.");
    return;
  }

  // Validasi SKS.
  if (
    courseSksInput.value === "" ||
    !Number.isInteger(sks) ||
    sks < 1 ||
    sks > 6
  ) {
    showFormError("Silakan pilih jumlah SKS antara 1 sampai 6.");
    return;
  }

  // Validasi semester.
  if (
    courseSemesterInput.value === "" ||
    !Number.isInteger(semester) ||
    semester < 1 ||
    semester > 14
  ) {
    showFormError("Silakan pilih semester antara 1 sampai 14.");
    return;
  }

  // Validasi status.
  if (!["active", "inactive"].includes(status)) {
    showFormError("Status mata kuliah tidak valid.");
    return;
  }

  isSaving = true;
  setSavingState(true);

  try {
    // Periksa kode mata kuliah duplikat.
    const duplicate = await isDuplicateCourseCode(courseCode, id || null);

    if (duplicate) {
      showFormError("Kode mata kuliah sudah digunakan.");
      return;
    }

    const courseData = {
      course_code: courseCode,
      course_name: courseName,
      sks,
      semester,
      status,
      updated_at: serverTimestamp(),
    };

    if (id) {
      // UPDATE DATA
      await updateDoc(doc(db, "courses", id), courseData);

      showNotification("Data mata kuliah berhasil diperbarui.");
    } else {
      // TAMBAH DATA
      await addDoc(coursesCollection, {
        ...courseData,
        created_at: serverTimestamp(),
      });

      showNotification("Mata kuliah berhasil ditambahkan.");
    }

    closeModal();

    // Perbarui tabel dan statistik.
    await loadCourses();
  } catch (error) {
    console.error("Gagal menyimpan mata kuliah:", error);

    showFormError("Gagal menyimpan data: " + getErrorMessage(error));
  } finally {
    isSaving = false;
    setSavingState(false);
  }
});

// ==========================================
// EDIT COURSE
// ==========================================

function editCourse(id) {
  const course = courses.find((item) => item.id === id);

  if (!course) {
    showNotification("Data mata kuliah tidak ditemukan.", "error");
    return;
  }

  courseIdInput.value = course.id;

  courseCodeInput.value = course.course_code || "";
  courseNameInput.value = course.course_name || "";

  courseSksInput.value = String(course.sks ?? "");
  courseSemesterInput.value = String(course.semester ?? "");

  courseStatusInput.value = course.status || "active";

  if (modalTitle) {
    modalTitle.textContent = "Edit Mata Kuliah";
  }

  openModal(true);
}

// ==========================================
// DELETE COURSE
// ==========================================

async function deleteCourse(id) {
  if (!currentAdmin) {
    showNotification("Sesi Admin tidak valid.", "error");
    return;
  }

  const course = courses.find((item) => item.id === id);

  if (!course) {
    showNotification("Data mata kuliah tidak ditemukan.", "error");
    return;
  }

  const confirmed = window.confirm(
    `Apakah Anda yakin ingin menghapus mata kuliah "${course.course_name}"?`,
  );

  if (!confirmed) return;

  try {
    // Periksa apakah mata kuliah digunakan oleh pengajuan.
    const linkedSubmissions = await getDocs(
      query(collection(db, "submissions"), where("course_id", "==", id)),
    );

    if (!linkedSubmissions.empty) {
      showNotification(
        "Mata kuliah sudah digunakan pada pengajuan. Nonaktifkan saja.",
        "error",
      );

      return;
    }

    // Hapus dokumen mata kuliah.
    await deleteDoc(doc(db, "courses", id));

    showNotification("Mata kuliah berhasil dihapus.");

    await loadCourses();
  } catch (error) {
    console.error("Gagal menghapus mata kuliah:", error);

    showNotification(
      "Gagal menghapus mata kuliah: " + getErrorMessage(error),
      "error",
    );
  }
}

// ==========================================
// TABLE ACTIONS
// ==========================================

courseTableBody?.addEventListener("click", (event) => {
  const target = event.target;

  if (!(target instanceof Element)) return;

  const button = target.closest("button[data-action]");

  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "edit") {
    editCourse(id);
  }

  if (action === "delete") {
    deleteCourse(id);
  }
});
