import { auth, db } from "../config/firebase.js";

import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  collection,
  getDocs,
  doc,
  getDoc,
  runTransaction,
  Timestamp,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// ======================================================
// DOM ELEMENT
// ======================================================

const adminName = document.getElementById("admin-name");
const adminEmail = document.getElementById("admin-email");
const adminAvatar = document.getElementById("admin-avatar");
const logoutButton = document.getElementById("logout-button");

const totalStat = document.getElementById("stat-total");
const pendingStat = document.getElementById("stat-pending");
const reviewingStat = document.getElementById("stat-reviewing");
const revisionStat = document.getElementById("stat-revision");
const approvedStat = document.getElementById("stat-approved");
const rejectedStat = document.getElementById("stat-rejected");

const searchInput = document.getElementById("search-submission");
const filterStatus = document.getElementById("filter-status");
const submissionsTableBody = document.getElementById("submissions-table-body");

const notification = document.getElementById("notification");

// Modal detail
const detailModal = document.getElementById("detail-modal");
const closeDetailModalButton = document.getElementById("close-detail-modal");
const closeDetailFooterButton = document.getElementById("close-detail-footer");
const detailLoading = document.getElementById("detail-loading");
const detailError = document.getElementById("detail-error");
const detailModalContent = document.getElementById("detail-modal-content");

const detailGroupName = document.getElementById("detail-group-name");
const detailSubmissionId = document.getElementById("detail-submission-id");
const detailSubmissionStatus = document.getElementById(
  "detail-submission-status",
);
const detailAttemptNumber = document.getElementById("detail-attempt-number");
const detailSubmittedAt = document.getElementById("detail-submitted-at");
const detailUpdatedAt = document.getElementById("detail-updated-at");
const detailTotalTitles = document.getElementById("detail-total-titles");

const detailCourseName = document.getElementById("detail-course-name");
const detailCourseCode = document.getElementById("detail-course-code");
const detailClassName = document.getElementById("detail-class-name");
const detailAcademicYear = document.getElementById("detail-academic-year");
const detailPeriodName = document.getElementById("detail-period-name");
const detailPeriodDate = document.getElementById("detail-period-date");

const detailMembersBody = document.getElementById("detail-members-body");
const detailTitlesContainer = document.getElementById(
  "detail-titles-container",
);

// Modal update status
const updateModal = document.getElementById("update-modal");
const closeUpdateModalButton = document.getElementById("close-update-modal");
const updateStatusForm = document.getElementById("update-status-form");

const updateSubmissionId = document.getElementById("update-submission-id");
const updateGroupName = document.getElementById("update-group-name");
const updateTitleIndex = document.getElementById("update-title-index");
const updateTitleName = document.getElementById("update-title-name");
const updateCurrentStatus = document.getElementById("update-current-status");
const updateTitleStatus = document.getElementById("update-title-status");
const updateAdminNotes = document.getElementById("update-admin-notes");

const updateFormError = document.getElementById("update-form-error");
const cancelUpdateModalButton = document.getElementById("cancel-update-modal");
const saveUpdateStatusButton = document.getElementById("save-update-status");

// ======================================================
// STATE
// ======================================================

let submissions = [];
let currentUpdateSubmission = null;
let currentAdmin = null;

// ======================================================
// AUTHENTICATION DAN ADMIN VALIDATION
// ======================================================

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

    if (
      adminData.role !== "admin" ||
      adminData.active !== true ||
      adminData.email !== user.email
    ) {
      await signOut(auth);
      window.location.href = "./login.html";
      return;
    }

    currentAdmin = {
      uid: user.uid,
      email: user.email,
      name: adminData.name || "Admin Utama",
    };

    // ==========================================
    // TAMPILKAN PROFIL ADMIN
    // ==========================================

    renderAdminProfile(adminData, user);

    // ==========================================
    // LOAD DATA PENGAJUAN
    // ==========================================

    await loadSubmissions();
  } catch (error) {
    console.error("Gagal memverifikasi admin:", error);

    showNotification(
      "Gagal memverifikasi akses admin.",
      "error",
    );
  }
});

// ======================================================
// RENDER PROFIL ADMIN
// ======================================================

function renderAdminProfile(adminData, user) {
  const name = String(adminData.name || "Admin Utama").trim();
  const email = user.email || adminData.email || "-";

  if (adminName) {
    adminName.textContent = name;
  }

  if (adminEmail) {
    adminEmail.textContent = email;
  }

  // Mengambil inisial pertama nama admin
  const initial = name.charAt(0).toUpperCase() || "A";

  if (adminAvatar) {
    adminAvatar.textContent = initial;
  }
}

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

// ======================================================
// LOAD DATA PENGAJUAN
// ======================================================

async function loadSubmissions() {
  if (!submissionsTableBody) return;

  submissionsTableBody.innerHTML = `
    <tr>
      <td colspan="8" class="px-6 py-10 text-center text-slate-500">
        <div class="flex flex-col items-center gap-2">
          <i data-lucide="loader-circle" class="h-6 w-6 animate-spin"></i>
          <span>Memuat data pengajuan...</span>
        </div>
      </td>
    </tr>
  `;

  refreshIcons();

  try {
    const snapshot = await getDocs(collection(db, "submissions"));

    submissions = snapshot.docs.map((item) => {
      const data = item.data();

      const titles = Array.isArray(data.titles) ? data.titles : [];

      return {
        id: item.id,
        ...data,
        members: Array.isArray(data.members) ? data.members : [],
        titles,

        // Hitung status berdasarkan kondisi aktual ketiga judul.
        submission_status: calculateSubmissionStatus(titles),
      };
    });

    submissions.sort(
      (a, b) => getTimestamp(b.submitted_at) - getTimestamp(a.submitted_at),
    );

    updateStatistics();
    renderSubmissions();
  } catch (error) {
    console.error("Gagal memuat pengajuan:", error);

    submissionsTableBody.innerHTML = `
      <tr>
        <td colspan="8" class="px-6 py-10 text-center text-red-500">
          Gagal memuat data pengajuan. Silakan muat ulang halaman.
        </td>
      </tr>
    `;

    showNotification("Gagal memuat data pengajuan.", "error");
  }
}

// ======================================================
// STATISTIK PENGAJUAN DAN JUMLAH JUDUL
// ======================================================

function updateStatistics() {
  // TOTAL PENGAJUAN
  // Menghitung jumlah dokumen pengajuan.
  const totalSubmissions = submissions.length;

  // MENGGABUNGKAN SELURUH JUDUL
  const allTitles = submissions.flatMap((submission) =>
    Array.isArray(submission.titles) ? submission.titles : [],
  );

  // MENGHITUNG JUMLAH JUDUL BERDASARKAN STATUS
  const countTitleStatus = (status) =>
    allTitles.filter((title) => title.verification_status === status).length;

  // MEMPERBARUI CARD
  if (totalStat) {
    totalStat.textContent = totalSubmissions;
  }

  if (pendingStat) {
    pendingStat.textContent = countTitleStatus("pending");
  }

  if (reviewingStat) {
    reviewingStat.textContent = countTitleStatus("reviewing");
  }

  if (revisionStat) {
    revisionStat.textContent = countTitleStatus("revision");
  }

  if (approvedStat) {
    approvedStat.textContent = countTitleStatus("approved");
  }

  if (rejectedStat) {
    rejectedStat.textContent = countTitleStatus("rejected");
  }
}

// ======================================================
// RENDER TABEL PENGAJUAN
// ======================================================

function renderSubmissions() {
  if (!submissionsTableBody) return;

  const keyword = (searchInput?.value || "").toLowerCase().trim();
  const selectedStatus = filterStatus?.value || "all";

  const filtered = submissions.filter((item) => {
    const course = item.course_snapshot || {};
    const classData = item.class_snapshot || {};
    const period = item.period_snapshot || {};

    const memberText = item.members
      .map((member) => `${member.name || ""} ${member.nim || ""}`)
      .join(" ");

    const titleText = item.titles
      .map((title) => title.title_name || "")
      .join(" ");

    const searchableText = [
      item.group_name || "",
      course.course_name || "",
      course.course_code || "",
      classData.class_name || "",
      period.period_name || "",
      memberText,
      titleText,
      item.id,
    ]
      .join(" ")
      .toLowerCase();

    const matchesKeyword = searchableText.includes(keyword);

    const matchesStatus =
      selectedStatus === "all" || item.submission_status === selectedStatus;

    return matchesKeyword && matchesStatus;
  });

  if (filtered.length === 0) {
    submissionsTableBody.innerHTML = `
      <tr>
        <td colspan="8" class="px-6 py-12 text-center">
          <div class="flex flex-col items-center gap-2 text-slate-400">
            <i data-lucide="inbox" class="h-10 w-10"></i>
            <p class="font-medium text-slate-600">
              Tidak ada data pengajuan
            </p>
            <p class="text-sm">
              Data yang sesuai dengan pencarian tidak ditemukan.
            </p>
          </div>
        </td>
      </tr>
    `;

    refreshIcons();
    return;
  }

  submissionsTableBody.innerHTML = filtered
    .map((item, index) => {
      const course = item.course_snapshot || {};
      const classData = item.class_snapshot || {};
      const period = item.period_snapshot || {};

      return `
        <tr class="border-b border-slate-100 transition hover:bg-blue-50/40">
          <td class="whitespace-nowrap px-5 py-4 text-sm text-slate-500">
            ${index + 1}
          </td>

          <td class="px-5 py-4">
            <p class="font-semibold text-slate-800">
              ${escapeHTML(item.group_name || "-")}
            </p>
            <p class="mt-1 text-xs text-slate-400">
              ${item.members.length} anggota
            </p>
          </td>

          <td class="px-5 py-4">
            <p class="text-sm font-medium text-slate-700">
              ${escapeHTML(course.course_name || "-")}
            </p>
            <p class="mt-1 text-xs text-slate-400">
              ${escapeHTML(course.course_code || "-")}
            </p>
          </td>

          <td class="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
            ${escapeHTML(classData.class_name || "-")}
          </td>

          <td class="px-5 py-4 text-sm text-slate-600">
            ${escapeHTML(period.period_name || "-")}
          </td>

          <td class="whitespace-nowrap px-5 py-4 text-sm text-slate-500">
            ${formatDate(item.submitted_at)}
          </td>

          <td class="whitespace-nowrap px-5 py-4">
            ${getStatusBadge(item.submission_status)}
          </td>

          <td class="whitespace-nowrap px-5 py-4">
            <div class="flex items-center justify-center gap-2">
              <button
                type="button"
                data-action="detail"
                data-id="${escapeHTML(item.id)}"
                title="Lihat detail"
                class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
              >
                <i data-lucide="eye" class="h-4 w-4"></i>
              </button>

              <button
                type="button"
                data-action="update"
                data-id="${escapeHTML(item.id)}"
                title="Perbarui status judul"
                class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
              >
                <i data-lucide="clipboard-check" class="h-4 w-4"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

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
    label: status || "Tidak diketahui",
    icon: "help-circle",
    className: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };

  return `
    <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ring-1 ring-inset ${item.className}">
      <i data-lucide="${item.icon}" class="h-3.5 w-3.5"></i>
      ${escapeHTML(item.label)}
    </span>
  `;
}

// ======================================================
// STATUS BADGE JUDUL
// ======================================================

function getTitleStatusBadge(status) {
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
    label: status || "Belum ditentukan",
    icon: "help-circle",
    className: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };

  return `
    <span class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold ring-1 ring-inset ${item.className}">
      <i data-lucide="${item.icon}" class="h-3.5 w-3.5"></i>
      ${escapeHTML(item.label)}
    </span>
  `;
}

// ======================================================
// EVENT TABEL: DETAIL DAN UPDATE STATUS
// ======================================================

submissionsTableBody?.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");

  if (!button) return;

  const action = button.dataset.action;
  const submissionId = button.dataset.id;

  if (!submissionId) return;

  if (action === "detail") {
    await openDetailModal(submissionId);
  }

  if (action === "update") {
    await openUpdateModal(submissionId);
  }
});

// ======================================================
// MODAL DETAIL PENGAJUAN
// ======================================================

async function openDetailModal(submissionId) {
  if (!detailModal) return;

  detailModal.classList.remove("hidden");
  detailModal.classList.add("flex");

  document.body.classList.add("overflow-hidden");

  detailLoading?.classList.remove("hidden");
  detailError?.classList.add("hidden");
  detailModalContent?.classList.add("hidden");

  try {
    const submissionRef = doc(db, "submissions", submissionId);
    const snapshot = await getDoc(submissionRef);

    if (!snapshot.exists()) {
      throw new Error("Data pengajuan tidak ditemukan.");
    }

    const data = snapshot.data();

    renderSubmissionDetail({
      id: snapshot.id,
      ...data,
      members: Array.isArray(data.members) ? data.members : [],
      titles: Array.isArray(data.titles) ? data.titles : [],
    });

    detailModalContent?.classList.remove("hidden");
  } catch (error) {
    console.error("Gagal membuka detail:", error);

    if (detailError) {
      detailError.textContent =
        error.message || "Gagal memuat detail pengajuan.";
      detailError.classList.remove("hidden");
    }
  } finally {
    detailLoading?.classList.add("hidden");
  }
}

// ======================================================
// RENDER INFORMASI DETAIL
// ======================================================

function renderSubmissionDetail(data) {
  const course = data.course_snapshot || {};
  const classData = data.class_snapshot || {};
  const period = data.period_snapshot || {};

  setText(detailGroupName, data.group_name || "-");
  setText(detailSubmissionId, data.id || "-");

  // Status keseluruhan menggunakan badge.
  if (detailSubmissionStatus) {
    const currentStatus = calculateSubmissionStatus(data.titles);

    detailSubmissionStatus.innerHTML = getStatusBadge(currentStatus);
  }

  setText(detailAttemptNumber, data.attempt_number || 1);
  setText(detailSubmittedAt, formatDateTime(data.submitted_at));
  setText(detailUpdatedAt, formatDateTime(data.updated_at));
  setText(detailTotalTitles, data.titles.length);

  setText(detailCourseName, course.course_name || "-");
  setText(detailCourseCode, course.course_code || "-");
  setText(detailClassName, classData.class_name || "-");
  setText(detailAcademicYear, classData.academic_year || "-");
  setText(detailPeriodName, period.period_name || "-");

  const periodStart = period.start_date ? formatDate(period.start_date) : "-";

  const periodEnd = period.end_date ? formatDate(period.end_date) : "-";

  setText(detailPeriodDate, `${periodStart} - ${periodEnd}`);

  renderMembers(data.members);
  renderTitles(data.titles);

  refreshIcons();
}

// ======================================================
// RENDER ANGGOTA KELOMPOK
// Prodi dihapus: hanya No, Nama, NIM, Peran.
// ======================================================

function renderMembers(members) {
  if (!detailMembersBody) return;

  if (!members.length) {
    detailMembersBody.innerHTML = `
      <tr>
        <td colspan="4" class="px-4 py-8 text-center">
          <div class="flex flex-col items-center gap-2 text-slate-400">
            <i data-lucide="users" class="h-8 w-8"></i>
            <span class="text-xs">Belum ada data anggota.</span>
          </div>
        </td>
      </tr>
    `;

    refreshIcons();
    return;
  }

  detailMembersBody.innerHTML = members
    .map((member, index) => {
      const isLeader =
        String(member.role || "").toLowerCase() === "ketua" || index === 0;

      return `
        <tr class="transition hover:bg-slate-50">
          <td class="px-4 py-4 text-xs text-slate-400">
            ${index + 1}
          </td>

          <td class="px-4 py-4">
            <div class="flex items-center gap-3">
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                isLeader
                  ? "bg-blue-100 text-blue-700"
                  : "bg-slate-100 text-slate-600"
              }">
                <i data-lucide="${isLeader ? "crown" : "user"}" class="h-4 w-4"></i>
              </div>

              <div>
                <p class="text-xs font-semibold text-slate-800">
                  ${escapeHTML(member.name || "-")}
                </p>

                ${
                  isLeader
                    ? `<span class="mt-1 inline-block text-[10px] font-medium text-blue-600">Ketua Kelompok</span>`
                    : ""
                }
              </div>
            </div>
          </td>

          <td class="px-4 py-4">
            <span class="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-600">
              ${escapeHTML(member.nim || "-")}
            </span>
          </td>

          <td class="px-4 py-4">
            ${
              isLeader
                ? `<span class="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-[10px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20">Ketua</span>`
                : `<span class="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-[10px] font-semibold text-slate-600">Anggota</span>`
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
  if (!detailTitlesContainer) return;

  if (!titles.length) {
    detailTitlesContainer.innerHTML = `
      <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
        <i data-lucide="file-question" class="mx-auto h-9 w-9 text-slate-300"></i>
        <p class="mt-3 text-sm font-medium text-slate-600">
          Belum ada alternatif judul
        </p>
      </div>
    `;

    refreshIcons();
    return;
  }

  detailTitlesContainer.innerHTML = titles
    .map((title, index) => {
      const isFinal = title.is_final === true;

      return `
        <article class="overflow-hidden rounded-2xl border ${
          isFinal
            ? "border-emerald-200 bg-emerald-50/30"
            : "border-slate-200 bg-white"
        } shadow-sm transition hover:shadow-md">

          <!-- HEADER KARTU -->
          <div class="flex flex-wrap items-center justify-between gap-3 border-b ${
            isFinal
              ? "border-emerald-100 bg-emerald-50/70"
              : "border-slate-100 bg-slate-50/70"
          } px-5 py-4">

            <div class="flex items-center gap-3">
              <div class="flex h-9 w-9 items-center justify-center rounded-xl ${
                isFinal
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-blue-100 text-blue-700"
              }">
                <i data-lucide="file-text" class="h-4 w-4"></i>
              </div>

              <div>
                <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Alternatif Judul
                </p>
                <p class="text-sm font-bold text-slate-800">
                  Pilihan ${index + 1}
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              ${getTitleStatusBadge(title.verification_status)}

              ${
                isFinal
                  ? `
                    <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white">
                      <i data-lucide="award" class="h-3.5 w-3.5"></i>
                      Judul Final
                    </span>
                  `
                  : ""
              }
            </div>
          </div>

          <!-- ISI KARTU -->
          <div class="space-y-5 p-5">

            <div>
              <p class="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Nama Judul
              </p>

              <h4 class="text-sm font-bold leading-relaxed text-slate-800 sm:text-base">
                ${escapeHTML(title.title_name || "-")}
              </h4>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div class="flex items-center gap-2 text-slate-400">
                  <i data-lucide="list-ordered" class="h-4 w-4"></i>
                  <p class="text-[10px] font-medium">Prioritas</p>
                </div>

                <p class="mt-2 text-xs font-semibold text-slate-700">
                  ${escapeHTML(formatDetailPriority(title.priority))}
                </p>
              </div>

              <div class="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div class="flex items-center gap-2 text-slate-400">
                  <i data-lucide="refresh-cw" class="h-4 w-4"></i>
                  <p class="text-[10px] font-medium">Jumlah Revisi</p>
                </div>

                <p class="mt-2 text-xs font-semibold text-slate-700">
                  ${Number(title.revision_count || 0)} kali
                </p>
              </div>
            </div>

            ${renderDetailField("Gambaran Singkat", title.description)}
            ${renderDetailField("Latar Belakang", title.background)}
            ${renderDetailField("Tujuan", title.objectives)}
            ${renderDetailTags("Teknologi yang Digunakan", title.technologies)}

            ${
              title.admin_notes
                ? `
                  <div class="rounded-xl border border-orange-200 bg-orange-50 p-4">
                    <div class="flex items-center gap-2">
                      <i data-lucide="message-square-text" class="h-4 w-4 text-orange-600"></i>
                      <p class="text-xs font-bold text-orange-800">
                        Catatan Admin
                      </p>
                    </div>

                    <p class="mt-2 whitespace-pre-line text-xs leading-relaxed text-orange-800">
                      ${escapeHTML(title.admin_notes)}
                    </p>
                  </div>
                `
                : ""
            }

            ${renderTitleHistory(title.status_history)}
          </div>
        </article>
      `;
    })
    .join("");

  refreshIcons();
}

// ======================================================
// FIELD DETAIL
// ======================================================

function renderDetailField(label, value) {
  if (!value) return "";

  return `
    <div class="rounded-xl border border-slate-100 p-4">
      <p class="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        ${escapeHTML(label)}
      </p>

      <p class="whitespace-pre-line text-xs leading-7 text-slate-700">
        ${escapeHTML(value)}
      </p>
    </div>
  `;
}

// ======================================================
// TEKNOLOGI / TAG
// ======================================================

function renderDetailTags(label, values) {
  if (!Array.isArray(values) || values.length === 0) return "";

  return `
    <div class="rounded-xl border border-slate-100 p-4">
      <p class="mb-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        ${escapeHTML(label)}
      </p>

      <div class="flex flex-wrap gap-2">
        ${values
          .map(
            (value) => `
              <span class="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-2 text-[11px] font-medium text-blue-700">
                <i data-lucide="code-2" class="h-3 w-3"></i>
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
// RIWAYAT STATUS DENGAN BADGE
// ======================================================

function renderTitleHistory(history) {
  if (!Array.isArray(history) || history.length === 0) {
    return "";
  }

  return `
    <div class="border-t border-slate-100 pt-5">
      <div class="mb-4 flex items-center gap-2">
        <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
          <i data-lucide="history" class="h-4 w-4"></i>
        </div>

        <div>
          <p class="text-xs font-bold text-slate-800">
            Riwayat Perubahan Status
          </p>
          <p class="text-[10px] text-slate-400">
            Catatan aktivitas peninjauan judul
          </p>
        </div>
      </div>

      <div class="space-y-4">
        ${history
          .slice()
          .reverse()
          .map((item) => {
            return `
              <div class="relative rounded-xl border border-slate-100 bg-slate-50 p-4">
                <div class="flex flex-wrap items-center gap-2">
                  ${getHistoryStatusBadge(item.from_status, "Sebelumnya")}

                  <i data-lucide="arrow-right" class="h-3.5 w-3.5 text-slate-400"></i>

                  ${getHistoryStatusBadge(item.to_status, "Menjadi")}
                </div>

                ${
                  item.notes
                    ? `
                      <div class="mt-3 rounded-lg bg-white p-3">
                        <p class="whitespace-pre-line text-xs leading-relaxed text-slate-600">
                          ${escapeHTML(item.notes)}
                        </p>
                      </div>
                    `
                    : ""
                }

                <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-slate-400">
                  <span class="inline-flex items-center gap-1.5">
                    <i data-lucide="user-round" class="h-3 w-3"></i>
                    ${escapeHTML(item.changed_by_email || "Admin")}
                  </span>

                  <span class="inline-flex items-center gap-1.5">
                    <i data-lucide="calendar-clock" class="h-3 w-3"></i>
                    ${formatDateTime(item.changed_at)}
                  </span>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function getHistoryStatusBadge(status, prefix) {
  return `
    <div class="flex flex-col gap-1">
      <span class="text-[9px] font-medium uppercase tracking-wide text-slate-400">
        ${escapeHTML(prefix)}
      </span>
      ${getTitleStatusBadge(status)}
    </div>
  `;
}

function formatDetailPriority(priority) {
  const priorities = {
    1: "Prioritas 1",
    2: "Prioritas 2",
    3: "Prioritas 3",
  };

  return priorities[priority] || priority || "-";
}

// ======================================================
// TUTUP MODAL DETAIL
// ======================================================

function closeDetailModal() {
  detailModal?.classList.add("hidden");
  detailModal?.classList.remove("flex");

  unlockBodyScrollIfNoModal();
}

closeDetailModalButton?.addEventListener("click", closeDetailModal);
closeDetailFooterButton?.addEventListener("click", closeDetailModal);

// ======================================================
// MODAL UPDATE STATUS JUDUL
// ======================================================

async function openUpdateModal(submissionId) {
  if (!updateModal) {
    showNotification("Modal pembaruan status belum tersedia di HTML.", "error");
    return;
  }

  try {
    const submissionRef = doc(db, "submissions", submissionId);
    const snapshot = await getDoc(submissionRef);

    if (!snapshot.exists()) {
      throw new Error("Data pengajuan tidak ditemukan.");
    }

    const data = snapshot.data();

    currentUpdateSubmission = {
      id: snapshot.id,
      ...data,
      titles: Array.isArray(data.titles) ? data.titles : [],
    };

    if (currentUpdateSubmission.titles.length === 0) {
      throw new Error("Pengajuan ini belum memiliki alternatif judul.");
    }

    updateSubmissionId.value = snapshot.id;
    updateGroupName.value = data.group_name || "-";

    updateTitleIndex.innerHTML = currentUpdateSubmission.titles
      .map(
        (title, index) => `
          <option value="${index}">
            Alternatif ${index + 1} - ${escapeHTML(title.title_name || "Tanpa Judul")}
          </option>
        `,
      )
      .join("");

    updateFormError?.classList.add("hidden");

    renderSelectedUpdateTitle();

    updateModal.classList.remove("hidden");
    updateModal.classList.add("flex");

    document.body.classList.add("overflow-hidden");
  } catch (error) {
    console.error("Gagal membuka modal update:", error);

    showNotification(
      error.message || "Gagal membuka pembaruan status.",
      "error",
    );
  }
}

// ======================================================
// TAMPILKAN JUDUL YANG DIPILIH
// ======================================================

function renderSelectedUpdateTitle() {
  if (!currentUpdateSubmission || !updateTitleIndex) return;

  const index = Number(updateTitleIndex.value);
  const title = currentUpdateSubmission.titles[index];

  if (!title) return;

  const currentStatus = title.verification_status || "pending";

  updateTitleName.value = title.title_name || "";
  updateCurrentStatus.value = getStatusLabel(currentStatus);
  updateTitleStatus.value = currentStatus;
  updateAdminNotes.value = title.admin_notes || "";

  updateFormError?.classList.add("hidden");
}

updateTitleIndex?.addEventListener("change", renderSelectedUpdateTitle);

// ======================================================
// LABEL STATUS
// ======================================================

function getStatusLabel(status) {
  const labels = {
    pending: "Menunggu",
    reviewing: "Sedang Ditinjau",
    revision: "Perlu Revisi",
    approved: "Disetujui",
    rejected: "Ditolak",
  };

  return labels[status] || status || "Tidak diketahui";
}

// ======================================================
// HITUNG STATUS KESELURUHAN
// ======================================================

function calculateSubmissionStatus(titles) {
  if (!Array.isArray(titles) || titles.length === 0) {
    return "pending";
  }

  // Jika ada judul yang ditetapkan sebagai judul final.
  if (titles.some((title) => title.is_final === true)) {
    return "approved";
  }

  const statuses = titles.map(
    (title) => title.verification_status || "pending",
  );

  // Semua judul ditolak.
  if (statuses.every((status) => status === "rejected")) {
    return "rejected";
  }

  // Minimal satu judul memerlukan revisi.
  if (statuses.includes("revision")) {
    return "revision";
  }

  // Minimal satu judul sedang ditinjau.
  if (statuses.includes("reviewing")) {
    return "reviewing";
  }

  // Selain kondisi di atas, pengajuan masih menunggu.
  return "pending";
}

// ======================================================
// SIMPAN PEMBARUAN STATUS
// ======================================================

updateStatusForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentAdmin) {
    showNotification("Sesi admin tidak ditemukan.", "error");
    return;
  }

  const submissionId = updateSubmissionId.value;
  const selectedIndex = Number(updateTitleIndex.value);
  const newStatus = updateTitleStatus.value;
  const notes = updateAdminNotes.value.trim();

  const allowedStatuses = [
    "pending",
    "reviewing",
    "revision",
    "rejected",
    "approved",
  ];

  if (!allowedStatuses.includes(newStatus)) {
    showUpdateError("Status yang dipilih tidak valid.");
    return;
  }

  if (["revision", "rejected"].includes(newStatus) && notes.length < 3) {
    showUpdateError(
      "Catatan admin wajib diisi untuk status revisi atau ditolak.",
    );
    return;
  }

  if (
    newStatus === "approved" &&
    !confirm(
      "Tetapkan alternatif judul ini sebagai judul final? Judul final sebelumnya, jika ada, akan dibatalkan.",
    )
  ) {
    return;
  }

  const originalButtonContent = saveUpdateStatusButton?.innerHTML;

  if (saveUpdateStatusButton) {
    saveUpdateStatusButton.disabled = true;
    saveUpdateStatusButton.innerHTML = `
      <i data-lucide="loader-circle" class="h-4 w-4 animate-spin"></i>
      Menyimpan...
    `;
    refreshIcons();
  }

  try {
    const submissionRef = doc(db, "submissions", submissionId);

    await runTransaction(db, async (transaction) => {
      const submissionSnapshot = await transaction.get(submissionRef);

      if (!submissionSnapshot.exists()) {
        throw new Error("Data pengajuan tidak ditemukan.");
      }

      const submissionData = submissionSnapshot.data();

      const titles = Array.isArray(submissionData.titles)
        ? submissionData.titles.map((title) => ({
            ...title,
            status_history: Array.isArray(title.status_history)
              ? [...title.status_history]
              : [],
          }))
        : [];

      if (!titles[selectedIndex]) {
        throw new Error("Alternatif judul tidak ditemukan.");
      }

      const selectedTitle = titles[selectedIndex];
      const previousStatus = selectedTitle.verification_status || "pending";

      const now = Timestamp.now();

      // Batalkan judul final sebelumnya jika ada.
      if (newStatus === "approved") {
        titles.forEach((title, index) => {
          if (index === selectedIndex) return;

          if (title.is_final === true) {
            const oldStatus = title.verification_status || "approved";

            title.is_final = false;

            if (oldStatus === "approved") {
              title.verification_status = "reviewing";

              title.status_history.push({
                from_status: oldStatus,
                to_status: "reviewing",
                notes:
                  "Penetapan judul final dialihkan ke alternatif judul lain.",
                changed_by: currentAdmin.uid,
                changed_by_email: currentAdmin.email,
                changed_at: now,
              });
            }
          }
        });
      }

      selectedTitle.verification_status = newStatus;
      selectedTitle.admin_notes = notes;
      selectedTitle.is_final = newStatus === "approved";

      if (newStatus === "revision" && previousStatus !== "revision") {
        selectedTitle.revision_count =
          Number(selectedTitle.revision_count || 0) + 1;
      }

      if (previousStatus !== newStatus || notes) {
        selectedTitle.status_history.push({
          from_status: previousStatus,
          to_status: newStatus,
          notes,
          changed_by: currentAdmin.uid,
          changed_by_email: currentAdmin.email,
          changed_at: now,
        });
      }

      const submissionStatus = calculateSubmissionStatus(titles);

      transaction.update(submissionRef, {
        titles,
        submission_status: submissionStatus,
        updated_at: serverTimestamp(),
      });
    });

    closeUpdateModal();

    showNotification("Status alternatif judul berhasil diperbarui.", "success");

    await loadSubmissions();
  } catch (error) {
    console.error("Gagal memperbarui status:", error);

    showUpdateError(error.message || "Gagal menyimpan perubahan status.");
    showNotification("Gagal memperbarui status judul.", "error");
  } finally {
    if (saveUpdateStatusButton) {
      saveUpdateStatusButton.disabled = false;
      saveUpdateStatusButton.innerHTML =
        originalButtonContent || "Simpan Perubahan";
      refreshIcons();
    }
  }
});

// ======================================================
// VALIDASI DAN ERROR MODAL UPDATE
// ======================================================

function showUpdateError(message) {
  if (!updateFormError) {
    showNotification(message, "error");
    return;
  }

  updateFormError.textContent = message;
  updateFormError.classList.remove("hidden");
}

// ======================================================
// TUTUP MODAL UPDATE
// ======================================================

function closeUpdateModal() {
  updateModal?.classList.add("hidden");
  updateModal?.classList.remove("flex");

  currentUpdateSubmission = null;
  updateStatusForm?.reset();

  updateFormError?.classList.add("hidden");

  unlockBodyScrollIfNoModal();
}

closeUpdateModalButton?.addEventListener("click", closeUpdateModal);
cancelUpdateModalButton?.addEventListener("click", closeUpdateModal);

// ======================================================
// PENCARIAN DAN FILTER
// ======================================================

searchInput?.addEventListener("input", renderSubmissions);
filterStatus?.addEventListener("change", renderSubmissions);

// ======================================================
// NOTIFICATION
// ======================================================

function showNotification(message, type = "success") {
  if (!notification) {
    console.log(message);
    return;
  }

  const isError = type === "error";

  notification.className = `
    fixed bottom-5 right-5 z-[100]
    flex max-w-sm items-center gap-3
    rounded-xl px-5 py-4 shadow-lg
    ${isError ? "bg-red-600 text-white" : "bg-emerald-600 text-white"}
  `;

  notification.innerHTML = `
    <i data-lucide="${isError ? "alert-circle" : "check-circle"}"
       class="h-5 w-5 shrink-0"></i>

    <span class="text-sm font-medium">
      ${escapeHTML(message)}
    </span>
  `;

  notification.classList.remove("hidden");
  refreshIcons();

  window.clearTimeout(notification.hideTimer);

  notification.hideTimer = window.setTimeout(() => {
    notification.classList.add("hidden");
  }, 3500);
}

// ======================================================
// BODY SCROLL
// ======================================================

function unlockBodyScrollIfNoModal() {
  const detailOpen = detailModal && !detailModal.classList.contains("hidden");

  const updateOpen = updateModal && !updateModal.classList.contains("hidden");

  const sidebarOpen =
    document.getElementById("sidebar") &&
    !document.getElementById("sidebar").classList.contains("-translate-x-full");

  if (!detailOpen && !updateOpen && !sidebarOpen) {
    document.body.classList.remove("overflow-hidden");
  }
}

// ======================================================
// HELPER
// ======================================================

function setText(element, value) {
  if (element) {
    element.textContent = value ?? "-";
  }
}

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

function getTimestamp(value) {
  if (!value) return 0;

  if (typeof value.toMillis === "function") {
    return value.toMillis();
  }

  if (typeof value.toDate === "function") {
    return value.toDate().getTime();
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  return 0;
}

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

function formatDate(value) {
  const date = toDate(value);

  if (!date) return "-";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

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

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// ======================================================
// ESCAPE KEY UNTUK MODAL
// ======================================================

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;

  if (updateModal && !updateModal.classList.contains("hidden")) {
    closeUpdateModal();
    return;
  }

  if (detailModal && !detailModal.classList.contains("hidden")) {
    closeDetailModal();
  }
});
