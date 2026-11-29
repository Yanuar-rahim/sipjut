import { auth, db } from "../config/firebase.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  collection,
  doc,
  getDoc,
  getDocs,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// ==========================================
// KONFIGURASI STATUS
// ==========================================

const statuses = ["pending", "reviewing", "revision", "approved", "rejected"];

const statusLabels = {
  pending: "Pending",
  reviewing: "Sedang Diperiksa",
  revision: "Perlu Revisi",
  approved: "Disetujui",
  rejected: "Ditolak",
};

const statusClasses = {
  pending: "bg-amber-50 text-amber-700",
  reviewing: "bg-indigo-50 text-indigo-700",
  revision: "bg-blue-50 text-blue-700",
  approved: "bg-green-50 text-green-700",
  rejected: "bg-red-50 text-red-700",
};

const chartColors = ["#fbbf24", "#6366f1", "#3b82f6", "#22c55e", "#ef4444"];

let submissionChart = null;

// ==========================================
// HELPER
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

function formatDate(timestamp) {
  if (!timestamp) return "-";

  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function getGroupName(data) {
  return (
    data.group_name ||
    data.group_snapshot?.group_name ||
    data.group_snapshot?.name ||
    data.group_snapshot?.nama_kelompok ||
    "-"
  );
}

function getCourseName(data) {
  return (
    data.course_snapshot?.course_name ||
    data.course_snapshot?.name ||
    data.course_snapshot?.nama_mata_kuliah ||
    "-"
  );
}

function getLeaderName(data) {
  if (!Array.isArray(data.members)) return "-";

  const leader = data.members.find((member) => member.is_leader);

  return leader?.name || "-";
}

function getStatusBadge(status) {
  const label = statusLabels[status] || "Tidak diketahui";
  const className = statusClasses[status] || "bg-slate-100 text-slate-600";

  return `
    <span class="inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-medium ${className}">
      ${escapeHTML(label)}
    </span>
  `;
}

function getTimestampValue(timestamp) {
  if (!timestamp) return 0;

  if (typeof timestamp.toMillis === "function") {
    return timestamp.toMillis();
  }

  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

// ==========================================
// UPDATE STATISTIK
// ==========================================

function updateStatistics(submissions) {
  const counts = {
    pending: 0,
    reviewing: 0,
    revision: 0,
    approved: 0,
    rejected: 0,
  };

  submissions.forEach((submission) => {
    const status = submission.submission_status;

    if (Object.prototype.hasOwnProperty.call(counts, status)) {
      counts[status]++;
    }
  });

  const total = submissions.length;

  // Kartu statistik
  const statElements = {
    "stat-total": total,
    "stat-pending": counts.pending,
    "stat-reviewing": counts.reviewing,
    "stat-revision": counts.revision,
    "stat-approved": counts.approved,
    "stat-rejected": counts.rejected,
  };

  Object.entries(statElements).forEach(([id, value]) => {
    const element = document.getElementById(id);

    if (element) {
      element.textContent = value.toLocaleString("id-ID");
    }
  });

  // Ringkasan status dan progress bar
  statuses.forEach((status) => {
    const countElement = document.getElementById(`summary-${status}`);
    const barElement = document.getElementById(`bar-${status}`);

    const percentage = total > 0 ? (counts[status] / total) * 100 : 0;

    if (countElement) {
      countElement.textContent = counts[status].toLocaleString("id-ID");
    }

    if (barElement) {
      barElement.style.width = `${percentage}%`;
    }
  });

  // Grafik
  updateChart(counts, total);
}

// ==========================================
// CHART.JS
// ==========================================

function updateChart(counts, total) {
  const canvas = document.getElementById("submission-chart");
  const emptyMessage = document.getElementById("chart-empty");

  if (!canvas) return;

  if (total === 0) {
    canvas.classList.add("hidden");

    if (emptyMessage) {
      emptyMessage.classList.remove("hidden");
    }

    if (submissionChart) {
      submissionChart.destroy();
      submissionChart = null;
    }

    return;
  }

  canvas.classList.remove("hidden");

  if (emptyMessage) {
    emptyMessage.classList.add("hidden");
  }

  if (submissionChart) {
    submissionChart.destroy();
  }

  submissionChart = new Chart(canvas, {
    type: "doughnut",

    data: {
      labels: ["Pending", "Reviewing", "Revision", "Approved", "Rejected"],

      datasets: [
        {
          data: statuses.map((status) => counts[status]),
          backgroundColor: chartColors,
          borderWidth: 0,
          hoverOffset: 6,
        },
      ],
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "68%",

      plugins: {
        legend: {
          position: "bottom",

          labels: {
            usePointStyle: true,
            pointStyle: "circle",
            padding: 18,
            font: {
              family: "Poppins",
              size: 10,
            },
          },
        },

        tooltip: {
          callbacks: {
            label(context) {
              const value = context.raw || 0;
              const percentage = ((value / total) * 100).toFixed(1);

              return ` ${value} pengajuan (${percentage}%)`;
            },
          },
        },
      },
    },
  });
}

// ==========================================
// PENGAJUAN TERBARU
// ==========================================

function renderRecentSubmissions(submissions) {
  const tbody = document.getElementById("recent-submissions-body");

  if (!tbody) return;

  const recentSubmissions = [...submissions]
    .sort((a, b) => {
      return (
        getTimestampValue(b.submitted_at) - getTimestampValue(a.submitted_at)
      );
    })
    .slice(0, 5);

  if (recentSubmissions.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="px-5 py-12 text-center">
          <p class="text-xs font-medium text-slate-600">
            Belum Ada Pengajuan
          </p>
          <p class="mt-1 text-[11px] text-slate-400">
            Data pengajuan terbaru akan muncul di sini.
          </p>
        </td>
      </tr>
    `;

    return;
  }

  tbody.innerHTML = recentSubmissions
    .map((data) => {
      const groupName = getGroupName(data);
      const courseName = getCourseName(data);
      const leaderName = getLeaderName(data);
      const submittedDate = formatDate(data.submitted_at);
      const status = data.submission_status;

      return `
      <tr class="border-b border-slate-100 transition hover:bg-slate-50">

        <td class="px-5 py-4">
          <p class="font-semibold text-slate-800">
            ${escapeHTML(groupName)}
          </p>
          <p class="mt-1 text-[10px] text-slate-400">
            Pengajuan ke-${escapeHTML(data.attempt_number || 1)}
          </p>
        </td>

        <td class="px-5 py-4 text-slate-600">
          ${escapeHTML(courseName)}
        </td>

        <td class="px-5 py-4 text-slate-600">
          ${escapeHTML(leaderName)}
        </td>

        <td class="px-5 py-4 whitespace-nowrap text-slate-500">
          ${escapeHTML(submittedDate)}
        </td>

        <td class="px-5 py-4">
          ${getStatusBadge(status)}
        </td>

      </tr>
    `;
    })
    .join("");
}

// ==========================================
// LOAD DATA FIRESTORE
// ==========================================

async function loadDashboardData(user) {
  const adminRef = doc(db, "admins", user.uid);
  const adminSnap = await getDoc(adminRef);

  if (!adminSnap.exists()) {
    throw new Error("Data administrator tidak ditemukan.");
  }

  const adminData = adminSnap.data();

  if (
    adminData.role !== "admin" ||
    adminData.active !== true ||
    adminData.email !== user.email
  ) {
    throw new Error("Administrator tidak memiliki akses.");
  }

  // Ambil seluruh dokumen pengajuan
  const submissionsRef = collection(db, "submissions");
  const submissionsSnap = await getDocs(submissionsRef);

  const submissions = submissionsSnap.docs.map((document) => ({
    id: document.id,
    ...document.data(),
  }));

  // Tampilkan data
  updateStatistics(submissions);
  renderRecentSubmissions(submissions);

  console.log("Dashboard berhasil dimuat.");
  console.log("Total pengajuan:", submissions.length);
}

// ==========================================
// AUTH STATE
// ==========================================

onAuthStateChanged(auth, async (user) => {
  if (!user) return;

  try {
    await loadDashboardData(user);
  } catch (error) {
    console.error("Gagal memuat dashboard:", error);

    const tbody = document.getElementById("recent-submissions-body");

    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="px-5 py-10 text-center text-xs text-red-500">
            Gagal memuat data pengajuan. Silakan periksa koneksi dan izin Firestore.
          </td>
        </tr>
      `;
    }

    const chartEmpty = document.getElementById("chart-empty");

    if (chartEmpty) {
      chartEmpty.textContent = "Gagal memuat data statistik.";
      chartEmpty.classList.remove("hidden");
    }
  }
});
