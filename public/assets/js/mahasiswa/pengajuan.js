import { db } from "../config/firebase.js";

import {
  collection,
  getDocs,
  query,
  where,
  doc,
  setDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// ==========================================
// INISIALISASI AOS
// ==========================================

if (window.AOS) {
  window.AOS.init({
    duration: 700,
    once: true,
    offset: 40,
    easing: "ease-in-out",
  });
} else {
  document.querySelectorAll("[data-aos]").forEach((element) => {
    element.removeAttribute("data-aos");
    element.removeAttribute("data-aos-delay");
    element.removeAttribute("data-aos-duration");
  });
}

// ==========================================
// DOM ELEMENT
// ==========================================

const courseSelect = document.getElementById("course-id");
const classSelect = document.getElementById("class-id");
const periodSelect = document.getElementById("period-id");

const membersContainer = document.getElementById("members-container");
const addMemberButton = document.getElementById("add-member-button");

const submissionForm = document.getElementById("submission-form");
const submitButton = document.getElementById("submit-button");

const notification = document.getElementById("notification");
const notificationMessage = document.getElementById("notification-message");

// ==========================================
// STATE
// ==========================================

let coursesData = [];
let classesData = [];
let periodsData = [];

// ==========================================
// NOTIFICATION
// ==========================================

function showNotification(message, type = "success") {
  if (!notification || !notificationMessage) return;

  notificationMessage.textContent = message;
  notification.classList.remove("hidden");
  notification.classList.remove("bg-red-600", "bg-green-600");

  notification.classList.add(type === "error" ? "bg-red-600" : "bg-green-600");

  setTimeout(() => {
    notification.classList.add("hidden");
  }, 4000);
}

// ==========================================
// DROPDOWN HELPER
// ==========================================

function setSelectMessage(select, message) {
  if (!select) return;

  select.innerHTML = "";

  const option = document.createElement("option");
  option.value = "";
  option.textContent = message;

  select.appendChild(option);
}

function addOption(select, value, text) {
  const option = document.createElement("option");

  option.value = value;
  option.textContent = text;

  select.appendChild(option);
}

// ==========================================
// LOAD MATA KULIAH
// ==========================================

async function loadCourses() {
  setSelectMessage(courseSelect, "Memuat mata kuliah...");

  try {
    const q = query(collection(db, "courses"), where("status", "==", "active"));

    const snapshot = await getDocs(q);

    coursesData = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data(),
    }));

    coursesData.sort((a, b) =>
      (a.course_code || "").localeCompare(b.course_code || ""),
    );

    setSelectMessage(courseSelect, "Pilih Mata Kuliah");

    coursesData.forEach((course) => {
      addOption(
        courseSelect,
        course.id,
        `${course.course_code} - ${course.course_name}`,
      );
    });

    if (coursesData.length === 0) {
      setSelectMessage(courseSelect, "Belum ada mata kuliah aktif");
    }
  } catch (error) {
    console.error("Gagal memuat mata kuliah:", error);
    setSelectMessage(courseSelect, "Gagal memuat mata kuliah");
    showNotification("Gagal mengambil data mata kuliah.", "error");
  }
}

// ==========================================
// LOAD KELAS
// ==========================================

async function loadClasses(courseId) {
  setSelectMessage(classSelect, "Memuat kelas...");

  if (!courseId) {
    setSelectMessage(classSelect, "Pilih mata kuliah terlebih dahulu");
    return;
  }

  try {
    const q = query(
      collection(db, "classes"),
      where("course_id", "==", courseId),
      where("active", "==", true),
    );

    const snapshot = await getDocs(q);

    classesData = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data(),
    }));

    classesData.sort((a, b) =>
      (a.class_name || "").localeCompare(b.class_name || ""),
    );

    setSelectMessage(classSelect, "Pilih Kelas");

    classesData.forEach((item) => {
      addOption(classSelect, item.id, item.class_name);
    });

    if (classesData.length === 0) {
      setSelectMessage(
        classSelect,
        "Tidak ada kelas aktif untuk mata kuliah ini",
      );
    }
  } catch (error) {
    console.error("Gagal memuat kelas:", error);
    setSelectMessage(classSelect, "Gagal memuat kelas");
    showNotification("Gagal mengambil data kelas.", "error");
  }
}

// ==========================================
// LOAD PERIODE
// ==========================================

async function loadPeriods() {
  setSelectMessage(periodSelect, "Memuat periode...");

  try {
    const q = query(collection(db, "periods"), where("active", "==", true));

    const snapshot = await getDocs(q);

    periodsData = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data(),
    }));

    periodsData.sort((a, b) =>
      (a.start_date || "").localeCompare(b.start_date || ""),
    );

    setSelectMessage(periodSelect, "Pilih Periode Pengajuan");

    periodsData.forEach((period) => {
      addOption(
        periodSelect,
        period.id,
        `${period.period_name} (${period.start_date} - ${period.end_date})`,
      );
    });

    if (periodsData.length === 0) {
      setSelectMessage(periodSelect, "Belum ada periode pengajuan aktif");
    }
  } catch (error) {
    console.error("Gagal memuat periode:", error);
    setSelectMessage(periodSelect, "Gagal memuat periode");
    showNotification("Gagal mengambil data periode.", "error");
  }
}

// ==========================================
// EVENT MATA KULIAH
// ==========================================

courseSelect?.addEventListener("change", async () => {
  await loadClasses(courseSelect.value);
});

// ==========================================
// MEMBER MANAGEMENT
// ==========================================

function getMemberCards() {
  return membersContainer
    ? [...membersContainer.querySelectorAll("[data-member]")]
    : [];
}

function updateMemberNumbers() {
  const cards = getMemberCards();

  cards.forEach((card, index) => {
    const number = index + 1;

    const numberElement = card.querySelector(".member-number");
    const headingElement = card.querySelector(".member-heading");

    if (numberElement) numberElement.textContent = number;

    if (headingElement) {
      headingElement.textContent = `Anggota ${number}`;
    }

    const leaderRadio = card.querySelector('input[name="group_leader"]');

    if (leaderRadio) leaderRadio.value = index;

    const removeButton = card.querySelector(".remove-member-button");

    if (removeButton) {
      removeButton.disabled = cards.length <= 2;
    }
  });

  if (addMemberButton) {
    addMemberButton.disabled = cards.length >= 3;
  }
}

function addMember() {
  const cards = getMemberCards();

  if (cards.length >= 3) {
    showNotification("Maksimal anggota kelompok adalah 3 orang.", "error");
    return;
  }

  const index = cards.length;
  const card = document.createElement("div");

  card.className =
    "member-card rounded-xl border border-slate-200 bg-white p-5";

  card.dataset.member = String(index + 1);

  card.innerHTML = `
    <div class="mb-4 flex items-center justify-between">
      <h3 class="member-heading font-semibold text-slate-800">
        Anggota ${index + 1}
      </h3>

      <button
        type="button"
        class="remove-member-button rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
      >
        Hapus
      </button>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <div>
        <label class="mb-2 block text-sm font-medium text-slate-700">
          Nama Lengkap
        </label>

        <input
          type="text"
          name="member_name[]"
          required
          maxlength="100"
          placeholder="Masukkan nama lengkap"
          class="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        >
      </div>

      <div>
        <label class="mb-2 block text-sm font-medium text-slate-700">
          NIM
        </label>

        <input
          type="text"
          name="member_nim[]"
          required
          maxlength="30"
          placeholder="Masukkan NIM"
          class="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        >
      </div>
    </div>

    <label class="mt-4 flex cursor-pointer items-center gap-2 text-sm text-slate-600">
      <input
        type="radio"
        name="group_leader"
        value="${index}"
        class="h-4 w-4"
      >
      Jadikan ketua kelompok
    </label>
  `;

  membersContainer.appendChild(card);
  updateMemberNumbers();
}

addMemberButton?.addEventListener("click", addMember);

membersContainer?.addEventListener("click", (event) => {
  const removeButton = event.target.closest(".remove-member-button");

  if (!removeButton) return;

  const cards = getMemberCards();

  if (cards.length <= 2) {
    showNotification("Kelompok harus memiliki minimal 2 anggota.", "error");
    return;
  }

  const card = removeButton.closest("[data-member]");

  const wasLeader = Boolean(
    card.querySelector('input[name="group_leader"]:checked'),
  );

  card.remove();
  updateMemberNumbers();

  if (wasLeader) {
    const firstLeader = membersContainer.querySelector(
      'input[name="group_leader"]',
    );

    if (firstLeader) firstLeader.checked = true;
  }
});

// ==========================================
// VALIDASI NIM
// ==========================================

function validateMemberNIM() {
  const nimInputs = [
    ...document.querySelectorAll('input[name="member_nim[]"]'),
  ];

  const nimValues = nimInputs.map((input) => input.value.trim().toLowerCase());

  if (nimValues.some((value) => !value)) {
    showNotification("Semua NIM anggota wajib diisi.", "error");
    return false;
  }

  if (new Set(nimValues).size !== nimValues.length) {
    showNotification(
      "Terdapat NIM anggota yang sama. Periksa kembali data kelompok.",
      "error",
    );
    return false;
  }

  return true;
}

// ==========================================
// VALIDASI JUDUL
// ==========================================

function validateTitles() {
  const titleInputs = [
    ...document.querySelectorAll('textarea[name="title_name[]"]'),
  ];

  const descriptionInputs = [
    ...document.querySelectorAll('textarea[name="title_description[]"]'),
  ];

  const technologyInputs = [
    ...document.querySelectorAll('textarea[name="title_technologies[]"]'),
  ];

  if (
    titleInputs.length !== 3 ||
    descriptionInputs.length !== 3 ||
    technologyInputs.length !== 3
  ) {
    showNotification(
      "Setiap pengajuan harus memiliki 3 alternatif judul lengkap.",
      "error",
    );
    return false;
  }

  const titles = titleInputs.map((input) => input.value.trim().toLowerCase());

  if (titles.some((title) => !title)) {
    showNotification("Semua nama alternatif judul wajib diisi.", "error");
    return false;
  }

  if (descriptionInputs.some((input) => !input.value.trim())) {
    showNotification("Gambaran singkat setiap judul wajib diisi.", "error");
    return false;
  }

  if (technologyInputs.some((input) => !input.value.trim())) {
    showNotification("Teknologi setiap alternatif judul wajib diisi.", "error");
    return false;
  }

  if (new Set(titles).size !== titles.length) {
    showNotification(
      "Terdapat judul yang sama. Gunakan tiga judul berbeda.",
      "error",
    );
    return false;
  }

  return true;
}

// ==========================================
// KUMPULKAN DATA FORM
// ==========================================

function collectSubmissionData() {
  const formData = new FormData(submissionForm);

  const memberNames = formData.getAll("member_name[]");
  const memberNims = formData.getAll("member_nim[]");

  const leaderRadio = submissionForm.querySelector(
    'input[name="group_leader"]:checked',
  );

  const leaderIndex = leaderRadio ? Number(leaderRadio.value) : -1;

  const members = memberNames.map((name, index) => ({
    name: name.trim(),
    nim: memberNims[index].trim(),
    is_leader: index === leaderIndex,
  }));

  const titleNames = formData.getAll("title_name[]");
  const descriptions = formData.getAll("title_description[]");
  const technologies = formData.getAll("title_technologies[]");

  const titles = titleNames.map((name, index) => ({
    title_name: name.trim(),
    description: descriptions[index]?.trim() || "",

    // Field lama dipertahankan kosong untuk kompatibilitas data/admin.
    background: "",
    objectives: "",

    technologies: technologies[index]?.trim() || "",
    priority: index + 1,
    verification_status: "pending",
    admin_notes: "",
    revision_count: 0,
    is_final: false,
  }));

  const course = coursesData.find((item) => item.id === courseSelect.value);

  const selectedClass = classesData.find(
    (item) => item.id === classSelect.value,
  );

  const period = periodsData.find((item) => item.id === periodSelect.value);

  return {
    course_id: course.id,
    class_id: selectedClass.id,
    period_id: period.id,

    course_snapshot: {
      course_code: course.course_code || "",
      course_name: course.course_name || "",
      sks: course.sks || 0,
      semester: course.semester || 0,
    },

    class_snapshot: {
      class_name: selectedClass.class_name || "",
      academic_year: selectedClass.academic_year || "",
    },

    period_snapshot: {
      period_name: period.period_name || "",
      start_date: period.start_date || "",
      end_date: period.end_date || "",
    },

    group_name: formData.get("group_name")?.trim() || "",

    members,
    titles,

    submission_status: "pending",
    total_titles: 3,
    attempt_number: 1,
    previous_submission_id: null,

    submitted_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  };
}

// ==========================================
// GENERATE KODE AKSES ACAK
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
// TAMPILKAN KODE AKSES
// ==========================================

function showAccessCode(accessCode) {
  let resultPanel = document.getElementById("submission-result");

  if (!resultPanel) {
    resultPanel = document.createElement("section");
    resultPanel.id = "submission-result";
    resultPanel.className =
      "mt-8 rounded-2xl border border-green-200 bg-green-50 p-6";

    submissionForm.insertAdjacentElement("afterend", resultPanel);
  }

  resultPanel.innerHTML = `
    <div class="mb-4">
      <h3 class="text-lg font-bold text-green-800">
        Pengajuan Berhasil Disimpan
      </h3>

      <p class="mt-2 text-sm leading-6 text-green-700">
        Simpan kode akses berikut. Kode ini diperlukan untuk
        memeriksa status pengajuan kelompok.
      </p>
    </div>

    <div class="rounded-xl border border-green-200 bg-white p-4">
      <p class="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
        Kode Akses Kelompok
      </p>

      <p
        id="generated-access-code"
        class="break-all font-mono text-sm font-bold text-slate-900"
      ></p>

      <button
        type="button"
        id="copy-access-code"
        class="mt-4 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
      >
        Salin Kode Akses
      </button>
    </div>

    <p class="mt-4 text-xs leading-5 text-green-800">
      Penting: jangan membagikan kode ini kepada orang lain.
      Jika kode hilang, sistem tidak dapat memastikan identitas
      kelompok tanpa proses verifikasi tambahan.
    </p>
  `;

  const codeElement = document.getElementById("generated-access-code");
  const copyButton = document.getElementById("copy-access-code");

  codeElement.textContent = accessCode;

  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(accessCode);
      copyButton.textContent = "Kode Berhasil Disalin";
    } catch (error) {
      console.error("Gagal menyalin kode:", error);

      showNotification(
        "Gagal menyalin otomatis. Silakan salin kode secara manual.",
        "error",
      );
    }
  });

  resultPanel.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
}

// ==========================================
// SIMPAN PENGAJUAN KE FIRESTORE
// ==========================================

async function saveSubmission() {
  const data = collectSubmissionData();

  const accessCode = generateAccessCode();

  const submissionRef = doc(db, "submissions", accessCode);

  await setDoc(submissionRef, data);

  return accessCode;
}

// ==========================================
// SUBMIT FORM
// ==========================================

submissionForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!submissionForm.reportValidity()) return;

  const memberCards = getMemberCards();

  if (memberCards.length < 2 || memberCards.length > 3) {
    showNotification(
      "Jumlah anggota kelompok harus 2 sampai 3 orang.",
      "error",
    );
    return;
  }

  if (!courseSelect.value || !classSelect.value || !periodSelect.value) {
    showNotification("Mata kuliah, kelas, dan periode wajib dipilih.", "error");
    return;
  }

  if (!validateMemberNIM()) return;
  if (!validateTitles()) return;

  const leaderRadio = submissionForm.querySelector(
    'input[name="group_leader"]:checked',
  );

  if (!leaderRadio) {
    showNotification("Silakan tentukan ketua kelompok.", "error");
    return;
  }

  if (!crypto?.getRandomValues) {
    showNotification(
      "Browser tidak mendukung pembuatan kode akses aman.",
      "error",
    );
    return;
  }

  const originalButtonText = submitButton?.textContent;

  try {
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Menyimpan Pengajuan...";
      submitButton.classList.add("opacity-60", "cursor-not-allowed");
    }

    const accessCode = await saveSubmission();

    console.log("Pengajuan berhasil disimpan.");

    showNotification("Pengajuan berhasil disimpan ke Firebase.", "success");

    // Tampilkan informasi keberhasilan dan kode akses.
    showAccessCode(accessCode);

    // Sembunyikan seluruh form pengajuan.
    submissionForm.classList.add("hidden");
  } catch (error) {
    console.error("Gagal menyimpan pengajuan:", error);

    let message = "Pengajuan gagal disimpan. Silakan coba kembali.";

    if (error.code === "permission-denied") {
      message = "Akses ditolak Firestore. Periksa kembali Firestore Rules.";
    } else if (error.code === "unavailable") {
      message = "Koneksi ke Firebase bermasalah. Periksa jaringan internet.";
    }

    showNotification(message, "error");

    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = originalButtonText || "Kirim Pengajuan";

      submitButton.classList.remove("opacity-60", "cursor-not-allowed");
    }
  }
});

// ==========================================
// INITIALIZATION
// ==========================================

async function initializeForm() {
  console.log("SIPJUT: Memulai halaman pengajuan.");

  setSelectMessage(classSelect, "Pilih mata kuliah terlebih dahulu");

  await Promise.all([loadCourses(), loadPeriods()]);

  updateMemberNumbers();

  console.log("SIPJUT: Halaman pengajuan siap.");
}

initializeForm();
