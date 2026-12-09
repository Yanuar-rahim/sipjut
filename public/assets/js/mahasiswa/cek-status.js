import { db } from "../config/firebase.js";

import {
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// ======================================================
// DOM ELEMENT
// ======================================================

const checkStatusForm = document.getElementById("check-status-form");
const accessCodeInput = document.getElementById("access-code");
const checkStatusButton = document.getElementById("check-status-button");
const formError = document.getElementById("form-error");

const resultSection = document.getElementById("result-section");
const initialInfo = document.getElementById("initial-info");
const refreshResultButton = document.getElementById("refresh-result");

const resultGroupName = document.getElementById("result-group-name");
const resultSubmissionStatus = document.getElementById(
  "result-submission-status",
);

const resultCourse = document.getElementById("result-course");
const resultCourseCode = document.getElementById("result-course-code");
const resultClass = document.getElementById("result-class");
const resultAcademicYear = document.getElementById("result-academic-year");
const resultPeriod = document.getElementById("result-period");
const resultPeriodDate = document.getElementById("result-period-date");
const resultSubmittedAt = document.getElementById("result-submitted-at");
const resultUpdatedAt = document.getElementById("result-updated-at");

const resultMembers = document.getElementById("result-members");
const resultTitles = document.getElementById("result-titles");

// ======================================================
// DOM MODAL EDITOR
// ======================================================

const titleEditorModal = document.getElementById("title-editor-modal");
const titleEditorForm = document.getElementById("title-editor-form");
const titleEditorHeading = document.getElementById("title-editor-heading");

const titleEditorInformation = document.getElementById(
  "title-editor-information",
);

const titleEditorError = document.getElementById("title-editor-error");
const saveTitleEditorButton = document.getElementById("save-title-editor");

const closeTitleEditorButton = document.getElementById("close-title-editor");
const cancelTitleEditorButton = document.getElementById("cancel-title-editor");

const editTitleName = document.getElementById("edit-title-name");
const editTitleDescription = document.getElementById("edit-title-description");

const editTitleTechnologies = document.getElementById(
  "edit-title-technologies",
);

// ======================================================
// STATE
// ======================================================

let currentAccessCode = "";
let currentSubmission = null;
let editingTitleIndex = null;
let isSavingTitle = false;

// ======================================================
// INITIALIZATION
// ======================================================

const currentYearElement = document.getElementById("current-year");

if (currentYearElement) {
  currentYearElement.textContent = new Date().getFullYear();
}

refreshIcons();

// ======================================================
// SUBMIT FORM CEK STATUS
// ======================================================

checkStatusForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const accessCode = accessCodeInput?.value.trim() || "";

  if (!accessCode) {
    showError("Silakan masukkan kode akses terlebih dahulu.");
    return;
  }

  currentAccessCode = accessCode;

  await checkSubmissionStatus(accessCode);
});

// ======================================================
// REFRESH STATUS
// ======================================================

refreshResultButton?.addEventListener("click", async () => {
  if (!currentAccessCode) return;

  await checkSubmissionStatus(currentAccessCode);
});

// ======================================================
// EVENT EDIT / GANTI JUDUL
// ======================================================

resultTitles?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-edit-title-index]");

  if (!button || !currentSubmission) return;

  const index = Number(button.dataset.editTitleIndex);

  openTitleEditor(index);
});

closeTitleEditorButton?.addEventListener("click", closeTitleEditor);
cancelTitleEditorButton?.addEventListener("click", closeTitleEditor);

titleEditorModal?.addEventListener("click", (event) => {
  if (event.target === titleEditorModal) {
    closeTitleEditor();
  }
});

titleEditorForm?.addEventListener("submit", saveEditedTitle);

// ======================================================
// CHECK SUBMISSION STATUS
// ======================================================

async function checkSubmissionStatus(accessCode) {
  setLoading(true);
  hideError();

  try {
    if (!/^[A-Za-z0-9_-]{43}$/.test(accessCode)) {
      throw new Error(
        "Format kode akses tidak valid. Pastikan kode yang dimasukkan benar.",
      );
    }

    const submissionRef = doc(db, "submissions", accessCode);
    const submissionSnapshot = await getDoc(submissionRef);

    if (!submissionSnapshot.exists()) {
      throw new Error(
        "Pengajuan tidak ditemukan. Periksa kembali kode akses Anda.",
      );
    }

    const data = submissionSnapshot.data();

    const submission = {
      id: submissionSnapshot.id,
      ...data,
      members: Array.isArray(data.members) ? data.members : [],
      titles: Array.isArray(data.titles) ? data.titles : [],
    };

    currentSubmission = submission;

    renderSubmission(submission);

    resultSection?.classList.remove("hidden");
    initialInfo?.classList.add("hidden");

    resultSection?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  } catch (error) {
    console.error("Gagal memeriksa status:", error);

    resultSection?.classList.add("hidden");
    initialInfo?.classList.remove("hidden");

    let message =
      error.message || "Terjadi kesalahan saat memeriksa status pengajuan.";

    if (error.code === "permission-denied") {
      message =
        "Akses Firestore ditolak. Pastikan Firestore Rules sudah berhasil di-deploy dan kode akses benar.";
    } else if (error.code === "unavailable") {
      message =
        "Koneksi ke Firebase bermasalah. Periksa jaringan internet Anda.";
    }

    showError(message);
  } finally {
    setLoading(false);
  }
}

// ======================================================
// HITUNG STATUS PENGAJUAN
// ======================================================

function calculateSubmissionStatus(titles) {
  if (!Array.isArray(titles) || titles.length === 0) {
    return "pending";
  }

  if (titles.some((title) => title.is_final === true)) {
    return "approved";
  }

  const statuses = titles.map(
    (title) => title.verification_status || "pending",
  );

  if (statuses.every((status) => status === "rejected")) {
    return "rejected";
  }

  if (statuses.includes("revision")) {
    return "revision";
  }

  if (statuses.includes("reviewing")) {
    return "reviewing";
  }

  return "pending";
}

// ======================================================
// RENDER SUBMISSION
// ======================================================

function renderSubmission(data) {
  const course = data.course_snapshot || {};
  const classData = data.class_snapshot || {};
  const period = data.period_snapshot || {};

  const submissionStatus = calculateSubmissionStatus(data.titles);

  setText(resultGroupName, data.group_name || "-");
  setHTML(resultSubmissionStatus, getStatusBadge(submissionStatus));

  setText(resultCourse, course.course_name || "-");
  setText(resultCourseCode, course.course_code || "-");

  setText(resultClass, classData.class_name || "-");
  setText(resultAcademicYear, classData.academic_year || "-");

  setText(resultPeriod, period.period_name || "-");

  const startDate = period.start_date ? formatDate(period.start_date) : "-";
  const endDate = period.end_date ? formatDate(period.end_date) : "-";

  setText(resultPeriodDate, `${startDate} - ${endDate}`);

  setText(resultSubmittedAt, formatDateTime(data.submitted_at));

  setText(
    resultUpdatedAt,
    `Terakhir diperbarui: ${formatDateTime(data.updated_at)}`,
  );

  renderMembers(data.members);
  renderTitles(data.titles);

  refreshIcons();
}

// ======================================================
// STATUS BADGE PENGAJUAN
// ======================================================

function getStatusBadge(status) {
  const statuses = {
    pending: {
      label: "Menunggu",
      icon: "clock",
      className: "bg-amber-50 text-amber-700 ring-amber-600/20",
    },
    reviewing: {
      label: "Sedang Ditinjau",
      icon: "search",
      className: "bg-blue-50 text-blue-700 ring-blue-600/20",
    },
    revision: {
      label: "Perlu Revisi",
      icon: "file-pen-line",
      className: "bg-orange-50 text-orange-700 ring-orange-600/20",
    },
    approved: {
      label: "Disetujui",
      icon: "check-circle-2",
      className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    },
    rejected: {
      label: "Ditolak",
      icon: "x-circle",
      className: "bg-red-50 text-red-700 ring-red-600/20",
    },
  };

  const item = statuses[status] || {
    label: "Tidak diketahui",
    icon: "help-circle",
    className: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };

  return `
    <span class="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold leading-none ring-1 ring-inset ${item.className}">
      <i data-lucide="${item.icon}" class="h-3.5 w-3.5 shrink-0"></i>
      <span>${item.label}</span>
    </span>
  `;
}

// ======================================================
// STATUS BADGE KHUSUS JUDUL
// ======================================================

function getTitleStatusBadge(status) {
  const statuses = {
    pending: {
      label: "Menunggu",
      icon: "clock",
      className: "bg-amber-50 text-amber-700 ring-amber-600/20",
    },
    reviewing: {
      label: "Ditinjau",
      icon: "search",
      className: "bg-blue-50 text-blue-700 ring-blue-600/20",
    },
    revision: {
      label: "Revisi",
      icon: "file-pen-line",
      className: "bg-orange-50 text-orange-700 ring-orange-600/20",
    },
    approved: {
      label: "Disetujui",
      icon: "check-circle-2",
      className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    },
    rejected: {
      label: "Ditolak",
      icon: "x-circle",
      className: "bg-red-50 text-red-700 ring-red-600/20",
    },
  };

  const item = statuses[status] || {
    label: "Tidak diketahui",
    icon: "help-circle",
    className: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };

  return `
    <span class="title-status ring-1 ring-inset ${item.className}">
      <i data-lucide="${item.icon}" class="mr-1 h-3 w-3 shrink-0"></i>
      <span>${item.label}</span>
    </span>
  `;
}

// ======================================================
// RENDER ANGGOTA
// ======================================================

function renderMembers(members) {
  if (!resultMembers) return;

  if (!members.length) {
    resultMembers.innerHTML = `
      <tr>
        <td colspan="4" class="px-5 py-8 text-center text-sm text-slate-400">
          Belum ada data anggota.
        </td>
      </tr>
    `;
    return;
  }

  resultMembers.innerHTML = members
    .map((member, index) => {
      const isLeader = member.is_leader === true;

      return `
        <tr class="hover:bg-slate-50">
          <td class="px-5 py-4 text-xs text-slate-400">
            ${index + 1}
          </td>

          <td class="px-5 py-4">
            <p class="text-xs font-semibold text-slate-800">
              ${escapeHTML(member.name || "-")}
            </p>
          </td>

          <td class="px-5 py-4">
            <span class="font-mono text-xs text-slate-600">
              ${escapeHTML(member.nim || "-")}
            </span>
          </td>

          <td class="px-5 py-4">
            ${
              isLeader
                ? `
                  <span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-blue-50 px-3 py-1.5 text-[10px] font-semibold text-blue-700">
                    <i data-lucide="crown" class="h-3.5 w-3.5"></i>
                    Ketua Kelompok
                  </span>
                `
                : `
                  <span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-semibold text-slate-600">
                    <i data-lucide="user-round" class="h-3.5 w-3.5"></i>
                    Anggota Kelompok
                  </span>
                `
            }
          </td>
        </tr>
      `;
    })
    .join("");

  refreshIcons();
}

// ======================================================
// RENDER ALTERNATIF JUDUL
// ======================================================

function renderTitles(titles) {
  if (!resultTitles) return;

  if (!titles.length) {
    resultTitles.innerHTML = `
      <div class="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400">
        Belum ada alternatif judul.
      </div>
    `;
    return;
  }

  resultTitles.innerHTML = titles
    .map((title, index) => {
      const isFinal = title.is_final === true;
      const status = title.verification_status || "pending";

      const canEdit = !isFinal && status === "revision";
      const canReplace = !isFinal && status === "rejected";

      let actionButton = "";

      if (canEdit) {
        actionButton = `
          <button
            type="button"
            data-edit-title-index="${index}"
            class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-50 px-4 py-3 text-xs font-semibold text-orange-700 transition hover:bg-orange-100 sm:w-auto"
          >
            <i data-lucide="file-pen-line" class="h-4 w-4"></i>
            Edit Judul
          </button>
        `;
      } else if (canReplace) {
        actionButton = `
          <button
            type="button"
            data-edit-title-index="${index}"
            class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 transition hover:bg-red-100 sm:w-auto"
          >
            <i data-lucide="replace" class="h-4 w-4"></i>
            Ganti Judul
          </button>
        `;
      }

      return `
        <article class="status-card overflow-hidden rounded-2xl border ${
          isFinal
            ? "border-emerald-200 bg-emerald-50/20"
            : "border-slate-200 bg-white"
        } shadow-sm">

          <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b ${
            isFinal
              ? "border-emerald-100 bg-emerald-50/70"
              : "border-slate-100 bg-slate-50/70"
          } px-3 py-4 sm:gap-3 sm:px-5">

            <div class="flex min-w-0 items-center gap-2 sm:gap-3">
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isFinal
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-blue-100 text-blue-700"
              }">
                <i data-lucide="file-text" class="h-4 w-4"></i>
              </div>

              <div class="min-w-0">
                <p class="text-[9px] font-semibold uppercase tracking-wide text-slate-400 sm:text-[10px]">
                  Alternatif Judul
                </p>
                <p class="truncate text-xs font-bold text-slate-800 sm:text-sm">
                  Pilihan ${index + 1}
                </p>
              </div>
            </div>

            <div class="flex min-w-0 shrink-0 items-center justify-end gap-1 sm:gap-2">
              ${getTitleStatusBadge(status)}

              ${
                isFinal
                  ? `
                    <span class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-2 py-1.5 text-[9px] font-semibold leading-none text-white sm:px-3 sm:text-[11px]">
                      <i data-lucide="award" class="h-3 w-3 shrink-0"></i>
                      <span>Final</span>
                    </span>
                  `
                  : ""
              }
            </div>
          </div>

          <div class="space-y-4 p-4 sm:p-5">
            <div>
              <p class="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Nama Judul
              </p>
              <h5 class="break-words text-sm font-bold leading-relaxed text-slate-800">
                ${escapeHTML(title.title_name || "-")}
              </h5>
            </div>

            ${renderDetailField("Gambaran Singkat", title.description)}
            ${renderTechnologies(title.technologies)}

            ${
              title.admin_notes
                ? `
                  <div class="rounded-xl border border-orange-200 bg-orange-50 p-4">
                    <div class="flex items-center gap-2">
                      <i data-lucide="message-square-text" class="h-4 w-4 shrink-0 text-orange-600"></i>
                      <p class="text-xs font-bold text-orange-800">Catatan Admin</p>
                    </div>
                    <p class="mt-2 whitespace-pre-line break-words text-xs leading-6 text-orange-800">
                      ${escapeHTML(title.admin_notes)}
                    </p>
                  </div>
                `
                : ""
            }

            ${renderTitleHistory(title.status_history)}

            <div class="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <span class="text-xs text-slate-500">Jumlah revisi</span>
              <span class="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                ${Number(title.revision_count) || 0} kali
              </span>
            </div>

            ${
              actionButton
                ? `
                  <div class="border-t border-slate-100 pt-4">
                    ${actionButton}
                  </div>
                `
                : ""
            }
          </div>
        </article>
      `;
    })
    .join("");

  refreshIcons();
}

// ======================================================
// DETAIL FIELD
// ======================================================

function renderDetailField(label, value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return "";
  }

  return `
    <div class="rounded-xl border border-slate-100 p-4">
      <p class="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        ${escapeHTML(label)}
      </p>
      <p class="whitespace-pre-line break-words text-xs leading-6 text-slate-700">
        ${escapeHTML(value)}
      </p>
    </div>
  `;
}

// ======================================================
// TECHNOLOGIES
// ======================================================

function renderTechnologies(values) {
  if (!values) return "";

  const technologies = Array.isArray(values)
    ? values
    : String(values)
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);

  if (technologies.length === 0) return "";

  return `
    <div class="rounded-xl border border-slate-100 p-4">
      <p class="mb-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        Teknologi yang Digunakan
      </p>
      <div class="flex flex-wrap gap-2">
        ${technologies
          .map(
            (value) => `
              <span class="rounded-lg bg-blue-50 px-3 py-2 text-[11px] font-medium text-blue-700">
                ${escapeHTML(value)}
              </span>
            `,
          )
          .join("")}
      </div>
    </div>
  `;
}

// ======================================================
// RIWAYAT STATUS
// ======================================================

function renderTitleHistory(history) {
  if (!Array.isArray(history) || history.length === 0) {
    return "";
  }

  return `
    <div class="border-t border-slate-100 pt-4">
      <div class="mb-3 flex items-center gap-2">
        <i data-lucide="history" class="h-4 w-4 text-blue-600"></i>
        <p class="text-xs font-bold text-slate-800">Riwayat Pemeriksaan</p>
      </div>

      <div class="space-y-3">
        ${history
          .slice()
          .reverse()
          .map(
            (item) => `
              <div class="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <div class="flex flex-wrap items-center gap-2">
                  ${getTitleStatusBadge(item.from_status)}
                  <i data-lucide="arrow-right" class="h-3.5 w-3.5 shrink-0 text-slate-400"></i>
                  ${getTitleStatusBadge(item.to_status)}
                </div>

                ${
                  item.notes
                    ? `
                      <p class="mt-3 whitespace-pre-line break-words text-xs leading-6 text-slate-600">
                        ${escapeHTML(item.notes)}
                      </p>
                    `
                    : ""
                }

                <p class="mt-3 text-[10px] text-slate-400">
                  ${formatDateTime(item.changed_at)}
                </p>
              </div>
            `,
          )
          .join("")}
      </div>
    </div>
  `;
}

// ======================================================
// BUKA EDITOR JUDUL
// ======================================================

function openTitleEditor(index) {
  if (!currentSubmission) return;

  const title = currentSubmission.titles[index];

  if (!title) return;

  const status = title.verification_status || "pending";

  if (title.is_final === true || !["revision", "rejected"].includes(status)) {
    alert("Judul ini tidak dapat diedit.");
    return;
  }

  editingTitleIndex = index;

  const isRejected = status === "rejected";

  titleEditorHeading.textContent = isRejected
    ? "Ganti Judul yang Ditolak"
    : "Edit Judul yang Perlu Revisi";

  titleEditorInformation.textContent = isRejected
    ? `Alternatif ${index + 1} sebelumnya ditolak. Masukkan judul pengganti beserta gambaran singkatnya. Judul baru akan menggunakan posisi alternatif yang sama dan diperiksa kembali oleh admin.`
    : `Alternatif ${index + 1} memerlukan revisi. Perbaiki judul dan gambaran singkat sesuai catatan admin, kemudian kirim kembali untuk diperiksa.`;

  editTitleName.value = title.title_name || "";
  editTitleDescription.value = title.description || "";

  const technologies = Array.isArray(title.technologies)
    ? title.technologies.join(", ")
    : title.technologies || "";

  editTitleTechnologies.value = technologies;

  titleEditorError.classList.add("hidden");
  titleEditorError.textContent = "";

  titleEditorModal.classList.remove("hidden");
  titleEditorModal.classList.add("flex");

  document.body.classList.add("overflow-hidden");

  refreshIcons();
}

// ======================================================
// TUTUP EDITOR
// ======================================================

function closeTitleEditor() {
  if (isSavingTitle) return;

  titleEditorModal?.classList.add("hidden");
  titleEditorModal?.classList.remove("flex");

  document.body.classList.remove("overflow-hidden");

  titleEditorForm?.reset();

  editingTitleIndex = null;

  titleEditorError?.classList.add("hidden");
}

// ======================================================
// SIMPAN EDIT / PENGGANTIAN JUDUL
// ======================================================

async function saveEditedTitle(event) {
  event.preventDefault();

  if (isSavingTitle || !currentSubmission || editingTitleIndex === null) {
    return;
  }

  const oldTitle = currentSubmission.titles[editingTitleIndex];

  if (!oldTitle) return;

  const oldStatus = oldTitle.verification_status || "pending";

  if (
    oldTitle.is_final === true ||
    !["revision", "rejected"].includes(oldStatus)
  ) {
    showTitleEditorError(
      "Judul ini sudah tidak dapat diedit. Silakan periksa kembali status pengajuan.",
    );
    return;
  }

  const titleName = editTitleName.value.trim();
  const description = editTitleDescription.value.trim();

  const technologies = editTitleTechnologies.value
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (!titleName || !description) {
    showTitleEditorError("Nama judul dan gambaran singkat wajib diisi.");
    return;
  }

  if (titleName.length < 5) {
    showTitleEditorError("Nama judul minimal terdiri dari 5 karakter.");
    return;
  }

  if (technologies.length === 0) {
    showTitleEditorError("Masukkan minimal satu teknologi yang digunakan.");
    return;
  }

  setSavingTitle(true);

  try {
    const updatedTitles = currentSubmission.titles.map((title, index) => {
      if (index !== editingTitleIndex) {
        return title;
      }

      return {
        ...title,

        title_name: titleName,
        description: description,

        // Mempertahankan struktur dokumen Firestore sebelumnya.
        background: "",
        objectives: "",

        technologies: technologies,

        verification_status: "pending",
        admin_notes: "",

        revision_count:
          (Number(title.revision_count) || 0) +
          (oldStatus === "revision" ? 1 : 0),

        is_final: false,
      };
    });

    if (updatedTitles.length !== 3) {
      throw new Error(
        "Jumlah alternatif judul tidak valid. Pengajuan harus memiliki tepat 3 alternatif.",
      );
    }

    const newSubmissionStatus = calculateSubmissionStatus(updatedTitles);

    const submissionRef = doc(db, "submissions", currentAccessCode);

    await updateDoc(submissionRef, {
      titles: updatedTitles,
      submission_status: newSubmissionStatus,
      updated_at: serverTimestamp(),
    });

    closeTitleEditor();

    await checkSubmissionStatus(currentAccessCode);

    alert(
      oldStatus === "rejected"
        ? "Judul pengganti berhasil dikirim. Silakan menunggu pemeriksaan admin."
        : "Perbaikan judul berhasil dikirim. Silakan menunggu pemeriksaan admin.",
    );
  } catch (error) {
    console.error("Gagal menyimpan judul:", error);

    let message =
      error.message || "Terjadi kesalahan ketika menyimpan perubahan judul.";

    if (error.code === "permission-denied") {
      message =
        "Perubahan ditolak oleh Firestore Rules. Pastikan aturan izin pengeditan mahasiswa sudah diperbarui dan di-deploy.";
    } else if (error.code === "unavailable") {
      message = "Koneksi Firebase bermasalah. Periksa koneksi internet Anda.";
    }

    showTitleEditorError(message);
  } finally {
    setSavingTitle(false);
  }
}

// ======================================================
// ERROR EDITOR
// ======================================================

function showTitleEditorError(message) {
  if (!titleEditorError) return;

  titleEditorError.textContent = message;
  titleEditorError.classList.remove("hidden");
}

// ======================================================
// STATUS TOMBOL SIMPAN
// ======================================================

function setSavingTitle(isSaving) {
  isSavingTitle = isSaving;

  if (!saveTitleEditorButton) return;

  saveTitleEditorButton.disabled = isSaving;

  saveTitleEditorButton.innerHTML = isSaving
    ? `
      <i data-lucide="loader-circle" class="h-4 w-4 animate-spin"></i>
      Menyimpan...
    `
    : `
      <i data-lucide="save" class="h-4 w-4"></i>
      Simpan Perubahan
    `;

  refreshIcons();
}

// ======================================================
// LOADING
// ======================================================

function setLoading(isLoading) {
  if (checkStatusButton) {
    checkStatusButton.disabled = isLoading;

    checkStatusButton.innerHTML = isLoading
      ? `
        <i data-lucide="loader-circle" class="h-4 w-4 animate-spin"></i>
        Memeriksa...
      `
      : `
        <i data-lucide="search" class="h-4 w-4"></i>
        Periksa Status Pengajuan
      `;
  }

  if (refreshResultButton) {
    refreshResultButton.disabled = isLoading;
    refreshResultButton.classList.toggle("opacity-50", isLoading);
  }

  refreshIcons();
}

// ======================================================
// ERROR FORM
// ======================================================

function showError(message) {
  if (!formError) return;

  formError.textContent = message;
  formError.classList.remove("hidden");
}

function hideError() {
  formError?.classList.add("hidden");
}

// ======================================================
// HELPER: SET TEXT
// ======================================================

function setText(element, value) {
  if (element) {
    element.textContent = value ?? "-";
  }
}

// ======================================================
// HELPER: SET HTML
// ======================================================

function setHTML(element, value) {
  if (element) {
    element.innerHTML = value;
  }
}

// ======================================================
// HELPER: ESCAPE HTML
// ======================================================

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

// ======================================================
// HELPER: CONVERT DATE
// ======================================================

function toDate(value) {
  if (!value) return null;

  if (typeof value.toDate === "function") {
    return value.toDate();
  }

  if (value instanceof Date) {
    return value;
  }

  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  return null;
}

// ======================================================
// FORMAT DATE
// ======================================================

function formatDate(value) {
  const date = toDate(value);

  if (!date) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

// ======================================================
// FORMAT DATE TIME
// ======================================================

function formatDateTime(value) {
  const date = toDate(value);

  if (!date) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// ======================================================
// REFRESH ICONS
// ======================================================

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}
