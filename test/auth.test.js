// Tes login, logout, dan pembatasan peran. Jalankan dengan: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { dengan, mulai, PASS } = require('../tools/bantu-uji');

test('1. login benar -> 200 dan cookie httpOnly', () => dengan(async ({ login }) => {
  const { res } = await login('admin');
  assert.equal(res.status, 200);
  assert.match(res.headers.getSetCookie()[0], /HttpOnly/i);
  const data = await res.json();
  assert.equal(data.user.role, 'admin');
  assert.equal(data.user.password_hash, undefined);
}));

test('2. password salah -> 401', () => dengan(async ({ login }) => {
  assert.equal((await login('admin', 'salahsalah')).res.status, 401);
}));

test('3. username tidak ada -> pesan sama dengan password salah', () => dengan(async ({ login }) => {
  const a = await (await login('tidakada', PASS)).res.json();
  const b = await (await login('admin', 'salahsalah')).res.json();
  assert.equal(a.pesan, b.pesan);
}));

test('4. akun nonaktif tidak bisa login', () => dengan(async ({ login }) => {
  assert.equal((await login('budi')).res.status, 401);
}));

test('5. /me tanpa login atau dengan token palsu -> 401', () => dengan(async ({ base }) => {
  assert.equal((await fetch(`${base}/api/auth/me`)).status, 401);
  const palsu = await fetch(`${base}/api/auth/me`, { headers: { Cookie: 'token=abc.def.ghi' } });
  assert.equal(palsu.status, 401);
}));

test('6. /me dengan login -> data user', () => dengan(async ({ api }) => {
  const r = await api('GET', '/api/auth/me', 'guru1');
  assert.equal(r.status, 200);
  assert.equal(r.isi.user.nama, 'Guru Satu');
}));

test('7. logout menghapus cookie', () => dengan(async ({ base }) => {
  const res = await fetch(`${base}/api/auth/logout`, { method: 'POST' });
  assert.equal(res.status, 200);
  assert.match(res.headers.getSetCookie()[0], /^token=;/);
}));

test('8. input login kosong -> 400', () => dengan(async ({ base }) => {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
  });
  assert.equal(res.status, 400);
}));

test('9. terlalu banyak percobaan login -> 429', async () => {
  const c = await mulai({ loginMax: 3 });
  try {
    let status;
    for (let i = 0; i < 4; i++) status = (await c.login('admin', 'salahsalah')).res.status;
    assert.equal(status, 429);
  } finally {
    c.tutup();
  }
});

test('10. semua data butuh login (401)', () => dengan(async ({ api }) => {
  for (const url of ['/api/tahun-ajaran', '/api/kelas', '/api/siswa', '/api/pengguna', '/api/pengaturan', '/api/dashboard', '/api/presensi/terbaru']) {
    assert.equal((await api('GET', url, null)).status, 401, url);
  }
}));
