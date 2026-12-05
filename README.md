# Presensi Sekolah (QR)

Web presensi siswa dengan QR code sebagai metode utama.

## Roadmap

- [x] Versi 1: Absen QR dasar dan rekap
- [x] Versi 2: Izin, peran lengkap, koreksi
- [ ] Versi 3: Notifikasi dan laporan
- [ ] Versi 4: Absen per mata pelajaran
- [ ] Versi 5: Keamanan, offline, PWA
- [ ] Versi 6: Kedisiplinan dan multi-sekolah

## Menjalankan

```bash
npm install
cp .env.example .env     # Windows: Copy-Item .env.example .env, lalu isi JWT_SECRET dan ADMIN_PASSWORD
npm test
npm run seed             # membuat akun admin pertama
npm run seed:demo        # (opsional) data contoh: guru, petugas, kelas, siswa, ortu, riwayat presensi
npm start                # buka http://localhost:3000
```

## Struktur folder

```
src/
  server.js, app.js, config.js, seed.js
  db/          koneksi dan skema database (SQLite)
  middleware/  cek login dan peran
  routes/      alamat API (satu file per topik)
  services/    aturan bisnis: presensi, rekap, dashboard, impor, Excel, QR
  utils/       fungsi validasi kecil
public/        halaman web (HTML, CSS, JS)
test/          tes otomatis
tools/         alat bantu tes
docs/          panduan pindah database dan skema MySQL
```

## Aturan kerja Git

- `main`: kode stabil. `develop`: pengembangan harian. `fitur/nama-fitur`: satu branch per fitur.
- Pesan commit: `feat:`, `fix:`, `docs:`, `chore:`
- Jangan pernah commit `.env`, folder `data/`, atau data siswa asli.
