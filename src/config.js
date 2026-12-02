// Membaca pengaturan dari file .env
require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET,
  dbPath: process.env.DB_PATH || './data/presensi.sqlite',
  // Kalau true, cookie hanya dikirim lewat HTTPS.
  // Aktifkan (NODE_ENV=production) hanya jika web sudah pakai HTTPS.
  production: process.env.NODE_ENV === 'production',
};
