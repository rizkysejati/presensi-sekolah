// Merakit aplikasi Express (dijalankan oleh server.js)
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path = require('path');
const { buatAuth } = require('./middleware/auth');
const { sekarangDi } = require('./services/waktu');
const { buatLayananPresensi } = require('./services/presensi');
const { buatLayananRekap } = require('./services/rekap');
const { buatLayananDashboard } = require('./services/dashboard');
const { buatRouterAuth } = require('./routes/auth');
const { buatRouterPengguna } = require('./routes/pengguna');
const { buatRouterTahunAjaran } = require('./routes/tahunAjaran');
const { buatRouterKelas } = require('./routes/kelas');
const { buatRouterSiswa } = require('./routes/siswa');
const { buatRouterPengaturan } = require('./routes/pengaturan');
const { buatRouterPresensi } = require('./routes/presensi');
const { buatRouterRekap } = require('./routes/rekap');
const { buatRouterDashboard } = require('./routes/dashboard');
const { buatRouterKartu } = require('./routes/kartu');

// "sekarang" bisa diganti saat tes supaya jam bisa diatur sesuka hati
function createApp({ db, jwtSecret, secureCookie = false, loginMax = 10, zona = 'Asia/Pontianak', sekarang }) {
  const app = express();
  const { wajibLogin, wajibRole } = buatAuth(db, jwtSecret);
  const waktu = sekarang || (() => sekarangDi(zona));

  const presensi = buatLayananPresensi({ db, sekarang: waktu });
  const rekap = buatLayananRekap({ db, presensi });
  const dashboard = buatLayananDashboard({ db, presensi, sekarang: waktu });
  const dasar = { db, wajibLogin, wajibRole, sekarang: waktu };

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
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());

  // Library pemindai QR kamera diambil dari folder node_modules
  app.get('/vendor/html5-qrcode.min.js', (req, res, next) => {
    const file = path.join(__dirname, '..', 'node_modules', 'html5-qrcode', 'html5-qrcode.min.js');
    res.sendFile(file, (err) => { if (err) next(); });
  });

  app.get('/', (req, res) => res.redirect('/login.html'));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use('/api/auth', buatRouterAuth({ db, jwtSecret, secureCookie, loginMax, wajibLogin }));
  app.use('/api/pengguna', buatRouterPengguna(dasar));
  app.use('/api/tahun-ajaran', buatRouterTahunAjaran(dasar));
  app.use('/api/kelas', buatRouterKelas(dasar));
  app.use('/api/siswa', buatRouterSiswa(dasar));
  app.use('/api/pengaturan', buatRouterPengaturan(dasar));
  app.use('/api/presensi', buatRouterPresensi({ ...dasar, presensi }));
  app.use('/api/rekap', buatRouterRekap({ ...dasar, rekap }));
  app.use('/api/dashboard', buatRouterDashboard({ ...dasar, dashboard }));
  app.use('/api/kartu', buatRouterKartu(dasar));

  // Route /api yang tidak dikenal
  app.use('/api', (req, res) => res.status(404).json({ pesan: 'Tidak ditemukan' }));

  // Penanganan error
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ pesan: 'Format JSON tidak valid' });
    }
    if (err.name === 'MulterError') {
      const pesan = err.code === 'LIMIT_FILE_SIZE' ? 'File terlalu besar (maksimal 2 MB)' : 'Gagal mengunggah file';
      return res.status(400).json({ pesan });
    }
    console.error(err);
    res.status(500).json({ pesan: 'Terjadi kesalahan di server' });
  });

  return app;
}

module.exports = { createApp };
