// Membuka database SQLite (satu file) dan memastikan semua tabel ada
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const { buatSkema } = require('./skema');

function bukaDb(dbPath) {
  // Buat folder database kalau belum ada (kecuali database sementara di memori)
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  buatSkema(db);
  return db;
}

module.exports = { bukaDb };
