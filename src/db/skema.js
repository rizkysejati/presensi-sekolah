// Daftar tabel. "IF NOT EXISTS" membuat database lama otomatis ketambahan tabel baru.
// Skema versi MySQL ada di docs/skema-mysql.sql
const { AWAL } = require('../services/pengaturan');

const PERAN = "'admin','guru','petugas','kepsek','ortu','siswa'";

const definisiUsers = (nama) => `
  CREATE TABLE ${nama} (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    nama          TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN (${PERAN})),
    aktif         INTEGER NOT NULL DEFAULT 1,
    dibuat_pada   TEXT NOT NULL DEFAULT (datetime('now'))
  )`;

// Database Versi 1 hanya mengenal 3 peran. SQLite tidak bisa mengubah aturan CHECK,
// jadi tabel users dibuat ulang (isi lama disalin).
function migrasiUsers(db) {
  const baris = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (!baris || baris.sql.includes("'kepsek'")) return;
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      db.exec(definisiUsers('users_baru'));
      db.exec(
        'INSERT INTO users_baru (id, username, password_hash, nama, role, aktif, dibuat_pada) ' +
        'SELECT id, username, password_hash, nama, role, aktif, dibuat_pada FROM users'
      );
      db.exec('DROP TABLE users');
      db.exec('ALTER TABLE users_baru RENAME TO users');
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
}

function buatSkema(db) {
  db.exec(definisiUsers('users').replace('CREATE TABLE users', 'CREATE TABLE IF NOT EXISTS users'));
  migrasiUsers(db);

  db.exec(`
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

    -- Versi 2 --
    -- Akun orang tua dan akun siswa terhubung ke data siswa lewat tabel ini
    CREATE TABLE IF NOT EXISTS tautan_siswa (
      user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      siswa_id INTEGER NOT NULL REFERENCES siswa(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, siswa_id)
    );

    CREATE TABLE IF NOT EXISTS izin (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      siswa_id       INTEGER NOT NULL REFERENCES siswa(id),
      jenis          TEXT NOT NULL CHECK (jenis IN ('izin','sakit','dispensasi')),
      tanggal_mulai  TEXT NOT NULL,
      tanggal_selesai TEXT NOT NULL,
      alasan         TEXT NOT NULL,
      bukti          TEXT,
      status         TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu','disetujui','ditolak')),
      diajukan_oleh  INTEGER REFERENCES users(id) ON DELETE SET NULL,
      diproses_oleh  INTEGER REFERENCES users(id) ON DELETE SET NULL,
      catatan_proses TEXT,
      dibuat_pada    TEXT NOT NULL DEFAULT (datetime('now')),
      diproses_pada  TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_izin_siswa ON izin(siswa_id);

    CREATE TABLE IF NOT EXISTS libur (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      tanggal_mulai   TEXT NOT NULL,
      tanggal_selesai TEXT NOT NULL,
      keterangan      TEXT NOT NULL
    );

    -- Jam masuk/pulang khusus: kelas tertentu dan/atau hari tertentu (1 = Senin ... 7 = Minggu)
    CREATE TABLE IF NOT EXISTS jadwal_jam (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      kelas_id   INTEGER REFERENCES kelas(id) ON DELETE CASCADE,
      hari       INTEGER CHECK (hari BETWEEN 1 AND 7),
      jam_masuk  TEXT NOT NULL,
      jam_pulang TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_jadwal_unik ON jadwal_jam (COALESCE(kelas_id, 0), COALESCE(hari, 0));

    CREATE TABLE IF NOT EXISTS log_aktivitas (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      waktu     TEXT NOT NULL DEFAULT (datetime('now')),
      user_id   INTEGER,
      nama_user TEXT NOT NULL,
      aksi      TEXT NOT NULL,
      objek     TEXT,
      objek_id  INTEGER,
      detail    TEXT
    );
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
