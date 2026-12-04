// Titik masuk: menjalankan server
const config = require('./config');
const { bukaDb } = require('./db/koneksi');
const { createApp } = require('./app');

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
});

app.listen(config.port, () => {
  console.log(`Server jalan di http://localhost:${config.port}`);
});
