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

function pesan(isi, galat = false) {
  const p = $('#pesan');
  if (!p) return;
  p.textContent = isi;
  p.className = galat ? 'galat' : 'sukses';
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
