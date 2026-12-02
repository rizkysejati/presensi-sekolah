// Halaman kelola data (khusus admin)
const $ = (id) => document.getElementById(id);

// Membuat elemen HTML. Isinya dipasang sebagai teks biasa, jadi aman dari XSS.
function el(tag, sifat = {}, ...anak) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(sifat)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e[k] = v;
  }
  e.append(...anak.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

// Memanggil API. Kalau sesi habis, otomatis kembali ke halaman login.
async function api(url, metode = 'GET', body) {
  const res = await fetch(url, {
    method: metode,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    location.href = '/login.html';
    throw new Error('login');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.pesan || 'Terjadi kesalahan');
  return data;
}

function tampilPesan(isi, galat = false) {
  const p = $('pesan');
  p.textContent = isi;
  p.className = galat ? 'galat' : 'sukses';
}

async function jalankan(fn) {
  try {
    await fn();
  } catch (err) {
    if (err.message !== 'login') tampilPesan(err.message, true);
  }
}

async function tokenBaru(row) {
  if (!confirm(`Buat token QR baru untuk ${row.nama}? Kartu QR lama tidak akan berlaku lagi.`)) return;
  await api(`/api/siswa/${row.id}/token-baru`, 'POST');
  tampilPesan('Token QR baru sudah dibuat.');
}

// Pengaturan tiap tab: field = isian formulir, kolom = kolom tabel
// t: teks | sandi | pilih | cek.  ref = isi pilihan diambil dari API.
const MODUL = {
  tahun: {
    judul: 'Tahun ajaran',
    url: '/api/tahun-ajaran',
    field: [
      { n: 'nama', l: 'Tahun ajaran (contoh 2026/2027)', t: 'teks' },
      { n: 'semester_aktif', l: 'Semester', t: 'pilih', opsi: [['ganjil', 'Ganjil'], ['genap', 'Genap']] },
      { n: 'aktif', l: 'Tahun ajaran yang sedang berjalan', t: 'cek' },
    ],
    kolom: [['nama', 'Tahun ajaran'], ['semester_aktif', 'Semester'], ['aktif', 'Berjalan', (v) => (v ? 'Ya' : '')]],
  },
  kelas: {
    judul: 'Kelas',
    url: '/api/kelas',
    field: [
      { n: 'nama', l: 'Nama kelas (contoh X IPA 1)', t: 'teks' },
      { n: 'tahun_ajaran_id', l: 'Tahun ajaran', t: 'pilih', ref: 'tahun' },
      { n: 'wali_id', l: 'Wali kelas', t: 'pilih', ref: 'guru', kosong: '(belum ada)' },
    ],
    kolom: [['nama', 'Kelas'], ['tahun_ajaran_nama', 'Tahun ajaran'], ['wali_nama', 'Wali kelas'], ['jumlah_siswa', 'Jumlah siswa']],
  },
  siswa: {
    judul: 'Siswa',
    url: '/api/siswa',
    saring: true,
    field: [
      { n: 'nis', l: 'NIS', t: 'teks' },
      { n: 'nisn', l: 'NISN (10 angka, boleh kosong)', t: 'teks' },
      { n: 'nama', l: 'Nama lengkap', t: 'teks' },
      { n: 'jenis_kelamin', l: 'Jenis kelamin', t: 'pilih', opsi: [['L', 'Laki-laki'], ['P', 'Perempuan']] },
      { n: 'kelas_id', l: 'Kelas', t: 'pilih', ref: 'kelas', kosong: '(belum ada kelas)' },
    ],
    kolom: [['nis', 'NIS'], ['nama', 'Nama'], ['jenis_kelamin', 'L/P'], ['kelas_nama', 'Kelas']],
    aksi: [{ label: 'Token QR baru', fn: tokenBaru }],
  },
  pengguna: {
    judul: 'Pengguna',
    url: '/api/pengguna',
    tanpaHapus: true,
    field: [
      { n: 'username', l: 'Username', t: 'teks', hanyaBaru: true },
      { n: 'nama', l: 'Nama lengkap', t: 'teks' },
      { n: 'role', l: 'Peran', t: 'pilih', opsi: [['guru', 'Guru'], ['petugas', 'Petugas gerbang'], ['admin', 'Admin']] },
      { n: 'password', l: 'Password (minimal 8 karakter)', t: 'sandi' },
      { n: 'aktif', l: 'Akun aktif', t: 'cek', hanyaUbah: true },
    ],
    kolom: [['username', 'Username'], ['nama', 'Nama'], ['role', 'Peran'], ['aktif', 'Aktif', (v) => (v ? 'Ya' : 'Tidak')]],
  },
};

let tab = 'tahun';
let sedangUbah = null; // baris yang sedang diubah (null = mode tambah)

async function muatRef(ref) {
  if (ref === 'tahun') return (await api('/api/tahun-ajaran')).data.map((r) => [r.id, r.nama]);
  if (ref === 'kelas') return (await api('/api/kelas')).data.map((r) => [r.id, `${r.nama} (${r.tahun_ajaran_nama})`]);
  if (ref === 'guru') {
    return (await api('/api/pengguna')).data.filter((r) => r.role === 'guru' && r.aktif).map((r) => [r.id, r.nama]);
  }
  return [];
}

async function buatForm() {
  const m = MODUL[tab];
  $('judul-form').textContent = `${sedangUbah ? 'Ubah' : 'Tambah'} ${m.judul.toLowerCase()}`;
  const isi = $('isi-form');
  isi.replaceChildren();
  for (const f of m.field) {
    if (f.hanyaUbah && !sedangUbah) continue;
    const id = `f-${f.n}`;
    if (f.t === 'cek') {
      isi.append(el('label', { className: 'cek' }, el('input', { id, type: 'checkbox' }), ` ${f.l}`));
      continue;
    }
    let input;
    if (f.t === 'pilih') {
      const opsi = f.ref ? await muatRef(f.ref) : f.opsi;
      input = el('select', { id },
        f.kosong ? el('option', { value: '' }, f.kosong) : null,
        opsi.map(([v, l]) => el('option', { value: String(v) }, l)));
    } else {
      input = el('input', {
        id,
        type: f.t === 'sandi' ? 'password' : 'text',
        autocomplete: 'off',
        maxLength: 100,
        placeholder: f.t === 'sandi' && sedangUbah ? 'Kosongkan jika tidak diganti' : '',
      });
    }
    isi.append(el('div', { className: 'baris' }, el('label', { htmlFor: id }, f.l), input));
  }
  if (sedangUbah) isiForm(sedangUbah);
}

function isiForm(row) {
  for (const f of MODUL[tab].field) {
    const i = $(`f-${f.n}`);
    if (!i) continue;
    if (f.t === 'cek') i.checked = !!row[f.n];
    else if (f.t === 'sandi') i.value = '';
    else i.value = row[f.n] === null || row[f.n] === undefined ? '' : String(row[f.n]);
    if (f.hanyaBaru) i.disabled = true;
  }
}

function ambilNilai() {
  const o = {};
  for (const f of MODUL[tab].field) {
    const i = $(`f-${f.n}`);
    if (!i || (sedangUbah && f.hanyaBaru)) continue;
    if (f.t === 'cek') o[f.n] = i.checked;
    else if (f.t === 'pilih' && f.ref) o[f.n] = i.value === '' ? null : Number(i.value);
    else if (f.t === 'sandi') { if (i.value !== '') o[f.n] = i.value; }
    else o[f.n] = i.value;
  }
  return o;
}

async function muatDaftar() {
  const m = MODUL[tab];
  let url = m.url;
  if (m.saring) {
    const p = new URLSearchParams();
    if ($('cari').value.trim()) p.set('q', $('cari').value.trim());
    if ($('filter-kelas').value) p.set('kelas_id', $('filter-kelas').value);
    if ([...p].length) url += `?${p}`;
  }
  const { data } = await api(url);

  $('kepala').replaceChildren(
    el('tr', {}, m.kolom.map(([, l]) => el('th', {}, l)), el('th', {}, 'Aksi')));

  const baris = data.length
    ? data.map((row) => el('tr', {},
        m.kolom.map(([k, , fmt]) => el('td', {}, fmt ? fmt(row[k]) : (row[k] ?? ''))),
        el('td', { className: 'aksi' },
          el('button', { type: 'button', className: 'sekunder', onclick: () => jalankan(() => mulaiUbah(row)) }, 'Ubah'),
          m.tanpaHapus ? null : el('button', { type: 'button', className: 'bahaya', onclick: () => jalankan(() => hapus(row)) }, 'Hapus'),
          (m.aksi || []).map((a) => el('button', { type: 'button', className: 'sekunder', onclick: () => jalankan(() => a.fn(row)) }, a.label)))))
    : [el('tr', {}, el('td', { colSpan: m.kolom.length + 1 }, 'Belum ada data. Isi formulir di atas untuk menambah.'))];
  $('isi-tabel').replaceChildren(...baris);
}

async function mulaiUbah(row) {
  sedangUbah = row;
  await buatForm();
  $('form').scrollIntoView({ behavior: 'smooth' });
}

async function hapus(row) {
  if (!confirm(`Hapus "${row.nama}"? Data yang dihapus tidak bisa dikembalikan.`)) return;
  await api(`${MODUL[tab].url}/${row.id}`, 'DELETE');
  tampilPesan('Data dihapus');
  sedangUbah = null;
  await buatForm();
  await muatDaftar();
}

async function pilihTab(nama) {
  tab = nama;
  sedangUbah = null;
  $('pesan').textContent = '';
  document.querySelectorAll('#tab button').forEach((b) => b.classList.toggle('aktif', b.dataset.tab === tab));
  const m = MODUL[tab];
  $('saring').hidden = !m.saring;
  if (m.saring) {
    const opsi = await muatRef('kelas');
    $('filter-kelas').replaceChildren(
      el('option', { value: '' }, 'Semua kelas'),
      opsi.map(([v, l]) => el('option', { value: String(v) }, l)));
  }
  await buatForm();
  await muatDaftar();
}

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  jalankan(async () => {
    const m = MODUL[tab];
    const url = sedangUbah ? `${m.url}/${sedangUbah.id}` : m.url;
    await api(url, sedangUbah ? 'PUT' : 'POST', ambilNilai());
    tampilPesan(sedangUbah ? 'Perubahan disimpan' : 'Data ditambahkan');
    sedangUbah = null;
    await buatForm();
    await muatDaftar();
  });
});

$('btn-batal').addEventListener('click', () => {
  sedangUbah = null;
  $('pesan').textContent = '';
  jalankan(buatForm);
});

let waktu;
$('cari').addEventListener('input', () => {
  clearTimeout(waktu);
  waktu = setTimeout(() => jalankan(muatDaftar), 300);
});
$('filter-kelas').addEventListener('change', () => jalankan(muatDaftar));

(async () => {
  const res = await fetch('/api/auth/me');
  if (!res.ok) { location.href = '/login.html'; return; }
  const { user } = await res.json();
  if (user.role !== 'admin') { location.href = '/dashboard.html'; return; }
  document.querySelectorAll('#tab button').forEach((b) =>
    b.addEventListener('click', () => jalankan(() => pilihTab(b.dataset.tab))));
  jalankan(() => pilihTab('tahun'));
})();
