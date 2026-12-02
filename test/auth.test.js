// Jalankan dengan: npm test
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');

const SECRET = 'rahasia-untuk-tes-minimal-32-karakter-ya';
const PASS = 'passwordku123';

// Menyalakan server tes dengan database sementara di memori
function mulai(opsi = {}) {
  const db = openDb(':memory:');
  const hash = bcrypt.hashSync(PASS, 4); // cost kecil agar tes cepat
  const ins = db.prepare('INSERT INTO users (username, password_hash, nama, role, aktif) VALUES (?,?,?,?,?)');
  ins.run('admin', hash, 'Admin Tes', 'admin', 1);
  ins.run('guru1', hash, 'Guru Tes', 'guru', 1);
  ins.run('budi', hash, 'Budi Nonaktif', 'guru', 0);
  const app = createApp({ db, jwtSecret: SECRET, loginMax: 1000, ...opsi });
  return new Promise((resolve) => {
    const server = app.listen(0, () =>
      resolve({ server, base: `http://127.0.0.1:${server.address().port}` })
    );
  });
}

async function login(base, username, password) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const cookie = (res.headers.getSetCookie()[0] || '').split(';')[0];
  return { res, cookie };
}

let utama;
before(async () => { utama = await mulai(); });
after(() => { utama.server.closeAllConnections(); utama.server.close(); });

test('1. login benar -> 200 dan cookie httpOnly', async () => {
  const { res } = await login(utama.base, 'admin', PASS);
  assert.equal(res.status, 200);
  assert.match(res.headers.getSetCookie()[0], /HttpOnly/i);
  const data = await res.json();
  assert.equal(data.user.role, 'admin');
  assert.equal(data.user.password_hash, undefined);
});

test('2. password salah -> 401', async () => {
  const { res } = await login(utama.base, 'admin', 'salahsalah');
  assert.equal(res.status, 401);
});

test('3. username tidak ada -> 401 dengan pesan yang sama', async () => {
  const a = await (await login(utama.base, 'tidakada', PASS)).res.json();
  const b = await (await login(utama.base, 'admin', 'salahsalah')).res.json();
  assert.equal(a.pesan, b.pesan);
});

test('4. akun nonaktif tidak bisa login', async () => {
  const { res } = await login(utama.base, 'budi', PASS);
  assert.equal(res.status, 401);
});

test('5. /me tanpa login atau token palsu -> 401', async () => {
  const tanpa = await fetch(`${utama.base}/api/auth/me`);
  assert.equal(tanpa.status, 401);
  const palsu = await fetch(`${utama.base}/api/auth/me`, { headers: { Cookie: 'token=abc.def.ghi' } });
  assert.equal(palsu.status, 401);
});

test('6. /me dengan login -> 200 dan data user', async () => {
  const { cookie } = await login(utama.base, 'guru1', PASS);
  const res = await fetch(`${utama.base}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).user.nama, 'Guru Tes');
});

test('7. guru ditolak (403), admin boleh (200) di route khusus admin', async () => {
  const guru = await login(utama.base, 'guru1', PASS);
  const r1 = await fetch(`${utama.base}/api/admin/ping`, { headers: { Cookie: guru.cookie } });
  assert.equal(r1.status, 403);
  const admin = await login(utama.base, 'admin', PASS);
  const r2 = await fetch(`${utama.base}/api/admin/ping`, { headers: { Cookie: admin.cookie } });
  assert.equal(r2.status, 200);
});

test('8. logout menghapus cookie', async () => {
  const res = await fetch(`${utama.base}/api/auth/logout`, { method: 'POST' });
  assert.equal(res.status, 200);
  assert.match(res.headers.getSetCookie()[0], /^token=;/);
});

test('9. input kosong -> 400', async () => {
  const res = await fetch(`${utama.base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 400);
});

test('10. terlalu banyak percobaan login -> 429', async () => {
  const kecil = await mulai({ loginMax: 3 });
  try {
    let status;
    for (let i = 0; i < 4; i++) status = (await login(kecil.base, 'admin', 'salahsalah')).res.status;
    assert.equal(status, 429);
  } finally {
    kecil.server.closeAllConnections();
    kecil.server.close();
  }
});
