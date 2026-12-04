# Memilih dan memindahkan database

## Kenapa proyek ini memakai SQLite

- Tidak perlu instal apa pun: seluruh data ada di satu file `data/presensi.sqlite`.
- Cadangan (backup) cukup menyalin file itu.
- Sangat cukup untuk **satu sekolah** (ratusan sampai beberapa ribu siswa). Scan presensi hanya
  menulis beberapa baris per detik.

## Kapan sebaiknya pindah ke MySQL (atau MariaDB)

- Dipakai oleh **banyak sekolah** sekaligus (Versi 6).
- Server web dan database mau ditaruh di mesin berbeda.
- Ada beberapa program yang menulis ke database di saat yang sama.
- Butuh alat bantu bawaan seperti phpMyAdmin, replikasi, atau backup terjadwal oleh hosting.

## Langkah pindah ke MySQL (dengan XAMPP di Windows)

1. **Pasang dan nyalakan MySQL.** Buka XAMPP Control Panel, klik Start pada MySQL.
2. **Buat database dan tabel.** Buka http://localhost/phpmyadmin, tab SQL, tempel seluruh isi
   `docs/skema-mysql.sql`, klik Go.
3. **Buat user khusus** (jangan memakai `root` untuk aplikasi). Di tab SQL:
   ```sql
   CREATE USER 'presensi'@'localhost' IDENTIFIED BY 'password-kuat-anda';
   GRANT ALL PRIVILEGES ON presensi_sekolah.* TO 'presensi'@'localhost';
   FLUSH PRIVILEGES;
   ```
4. **Pasang library MySQL:** `npm install mysql2`
5. **Tambahkan ke `.env`:**
   ```
   DB_HOST=localhost
   DB_USER=presensi
   DB_PASSWORD=password-kuat-anda
   DB_NAME=presensi_sekolah
   ```
6. **Ubah kode.** `better-sqlite3` bekerja serempak (sinkron), sedangkan `mysql2` bekerja
   async. Artinya setiap pemanggilan `db.prepare(...).get/all/run(...)` harus menjadi
   `await pool.query(...)`, dan fungsinya menjadi `async`. File yang berubah:
   - `src/db/koneksi.js` (membuat koneksi `mysql2/promise`) dan `src/db/skema.js` (tidak dipakai lagi)
   - semua file di `src/services/` dan `src/routes/`, `src/middleware/auth.js`, `src/seed.js`
   - file tes (`tools/bantu-uji.js` memakai database sementara)
7. **Sesuaikan perbedaan SQL:**

   | SQLite | MySQL |
   |---|---|
   | `datetime('now')` | `NOW()` |
   | `INSERT ... ON CONFLICT(kolom) DO UPDATE SET x = excluded.x` | `INSERT ... ON DUPLICATE KEY UPDATE x = VALUES(x)` |
   | `INSERT OR IGNORE` | `INSERT IGNORE` |
   | `db.transaction(fn)` | `conn.beginTransaction()` ... `commit()` / `rollback()` |
   | kode error `SQLITE_CONSTRAINT_UNIQUE` | `ER_DUP_ENTRY` |
   | `PRAGMA table_info` | tidak perlu (skema dibuat dari file SQL) |

8. **Pindahkan data lama.** Dari SQLite, ekspor tiap tabel ke CSV (misalnya dengan DB Browser for
   SQLite), lalu di phpMyAdmin pilih tabel, menu Import, format CSV. Urutan: `users`,
   `tahun_ajaran`, `kelas`, `siswa`, `pengaturan`, `presensi` (urutan ini menjaga relasi).
9. **Uji.** Jalankan `npm test` sampai semua lulus, lalu coba scan dan rekap secara manual.

> Langkah 6 dan 7 adalah pekerjaan terbesar. Kalau sudah waktunya, minta saja:
> "pindahkan proyek ini ke MySQL". Saya buatkan semua file yang berubah (versi async), skrip
> pemindah data, dan tes yang disesuaikan.

## Kalau nanti dipakai banyak sekolah (Versi 6)

Ada dua cara memisahkan data antar sekolah:

1. **Satu database, kolom `sekolah_id`** (disarankan). Tambahkan tabel `sekolah`, lalu kolom
   `sekolah_id` di `users`, `tahun_ajaran`, `kelas`, `siswa`, `pengaturan`. Semua query
   ditambah `WHERE sekolah_id = ?` yang diambil dari akun yang login. Mudah dirawat dan
   dibackup, laporan lintas sekolah juga gampang.
2. **Satu database per sekolah.** Data tiap sekolah benar-benar terpisah, tetapi
   perawatannya berat: tiap perubahan skema harus dijalankan di semua database, dan
   koneksi harus berganti-ganti.

## Backup

- SQLite: salin `data/presensi.sqlite` (hentikan server dulu, atau salin saat sepi) ke tempat aman,
  misalnya flash disk atau Google Drive. Lakukan rutin, misalnya tiap akhir pekan.
- MySQL: phpMyAdmin -> Export, atau `mysqldump presensi_sekolah > cadangan.sql`.
