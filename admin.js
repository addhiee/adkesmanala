import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut, updatePassword
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, serverTimestamp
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

const ALLOWED_ROLES = new Set(["inti", "media"]);
const BIDANG_ORDER = ["Inti", "Advokasi", "Kesma", "Media"];
const INTI_JABATAN_ORDER = ["menteri", "sekretaris menteri", "bendahara"];
const BIDANG_JABATAN_ORDER = ["kepala bidang", "sekretaris bidang", "staff"];
const MAX_UPLOAD_BYTES = 700 * 1024;

const hasFirebase = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
let auth = null, db = null, currentUser = null, currentUserDoc = null;

if (hasFirebase) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const nimToEmail = (nim) => `${nim.trim()}@adkesma.unand.ac.id`;

const loginSection = document.getElementById("loginSection");
const adminApp = document.getElementById("adminApp");
const loginError = document.getElementById("loginError");
const statusBanner = document.getElementById("statusBanner");
const passModal = document.getElementById("passModal");

function notify(msg) {
  statusBanner.textContent = msg;
  statusBanner.hidden = false;
}

function showLoginErr(msg) {
  loginError.textContent = msg;
  loginError.hidden = false;
}

function showLoginView() {
  adminApp.hidden = true;
  adminApp.style.display = "none";
  loginSection.hidden = false;
  loginSection.style.display = "grid";
}

function showAdminView() {
  loginSection.hidden = true;
  loginSection.style.display = "none";
  adminApp.hidden = false;
  adminApp.style.display = "block";
}

function canonicalBidang(raw = "") {
  const s = String(raw).trim().toLowerCase();
  if (s === "inti" || s === "pimpinan") return "Inti";
  if (s === "advokasi" || s === "bidang advokasi") return "Advokasi";
  if (s === "kesma" || s === "kesejahteraan" || s === "bidang kesma") return "Kesma";
  if (s === "media" || s === "bidang media") return "Media";
  return raw || "Lainnya";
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

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Login NIM + Password
document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.hidden = true;
  if (!hasFirebase) return showLoginErr("Isi firebaseConfig terlebih dahulu untuk mengaktifkan Firestore Auth.");

  const nim = document.getElementById("loginNim").value.trim();
  const password = document.getElementById("loginPassword").value;

  try {
    const cred = await signInWithEmailAndPassword(auth, nimToEmail(nim), password);
    const snap = await getDoc(doc(db, "users", cred.user.uid));
    const userData = snap.exists() ? snap.data() : null;

    if (!userData || !ALLOWED_ROLES.has(userData.role)) {
      await signOut(auth);
      return showLoginErr("Akses ditolak. Halaman ini khusus bidang Inti dan Media.");
    }
  } catch {
    showLoginErr("NIM atau password salah.");
  }
});

document.getElementById("logoutBtn").addEventListener("click", () => auth && signOut(auth));

if (hasFirebase) {
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      currentUser = null;
      currentUserDoc = null;
      showLoginView();
      return;
    }
    const snap = await getDoc(doc(db, "users", user.uid));
    const data = snap.exists() ? snap.data() : null;
    if (!data || !ALLOWED_ROLES.has(data.role)) {
      await signOut(auth);
      showLoginView();
      return;
    }
    currentUser = user;
    currentUserDoc = data;
    showAdminView();
    document.getElementById("userMeta").textContent = `NIM ${data.nim || "-"} · Role ${data.role}`;
    if (data.mustChangePassword) {
      document.getElementById("passHint").textContent = "Anda masih memakai password awal. Wajib ganti password sebelum melanjutkan.";
      passModal.hidden = false;
    }
    await refreshAll();
  });
}

// Ganti password mandiri
document.getElementById("openPassModalBtn").addEventListener("click", () => {
  document.getElementById("passHint").textContent = "Masukkan password baru minimal 6 karakter.";
  passModal.hidden = false;
});
document.getElementById("closePassModalBtn").addEventListener("click", () => {
  if (currentUserDoc?.mustChangePassword) return notify("Selesaikan penggantian password awal terlebih dahulu.");
  passModal.hidden = true;
});
document.getElementById("passForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const p1 = document.getElementById("newPassword").value;
  const p2 = document.getElementById("confirmPassword").value;
  if (p1 !== p2) return alert("Konfirmasi password tidak sama.");
  await updatePassword(currentUser, p1);
  await updateDoc(doc(db, "users", currentUser.uid), { mustChangePassword: false, updatedAt: serverTimestamp() });
  currentUserDoc.mustChangePassword = false;
  passModal.hidden = true;
  document.getElementById("passForm").reset();
  notify("Password berhasil diperbarui.");
});

// Tabs
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.target).classList.add("active");
  });
});

// Slider progress label
const prProgress = document.getElementById("prProgress");
prProgress.addEventListener("input", () => {
  document.getElementById("progressLabel").textContent = prProgress.value;
});

async function refreshAll() {
  await Promise.all([renderPengurus(), renderProker(), renderDokumentasi()]);
}

// CRUD Pengurus
async function renderPengurus() {
  const snap = await getDocs(collection(db, "pengurus"));
  const items = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      const diffBidang = bidangRank(a.bidang) - bidangRank(b.bidang);
      if (diffBidang !== 0) return diffBidang;

      const diffJabatan = jabatanRank(a.jabatan, a.bidang) - jabatanRank(b.jabatan, b.bidang);
      if (diffJabatan !== 0) return diffJabatan;

      return String(a.nama ?? "").localeCompare(String(b.nama ?? ""), "id");
    });

  const body = document.getElementById("pengurusBody");
  body.innerHTML = "";
  items.forEach((x) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${x.nama}</td><td>${x.fakultas}</td><td>${x.jabatan}</td><td>${x.bidang}</td><td></td>`;

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn-mini";
    editBtn.textContent = "Edit";
    editBtn.onclick = () => {
      document.getElementById("pengurusId").value = x.id;
      document.getElementById("pNama").value = x.nama;
      document.getElementById("pFakultas").value = x.fakultas;
      document.getElementById("pJabatan").value = x.jabatan;
      document.getElementById("pBidang").value = x.bidang;
      document.getElementById("pFotoUrl").value = x.fotoUrl || "";
      document.getElementById("pFotoFile").value = "";
    };

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-mini del";
    delBtn.textContent = "Hapus";
    delBtn.onclick = async () => {
      const ok = confirm(`Hapus data pengurus "${x.nama}"?`);
      if (!ok) return;
      await deleteDoc(doc(db, "pengurus", x.id));
      if (document.getElementById("pengurusId").value === x.id) {
        document.getElementById("resetPengurusBtn").click();
      }
      await renderPengurus();
      notify("Data pengurus dihapus.");
    };

    tr.lastChild.append(editBtn, delBtn);
    body.appendChild(tr);
  });
}

document.getElementById("pengurusForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    const id = document.getElementById("pengurusId").value;
    const fileInput = document.getElementById("pFotoFile");
    let fotoUrl = document.getElementById("pFotoUrl").value.trim();

    if (fileInput.files && fileInput.files[0]) {
      if (fileInput.files[0].size > MAX_UPLOAD_BYTES) {
        alert("Ukuran foto terlalu besar (maks. ~700 KB). Gunakan URL gambar atau kompres dulu.");
        return;
      }
      fotoUrl = await fileToDataUrl(fileInput.files[0]);
    }

    const payload = {
      nama: document.getElementById("pNama").value.trim(),
      fakultas: document.getElementById("pFakultas").value.trim(),
      jabatan: document.getElementById("pJabatan").value.trim(),
      bidang: document.getElementById("pBidang").value,
      fotoUrl,
      updatedAt: serverTimestamp()
    };

    if (id) await updateDoc(doc(db, "pengurus", id), payload);
    else await addDoc(collection(db, "pengurus"), payload);

    document.getElementById("resetPengurusBtn").click();
    await renderPengurus();
    notify("Data pengurus tersimpan.");
  } catch (err) {
    console.error("Gagal simpan pengurus:", err);
    notify(`Gagal menyimpan data pengurus: ${err.message || err}`);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

document.getElementById("resetPengurusBtn").addEventListener("click", () => {
  document.getElementById("pengurusForm").reset();
  document.getElementById("pengurusId").value = "";
});

// CRUD Proker
async function renderProker() {
  const snap = await getDocs(collection(db, "proker"));
  const items = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      const diffBidang = bidangRank(a.bidang) - bidangRank(b.bidang);
      if (diffBidang !== 0) return diffBidang;

      const diffProg = (Number(b.progress) || 0) - (Number(a.progress) || 0);
      if (diffProg !== 0) return diffProg;

      return String(a.nama ?? "").localeCompare(String(b.nama ?? ""), "id");
    });

  const body = document.getElementById("prokerBody");
  body.innerHTML = "";
  items.forEach((x) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${x.bidang}</td><td><strong>${x.nama}</strong><br><small>${x.penjelasan}</small></td><td>${x.progress}%</td><td></td>`;
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn-mini"; editBtn.textContent = "Edit";
    editBtn.onclick = () => {
      document.getElementById("prokerId").value = x.id;
      document.getElementById("prBidang").value = x.bidang;
      document.getElementById("prNama").value = x.nama;
      document.getElementById("prPenjelasan").value = x.penjelasan;
      document.getElementById("prProgress").value = x.progress;
      document.getElementById("progressLabel").textContent = x.progress;
    };
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-mini del"; delBtn.textContent = "Hapus";
    delBtn.onclick = async () => {
      const ok = confirm(`Hapus proker "${x.nama}"?`);
      if (!ok) return;
      await deleteDoc(doc(db, "proker", x.id));
      if (document.getElementById("prokerId").value === x.id) {
        document.getElementById("resetProkerBtn").click();
      }
      await renderProker();
      notify("Proker dihapus.");
    };
    tr.lastChild.append(editBtn, delBtn);
    body.appendChild(tr);
  });
}

document.getElementById("prokerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    const id = document.getElementById("prokerId").value;
    const payload = {
      bidang: document.getElementById("prBidang").value,
      nama: document.getElementById("prNama").value.trim(),
      penjelasan: document.getElementById("prPenjelasan").value.trim(),
      progress: Number(document.getElementById("prProgress").value),
      updatedAt: serverTimestamp()
    };
    if (id) await updateDoc(doc(db, "proker", id), payload);
    else await addDoc(collection(db, "proker"), payload);
    document.getElementById("resetProkerBtn").click();
    await renderProker();
    notify("Proker tersimpan.");
  } catch (err) {
    console.error("Gagal simpan proker:", err);
    notify(`Gagal menyimpan proker: ${err.message || err}`);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

document.getElementById("resetProkerBtn").addEventListener("click", () => {
  document.getElementById("prokerForm").reset();
  document.getElementById("prokerId").value = "";
  document.getElementById("progressLabel").textContent = "0";
});

// CRUD Dokumentasi
async function renderDokumentasi() {
  const snap = await getDocs(collection(db, "dokumentasi"));
  const items = snap.docs
    .map((d, idx) => ({ id: d.id, _idx: idx, ...d.data() }))
    .sort((a, b) => {
      const diffTime = toMillis(b.updatedAt ?? b.createdAt) - toMillis(a.updatedAt ?? a.createdAt);
      if (diffTime !== 0) return diffTime;
      return b._idx - a._idx;
    });

  const body = document.getElementById("dokBody");
  body.innerHTML = "";
  items.forEach((x) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td><strong>${x.namaKegiatan}</strong><br><small>${x.penjelasan}</small></td><td>${x.bulan}</td><td></td>`;
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn-mini"; editBtn.textContent = "Edit";
    editBtn.onclick = () => {
      document.getElementById("dokId").value = x.id;
      document.getElementById("dFotoUrl").value = x.fotoUrl || "";
      document.getElementById("dFotoFile").value = "";
      document.getElementById("dBulan").value = x.bulan;
      document.getElementById("dNama").value = x.namaKegiatan;
      document.getElementById("dPenjelasan").value = x.penjelasan;
    };
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-mini del"; delBtn.textContent = "Hapus";
    delBtn.onclick = async () => {
      const ok = confirm(`Hapus dokumentasi "${x.namaKegiatan}"?`);
      if (!ok) return;
      await deleteDoc(doc(db, "dokumentasi", x.id));
      if (document.getElementById("dokId").value === x.id) {
        document.getElementById("resetDokBtn").click();
      }
      await renderDokumentasi();
      notify("Dokumentasi dihapus.");
    };
    tr.lastChild.append(editBtn, delBtn);
    body.appendChild(tr);
  });
}

document.getElementById("dokForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    const id = document.getElementById("dokId").value;
    const fileInput = document.getElementById("dFotoFile");
    let fotoUrl = document.getElementById("dFotoUrl").value.trim();

    if (fileInput.files && fileInput.files[0]) {
      if (fileInput.files[0].size > MAX_UPLOAD_BYTES) {
        alert("Ukuran foto terlalu besar (maks. ~700 KB). Gunakan URL gambar atau kompres dulu.");
        return;
      }
      fotoUrl = await fileToDataUrl(fileInput.files[0]);
    }

    const payload = {
      fotoUrl,
      bulan: document.getElementById("dBulan").value.trim(),
      namaKegiatan: document.getElementById("dNama").value.trim(),
      penjelasan: document.getElementById("dPenjelasan").value.trim(),
      updatedAt: serverTimestamp()
    };
    if (id) await updateDoc(doc(db, "dokumentasi", id), payload);
    else await addDoc(collection(db, "dokumentasi"), payload);
    document.getElementById("resetDokBtn").click();
    await renderDokumentasi();
    notify("Dokumentasi tersimpan.");
  } catch (err) {
    console.error("Gagal simpan dokumentasi:", err);
    notify(`Gagal menyimpan dokumentasi: ${err.message || err}`);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

document.getElementById("resetDokBtn").addEventListener("click", () => {
  document.getElementById("dokForm").reset();
  document.getElementById("dokId").value = "";
});
