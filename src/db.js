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
  `);
  return db;
}

module.exports = { openDb };
