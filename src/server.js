// Titik masuk: menjalankan server
const config = require('./config');
const { bukaDb } = require('./db/koneksi');
const { createApp } = require('./app');
const { sekarangDi } = require('./services/waktu');
const { jalankanOtomatis } = require('./services/penutupan');

if (!config.jwtSecret || config.jwtSecret.length < 32) {
  console.error('JWT_SECRET di file .env kosong atau kurang dari 32 karakter.');
  process.exit(1);
}

const db = bukaDb(config.dbPath);
const app = createApp({
  db,
  jwtSecret: config.jwtSecret,
  secureCookie: config.production,
  zona: config.zonaWaktu,
  uploadDir: config.uploadDir,
});

app.listen(config.port, () => {
  console.log(`Server jalan di http://localhost:${config.port}`);
});

// Tiap menit: kalau "Alpa otomatis" dinyalakan di Pengaturan dan jam tutup sudah lewat, hari ditutup
setInterval(() => {
  try {
    const hasil = jalankanOtomatis({ db, sekarang: () => sekarangDi(config.zonaWaktu) });
    if (hasil) console.log(`Tutup hari otomatis: ${hasil.ditandai} siswa dicatat alpa`);
  } catch (err) {
    console.error('Tutup hari otomatis gagal:', err);
  }
}, 60 * 1000).unref();
