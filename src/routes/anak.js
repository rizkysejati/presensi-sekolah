// Route: /api/anak (untuk akun orang tua dan siswa: kehadiran anak/diri sendiri)
const express = require('express');
const { idAngka } = require('../utils/validasi');
const { bulanValid, rentangBulan } = require('../services/waktu');
const { bolehLihatSiswa } = require('../services/akses');

function buatRouterAnak({ db, wajibLogin, wajibRole, sekarang }) {
  const router = express.Router();
  const akun = [wajibLogin, wajibRole('ortu', 'siswa')];

  router.get('/', ...akun, (req, res) => {
    res.json({
      data: db
        .prepare(
          `SELECT s.id, s.nis, s.nama, k.nama AS kelas
           FROM tautan_siswa t JOIN siswa s ON s.id = t.siswa_id LEFT JOIN kelas k ON k.id = s.kelas_id
           WHERE t.user_id = ? AND s.aktif = 1 ORDER BY s.nama`
        )
        .all(req.user.id),
    });
  });

  router.get('/:siswaId/presensi', ...akun, (req, res) => {
    const id = idAngka(req.params.siswaId);
    if (!id || !bolehLihatSiswa(db, req.user, id)) return res.status(404).json({ pesan: 'Siswa tidak ditemukan' });
    const hariIni = sekarang().tanggal;
    const bulan = req.query.bulan === undefined ? hariIni.slice(0, 7) : req.query.bulan;
    if (!bulanValid(bulan)) return res.status(400).json({ pesan: 'Bulan harus berformat YYYY-MM' });
    const { awal, akhir } = rentangBulan(bulan);
    const baris = db
      .prepare(
        `SELECT tanggal, status, jam_masuk, jam_pulang, keterangan FROM presensi
         WHERE siswa_id = ? AND tanggal BETWEEN ? AND ? AND tanggal <= ? ORDER BY tanggal`
      )
      .all(id, awal, akhir, hariIni);
    const ringkasan = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0 };
    for (const b of baris) ringkasan[b.status] += 1;
    const siswa = db
      .prepare('SELECT s.id, s.nis, s.nama, k.nama AS kelas FROM siswa s LEFT JOIN kelas k ON k.id = s.kelas_id WHERE s.id = ?')
      .get(id);
    res.json({ data: { siswa, bulan, ringkasan, baris } });
  });

  return router;
}

module.exports = { buatRouterAnak };
