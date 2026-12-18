import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  collection,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDeeTDMmd2IE9NK6uqOm3EldUPkI2jEQ6I",
  authDomain: "adkesmanala.firebaseapp.com",
  projectId: "adkesmanala",
  storageBucket: "adkesmanala.firebasestorage.app",
  messagingSenderId: "714894183941",
  appId: "1:714894183941:web:7801b6a4cbfbb13e74966c",
  measurementId: "G-NEZEFSNDKV"
};

const DEFAULT_FOTO_PENGURUS =
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80";
const DEFAULT_FOTO_DOK =
  "https://images.unsplash.com/photo-1511632765486-a01980e01a18?auto=format&fit=crop&w=800&q=80";

const BIDANG_ORDER = ["Inti", "Advokasi", "Kesma", "Media"];
const INTI_JABATAN_ORDER = ["menteri", "sekretaris menteri", "bendahara"];
const BIDANG_JABATAN_ORDER = ["kepala bidang", "sekretaris bidang", "staff"];

let dataPengurus = [];
let dataProker = [];
let dataDokumentasi = [];
let currentFilter = "Semua";

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function canonicalBidang(raw = "") {
  const s = String(raw).trim().toLowerCase();
  if (s === "inti" || s === "pimpinan") return "Inti";
  if (s === "advokasi" || s === "bidang advokasi") return "Advokasi";
  if (s === "kesma" || s === "kesejahteraan" || s === "bidang kesma") return "Kesma";
  if (s === "media" || s === "bidang media") return "Media";
  return raw || "Lainnya";
}

function normalizeFilterBidang(filter = "Semua") {
  if (filter === "Pimpinan") return "Inti";
  if (filter === "Kesejahteraan") return "Kesma";
  return filter;
}

function bidangRank(raw = "") {
  const idx = BIDANG_ORDER.indexOf(canonicalBidang(raw));
  return idx === -1 ? BIDANG_ORDER.length : idx;
}

function jabatanRank(jabatan = "", bidang = "") {
  const j = String(jabatan).trim().toLowerCase();
  const isInti = canonicalBidang(bidang) === "Inti";

  if (isInti) {
    if (j.includes("sekretaris menteri") || j.includes("sekmen")) return 1;
    if (j.includes("menteri")) return 0;
    if (j.includes("bendahara")) return 2;
    const idx = INTI_JABATAN_ORDER.findIndex((k) => j.includes(k));
    return idx === -1 ? INTI_JABATAN_ORDER.length : idx;
  }

  if (j.includes("kepala bidang") || j.includes("kabid")) return 0;
  if (j.includes("sekretaris bidang") || j.includes("sekbid")) return 1;
  if (j.includes("staff") || j.includes("staf")) return 2;
  const idx = BIDANG_JABATAN_ORDER.findIndex((k) => j.includes(k));
  return idx === -1 ? BIDANG_JABATAN_ORDER.length : idx;
}

function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sortPengurus(list) {
  return [...list].sort((a, b) => {
    const bidangA = a.bidang ?? a.divisi ?? "";
    const bidangB = b.bidang ?? b.divisi ?? "";

    const diffBidang = bidangRank(bidangA) - bidangRank(bidangB);
    if (diffBidang !== 0) return diffBidang;

    const diffJabatan = jabatanRank(a.jabatan, bidangA) - jabatanRank(b.jabatan, bidangB);
    if (diffJabatan !== 0) return diffJabatan;

    return String(a.nama ?? "").localeCompare(String(b.nama ?? ""), "id");
  });
}

function sortProker(list, direction = "desc") {
  return [...list].sort((a, b) => {
    const bidangA = a.bidang ?? a.divisi ?? "";
    const bidangB = b.bidang ?? b.divisi ?? "";

    const diffBidang = bidangRank(bidangA) - bidangRank(bidangB);
    if (diffBidang !== 0) return diffBidang;

    const progA = Number(a.progress) || 0;
    const progB = Number(b.progress) || 0;
    const diffProgress = direction === "asc" ? progA - progB : progB - progA;
    if (diffProgress !== 0) return diffProgress;

    const namaA = String(a.nama ?? a.judul ?? "");
    const namaB = String(b.nama ?? b.judul ?? "");
    return namaA.localeCompare(namaB, "id");
  });
}

function sortDokumentasiNewest(list) {
  return [...list].sort((a, b) => {
    const timeDiff = toMillis(b.updatedAt ?? b.createdAt) - toMillis(a.updatedAt ?? a.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return (b._docIndex ?? 0) - (a._docIndex ?? 0);
  });
}

function updateStats() {
  const elPengurus = document.getElementById("statPengurus");
  const elProker = document.getElementById("statProker");
  const elDok = document.getElementById("statDok");
  if (elPengurus) elPengurus.textContent = dataPengurus.length;
  if (elProker) elProker.textContent = dataProker.length;
  if (elDok) elDok.textContent = dataDokumentasi.length;
}

// Render Pengurus + Filter
const pengurusList = document.getElementById("pengurusList");
function renderPengurus(filter = currentFilter) {
  if (!pengurusList) return;
  currentFilter = filter;
  const targetBidang = normalizeFilterBidang(filter);
  const sorted = sortPengurus(dataPengurus);

  const filtered =
    targetBidang === "Semua"
      ? sorted
      : sorted.filter((p) => canonicalBidang(p.bidang ?? p.divisi) === targetBidang);

  pengurusList.innerHTML = filtered
    .map((p) => {
      const divisiLabel = canonicalBidang(p.bidang ?? p.divisi);
      const fotoUrl = p.foto || p.fotoUrl || DEFAULT_FOTO_PENGURUS;
      const fakultasHtml = p.fakultas ? `<small>${escapeHtml(p.fakultas)}</small>` : "";
      return `
        <div class="card-pengurus">
          <img src="${escapeHtml(fotoUrl)}" alt="${escapeHtml(p.nama)}" />
          <div class="info">
            <h4>${escapeHtml(p.nama)}</h4>
            ${fakultasHtml}
            <h4>${escapeHtml(p.jabatan)}</h4>
            <span class="role-pill">${escapeHtml(divisiLabel)}</span>
          </div>
        </div>
      `;
    })
    .join("");
}

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderPengurus(btn.dataset.filter);
  });
});

// Render Program Kerja
const prokerList = document.getElementById("prokerList");
function resolveProkerStatus(pr) {
  if (pr.status) return { cls: pr.status, label: String(pr.status).toUpperCase() };
  const progress = Number(pr.progress) || 0;
  if (progress >= 100) return { cls: "selesai", label: `SELESAI (${progress}%)` };
  if (progress > 0) return { cls: "berjalan", label: `BERJALAN (${progress}%)` };
  return { cls: "rencana", label: `RENCANA (${progress}%)` };
}

function renderProker() {
  if (!prokerList) return;
  const sorted = sortProker(dataProker, "desc");
  prokerList.innerHTML = sorted
    .map((pr) => {
      const judul = pr.judul ?? pr.nama ?? "";
      const divisi = canonicalBidang(pr.divisi ?? pr.bidang);
      const deskripsi = pr.deskripsi ?? pr.penjelasan ?? "";
      const st = resolveProkerStatus(pr);
      return `
        <div class="card-proker">
          <div class="proker-top">
            <span class="role-pill">${escapeHtml(divisi)}</span>
            <span class="status ${escapeHtml(st.cls)}">${escapeHtml(st.label)}</span>
          </div>
          <h3>${escapeHtml(judul)}</h3>
          <p>${escapeHtml(deskripsi)}</p>
        </div>
      `;
    })
    .join("");
}

// Render Dokumentasi + Modal
const dokModal = document.getElementById("dokModal");
const dokList = document.getElementById("dokList");

function renderDokumentasi() {
  if (!dokList) return;
  const sorted = sortDokumentasiNewest(dataDokumentasi);
  dataDokumentasi = sorted;

  dokList.innerHTML = sorted
    .map((d, idx) => {
      const judul = d.judul ?? d.namaKegiatan ?? "";
      const tanggal = d.tanggal ?? d.bulan ?? "";
      const foto = d.foto || d.fotoUrl || DEFAULT_FOTO_DOK;
      return `
        <div class="card-dok" onclick="openModal(${idx})">
          <img src="${escapeHtml(foto)}" alt="${escapeHtml(judul)}" />
          <div class="dok-info">
            <small>${escapeHtml(tanggal)}</small>
            <h4>${escapeHtml(judul)}</h4>
          </div>
        </div>
      `;
    })
    .join("");
}

window.openModal = (idx) => {
  const d = dataDokumentasi[idx];
  if (!d || !dokModal) return;
  document.getElementById("modalImg").src = d.foto || d.fotoUrl || DEFAULT_FOTO_DOK;
  document.getElementById("modalDate").textContent = d.tanggal ?? d.bulan ?? "";
  document.getElementById("modalTitle").textContent = d.judul ?? d.namaKegiatan ?? "";
  document.getElementById("modalDesc").textContent = d.deskripsi ?? d.penjelasan ?? "";
  dokModal.classList.add("show");
};

document.getElementById("modalClose")?.addEventListener("click", () => dokModal?.classList.remove("show"));
dokModal?.addEventListener("click", (e) => {
  if (e.target === dokModal) dokModal.classList.remove("show");
});

// Mobile Menu
const hamburger = document.getElementById("hamburger");
const navLinks = document.getElementById("navLinks");
hamburger?.addEventListener("click", () => navLinks?.classList.toggle("open"));

// Video Opening / Splash Screen
const videoIntro = document.getElementById("videoIntro");
const introVideo = document.getElementById("introVideo");
const skipIntro = document.getElementById("skipIntro");

const MAX_INTRO_MS = 5000;

if (videoIntro && introVideo) {
  document.body.classList.add("intro-active");
  let introTimer = null;

  const closeIntro = () => {
    if (videoIntro.classList.contains("fade-out")) return;
    clearTimeout(introTimer);
    videoIntro.classList.add("fade-out");
    document.body.classList.remove("intro-active");

    setTimeout(() => {
      introVideo.pause();
      videoIntro.remove();
    }, 850);
  };

  introTimer = setTimeout(closeIntro, MAX_INTRO_MS);

  introVideo.addEventListener("timeupdate", () => {
    if (introVideo.currentTime >= 5) {
      closeIntro();
    }
  });

  introVideo.addEventListener("ended", closeIntro);
  introVideo.addEventListener("error", closeIntro);

  if (skipIntro) {
    skipIntro.addEventListener("click", closeIntro);
  }
}

updateStats();
renderPengurus();
renderProker();
renderDokumentasi();

if (firebaseConfig.apiKey && firebaseConfig.projectId) {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  onSnapshot(collection(db, "pengurus"), (snap) => {
    dataPengurus = snap.docs.map((d, idx) => ({ id: d.id, _docIndex: idx, ...d.data() }));
    updateStats();
    renderPengurus();
  });

  onSnapshot(collection(db, "proker"), (snap) => {
    dataProker = snap.docs.map((d, idx) => ({ id: d.id, _docIndex: idx, ...d.data() }));
    updateStats();
    renderProker();
  });

  onSnapshot(collection(db, "dokumentasi"), (snap) => {
    dataDokumentasi = snap.docs.map((d, idx) => ({ id: d.id, _docIndex: idx, ...d.data() }));
    updateStats();
    renderDokumentasi();
  });
}
