// Pemindai QR bersama: pilih kamera, mulai/berhenti, antrean scan, dan tampilan hasil

// [warna panel, judul, jenis bunyi, kelas lencana] untuk tiap kemungkinan hasil dari server
const TAMPIL = {
  masuk: ['hijau', 'HADIR', 'sukses', 's-hadir'],
  terlambat: ['kuning', 'TERLAMBAT', 'terlambat', 's-terlambat'],
  pulang: ['biru', 'PULANG', 'sukses', 's-izin'],
  sudah_masuk: ['abu', 'SUDAH ABSEN MASUK', 'gagal', 's-belum'],
  sudah_pulang: ['abu', 'SUDAH ABSEN PULANG', 'gagal', 's-belum'],
  ganda: ['abu', 'SCAN GANDA', 'gagal', 's-belum'],
  libur: ['abu', 'HARI LIBUR', 'gagal', 's-belum'],
  tidak_valid: ['merah', 'TIDAK DIKENAL', 'gagal', 's-alpa'],
};

// Mengirim satu kode ke server. Hasil selalu berupa objek { hasil, pesan, siswa, ... }.
async function kirimKode(kode) {
  const res = await fetch('/api/presensi/scan', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kode }),
  });
  if (res.status === 401) {
    location.href = '/login.html';
    throw new Error('login');
  }
  return res.json();
}

// Mengisi panel hasil besar (warna, judul, nama siswa) dan membunyikan nada
function isiPanel(panel, h) {
  const [warna, judul, suara] = TAMPIL[h.hasil] || TAMPIL.tidak_valid;
  panel.className = `hasil ${warna}`;
  panel.replaceChildren(
    el('div', { className: 'judul' }, judul),
    h.siswa ? el('div', { className: 'nama' }, h.siswa.nama) : null,
    h.siswa ? el('div', { className: 'rinci' }, `${h.siswa.kelas || 'Tanpa kelas'} - NIS ${h.siswa.nis}`) : null,
    el('div', { className: 'rinci' }, h.pesan),
    h.jam ? el('div', { className: 'rinci' }, `Pukul ${h.jam}`) : null);
  bunyi(suara);
}

// Antrean: kode yang discan berdekatan (banyak siswa datang bersamaan) diproses berurutan
// tanpa ada yang terlewat, sementara kamera tetap terus memindai.
function buatAntrean(proses, saatUbah) {
  const daftar = [];
  let jalan = false;
  async function putar() {
    if (jalan) return;
    jalan = true;
    while (daftar.length) {
      const kode = daftar.shift();
      saatUbah(daftar.length);
      try { await proses(kode); } catch { /* error sudah ditangani di fungsi proses */ }
    }
    jalan = false;
    saatUbah(0);
  }
  return {
    tambah(kode) {
      if (daftar.length >= 40) return false;
      daftar.push(kode);
      saatUbah(daftar.length);
      putar();
      return true;
    },
  };
}

// Pemindai kamera. Elemen pilihan kamera, tombol, dan teks info dikembalikan agar bisa dipasang di halaman.
function buatPemindai({ wadahId, saatKode }) {
  const KUNCI = 'presensi.kameraTerakhir';
  const pilih = el('select', { 'aria-label': 'Pilih kamera', className: 'pilih-kamera' });
  const tombol = el('button', { type: 'button', className: 'tombol' }, 'Nyalakan kamera');
  const info = el('p', { className: 'info' });
  let pemindai = null;
  let kodeTerakhir = '';
  let waktuTerakhir = 0;

  const baca = () => { try { return localStorage.getItem(KUNCI); } catch { return null; } };
  const simpan = (v) => { try { localStorage.setItem(KUNCI, v); } catch { /* boleh gagal */ } };

  // Mengisi daftar kamera yang tersedia di perangkat (ini yang memunculkan izin kamera di browser)
  async function muatDaftar() {
    if (typeof Html5Qrcode === 'undefined') {
      info.textContent = 'Library kamera belum terpasang (jalankan npm install). Pakai alat scan atau ketik NIS.';
      tombol.disabled = true;
      return false;
    }
    if (!window.isSecureContext) {
      info.textContent = 'Kamera hanya bisa dipakai lewat https atau http://localhost. Pakai alat scan atau ketik NIS.';
      return false;
    }
    try {
      const daftar = await Html5Qrcode.getCameras();
      if (!daftar.length) {
        info.textContent = 'Tidak ada kamera yang ditemukan di perangkat ini.';
        return false;
      }
      pilih.replaceChildren(...daftar.map((c, i) => el('option', { value: c.id }, c.label || `Kamera ${i + 1}`)));
      const tersimpan = baca();
      const belakang = daftar.find((c) => /back|rear|belakang|environment/i.test(c.label));
      pilih.value = daftar.some((c) => c.id === tersimpan) ? tersimpan : (belakang || daftar[0]).id;
      info.textContent = daftar.length > 1 ? `${daftar.length} kamera ditemukan. Pilih salah satu di atas.` : '';
      return true;
    } catch {
      info.textContent = 'Izin kamera ditolak atau kamera tidak tersedia. Cek izin kamera di pengaturan browser.';
      return false;
    }
  }

  async function mulai() {
    if (pemindai) return;
    if (pilih.options.length === 0 && !(await muatDaftar())) return;
    pemindai = new Html5Qrcode(wadahId);
    try {
      await pemindai.start(
        pilih.value,
        { fps: 15, qrbox: (w, h) => { const sisi = Math.floor(Math.min(w, h) * 0.8); return { width: sisi, height: sisi }; } },
        (teks) => {
          // Kode yang sama tidak dikirim ulang dalam 3 detik
          const sekarang = Date.now();
          if (teks === kodeTerakhir && sekarang - waktuTerakhir < 3000) return;
          kodeTerakhir = teks;
          waktuTerakhir = sekarang;
          saatKode(teks);
        },
        () => {});
      tombol.textContent = 'Matikan kamera';
      simpan(pilih.value);
    } catch {
      pemindai = null;
      info.textContent = 'Kamera tidak bisa dibuka. Mungkin sedang dipakai aplikasi lain, atau izin kamera ditolak.';
    }
  }

  async function berhenti() {
    if (!pemindai) return;
    try { await pemindai.stop(); pemindai.clear(); } catch { /* sudah berhenti */ }
    pemindai = null;
    tombol.textContent = 'Nyalakan kamera';
  }

  tombol.addEventListener('click', () => jalankan(() => (pemindai ? berhenti() : mulai())));
  // Ganti kamera saat sedang menyala: matikan yang lama, nyalakan yang baru
  pilih.addEventListener('change', () => jalankan(async () => {
    if (!pemindai) { simpan(pilih.value); return; }
    await berhenti();
    await mulai();
  }));

  return { pilih, tombol, info, mulai, berhenti, siapkan: muatDaftar };
}
