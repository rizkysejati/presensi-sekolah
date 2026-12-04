// Membuat akun admin pertama: npm run seed
const bcrypt = require('bcryptjs');
const config = require('./config');
const { bukaDb } = require('./db/koneksi');

const username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

if (!password || password.length < 8) {
  console.error('ADMIN_PASSWORD di .env wajib diisi (minimal 8 karakter).');
  process.exit(1);
}

const db = bukaDb(config.dbPath);
const sudahAda = db.prepare('SELECT id FROM users WHERE username = ?').get(username);

if (sudahAda) {
  console.log(`Admin "${username}" sudah ada, tidak diubah.`);
} else {
  db.prepare('INSERT INTO users (username, password_hash, nama, role) VALUES (?, ?, ?, ?)')
    .run(username, bcrypt.hashSync(password, 10), 'Administrator', 'admin');
  console.log(`Admin "${username}" berhasil dibuat.`);
}
