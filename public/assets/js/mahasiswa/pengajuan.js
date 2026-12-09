import { auth, db } from "../config/firebase.js";

import {
  collection,
  getDocs,
  query,
  where,
  doc,
  setDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

// ==========================================
// KONFIGURASI
// ==========================================

const MIN_MEMBERS = 3;
const MAX_MEMBERS = 4;
const TOTAL_TITLES = 3;

const form = document.getElementById("submission-form");
const membersContainer = document.getElementById("members-container");
const addMemberButton = document.getElementById("add-member-button");
const submitButton = document.getElementById("submit-button");

const courseSelect = document.getElementById("course-id");
const classSelect = document.getElementById("class-id");
const periodSelect = document.getElementById("period-id");

const notification = document.getElementById("notification");
const notificationMessage = document.getElementById("notification-message");

let coursesData = [];
let classesData = [];
let periodsData = [];

let notificationTimeout;

// ==========================================
// NOTIFIKASI
// ==========================================

function showNotification(message, type = "error", duration = 5000) {
  clearTimeout(notificationTimeout);

  notification.classList.remove(
    "hidden",
    "border-red-200",
    "bg-red-50",
    "border-green-200",
    "bg-green-50",
  );

  notificationMessage.classList.remove("text-red-700", "text-green-700");

  if (type === "success") {
    notification.classList.add("border-green-200", "bg-green-50");
    notificationMessage.classList.add("text-green-700");
  } else {
    notification.classList.add("border-red-200", "bg-red-50");
    notificationMessage.classList.add("text-red-700");
  }

  notificationMessage.textContent = message;

  if (duration > 0) {
    notificationTimeout = setTimeout(() => {
      notification.classList.add("hidden");
    }, duration);
  }
}

// ==========================================
// TEMPLATE ANGGOTA BARU
// ==========================================

function createMemberTemplate() {
  return `
    <div class="member-card rounded-xl border border-slate-200 p-5" data-member>

      <div class="mb-5 flex flex-wrap items-center justify-between gap-3">

        <div class="flex items-center gap-2">
          <span class="member-number flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-xs font-bold text-blue-700"></span>

          <h5 class="member-heading text-xs font-bold text-slate-800"></h5>
        </div>

        <span
          class="leader-badge hidden inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-[10px] font-semibold text-blue-700"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              d="M2.5 19h19l-1.8-11-5.2 4-2.5-7-2.5 7-5.2-4L2.5 19z"
            />
            <path d="M3 21h18v1H3z" />
          </svg>
          Ketua Kelompok
        </span>

      </div>

      <div class="grid gap-4 md:grid-cols-2">

        <div class="min-w-0">
          <label class="mb-2 block text-xs font-semibold text-slate-700">
            Nama Lengkap <span class="required">*</span>
          </label>

          <input
            type="text"
            name="member_name[]"
            class="form-input"
            placeholder="Masukkan nama lengkap"
            maxlength="100"
            required
          />
        </div>

        <div class="min-w-0">
          <label class="mb-2 block text-xs font-semibold text-slate-700">
            NIM <span class="required">*</span>
          </label>

          <input
            type="text"
            name="member_nim[]"
            class="form-input"
            placeholder="Masukkan NIM"
            maxlength="30"
            required
          />
        </div>

      </div>

      <div class="mt-5 flex flex-wrap items-center justify-between gap-3">

        <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">

          <input
            type="radio"
            name="group_leader"
            class="h-4 w-4 accent-blue-600"
          />

          Tetapkan sebagai ketua kelompok

        </label>

        <button
          type="button"
          class="remove-member-button rounded-lg border border-red-200 px-3 py-2 text-[11px] font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Hapus Anggota
        </button>

      </div>

    </div>
  `;
}

// ==========================================
// UPDATE NOMOR, BADGE KETUA, DAN TOMBOL HAPUS
// ==========================================

function updateMemberNumbers() {
  const memberCards = [...membersContainer.querySelectorAll("[data-member]")];

  const totalMembers = memberCards.length;

  memberCards.forEach((card, index) => {
    const number = index + 1;

    const numberElement = card.querySelector(".member-number");
    const headingElement = card.querySelector(".member-heading");
    const leaderBadge = card.querySelector(".leader-badge");

    const radio = card.querySelector('input[name="group_leader"]');

    const removeButton = card.querySelector(".remove-member-button");

    // Perbarui nomor anggota
    numberElement.textContent = number;

    // Perbarui judul anggota
    headingElement.textContent = `Anggota ${number}`;

    // Perbarui nilai radio sesuai urutan anggota
    radio.value = index;

    // Badge hanya tampil pada anggota yang dipilih
    leaderBadge.classList.toggle("hidden", !radio.checked);

    // Tombol hapus hanya muncul jika anggota lebih dari 3
    const canRemove = totalMembers > MIN_MEMBERS;

    removeButton.classList.toggle("hidden", !canRemove);

    // Tombol hapus dinonaktifkan jika jumlah anggota 3
    removeButton.disabled = !canRemove;
  });

  // Tombol tambah dinonaktifkan ketika mencapai 4 anggota
  const isMaximum = totalMembers >= MAX_MEMBERS;

  addMemberButton.disabled = isMaximum;

  addMemberButton.classList.toggle("opacity-50", isMaximum);
  addMemberButton.classList.toggle("cursor-not-allowed", isMaximum);
}

// ==========================================
// MENGAMBIL KETUA KELOMPOK
// ==========================================

function getSelectedLeaderIndex() {
  const selectedRadio = membersContainer.querySelector(
    'input[name="group_leader"]:checked',
  );

  if (!selectedRadio) {
    return -1;
  }

  return Number(selectedRadio.value);
}

// ==========================================
// EVENT RADIO KETUA
// ==========================================

membersContainer.addEventListener("change", (event) => {
  if (event.target.matches('input[name="group_leader"]')) {
    updateMemberNumbers();
  }
});

// ==========================================
// TAMBAH ANGGOTA
// ==========================================

addMemberButton.addEventListener("click", () => {
  const totalMembers =
    membersContainer.querySelectorAll("[data-member]").length;

  if (totalMembers >= MAX_MEMBERS) {
    showNotification("Maksimal anggota kelompok adalah 4 orang.");
    return;
  }

  membersContainer.insertAdjacentHTML("beforeend", createMemberTemplate());

  // Perbarui tampilan tombol setelah anggota ditambahkan
  updateMemberNumbers();

  const newMember = membersContainer.querySelector("[data-member]:last-child");

  newMember.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
});

// ==========================================
// HAPUS ANGGOTA
// ==========================================

membersContainer.addEventListener("click", (event) => {
  const removeButton = event.target.closest(".remove-member-button");

  if (!removeButton) return;

  const memberCards = membersContainer.querySelectorAll("[data-member]");

  if (memberCards.length <= MIN_MEMBERS) {
    showNotification("Minimal anggota kelompok adalah 3 orang.");
    return;
  }

  const memberCard = removeButton.closest("[data-member]");

  const removedRadio = memberCard.querySelector('input[name="group_leader"]');

  const wasLeader = removedRadio.checked;

  memberCard.remove();

  // Jika ketua dihapus, pilih anggota pertama
  if (wasLeader) {
    const firstRadio = membersContainer.querySelector(
      'input[name="group_leader"]',
    );

    if (firstRadio) {
      firstRadio.checked = true;
    }
  }

  // Perbarui nomor, ketua, dan visibilitas tombol hapus
  updateMemberNumbers();
});

// ==========================================
// VALIDASI ANGGOTA
// ==========================================

function validateMembers() {
  const memberCards = [...membersContainer.querySelectorAll("[data-member]")];

  if (memberCards.length < MIN_MEMBERS || memberCards.length > MAX_MEMBERS) {
    showNotification(
      "Jumlah anggota kelompok harus terdiri dari 3 sampai 4 orang.",
    );

    return false;
  }

  const nims = [];

  for (const card of memberCards) {
    const nameInput = card.querySelector('input[name="member_name[]"]');

    const nimInput = card.querySelector('input[name="member_nim[]"]');

    if (!nameInput.value.trim()) {
      showNotification("Nama seluruh anggota wajib diisi.");
      nameInput.focus();
      return false;
    }

    if (!nimInput.value.trim()) {
      showNotification("NIM seluruh anggota wajib diisi.");
      nimInput.focus();
      return false;
    }

    nims.push(nimInput.value.trim().toLowerCase());
  }

  // Validasi NIM duplikat
  if (new Set(nims).size !== nims.length) {
    showNotification("NIM anggota kelompok tidak boleh sama.");
    return false;
  }

  // Validasi ketua kelompok
  if (getSelectedLeaderIndex() === -1) {
    showNotification("Pilih salah satu anggota sebagai ketua kelompok.");
    return false;
  }

  return true;
}

// ==========================================
// MENGAMBIL DATA ANGGOTA
// ==========================================

function collectMembers() {
  const leaderIndex = getSelectedLeaderIndex();

  return [...membersContainer.querySelectorAll("[data-member]")].map(
    (card, index) => ({
      name: card.querySelector('input[name="member_name[]"]').value.trim(),

      nim: card.querySelector('input[name="member_nim[]"]').value.trim(),

      is_leader: index === leaderIndex,
    }),
  );
}

// ==========================================
// VALIDASI ALTERNATIF JUDUL
// ==========================================

function validateTitles() {
  const titleNames = [
    ...form.querySelectorAll('textarea[name="title_name[]"]'),
  ];

  const titleDescriptions = [
    ...form.querySelectorAll('textarea[name="title_description[]"]'),
  ];

  const titleTechnologies = [
    ...form.querySelectorAll('textarea[name="title_technologies[]"]'),
  ];

  if (
    titleNames.length !== TOTAL_TITLES ||
    titleDescriptions.length !== TOTAL_TITLES ||
    titleTechnologies.length !== TOTAL_TITLES
  ) {
    showNotification("Pengajuan harus memiliki tepat 3 alternatif judul.");
    return false;
  }

  const normalizedTitles = [];

  for (let i = 0; i < TOTAL_TITLES; i++) {
    const name = titleNames[i].value.trim();

    const description = titleDescriptions[i].value.trim();

    const technologies = titleTechnologies[i].value.trim();

    if (!name || !description || !technologies) {
      showNotification(`Lengkapi seluruh informasi alternatif judul ${i + 1}.`);

      const target = !name
        ? titleNames[i]
        : !description
          ? titleDescriptions[i]
          : titleTechnologies[i];

      target.focus();

      return false;
    }

    normalizedTitles.push(name.toLowerCase());
  }

  if (new Set(normalizedTitles).size !== TOTAL_TITLES) {
    showNotification("Ketiga alternatif judul harus berbeda.");
    return false;
  }

  return true;
}

// ==========================================
// MENGAMBIL DATA JUDUL
// ==========================================

function collectTitles() {
  const titleNames = [
    ...form.querySelectorAll('textarea[name="title_name[]"]'),
  ];

  const titleDescriptions = [
    ...form.querySelectorAll('textarea[name="title_description[]"]'),
  ];

  const titleTechnologies = [
    ...form.querySelectorAll('textarea[name="title_technologies[]"]'),
  ];

  return titleNames.map((input, index) => ({
    title_name: input.value.trim(),

    description: titleDescriptions[index].value.trim(),

    background: "",

    objectives: "",

    technologies: titleTechnologies[index].value.trim(),

    priority: index + 1,

    verification_status: "pending",

    admin_notes: "",

    revision_count: 0,

    is_final: false,
  }));
}

// ==========================================
// GENERATE KODE AKSES
// ==========================================

function generateAccessCode() {
  const randomBytes = new Uint8Array(32);

  crypto.getRandomValues(randomBytes);

  let binary = "";

  randomBytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

// ==========================================
// MEMUAT MATA KULIAH
// ==========================================

async function loadCourses() {
  try {
    courseSelect.innerHTML = `
      <option value="">Memuat mata kuliah...</option>
    `;

    const q = query(collection(db, "courses"), where("status", "==", "active"));

    const snapshot = await getDocs(q);

    coursesData = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data(),
    }));

    courseSelect.innerHTML = `
      <option value="">Pilih mata kuliah</option>
    `;

    coursesData.forEach((course) => {
      const option = document.createElement("option");

      option.value = course.id;

      option.textContent = course.name || course.course_name || "Mata Kuliah";

      courseSelect.appendChild(option);
    });

    if (coursesData.length === 0) {
      courseSelect.innerHTML = `
        <option value="">Belum ada mata kuliah aktif</option>
      `;
    }
  } catch (error) {
    console.error("Gagal memuat mata kuliah:", error);

    courseSelect.innerHTML = `
      <option value="">Gagal memuat mata kuliah</option>
    `;

    showNotification("Gagal memuat data mata kuliah.");
  }
}

// ==========================================
// MEMUAT KELAS BERDASARKAN MATA KULIAH
// ==========================================

async function loadClasses(courseId) {
  try {
    classSelect.innerHTML = `
      <option value="">Memuat kelas...</option>
    `;

    classSelect.disabled = true;

    if (!courseId) {
      classSelect.innerHTML = `
        <option value="">Pilih kelas</option>
      `;

      classesData = [];
      classSelect.disabled = false;
      return;
    }

    const q = query(
      collection(db, "classes"),
      where("course_id", "==", courseId),
      where("active", "==", true),
    );

    const snapshot = await getDocs(q);

    classesData = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data(),
    }));

    classSelect.innerHTML = `
      <option value="">Pilih kelas</option>
    `;

    classesData.forEach((item) => {
      const option = document.createElement("option");

      option.value = item.id;

      option.textContent = item.name || item.class_name || "Kelas";

      classSelect.appendChild(option);
    });

    if (classesData.length === 0) {
      classSelect.innerHTML = `
        <option value="">Belum ada kelas aktif</option>
      `;
    }

    classSelect.disabled = false;
  } catch (error) {
    console.error("Gagal memuat kelas:", error);

    classSelect.innerHTML = `
      <option value="">Gagal memuat kelas</option>
    `;

    classSelect.disabled = false;

    showNotification("Gagal memuat data kelas.");
  }
}

// ==========================================
// MEMUAT PERIODE PENGAJUAN
// ==========================================

async function loadPeriods() {
  try {
    periodSelect.innerHTML = `
      <option value="">Memuat periode...</option>
    `;

    const q = query(collection(db, "periods"), where("active", "==", true));

    const snapshot = await getDocs(q);

    periodsData = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data(),
    }));

    periodSelect.innerHTML = `
      <option value="">Pilih periode pengajuan</option>
    `;

    periodsData.forEach((period) => {
      const option = document.createElement("option");

      option.value = period.id;

      option.textContent =
        period.name || period.period_name || "Periode Pengajuan";

      periodSelect.appendChild(option);
    });

    if (periodsData.length === 0) {
      periodSelect.innerHTML = `
        <option value="">Belum ada periode aktif</option>
      `;
    }
  } catch (error) {
    console.error("Gagal memuat periode:", error);

    periodSelect.innerHTML = `
      <option value="">Gagal memuat periode</option>
    `;

    showNotification("Gagal memuat periode pengajuan.");
  }
}

// ==========================================
// MENGAMBIL SNAPSHOT DATA AKADEMIK
// ==========================================

function getSelectedData(data, selectedId) {
  return data.find((item) => item.id === selectedId) || null;
}

// ==========================================
// MEMBUAT DATA PENGAJUAN
// ==========================================

function collectSubmissionData(accessCode) {
  const courseId = courseSelect.value;
  const classId = classSelect.value;
  const periodId = periodSelect.value;

  const selectedCourse = getSelectedData(coursesData, courseId);

  const selectedClass = getSelectedData(classesData, classId);

  const selectedPeriod = getSelectedData(periodsData, periodId);

  if (!selectedCourse || !selectedClass || !selectedPeriod) {
    throw new Error(
      "Data mata kuliah, kelas, atau periode tidak ditemukan. Silakan muat ulang halaman.",
    );
  }

  return {
    course_id: courseId,

    class_id: classId,

    period_id: periodId,

    course_snapshot: {
      name: selectedCourse.name || selectedCourse.course_name || "",
      code: selectedCourse.code || "",
      credits: selectedCourse.credits || selectedCourse.sks || null,
      semester: selectedCourse.semester || null,
    },

    class_snapshot: {
      name: selectedClass.name || selectedClass.class_name || "",
    },

    period_snapshot: {
      name: selectedPeriod.name || selectedPeriod.period_name || "",
    },

    group_name: document.getElementById("group-name").value.trim(),

    members: collectMembers(),

    titles: collectTitles(),

    submission_status: "pending",

    total_titles: TOTAL_TITLES,

    attempt_number: 1,

    previous_submission_id: null,

    submitted_at: serverTimestamp(),

    updated_at: serverTimestamp(),
  };
}

// ==========================================
// VALIDASI SELURUH FORM
// ==========================================

function validateForm() {
  if (!validateMembers()) {
    return false;
  }

  if (!validateTitles()) {
    return false;
  }

  if (!form.checkValidity()) {
    form.reportValidity();

    showNotification("Masih terdapat data yang belum lengkap.");

    return false;
  }

  return true;
}

// ==========================================
// SUBMIT PENGAJUAN
// ==========================================

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (submitButton.disabled) {
    return;
  }

  if (!validateForm()) {
    return;
  }

  try {
    submitButton.disabled = true;

    submitButton.textContent = "Mengirim Pengajuan...";

    const accessCode = generateAccessCode();

    const submissionData = collectSubmissionData(accessCode);

    // Simpan dokumen menggunakan kode akses sebagai ID dokumen
    await setDoc(doc(db, "submissions", accessCode), submissionData);

    // Sembunyikan form setelah berhasil
    form.classList.add("hidden");

    // Tampilkan kode akses kepada mahasiswa
    showNotification(
      `Pengajuan berhasil dikirim. Simpan kode akses berikut untuk memeriksa status pengajuan: ${accessCode}`,
      "success",
      0,
    );

    notification.classList.remove("max-w-sm");
    notification.classList.add("max-w-lg");

    notificationMessage.classList.add("break-all");

    notification.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  } catch (error) {
    console.error("Gagal mengirim pengajuan:", error);

    let message = "Terjadi kesalahan saat mengirim pengajuan.";

    if (error.code === "permission-denied") {
      message =
        "Pengajuan tidak dapat dikirim karena aturan akses Firestore menolak permintaan.";
    } else if (error.code === "unavailable") {
      message =
        "Layanan Firebase sedang tidak tersedia. Periksa koneksi internet.";
    } else if (error.message) {
      message = error.message;
    }

    showNotification(message);

    submitButton.disabled = false;

    submitButton.textContent = "Periksa Data Pengajuan";
  }
});

// ==========================================
// EVENT PERUBAHAN MATA KULIAH
// ==========================================

courseSelect.addEventListener("change", async () => {
  await loadClasses(courseSelect.value);
});

// ==========================================
// INISIALISASI APLIKASI
// ==========================================

async function initializeSubmissionForm() {
  // Sembunyikan tombol hapus saat halaman pertama kali dibuka
  updateMemberNumbers();

  await Promise.all([loadCourses(), loadPeriods()]);

  classSelect.innerHTML = `
    <option value="">Pilih kelas</option>
  `;

  classSelect.disabled = false;
}

// ==========================================
// CEK STATUS AUTH
// ==========================================

onAuthStateChanged(auth, () => {
  // Form pengajuan mahasiswa tetap dapat digunakan
  // tanpa login. Tidak ada autentikasi mahasiswa.
  initializeSubmissionForm();
});
