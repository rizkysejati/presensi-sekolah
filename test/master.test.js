// Jalankan dengan: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');

const SECRET = 'rahasia-untuk-tes-minimal-32-karakter-ya';
const PASS = 'passwordku123';

// Menyalakan server tes (database di memori) dan login 3 akun: admin, guru1, petugas1
async function mulai() {
  const db = openDb(':memory:');
  const hash = bcrypt.hashSync(PASS, 4);
  const ins = db.prepare('INSERT INTO users (username, password_hash, nama, role) VALUES (?,?,?,?)');
  ins.run('admin', hash, 'Admin Tes', 'admin');
  ins.run('guru1', hash, 'Guru Satu', 'guru');
  ins.run('petugas1', hash, 'Petugas Satu', 'petugas');
  const app = createApp({ db, jwtSecret: SECRET, loginMax: 1000 });
  const server = await new Promise((ok) => { const s = app.listen(0, () => ok(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  const cookie = {};
  for (const u of ['admin', 'guru1', 'petugas1']) {
    const r = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u, password: PASS }),
    });
    cookie[u] = r.headers.getSetCookie()[0].split(';')[0];
  }

  // siapa: 'admin' | 'guru1' | 'petugas1' | null (tanpa login)
  async function api(metode, url, siapa, body) {
    const res = await fetch(base + url, {
      method: metode,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(siapa ? { Cookie: cookie[siapa] } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const isi = await res.json().catch(() => ({}));
    return { status: res.status, data: isi.data, pesan: isi.pesan };
  }
  return { server, base, api };
}

async function dengan(fn) {
  const c = await mulai();
  try {
    await fn(c);
  } finally {
    c.server.closeAllConnections();
    c.server.close();
  }
}

async function idPengguna(api, username) {
  const r = await api('GET', '/api/pengguna', 'admin');
  return r.data.find((u) => u.username === username).id;
}

// Data dasar: tahun ajaran 2026/2027 (berjalan) + kelas "X IPA 1" dengan wali guru1
async function dasar(api) {
  const t = await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026/2027', semester_aktif: 'ganjil', aktif: true });
  const guruId = await idPengguna(api, 'guru1');
  const k = await api('POST', '/api/kelas', 'admin', { nama: 'X IPA 1', tahun_ajaran_id: t.data.id, wali_id: guruId });
  return { tahunId: t.data.id, kelasId: k.data.id, guruId };
}

const siswaContoh = (o = {}) => ({ nis: '1001', nisn: '0012345678', nama: 'Budi Santoso', jenis_kelamin: 'L', ...o });

test('11. semua data master butuh login (401)', () => dengan(async ({ api }) => {
  for (const url of ['/api/tahun-ajaran', '/api/kelas', '/api/siswa', '/api/pengguna']) {
    assert.equal((await api('GET', url, null)).status, 401, url);
  }
}));

test('12. tahun ajaran: guru ditolak tambah (403), admin boleh (201), guru boleh lihat', () => dengan(async ({ api }) => {
  const isi = { nama: '2026/2027', semester_aktif: 'ganjil', aktif: true };
  assert.equal((await api('POST', '/api/tahun-ajaran', 'guru1', isi)).status, 403);
  assert.equal((await api('POST', '/api/tahun-ajaran', 'admin', isi)).status, 201);
  assert.equal((await api('GET', '/api/tahun-ajaran', 'guru1')).status, 200);
}));

test('13. tahun ajaran: format salah ditolak (400)', () => dengan(async ({ api }) => {
  assert.equal((await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026-2027' })).status, 400);
  assert.equal((await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026/2028' })).status, 400);
}));

test('14. hanya satu tahun ajaran yang berjalan', () => dengan(async ({ api }) => {
  await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2025/2026', aktif: true });
  await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026/2027', aktif: true });
  const daftar = (await api('GET', '/api/tahun-ajaran', 'admin')).data.filter((t) => t.aktif);
  assert.equal(daftar.length, 1);
  assert.equal(daftar[0].nama, '2026/2027');
}));

test('15. tahun ajaran kembar 409; yang punya kelas tidak bisa dihapus 409', () => dengan(async ({ api }) => {
  const { tahunId } = await dasar(api);
  assert.equal((await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026/2027' })).status, 409);
  assert.equal((await api('DELETE', `/api/tahun-ajaran/${tahunId}`, 'admin')).status, 409);
}));

test('16. kelas: wali harus guru aktif', () => dengan(async ({ api }) => {
  const { tahunId } = await dasar(api);
  const petugasId = await idPengguna(api, 'petugas1');
  const salah = await api('POST', '/api/kelas', 'admin', { nama: 'X IPA 2', tahun_ajaran_id: tahunId, wali_id: petugasId });
  assert.equal(salah.status, 400);
  const daftar = await api('GET', '/api/kelas', 'guru1');
  assert.equal(daftar.data[0].wali_nama, 'Guru Satu');
}));

test('17. kelas: nama kembar di tahun ajaran yang sama ditolak (409)', () => dengan(async ({ api }) => {
  const { tahunId } = await dasar(api);
  const r = await api('POST', '/api/kelas', 'admin', { nama: 'X IPA 1', tahun_ajaran_id: tahunId });
  assert.equal(r.status, 409);
}));

test('18. siswa: token QR 24 karakter dan unik', () => dengan(async ({ api }) => {
  const { kelasId } = await dasar(api);
  const a = await api('POST', '/api/siswa', 'admin', siswaContoh({ kelas_id: kelasId }));
  const b = await api('POST', '/api/siswa', 'admin', siswaContoh({ nis: '1002', nisn: '', nama: 'Sari' }));
  assert.equal(a.status, 201);
  assert.equal(a.data.qr_token.length, 24);
  assert.equal(b.status, 201);
  assert.equal(b.data.nisn, null);
  assert.notEqual(a.data.qr_token, b.data.qr_token);
}));

test('19. siswa: NIS ganda 409, NISN salah 400, jenis kelamin salah 400', () => dengan(async ({ api }) => {
  await api('POST', '/api/siswa', 'admin', siswaContoh());
  const ganda = await api('POST', '/api/siswa', 'admin', siswaContoh({ nisn: '' }));
  assert.equal(ganda.status, 409);
  assert.match(ganda.pesan, /NIS/);
  assert.equal((await api('POST', '/api/siswa', 'admin', siswaContoh({ nis: '2', nisn: '123' }))).status, 400);
  assert.equal((await api('POST', '/api/siswa', 'admin', siswaContoh({ nis: '3', jenis_kelamin: 'X' }))).status, 400);
}));

test('20. token QR hanya terlihat admin; guru tanpa token; petugas ditolak', () => dengan(async ({ api }) => {
  await api('POST', '/api/siswa', 'admin', siswaContoh());
  assert.ok((await api('GET', '/api/siswa', 'admin')).data[0].qr_token);
  const guru = await api('GET', '/api/siswa', 'guru1');
  assert.equal(guru.status, 200);
  assert.equal(guru.data[0].qr_token, undefined);
  assert.equal((await api('GET', '/api/siswa', 'petugas1')).status, 403);
}));

test('21. siswa: filter kelas dan pencarian nama/NIS', () => dengan(async ({ api }) => {
  const { tahunId, kelasId } = await dasar(api);
  const k2 = (await api('POST', '/api/kelas', 'admin', { nama: 'X IPA 2', tahun_ajaran_id: tahunId })).data.id;
  await api('POST', '/api/siswa', 'admin', siswaContoh({ kelas_id: kelasId }));
  await api('POST', '/api/siswa', 'admin', siswaContoh({ nis: '1002', nisn: '', nama: 'Sari Dewi', kelas_id: k2 }));
  assert.equal((await api('GET', `/api/siswa?kelas_id=${kelasId}`, 'admin')).data.length, 1);
  assert.equal((await api('GET', '/api/siswa?q=sari', 'admin')).data.length, 1);
  assert.equal((await api('GET', '/api/siswa?q=1002', 'admin')).data.length, 1);
  assert.equal((await api('GET', '/api/siswa?kelas_id=abc', 'admin')).status, 400);
}));

test('22. token QR baru: token berubah, guru ditolak', () => dengan(async ({ api }) => {
  const s = (await api('POST', '/api/siswa', 'admin', siswaContoh())).data;
  assert.equal((await api('POST', `/api/siswa/${s.id}/token-baru`, 'guru1')).status, 403);
  const baru = await api('POST', `/api/siswa/${s.id}/token-baru`, 'admin');
  assert.equal(baru.status, 200);
  assert.notEqual(baru.data.qr_token, s.qr_token);
}));

test('23. siswa: ubah dan hapus (hapus lagi -> 404)', () => dengan(async ({ api }) => {
  const s = (await api('POST', '/api/siswa', 'admin', siswaContoh())).data;
  const ubah = await api('PUT', `/api/siswa/${s.id}`, 'admin', siswaContoh({ nama: 'Budi Baru' }));
  assert.equal(ubah.status, 200);
  assert.equal(ubah.data.nama, 'Budi Baru');
  assert.equal(ubah.data.qr_token, s.qr_token);
  assert.equal((await api('DELETE', `/api/siswa/${s.id}`, 'admin')).status, 200);
  assert.equal((await api('DELETE', `/api/siswa/${s.id}`, 'admin')).status, 404);
  assert.equal((await api('PUT', `/api/siswa/${s.id}`, 'admin', siswaContoh())).status, 404);
}));

test('24. kelas berisi siswa tidak bisa dihapus (409), setelah kosong bisa', () => dengan(async ({ api }) => {
  const { kelasId } = await dasar(api);
  const s = (await api('POST', '/api/siswa', 'admin', siswaContoh({ kelas_id: kelasId }))).data;
  assert.equal((await api('DELETE', `/api/kelas/${kelasId}`, 'admin')).status, 409);
  await api('DELETE', `/api/siswa/${s.id}`, 'admin');
  assert.equal((await api('DELETE', `/api/kelas/${kelasId}`, 'admin')).status, 200);
}));

test('25. pengguna: tambah guru lalu bisa login; password pendek 400; username kembar 409', () => dengan(async ({ api, base }) => {
  const isi = { username: 'Guru2', nama: 'Guru Dua', role: 'guru', password: 'rahasia123' };
  const r = await api('POST', '/api/pengguna', 'admin', isi);
  assert.equal(r.status, 201);
  assert.equal(r.data.username, 'guru2');
  assert.equal(r.data.password_hash, undefined);
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'guru2', password: 'rahasia123' }),
  });
  assert.equal(login.status, 200);
  assert.equal((await api('POST', '/api/pengguna', 'admin', { ...isi, username: 'guru3', password: '123' })).status, 400);
  assert.equal((await api('POST', '/api/pengguna', 'admin', isi)).status, 409);
  assert.equal((await api('GET', '/api/pengguna', 'guru1')).status, 403);
}));

test('26. admin tidak bisa menonaktifkan dirinya; guru nonaktif langsung ditolak', () => dengan(async ({ api }) => {
  const adminId = await idPengguna(api, 'admin');
  const diri = await api('PUT', `/api/pengguna/${adminId}`, 'admin', { nama: 'Admin Tes', role: 'admin', aktif: false });
  assert.equal(diri.status, 400);
  const guruId = await idPengguna(api, 'guru1');
  const off = await api('PUT', `/api/pengguna/${guruId}`, 'admin', { nama: 'Guru Satu', role: 'guru', aktif: false });
  assert.equal(off.status, 200);
  assert.equal((await api('GET', '/api/siswa', 'guru1')).status, 401);
}));

test('27. guru yang dinonaktifkan dicabut dari wali kelas', () => dengan(async ({ api }) => {
  const { guruId } = await dasar(api);
  await api('PUT', `/api/pengguna/${guruId}`, 'admin', { nama: 'Guru Satu', role: 'guru', aktif: false });
  const kelas = await api('GET', '/api/kelas', 'admin');
  assert.equal(kelas.data[0].wali_id, null);
}));
