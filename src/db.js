// Membuka database SQLite dan membuat tabel jika belum ada
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

function openDb(dbPath) {
  // Buat folder database kalau belum ada (kecuali database sementara di memori)
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // "IF NOT EXISTS" membuat database lama (Tahap 1) otomatis ketambahan tabel baru
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      username      TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      nama          TEXT NOT NULL,
      role          TEXT NOT NULL CHECK (role IN ('admin','guru','petugas')),
      aktif         INTEGER NOT NULL DEFAULT 1,
      dibuat_pada   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tahun_ajaran (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      nama           TEXT NOT NULL UNIQUE,
      semester_aktif TEXT NOT NULL DEFAULT 'ganjil' CHECK (semester_aktif IN ('ganjil','genap')),
      aktif          INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS kelas (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      nama            TEXT NOT NULL,
      tahun_ajaran_id INTEGER NOT NULL REFERENCES tahun_ajaran(id),
      wali_id         INTEGER REFERENCES users(id) ON DELETE SET NULL,
      UNIQUE (nama, tahun_ajaran_id)
    );

    CREATE TABLE IF NOT EXISTS siswa (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      nis           TEXT NOT NULL UNIQUE,
      nisn          TEXT UNIQUE,
      nama          TEXT NOT NULL,
      jenis_kelamin TEXT NOT NULL CHECK (jenis_kelamin IN ('L','P')),
      kelas_id      INTEGER REFERENCES kelas(id),
      qr_token      TEXT NOT NULL UNIQUE,
      dibuat_pada   TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_siswa_kelas ON siswa(kelas_id);
  `);
  return db;
}

module.exports = { openDb };
