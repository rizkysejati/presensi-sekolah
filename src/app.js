// Merakit aplikasi Express (belum dijalankan; dijalankan oleh server.js)
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path = require('path');
const { buatAuth } = require('./auth');
const { buatRouterAuth } = require('./routes/auth');
const { buatRouterTahunAjaran, buatRouterKelas } = require('./routes/master');
const { buatRouterSiswa } = require('./routes/siswa');
const { buatRouterPengguna } = require('./routes/pengguna');

function createApp({ db, jwtSecret, secureCookie = false, loginMax = 10 }) {
  const app = express();
  const { wajibLogin, wajibRole } = buatAuth(db, jwtSecret);

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          // Dimatikan agar tidak bermasalah saat dites lewat http://localhost
          'upgrade-insecure-requests': null,
        },
      },
    })
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/', (req, res) => res.redirect('/login.html'));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use('/api/auth', buatRouterAuth({ db, jwtSecret, secureCookie, loginMax, wajibLogin }));

  // Data master (Tahap 2)
  const deps = { db, wajibLogin, wajibRole };
  app.use('/api/tahun-ajaran', buatRouterTahunAjaran(deps));
  app.use('/api/kelas', buatRouterKelas(deps));
  app.use('/api/siswa', buatRouterSiswa(deps));
  app.use('/api/pengguna', buatRouterPengguna(deps));

  // Route contoh untuk menguji pembatasan peran (hanya admin)
  app.get('/api/admin/ping', wajibLogin, wajibRole('admin'), (req, res) => {
    res.json({ pesan: 'pong, kamu admin' });
  });

  // Route /api yang tidak dikenal
  app.use('/api', (req, res) => res.status(404).json({ pesan: 'Tidak ditemukan' }));

  // Penanganan error
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ pesan: 'Format JSON tidak valid' });
    }
    console.error(err);
    res.status(500).json({ pesan: 'Terjadi kesalahan di server' });
  });

  return app;
}

module.exports = { createApp };
