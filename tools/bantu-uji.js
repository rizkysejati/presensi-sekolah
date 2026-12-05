// Alat bantu untuk file tes (bukan tes). Menyalakan server dengan database di memori
// dan jam palsu yang bisa diatur.
const fs = require('fs');
const os = require('os');
const path = require('path');
const bcrypt = require('bcryptjs');
const { bukaDb } = require('../src/db/koneksi');
const { createApp } = require('../src/app');

const SECRET = 'rahasia-untuk-tes-minimal-32-karakter-ya';
const PASS = 'passwordku123';

// Akun tes (semua berpassword PASS): admin, guru1, guru2, petugas1, kepsek1, ortu1, ortu2, siswa1; budi = guru nonaktif
async function mulai(opsi = {}) {
  const db = bukaDb(':memory:');
  const hash = bcrypt.hashSync(PASS, 4); // cost kecil agar tes cepat
  const ins = db.prepare('INSERT INTO users (username, password_hash, nama, role, aktif) VALUES (?,?,?,?,?)');
  ins.run('admin', hash, 'Admin Tes', 'admin', 1);
  ins.run('guru1', hash, 'Guru Satu', 'guru', 1);
  ins.run('guru2', hash, 'Guru Dua', 'guru', 1);
  ins.run('petugas1', hash, 'Petugas Satu', 'petugas', 1);
  ins.run('kepsek1', hash, 'Kepala Sekolah', 'kepsek', 1);
  ins.run('ortu1', hash, 'Ortu Satu', 'ortu', 1);
  ins.run('ortu2', hash, 'Ortu Dua', 'ortu', 1);
  ins.run('siswa1', hash, 'Siswa Satu', 'siswa', 1);
  ins.run('budi', hash, 'Budi Nonaktif', 'guru', 0);

  // 2026-12-07 adalah hari Senin. Jam awal 06:50 (sebelum jam masuk 07:00).
  let waktu = { tanggal: '2026-12-07', jam: '06:50:00' };
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'presensi-uji-'));
  const app = createApp({
    db, jwtSecret: SECRET, loginMax: 1000, sekarang: () => ({ ...waktu }), uploadDir, ...opsi,
  });
  const server = await new Promise((ok) => { const s = app.listen(0, () => ok(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function login(username, password = PASS) {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    return { res, cookie: (res.headers.getSetCookie()[0] || '').split(';')[0] };
  }

  const cookie = {};
  for (const u of ['admin', 'guru1', 'guru2', 'petugas1', 'kepsek1', 'ortu1', 'ortu2', 'siswa1']) cookie[u] = (await login(u)).cookie;

  // siapa: 'admin' | 'guru1' | 'guru2' | 'petugas1' | null (tanpa login)
  async function api(metode, url, siapa, body) {
    const res = await fetch(base + url, {
      method: metode,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(siapa ? { Cookie: cookie[siapa] } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const isi = await res.json().catch(() => ({}));
    return { status: res.status, data: isi.data, pesan: isi.pesan, isi };
  }

  return {
    db, server, base, api, login, cookie,
    setWaktu: (tanggal, jam) => { waktu = { tanggal, jam }; },
    tutup: () => { server.closeAllConnections(); server.close(); fs.rmSync(uploadDir, { recursive: true, force: true }); },
  };
}

async function dengan(fn, opsi) {
  const c = await mulai(opsi);
  try {
    await fn(c);
  } finally {
    c.tutup();
  }
}

async function idPengguna(api, username) {
  const r = await api('GET', '/api/pengguna', 'admin');
  return r.data.find((u) => u.username === username).id;
}

// Data dasar: tahun ajaran 2026/2027 (berjalan), kelas "X IPA 1" (wali guru1), "X IPA 2" (wali guru2),
// dan dua siswa di X IPA 1 serta satu siswa di X IPA 2.
async function dasar(api) {
  const t = await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026/2027', semester_aktif: 'ganjil', aktif: true });
  const guru1 = await idPengguna(api, 'guru1');
  const guru2 = await idPengguna(api, 'guru2');
  const k1 = (await api('POST', '/api/kelas', 'admin', { nama: 'X IPA 1', tahun_ajaran_id: t.data.id, wali_id: guru1 })).data.id;
  const k2 = (await api('POST', '/api/kelas', 'admin', { nama: 'X IPA 2', tahun_ajaran_id: t.data.id, wali_id: guru2 })).data.id;
  const buat = async (o) => (await api('POST', '/api/siswa', 'admin', { jenis_kelamin: 'L', ...o })).data;
  const budi = await buat({ nis: '1001', nisn: '0012345678', nama: 'Budi Santoso', kelas_id: k1 });
  const sari = await buat({ nis: '1002', nama: 'Sari Dewi', jenis_kelamin: 'P', kelas_id: k1 });
  const andi = await buat({ nis: '2001', nama: 'Andi Wijaya', kelas_id: k2 });
  return { tahunId: t.data.id, k1, k2, guru1, guru2, budi, sari, andi };
}

// Menautkan akun ortu/siswa ke siswa (langsung ke database, tanpa lewat API)
function tautkan(c, username, siswaId) {
  const u = c.db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  c.db.prepare('INSERT INTO tautan_siswa (user_id, siswa_id) VALUES (?, ?)').run(u.id, siswaId);
}

module.exports = { SECRET, PASS, mulai, dengan, idPengguna, dasar, tautkan };
