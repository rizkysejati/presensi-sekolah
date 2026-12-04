// Daftar tabel. "IF NOT EXISTS" membuat database lama otomatis ketambahan tabel baru.
// Skema versi MySQL ada di docs/skema-mysql.sql
const { AWAL } = require('../services/pengaturan');

function buatSkema(db) {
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
      aktif         INTEGER NOT NULL DEFAULT 1,
      dibuat_pada   TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_siswa_kelas ON siswa(kelas_id);

    CREATE TABLE IF NOT EXISTS pengaturan (
      kunci TEXT PRIMARY KEY,
      nilai TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS presensi (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      siswa_id     INTEGER NOT NULL REFERENCES siswa(id),
      tanggal      TEXT NOT NULL,
      status       TEXT NOT NULL CHECK (status IN ('hadir','terlambat','izin','sakit','alpa')),
      jam_masuk    TEXT,
      jam_pulang   TEXT,
      metode       TEXT NOT NULL DEFAULT 'qr' CHECK (metode IN ('qr','nis','manual')),
      keterangan   TEXT,
      dicatat_oleh INTEGER REFERENCES users(id) ON DELETE SET NULL,
      dibuat_pada  TEXT NOT NULL DEFAULT (datetime('now')),
      diubah_pada  TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (siswa_id, tanggal)
    );
    CREATE INDEX IF NOT EXISTS idx_presensi_tanggal ON presensi(tanggal);
  `);

  // Database dari Tahap 2 belum punya kolom "aktif" di tabel siswa
  const kolomSiswa = db.prepare('PRAGMA table_info(siswa)').all().map((k) => k.name);
  if (!kolomSiswa.includes('aktif')) {
    db.exec('ALTER TABLE siswa ADD COLUMN aktif INTEGER NOT NULL DEFAULT 1');
  }

  // Isi pengaturan awal (tidak menimpa yang sudah ada)
  const isi = db.prepare('INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES (?, ?)');
  for (const [kunci, nilai] of Object.entries(AWAL)) isi.run(kunci, nilai);
}

module.exports = { buatSkema };
