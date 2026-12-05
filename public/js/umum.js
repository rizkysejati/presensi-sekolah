// Fungsi bantu yang dipakai semua halaman
const $ = (sel, dalam = document) => dalam.querySelector(sel);

// Membuat elemen HTML. Isinya dipasang sebagai teks biasa, jadi aman dari XSS.
function el(tag, sifat = {}, ...anak) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(sifat)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...anak.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

// Memanggil API. Kalau sesi habis, otomatis kembali ke halaman login.
async function api(url, metode = 'GET', body) {
  const adaFile = body instanceof FormData;
  const res = await fetch(url, {
    method: metode,
    headers: body && !adaFile ? { 'Content-Type': 'application/json' } : {},
    body: body ? (adaFile ? body : JSON.stringify(body)) : undefined,
  });
  if (res.status === 401) {
    location.href = '/login.html';
    throw new Error('login');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.pesan || 'Terjadi kesalahan');
  return data;
}

// Notifikasi kecil di pojok kanan atas. pesan('') menghapus semua notifikasi.
function pesan(isi, galat = false) {
  let wadah = $('#toast-wadah');
  if (!wadah) {
    wadah = el('div', { id: 'toast-wadah', 'aria-live': 'polite' });
    document.body.append(wadah);
  }
  if (!isi) {
    wadah.replaceChildren();
    return;
  }
  const toast = el('div', { className: `toast ${galat ? 'galat' : 'sukses'}`, role: galat ? 'alert' : 'status' },
    el('span', {}, isi),
    el('button', { type: 'button', className: 'toast-tutup', 'aria-label': 'Tutup notifikasi', onclick: () => toast.remove() }, '×'));
  wadah.prepend(toast);
  while (wadah.children.length > 3) wadah.lastChild.remove();
  setTimeout(() => toast.remove(), galat ? 9000 : 5000);
}

// Menjalankan fungsi dan menampilkan pesan kalau gagal
async function jalankan(fn) {
  try {
    await fn();
  } catch (err) {
    if (err.message !== 'login') pesan(err.message, true);
  }
}

const STATUS = [['hadir', 'Hadir'], ['terlambat', 'Terlambat'], ['izin', 'Izin'], ['sakit', 'Sakit'], ['alpa', 'Alpa']];
const LABEL = Object.fromEntries(STATUS);

function lencana(status) {
  return el('span', { className: `lencana s-${status || 'belum'}` }, LABEL[status] || 'Belum absen');
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
function formatTanggal(t) {
  const [th, bl, tg] = t.split('-').map(Number);
  return `${tg} ${BULAN[bl - 1]} ${th}`;
}
function namaHari(t) {
  return HARI[new Date(`${t}T00:00:00`).getDay()];
}
const hhmm = (j) => (j ? j.slice(0, 5) : '-');

// Bunyi sederhana lewat browser (tanpa file suara): 'sukses', 'terlambat', atau 'gagal'
let konteksSuara;
function bunyi(jenis) {
  try {
    konteksSuara = konteksSuara || new (window.AudioContext || window.webkitAudioContext)();
    if (konteksSuara.state === 'suspended') konteksSuara.resume();
    const pola = { sukses: [[880, 0.14]], terlambat: [[660, 0.14], [660, 0.14]], gagal: [[200, 0.4]] }[jenis] || [];
    let t = konteksSuara.currentTime;
    for (const [freq, dur] of pola) {
      const o = konteksSuara.createOscillator();
      const g = konteksSuara.createGain();
      o.type = jenis === 'gagal' ? 'sawtooth' : 'sine';
      o.frequency.value = freq;
      g.gain.value = 0.2;
      o.connect(g);
      g.connect(konteksSuara.destination);
      o.start(t);
      o.stop(t + dur);
      t += dur + 0.08;
    }
  } catch { /* bunyi tidak wajib */ }
}

// ---------- Ikon (SVG tetap, bukan data pengguna, jadi aman lewat innerHTML) ----------
const IKON = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  scan: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><line x1="7" y1="12" x2="17" y2="12"/>',
  cek: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  grafik: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  siswa: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  buku: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  orang: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  atur: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  keluar: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  mata: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  mata_coret: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
  kalender: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  jam: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  berkas: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  daftar: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  panah: '<polyline points="6 9 12 15 18 9"/>',
  naik: '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
};

function ikon(nama) {
  const s = el('span', { className: 'ikon' });
  s.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[nama]}</svg>`;
  return s;
}

// Membungkus kolom password dengan tombol ikon mata (tampilkan / sembunyikan)
function bungkusSandi(input) {
  const tombol = el('button', {
    type: 'button', className: 'mata', 'aria-label': 'Tampilkan password', 'aria-pressed': 'false',
    title: 'Tampilkan atau sembunyikan password',
  }, ikon('mata'));
  tombol.addEventListener('click', () => {
    const tampil = input.type === 'password';
    input.type = tampil ? 'text' : 'password';
    tombol.replaceChildren(ikon(tampil ? 'mata_coret' : 'mata'));
    tombol.setAttribute('aria-label', tampil ? 'Sembunyikan password' : 'Tampilkan password');
    tombol.setAttribute('aria-pressed', String(tampil));
  });
  return el('div', { className: 'sandi-wrap' }, input, tombol);
}

// Halaman utama tiap peran (tujuan setelah login)
function beranda(role) {
  if (role === 'petugas') return '/kiosk.html';
  if (role === 'ortu' || role === 'siswa') return '/anak.html';
  return '/dashboard.html';
}

// Nama hari: 1 = Senin ... 7 = Minggu
const NAMA_HARI = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

// '2026-12-07 03:15:00' (waktu UTC dari database) -> teks waktu lokal
function waktuLokal(w) {
  return new Date(`${w.replace(' ', 'T')}Z`).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

// ---------- Dialog (pengganti confirm/prompt bawaan browser) ----------
// Tombol Esc = batal, Enter = OK (di kolom isian), fokus terkunci di dalam dialog, fokus kembali setelah ditutup.
function bukaDialog({ judul, isi, kolom, ok, batal, bahaya, tanpaBatal, tombolLain }) {
  return new Promise((selesai) => {
    const sebelumnya = document.activeElement;
    const idJudul = `dlg-${Math.random().toString(36).slice(2, 8)}`;
    const input = kolom
      ? el('input', { type: 'text', className: 'modal-input', value: kolom.nilai || '', maxLength: 200, 'aria-label': kolom.label || judul, placeholder: kolom.label || '' })
      : null;
    const tombolOk = el('button', { type: 'button', className: `tombol${bahaya ? ' bahaya' : ''}` }, ok);
    const tombolBatal = tanpaBatal ? null : el('button', { type: 'button', className: 'tombol sekunder' }, batal);
    const tombolTambah = tombolLain ? el('button', { type: 'button', className: 'tombol sekunder' }, tombolLain.label) : null;
    const kotak = el('div', { className: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': idJudul },
      el('h2', { id: idJudul }, judul),
      isi ? (typeof isi === 'string' ? el('p', { className: 'modal-isi' }, isi) : isi) : null,
      input,
      el('div', { className: 'modal-aksi' }, tombolTambah, tombolBatal, tombolOk));
    const latar = el('div', { className: 'modal-latar' }, kotak);
    const hasilBatal = kolom ? null : false;

    function tutup(hasil) {
      document.removeEventListener('keydown', tekanTombol, true);
      latar.remove();
      document.body.classList.remove('modal-buka');
      if (sebelumnya && sebelumnya.focus) sebelumnya.focus();
      selesai(hasil);
    }
    function tekanTombol(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        tutup(tanpaBatal ? true : hasilBatal);
      } else if (e.key === 'Tab') {
        const dapat = [...kotak.querySelectorAll('button, input')].filter((x) => !x.disabled);
        const pertama = dapat[0];
        const terakhir = dapat[dapat.length - 1];
        if (e.shiftKey && document.activeElement === pertama) { e.preventDefault(); terakhir.focus(); }
        else if (!e.shiftKey && document.activeElement === terakhir) { e.preventDefault(); pertama.focus(); }
      } else if (e.key === 'Enter' && input && document.activeElement === input) {
        e.preventDefault();
        tombolOk.click();
      }
    }
    tombolOk.addEventListener('click', () => tutup(kolom ? input.value : true));
    if (tombolBatal) tombolBatal.addEventListener('click', () => tutup(hasilBatal));
    if (tombolTambah) tombolTambah.addEventListener('click', () => tombolLain.fn(tombolTambah));
    latar.addEventListener('mousedown', (e) => { if (e.target === latar) tutup(tanpaBatal ? true : hasilBatal); });

    document.body.append(latar);
    document.body.classList.add('modal-buka');
    document.addEventListener('keydown', tekanTombol, true);
    // Untuk tindakan berbahaya, fokus awal di tombol Batal supaya tidak terpencet tanpa sengaja
    (input || (bahaya && tombolBatal) || tombolOk).focus();
    if (input) input.select();
  });
}

// Pertanyaan ya/tidak. Hasil: true atau false.
const tanya = ({ judul, isi, ok = 'Ya, lanjutkan', batal = 'Batal', bahaya = false }) =>
  bukaDialog({ judul, isi, ok, batal, bahaya });

// Meminta satu isian teks. Hasil: teks (boleh kosong) atau null kalau dibatalkan.
const minta = ({ judul, isi, label, nilai = '', ok = 'Kirim', batal = 'Batal' }) =>
  bukaDialog({ judul, isi, kolom: { label, nilai }, ok, batal });

// Informasi dengan satu tombol. Kalau "salin" diisi, teksnya tampil di kotak dan bisa disalin.
function beriInfo({ judul, isi, salin, ok = 'Selesai' }) {
  const kotakKode = salin ? el('div', { className: 'kotak-kode' }, salin) : null;
  const isiGabung = salin ? el('div', {}, isi ? el('p', { className: 'modal-isi' }, isi) : null, kotakKode) : isi;
  return bukaDialog({
    judul, isi: isiGabung, ok, tanpaBatal: true,
    tombolLain: salin ? {
      label: 'Salin',
      fn: async (tombol) => {
        try { await navigator.clipboard.writeText(salin); tombol.textContent = 'Tersalin'; } catch { tombol.textContent = 'Blok lalu Ctrl+C'; }
      },
    } : null,
  });
}
