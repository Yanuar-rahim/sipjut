import { auth, db } from "../config/firebase.js";

import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  collection,
  doc,
  getDoc,
  getDocs,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// ======================================================
// DOM ELEMENT
// ======================================================

const adminName = document.getElementById("admin-name");
const adminEmail = document.getElementById("admin-email");
const adminAvatar = document.getElementById("admin-avatar");
const logoutButton = document.getElementById("logout-button");

const reportTotal = document.getElementById("report-total");
const reportPending = document.getElementById("report-pending");
const reportReviewing = document.getElementById("report-reviewing");
const reportRevision = document.getElementById("report-revision");
const reportApproved = document.getElementById("report-approved");
const reportRejected = document.getElementById("report-rejected");

const filterPeriod = document.getElementById("filter-period");
const filterCourse = document.getElementById("filter-course");
const filterClass = document.getElementById("filter-class");
const filterStatus = document.getElementById("filter-status");

const applyFilterButton = document.getElementById("apply-filter-button");
const resetFilterButton = document.getElementById("reset-filter-button");

const exportCsvButton = document.getElementById("export-csv-button");
const printReportButton = document.getElementById("print-report-button");

const reportsTableBody = document.getElementById("reports-table-body");
const reportRowCount = document.getElementById("report-row-count");
const notification = document.getElementById("notification");

// ======================================================
// STATE
// ======================================================

let allReports = [];
let filteredReports = [];

let periodsData = [];
let coursesData = [];
let classesData = [];

let notificationTimer = null;
let isLoggingOut = false;

// ======================================================
// CONSTANT
// ======================================================

const STATUS_LABELS = {
  pending: "Menunggu",
  reviewing: "Sedang Ditinjau",
  revision: "Perlu Revisi",
  approved: "Disetujui",
  rejected: "Ditolak",
};

const STATUS_CLASSES = {
  pending: "bg-amber-50 text-amber-700",
  reviewing: "bg-indigo-50 text-indigo-700",
  revision: "bg-orange-50 text-orange-700",
  approved: "bg-green-50 text-green-700",
  rejected: "bg-red-50 text-red-700",
};

// ======================================================
// HELPER
// ======================================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[char];
  });
}

function showNotification(message, type = "success") {
  if (!notification) return;

  clearTimeout(notificationTimer);

  notification.className =
    "fixed bottom-5 right-5 z-[70] max-w-sm rounded-xl px-5 py-4 text-xs shadow-lg";

  if (type === "error") {
    notification.classList.add("bg-red-600", "text-white");
  } else if (type === "warning") {
    notification.classList.add("bg-amber-500", "text-white");
  } else {
    notification.classList.add("bg-green-600", "text-white");
  }

  notification.textContent = message;

  notificationTimer = setTimeout(() => {
    notification.classList.add("hidden");
  }, 3500);
}

function formatDate(value) {
  if (!value) return "-";

  let date;

  if (value?.toDate && typeof value.toDate === "function") {
    date = value.toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string" || typeof value === "number") {
    date = new Date(value);
  } else if (typeof value?.seconds === "number") {
    date = new Date(value.seconds * 1000);
  }

  if (!date || Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatDateForCSV(value) {
  if (!value) return "";

  let date;

  if (value?.toDate && typeof value.toDate === "function") {
    date = value.toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string" || typeof value === "number") {
    date = new Date(value);
  } else if (typeof value?.seconds === "number") {
    date = new Date(value.seconds * 1000);
  }

  if (!date || Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function normalizeStatus(status) {
  return String(status ?? "")
    .toLowerCase()
    .trim();
}

function getTitleStatus(title) {
  return normalizeStatus(
    title?.verification_status || title?.status || "pending",
  );
}

// ======================================================
// STATUS PENGAJUAN KELOMPOK
// ======================================================

function calculateSubmissionStatus(submission) {
  const titles = Array.isArray(submission.titles) ? submission.titles : [];

  if (titles.some((title) => title?.is_final === true)) {
    return "approved";
  }

  if (
    titles.length > 0 &&
    titles.every((title) => getTitleStatus(title) === "rejected")
  ) {
    return "rejected";
  }

  if (titles.some((title) => getTitleStatus(title) === "revision")) {
    return "revision";
  }

  if (titles.some((title) => getTitleStatus(title) === "reviewing")) {
    return "reviewing";
  }

  // Fallback apabila dokumen belum memiliki array titles.
  const storedStatus = normalizeStatus(submission.submission_status);

  if (
    ["pending", "reviewing", "revision", "approved", "rejected"].includes(
      storedStatus,
    )
  ) {
    return storedStatus;
  }

  return "pending";
}

// ======================================================
// GET KETUA KELOMPOK
// ======================================================

function getLeader(submission) {
  const members = Array.isArray(submission.members) ? submission.members : [];

  if (members.length === 0) {
    return {
      name: "-",
      nim: "-",
    };
  }

  const leader = members.find((member) => {
    const role = normalizeStatus(member.role);

    return role === "ketua" || role === "leader" || role.includes("ketua");
  });

  const selectedLeader = leader || members[0];

  return {
    name: selectedLeader.name || "-",
    nim: selectedLeader.nim || "-",
  };
}

// ======================================================
// GET REFERENCE DATA
// ======================================================

function getReferenceName(snapshot, reference, field) {
  if (snapshot?.[field]) {
    return snapshot[field];
  }

  if (reference?.[field]) {
    return reference[field];
  }

  return "-";
}

function getReferenceById(data, id) {
  if (!id) return null;

  return data.find((item) => item.id === id) || null;
}

// ======================================================
// BUILD REPORT DATA
// ======================================================

function buildReport(submission) {
  const course =
    submission.course_snapshot ||
    getReferenceById(coursesData, submission.course_id || submission.courseId);

  const classInfo =
    submission.class_snapshot ||
    getReferenceById(classesData, submission.class_id || submission.classId);

  const period =
    submission.period_snapshot ||
    getReferenceById(periodsData, submission.period_id || submission.periodId);

  const leader = getLeader(submission);

  return {
    id: submission.id,

    groupName: submission.group_name || "-",

    leaderName: leader.name,
    leaderNim: leader.nim,

    courseName: getReferenceName(
      submission.course_snapshot,
      course,
      "course_name",
    ),

    courseCode: getReferenceName(
      submission.course_snapshot,
      course,
      "course_code",
    ),

    className: getReferenceName(
      submission.class_snapshot,
      classInfo,
      "class_name",
    ),

    academicYear:
      submission.class_snapshot?.academic_year ||
      classInfo?.academic_year ||
      "",

    periodName: getReferenceName(
      submission.period_snapshot,
      period,
      "period_name",
    ),

    status: calculateSubmissionStatus(submission),

    submittedAt: submission.submitted_at || null,

    titles: Array.isArray(submission.titles) ? submission.titles : [],

    originalData: submission,
  };
}

// ======================================================
// LOAD ADMIN PROFILE
// ======================================================

async function loadAdminProfile(user) {
  const adminRef = doc(db, "admins", user.uid);
  const adminSnapshot = await getDoc(adminRef);

  if (!adminSnapshot.exists()) {
    throw new Error("Akun tidak terdaftar sebagai Admin Utama.");
  }

  const adminData = adminSnapshot.data();

  if (adminData.active === false) {
    throw new Error("Akun administrator sedang dinonaktifkan.");
  }

  const role = normalizeStatus(adminData.role);

  if (role && !["admin", "admin_utama"].includes(role)) {
    throw new Error("Akun tidak memiliki hak akses administrator.");
  }

  const name =
    adminData.name || adminData.full_name || user.displayName || "Admin Utama";

  const email = adminData.email || user.email || "Administrator";

  adminName.textContent = name;
  adminEmail.textContent = email;
  adminAvatar.textContent = name.charAt(0).toUpperCase();
}

// ======================================================
// LOAD REFERENCE COLLECTIONS
// ======================================================

async function loadReferenceData() {
  const [periodsSnapshot, coursesSnapshot, classesSnapshot] = await Promise.all(
    [
      getDocs(collection(db, "periods")),
      getDocs(collection(db, "courses")),
      getDocs(collection(db, "classes")),
    ],
  );

  periodsData = periodsSnapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
  }));

  coursesData = coursesSnapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
  }));

  classesData = classesSnapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
  }));

  populateFilterOptions();
}

// ======================================================
// POPULATE FILTER OPTIONS
// ======================================================

function populateSelect(selectElement, data, labelField, defaultLabel) {
  if (!selectElement) return;

  selectElement.innerHTML = `
    <option value="all">${defaultLabel}</option>
  `;

  const sortedData = [...data].sort((a, b) => {
    return String(a[labelField] || "").localeCompare(
      String(b[labelField] || ""),
      "id",
    );
  });

  sortedData.forEach((item) => {
    const option = document.createElement("option");

    option.value = item.id;
    option.textContent = item[labelField] || "-";

    selectElement.appendChild(option);
  });
}

function populateFilterOptions() {
  populateSelect(filterPeriod, periodsData, "period_name", "Semua Periode");

  populateSelect(filterCourse, coursesData, "course_name", "Semua Mata Kuliah");

  populateSelect(filterClass, classesData, "class_name", "Semua Kelas");
}

// ======================================================
// LOAD SUBMISSIONS
// ======================================================

async function loadReports() {
  reportsTableBody.innerHTML = `
    <tr>
      <td colspan="9" class="px-5 py-12 text-center text-slate-400">
        Memuat data laporan...
      </td>
    </tr>
  `;

  const submissionsSnapshot = await getDocs(collection(db, "submissions"));

  const submissions = submissionsSnapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
  }));

  allReports = submissions
    .map((submission) => buildReport(submission))
    .sort((a, b) => {
      const dateA = getDateValue(a.submittedAt);
      const dateB = getDateValue(b.submittedAt);

      return dateB - dateA;
    });

  filteredReports = [...allReports];

  renderStatistics(filteredReports);
  renderReportTable(filteredReports);
}

// ======================================================
// DATE VALUE FOR SORTING
// ======================================================

function getDateValue(value) {
  if (!value) return 0;

  if (value?.toDate && typeof value.toDate === "function") {
    return value.toDate().getTime();
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  if (typeof value?.seconds === "number") {
    return value.seconds * 1000;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

// ======================================================
// RENDER STATISTICS
// ======================================================

function renderStatistics(data) {
  const statistics = {
    total: data.length,
    pending: 0,
    reviewing: 0,
    revision: 0,
    approved: 0,
    rejected: 0,
  };

  data.forEach((report) => {
    if (Object.prototype.hasOwnProperty.call(statistics, report.status)) {
      statistics[report.status]++;
    }
  });

  reportTotal.textContent = statistics.total;
  reportPending.textContent = statistics.pending;
  reportReviewing.textContent = statistics.reviewing;
  reportRevision.textContent = statistics.revision;
  reportApproved.textContent = statistics.approved;
  reportRejected.textContent = statistics.rejected;
}

// ======================================================
// RENDER REPORT TABLE
// ======================================================

function renderReportTable(data) {
  reportRowCount.textContent = data.length;

  if (data.length === 0) {
    reportsTableBody.innerHTML = `
      <tr>
        <td colspan="9" class="px-5 py-12 text-center text-slate-400">
          Tidak ada data pengajuan yang sesuai dengan filter.
        </td>
      </tr>
    `;

    return;
  }

  reportsTableBody.innerHTML = data
    .map((report, index) => {
      const statusLabel = STATUS_LABELS[report.status] || "Tidak diketahui";

      const statusClass =
        STATUS_CLASSES[report.status] || "bg-slate-100 text-slate-600";

      const classLabel = report.academicYear
        ? `${report.className} (${report.academicYear})`
        : report.className;

      return `
        <tr class="transition hover:bg-slate-50">
          <td class="whitespace-nowrap px-5 py-4 text-slate-500">
            ${index + 1}
          </td>

          <td class="whitespace-nowrap px-5 py-4 font-medium text-slate-800">
            ${escapeHTML(report.groupName)}
          </td>

          <td class="whitespace-nowrap px-5 py-4 text-slate-600">
            ${escapeHTML(report.leaderName)}
          </td>

          <td class="whitespace-nowrap px-5 py-4 text-slate-600">
            ${escapeHTML(report.leaderNim)}
          </td>

          <td class="px-5 py-4 text-slate-600">
            <div class="font-medium text-slate-700">
              ${escapeHTML(report.courseName)}
            </div>
            ${
              report.courseCode !== "-"
                ? `<div class="mt-1 text-[10px] text-slate-400">${escapeHTML(report.courseCode)}</div>`
                : ""
            }
          </td>

          <td class="whitespace-nowrap px-5 py-4 text-slate-600">
            ${escapeHTML(classLabel)}
          </td>

          <td class="px-5 py-4 text-slate-600">
            ${escapeHTML(report.periodName)}
          </td>

          <td class="whitespace-nowrap px-5 py-4">
            <span class="inline-flex rounded-full px-3 py-1 text-[10px] font-medium ${statusClass}">
              ${statusLabel}
            </span>
          </td>

          <td class="whitespace-nowrap px-5 py-4 text-slate-500">
            ${formatDate(report.submittedAt)}
          </td>
        </tr>
      `;
    })
    .join("");
}

// ======================================================
// GET FILTER VALUES
// ======================================================

function getFilterValues() {
  return {
    period: filterPeriod.value,
    course: filterCourse.value,
    classId: filterClass.value,
    status: filterStatus.value,
  };
}

// ======================================================
// APPLY FILTER
// ======================================================

function applyFilters() {
  const filters = getFilterValues();

  filteredReports = allReports.filter((report) => {
    const original = report.originalData;

    const periodMatch =
      filters.period === "all" ||
      original.period_id === filters.period ||
      original.periodId === filters.period ||
      original.period_snapshot?.period_id === filters.period ||
      getReferenceById(periodsData, filters.period)?.period_name ===
        report.periodName;

    const courseMatch =
      filters.course === "all" ||
      original.course_id === filters.course ||
      original.courseId === filters.course ||
      original.course_snapshot?.course_id === filters.course ||
      getReferenceById(coursesData, filters.course)?.course_name ===
        report.courseName;

    const classMatch =
      filters.classId === "all" ||
      original.class_id === filters.classId ||
      original.classId === filters.classId ||
      original.class_snapshot?.class_id === filters.classId ||
      getReferenceById(classesData, filters.classId)?.class_name ===
        report.className;

    const statusMatch =
      filters.status === "all" || report.status === filters.status;

    return periodMatch && courseMatch && classMatch && statusMatch;
  });

  renderStatistics(filteredReports);
  renderReportTable(filteredReports);

  showNotification(
    `Filter diterapkan. ${filteredReports.length} data ditemukan.`,
    "success",
  );
}

// ======================================================
// RESET FILTER
// ======================================================

function resetFilters() {
  filterPeriod.value = "all";
  filterCourse.value = "all";
  filterClass.value = "all";
  filterStatus.value = "all";

  filteredReports = [...allReports];

  renderStatistics(filteredReports);
  renderReportTable(filteredReports);

  showNotification("Filter berhasil direset.", "success");
}

// ======================================================
// CSV HELPER
// ======================================================

function escapeCSV(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

// ======================================================
// EXPORT CSV
// ======================================================

function exportCSV() {
  if (filteredReports.length === 0) {
    showNotification("Tidak ada data untuk diekspor.", "warning");
    return;
  }

  const headers = [
    "No",
    "Nama Kelompok",
    "Ketua Kelompok",
    "NIM Ketua",
    "Mata Kuliah",
    "Kode Mata Kuliah",
    "Kelas",
    "Tahun Akademik",
    "Periode Pengajuan",
    "Status",
    "Tanggal Pengajuan",
  ];

  const rows = filteredReports.map((report, index) => [
    index + 1,
    report.groupName,
    report.leaderName,
    report.leaderNim,
    report.courseName,
    report.courseCode,
    report.className,
    report.academicYear,
    report.periodName,
    STATUS_LABELS[report.status] || report.status,
    formatDateForCSV(report.submittedAt),
  ]);

  const csvContent = [
    headers.map(escapeCSV).join(","),
    ...rows.map((row) => row.map(escapeCSV).join(",")),
  ].join("\r\n");

  // BOM agar karakter UTF-8 terbaca dengan baik di Excel.
  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  const today = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `laporan-sipjut-${today}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showNotification("Laporan berhasil diekspor ke CSV.", "success");
}

// ======================================================
// PRINT REPORT
// ======================================================

function printReport() {
  if (filteredReports.length === 0) {
    showNotification("Tidak ada data untuk dicetak.", "warning");
    return;
  }

  window.print();
}

// ======================================================
// LOGOUT
// ======================================================

async function handleLogout() {
  if (isLoggingOut) return;

  const confirmed = confirm(
    "Apakah Anda yakin ingin keluar dari halaman administrator?",
  );

  if (!confirmed) return;

  try {
    isLoggingOut = true;
    logoutButton.disabled = true;

    await signOut(auth);

    window.location.href = "./login.html";
  } catch (error) {
    console.error("Logout error:", error);

    showNotification(
      "Gagal keluar dari sistem. Silakan coba kembali.",
      "error",
    );

    isLoggingOut = false;
    logoutButton.disabled = false;
  }
}

// ======================================================
// EVENT LISTENERS
// ======================================================

applyFilterButton.addEventListener("click", applyFilters);

resetFilterButton.addEventListener("click", resetFilters);

exportCsvButton.addEventListener("click", exportCSV);

printReportButton.addEventListener("click", printReport);

logoutButton.addEventListener("click", handleLogout);

// ======================================================
// AUTHENTICATION CHECK
// ======================================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "./login.html";
    return;
  }

  try {
    await loadAdminProfile(user);

    await loadReferenceData();

    await loadReports();
  } catch (error) {
    console.error("Gagal memuat laporan:", error);

    reportsTableBody.innerHTML = `
      <tr>
        <td colspan="9" class="px-5 py-12 text-center text-red-500">
          Gagal memuat data laporan. ${escapeHTML(error.message)}
        </td>
      </tr>
    `;

    showNotification(
      error.message || "Terjadi kesalahan saat memuat laporan.",
      "error",
    );
  }
});
