// Route: /api/presensi (scan, aktivitas terbaru, presensi manual per kelas)
const express = require('express');
const { idAngka } = require('../utils/validasi');
const { tanggalValid } = require('../services/waktu');
const { bolehAksesKelas } = require('../services/akses');

function buatRouterPresensi({ db, wajibLogin, wajibRole, presensi, sekarang }) {
  const router = express.Router();
  const semua = [wajibLogin, wajibRole('admin', 'guru', 'petugas')];
  const pengajar = [wajibLogin, wajibRole('admin', 'guru')];

  router.post('/scan', ...semua, (req, res) => {
    const hasil = presensi.scan(req.body && req.body.kode, req.user.id);
    res.status(hasil.hasil === 'tidak_valid' ? 404 : 200).json(hasil);
  });

  router.get('/terbaru', ...semua, (req, res) => {
    const batas = Math.min(idAngka(req.query.limit) || 15, 50);
    res.json({ data: presensi.terbaru(req.user, batas) });
  });

  // Mengambil kelas dari URL sekaligus memeriksa hak akses (guru hanya kelasnya sendiri)
  function kelasDariUrl(req, res) {
    const kelasId = idAngka(req.params.kelasId);
    const kelas = kelasId && db.prepare('SELECT id, nama FROM kelas WHERE id = ?').get(kelasId);
    if (!kelas) {
      res.status(404).json({ pesan: 'Kelas tidak ditemukan' });
      return null;
    }
    if (!bolehAksesKelas(db, req.user, kelas.id)) {
      res.status(403).json({ pesan: 'Ini bukan kelas yang kamu walikan' });
      return null;
    }
    return kelas;
  }

  router.get('/kelas/:kelasId', ...pengajar, (req, res) => {
    const kelas = kelasDariUrl(req, res);
    if (!kelas) return;
    const tanggal = req.query.tanggal === undefined ? sekarang().tanggal : req.query.tanggal;
    if (!tanggalValid(tanggal)) return res.status(400).json({ pesan: 'Tanggal harus berformat YYYY-MM-DD' });
    res.json({ kelas, tanggal, data: presensi.daftarKelas(kelas.id, tanggal) });
  });

  router.put('/kelas/:kelasId', ...pengajar, (req, res) => {
    const kelas = kelasDariUrl(req, res);
    if (!kelas) return;
    const b = req.body || {};
    if (!tanggalValid(b.tanggal)) return res.status(400).json({ pesan: 'Tanggal harus berformat YYYY-MM-DD' });
    const h = presensi.simpanKelas(kelas.id, b.tanggal, b.data, req.user.id);
    if (h.galat) return res.status(400).json({ pesan: h.galat });
    res.json({ pesan: 'Presensi disimpan', tersimpan: h.tersimpan });
  });

  return router;
}

module.exports = { buatRouterPresensi };
