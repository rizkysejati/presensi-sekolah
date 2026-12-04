// Tes tahun ajaran, kelas, siswa, dan pengguna. Jalankan dengan: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { dengan, dasar, idPengguna } = require('../tools/bantu-uji');

const siswaContoh = (o = {}) => ({ nis: '5001', nisn: '0012345678', nama: 'Tes Siswa', jenis_kelamin: 'L', ...o });

test('11. tahun ajaran: guru ditolak tambah, admin boleh, format salah ditolak', () => dengan(async ({ api }) => {
  const isi = { nama: '2026/2027', semester_aktif: 'ganjil', aktif: true };
  assert.equal((await api('POST', '/api/tahun-ajaran', 'guru1', isi)).status, 403);
  assert.equal((await api('POST', '/api/tahun-ajaran', 'admin', isi)).status, 201);
  assert.equal((await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026-2027' })).status, 400);
  assert.equal((await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026/2028' })).status, 400);
}));

test('12. hanya satu tahun ajaran yang berjalan', () => dengan(async ({ api }) => {
  await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2025/2026', aktif: true });
  await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026/2027', aktif: true });
  const aktif = (await api('GET', '/api/tahun-ajaran', 'admin')).data.filter((t) => t.aktif);
  assert.equal(aktif.length, 1);
  assert.equal(aktif[0].nama, '2026/2027');
}));

test('13. tahun ajaran kembar 409, yang punya kelas tidak bisa dihapus 409', () => dengan(async ({ api }) => {
  const { tahunId } = await dasar(api);
  assert.equal((await api('POST', '/api/tahun-ajaran', 'admin', { nama: '2026/2027' })).status, 409);
  assert.equal((await api('DELETE', `/api/tahun-ajaran/${tahunId}`, 'admin')).status, 409);
}));

test('14. kelas: wali harus guru aktif, nama kembar ditolak', () => dengan(async ({ api }) => {
  const { tahunId } = await dasar(api);
  const petugasId = await idPengguna(api, 'petugas1');
  assert.equal((await api('POST', '/api/kelas', 'admin', { nama: 'X IPS 1', tahun_ajaran_id: tahunId, wali_id: petugasId })).status, 400);
  assert.equal((await api('POST', '/api/kelas', 'admin', { nama: 'X IPA 1', tahun_ajaran_id: tahunId })).status, 409);
}));

test('15. kelas: guru hanya melihat kelas yang dia walikan', () => dengan(async ({ api }) => {
  await dasar(api);
  const guru = await api('GET', '/api/kelas', 'guru1');
  assert.equal(guru.data.length, 1);
  assert.equal(guru.data[0].nama, 'X IPA 1');
  assert.equal((await api('GET', '/api/kelas', 'admin')).data.length, 2);
  assert.equal((await api('GET', '/api/kelas', 'petugas1')).status, 403);
}));

test('16. siswa: token QR 24 karakter dan unik; NISN kosong jadi null', () => dengan(async ({ api }) => {
  const a = await api('POST', '/api/siswa', 'admin', siswaContoh());
  const b = await api('POST', '/api/siswa', 'admin', siswaContoh({ nis: '5002', nisn: '' }));
  assert.equal(a.status, 201);
  assert.equal(a.data.qr_token.length, 24);
  assert.equal(b.data.nisn, null);
  assert.notEqual(a.data.qr_token, b.data.qr_token);
}));

test('17. siswa: NIS ganda 409, NISN salah 400, jenis kelamin salah 400', () => dengan(async ({ api }) => {
  await api('POST', '/api/siswa', 'admin', siswaContoh());
  const ganda = await api('POST', '/api/siswa', 'admin', siswaContoh({ nisn: '' }));
  assert.equal(ganda.status, 409);
  assert.match(ganda.pesan, /NIS/);
  assert.equal((await api('POST', '/api/siswa', 'admin', siswaContoh({ nis: '2', nisn: '123' }))).status, 400);
  assert.equal((await api('POST', '/api/siswa', 'admin', siswaContoh({ nis: '3', jenis_kelamin: 'X' }))).status, 400);
}));

test('18. siswa: token hanya terlihat admin; guru hanya kelasnya; petugas ditolak', () => dengan(async ({ api }) => {
  await dasar(api);
  const admin = await api('GET', '/api/siswa', 'admin');
  assert.equal(admin.data.length, 3);
  assert.ok(admin.data[0].qr_token);
  const guru = await api('GET', '/api/siswa', 'guru1');
  assert.equal(guru.data.length, 2);
  assert.equal(guru.data[0].qr_token, undefined);
  assert.equal((await api('GET', '/api/siswa', 'petugas1')).status, 403);
}));

test('19. siswa: filter kelas dan pencarian nama/NIS', () => dengan(async ({ api }) => {
  const { k2 } = await dasar(api);
  assert.equal((await api('GET', `/api/siswa?kelas_id=${k2}`, 'admin')).data.length, 1);
  assert.equal((await api('GET', '/api/siswa?q=sari', 'admin')).data.length, 1);
  assert.equal((await api('GET', '/api/siswa?q=2001', 'admin')).data.length, 1);
  assert.equal((await api('GET', '/api/siswa?kelas_id=abc', 'admin')).status, 400);
}));

test('20. siswa: token baru berubah, ubah data, hapus', () => dengan(async ({ api }) => {
  const s = (await api('POST', '/api/siswa', 'admin', siswaContoh())).data;
  assert.equal((await api('POST', `/api/siswa/${s.id}/token-baru`, 'guru1')).status, 403);
  const baru = await api('POST', `/api/siswa/${s.id}/token-baru`, 'admin');
  assert.notEqual(baru.data.qr_token, s.qr_token);
  const ubah = await api('PUT', `/api/siswa/${s.id}`, 'admin', siswaContoh({ nama: 'Nama Baru' }));
  assert.equal(ubah.data.nama, 'Nama Baru');
  assert.equal((await api('DELETE', `/api/siswa/${s.id}`, 'admin')).status, 200);
  assert.equal((await api('DELETE', `/api/siswa/${s.id}`, 'admin')).status, 404);
}));

test('21. kelas berisi siswa tidak bisa dihapus (409)', () => dengan(async ({ api }) => {
  const { k1 } = await dasar(api);
  assert.equal((await api('DELETE', `/api/kelas/${k1}`, 'admin')).status, 409);
}));

test('22. pengguna: tambah guru lalu bisa login; password pendek 400; username kembar 409', () => dengan(async ({ api, login }) => {
  const isi = { username: 'Guru9', nama: 'Guru Sembilan', role: 'guru', password: 'rahasia123' };
  const r = await api('POST', '/api/pengguna', 'admin', isi);
  assert.equal(r.status, 201);
  assert.equal(r.data.username, 'guru9');
  assert.equal(r.data.password_hash, undefined);
  assert.equal((await login('guru9', 'rahasia123')).res.status, 200);
  assert.equal((await api('POST', '/api/pengguna', 'admin', { ...isi, username: 'guru8', password: '123' })).status, 400);
  assert.equal((await api('POST', '/api/pengguna', 'admin', isi)).status, 409);
  assert.equal((await api('GET', '/api/pengguna', 'guru1')).status, 403);
}));

test('23. pengguna: admin tidak bisa menonaktifkan diri; guru nonaktif langsung ditolak dan dicabut dari wali', () => dengan(async ({ api }) => {
  const { guru1 } = await dasar(api);
  const adminId = await idPengguna(api, 'admin');
  assert.equal((await api('PUT', `/api/pengguna/${adminId}`, 'admin', { nama: 'Admin Tes', role: 'admin', aktif: false })).status, 400);
  const off = await api('PUT', `/api/pengguna/${guru1}`, 'admin', { nama: 'Guru Satu', role: 'guru', aktif: false });
  assert.equal(off.status, 200);
  assert.equal((await api('GET', '/api/auth/me', 'guru1')).status, 401);
  const kelas = (await api('GET', '/api/kelas', 'admin')).data.find((k) => k.nama === 'X IPA 1');
  assert.equal(kelas.wali_id, null);
}));
