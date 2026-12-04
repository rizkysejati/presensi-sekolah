-- Skema MySQL / MariaDB setara dengan skema SQLite di src/db/skema.js
-- Cara pakai: buka phpMyAdmin (XAMPP) -> tab SQL -> tempel seluruh isi file ini -> Go

CREATE DATABASE IF NOT EXISTS presensi_sekolah CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE presensi_sekolah;

CREATE TABLE users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(30)  NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  nama          VARCHAR(100) NOT NULL,
  role          ENUM('admin','guru','petugas') NOT NULL,
  aktif         TINYINT(1) NOT NULL DEFAULT 1,
  dibuat_pada   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE tahun_ajaran (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama           VARCHAR(9) NOT NULL UNIQUE,
  semester_aktif ENUM('ganjil','genap') NOT NULL DEFAULT 'ganjil',
  aktif          TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE kelas (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama            VARCHAR(30) NOT NULL,
  tahun_ajaran_id INT UNSIGNED NOT NULL,
  wali_id         INT UNSIGNED NULL,
  UNIQUE KEY uq_kelas (nama, tahun_ajaran_id),
  CONSTRAINT fk_kelas_tahun FOREIGN KEY (tahun_ajaran_id) REFERENCES tahun_ajaran(id),
  CONSTRAINT fk_kelas_wali  FOREIGN KEY (wali_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE siswa (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nis           VARCHAR(30)  NOT NULL UNIQUE,
  nisn          CHAR(10)     NULL UNIQUE,
  nama          VARCHAR(100) NOT NULL,
  jenis_kelamin ENUM('L','P') NOT NULL,
  kelas_id      INT UNSIGNED NULL,
  qr_token      VARCHAR(32)  NOT NULL UNIQUE,
  aktif         TINYINT(1) NOT NULL DEFAULT 1,
  dibuat_pada   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_siswa_kelas (kelas_id),
  CONSTRAINT fk_siswa_kelas FOREIGN KEY (kelas_id) REFERENCES kelas(id)
) ENGINE=InnoDB;

CREATE TABLE pengaturan (
  kunci VARCHAR(50)  PRIMARY KEY,
  nilai VARCHAR(200) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE presensi (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  siswa_id     INT UNSIGNED NOT NULL,
  tanggal      DATE NOT NULL,
  status       ENUM('hadir','terlambat','izin','sakit','alpa') NOT NULL,
  jam_masuk    TIME NULL,
  jam_pulang   TIME NULL,
  metode       ENUM('qr','nis','manual') NOT NULL DEFAULT 'qr',
  keterangan   VARCHAR(200) NULL,
  dicatat_oleh INT UNSIGNED NULL,
  dibuat_pada  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diubah_pada  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_presensi (siswa_id, tanggal),
  KEY idx_presensi_tanggal (tanggal),
  CONSTRAINT fk_presensi_siswa FOREIGN KEY (siswa_id) REFERENCES siswa(id),
  CONSTRAINT fk_presensi_user  FOREIGN KEY (dicatat_oleh) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

INSERT INTO pengaturan (kunci, nilai) VALUES
  ('nama_sekolah', 'Sekolah Kita'), ('jam_masuk', '07:00'), ('toleransi_menit', '5'),
  ('jam_pulang', '14:00'), ('jeda_scan_detik', '10');
