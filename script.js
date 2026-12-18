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


const fallbackPengurus = [];

const fallbackProker = [];

const fallbackDokumentasi = [];

let dataPengurus = [...fallbackPengurus];
let dataProker = [...fallbackProker];
let dataDokumentasi = [...fallbackDokumentasi];
let currentFilter = "Semua";

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function normalizeBidang(bidang = "") {
  if (bidang === "Inti") return "Pimpinan";
  if (bidang === "Kesma") return "Kesejahteraan";
  return bidang || "Pimpinan";
}

function updateStats() {
  document.getElementById("statPengurus").textContent = dataPengurus.length;
  document.getElementById("statProker").textContent = dataProker.length;
  document.getElementById("statDok").textContent = dataDokumentasi.length;
}


const pengurusList = document.getElementById("pengurusList");
function renderPengurus(filter = currentFilter) {
  currentFilter = filter;
  const filtered =
    filter === "Semua"
      ? dataPengurus
      : dataPengurus.filter((p) => normalizeBidang(p.divisi ?? p.bidang) === filter);

  pengurusList.innerHTML = filtered
    .map((p) => {
      const divisiLabel = p.divisi ?? p.bidang ?? "";
      const fotoUrl = p.foto ?? p.fotoUrl ?? fallbackPengurus[0].foto;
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


const prokerList = document.getElementById("prokerList");
function resolveProkerStatus(pr) {
  if (pr.status) return { cls: pr.status, label: String(pr.status).toUpperCase() };
  const progress = Number(pr.progress) || 0;
  if (progress >= 100) return { cls: "selesai", label: `SELESAI (${progress}%)` };
  if (progress > 0) return { cls: "berjalan", label: `BERJALAN (${progress}%)` };
  return { cls: "rencana", label: `RENCANA (${progress}%)` };
}

function renderProker() {
  prokerList.innerHTML = dataProker
    .map((pr) => {
      const judul = pr.judul ?? pr.nama ?? "";
      const divisi = pr.divisi ?? pr.bidang ?? "";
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


const dokModal = document.getElementById("dokModal");
const dokList = document.getElementById("dokList");

function renderDokumentasi() {
  dokList.innerHTML = dataDokumentasi
    .map((d, idx) => {
      const judul = d.judul ?? d.namaKegiatan ?? "";
      const tanggal = d.tanggal ?? d.bulan ?? "";
      const foto = d.foto ?? d.fotoUrl ?? fallbackDokumentasi[0].foto;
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
  if (!d) return;
  document.getElementById("modalImg").src = d.foto ?? d.fotoUrl ?? fallbackDokumentasi[0].foto;
  document.getElementById("modalDate").textContent = d.tanggal ?? d.bulan ?? "";
  document.getElementById("modalTitle").textContent = d.judul ?? d.namaKegiatan ?? "";
  document.getElementById("modalDesc").textContent = d.deskripsi ?? d.penjelasan ?? "";
  dokModal.classList.add("show");
};

document.getElementById("modalClose").addEventListener("click", () => dokModal.classList.remove("show"));
dokModal.addEventListener("click", (e) => {
  if (e.target === dokModal) dokModal.classList.remove("show");
});


const hamburger = document.getElementById("hamburger");
const navLinks = document.getElementById("navLinks");
hamburger.addEventListener("click", () => navLinks.classList.toggle("open"));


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
    dataPengurus = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    updateStats();
    renderPengurus();
  });

  onSnapshot(collection(db, "proker"), (snap) => {
    dataProker = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    updateStats();
    renderProker();
  });

  onSnapshot(collection(db, "dokumentasi"), (snap) => {
    dataDokumentasi = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    updateStats();
    renderDokumentasi();
  });
}