// Route: /api/rekap (rekap harian dan bulanan, plus ekspor Excel)
const express = require('express');
const { idAngka } = require('../utils/validasi');
const { tanggalValid, bulanValid } = require('../services/waktu');
const { bolehAksesKelas } = require('../services/akses');
const { baca: bacaPengaturan } = require('../services/pengaturan');
const excel = require('../services/excel');

function buatRouterRekap({ db, wajibLogin, wajibRole, rekap, sekarang }) {
  const router = express.Router();
  const pengajar = [wajibLogin, wajibRole('admin', 'guru', 'kepsek')];

  function kelasDariQuery(req, res) {
    const kelasId = idAngka(req.query.kelas_id);
    if (!kelasId) {
      res.status(400).json({ pesan: 'kelas_id wajib diisi' });
      return null;
    }
    if (!db.prepare('SELECT 1 FROM kelas WHERE id = ?').get(kelasId)) {
      res.status(404).json({ pesan: 'Kelas tidak ditemukan' });
      return null;
    }
    if (!bolehAksesKelas(db, req.user, kelasId)) {
      res.status(403).json({ pesan: 'Ini bukan kelas yang kamu walikan' });
      return null;
    }
    return kelasId;
  }

  function dataHarian(req, res) {
    const kelasId = kelasDariQuery(req, res);
    if (!kelasId) return null;
    const tanggal = req.query.tanggal === undefined ? sekarang().tanggal : req.query.tanggal;
    if (!tanggalValid(tanggal)) {
      res.status(400).json({ pesan: 'Tanggal harus berformat YYYY-MM-DD' });
      return null;
    }
    return rekap.harian(kelasId, tanggal);
  }

  function dataBulanan(req, res) {
    const kelasId = kelasDariQuery(req, res);
    if (!kelasId) return null;
    const bulan = req.query.bulan === undefined ? sekarang().tanggal.slice(0, 7) : req.query.bulan;
    if (!bulanValid(bulan)) {
      res.status(400).json({ pesan: 'Bulan harus berformat YYYY-MM' });
      return null;
    }
    return rekap.bulanan(kelasId, bulan, sekarang().tanggal);
  }

  router.get('/harian', ...pengajar, (req, res) => {
    const d = dataHarian(req, res);
    if (d) res.json({ data: d });
  });

  router.get('/harian/export', ...pengajar, async (req, res, next) => {
    try {
      const d = dataHarian(req, res);
      if (!d) return;
      const { wb, namaFile } = excel.rekapHarian(d, bacaPengaturan(db).nama_sekolah);
      await excel.kirim(res, wb, namaFile);
    } catch (err) {
      next(err);
    }
  });

  router.get('/bulanan', ...pengajar, (req, res) => {
    const d = dataBulanan(req, res);
    if (d) res.json({ data: d });
  });

  router.get('/bulanan/export', ...pengajar, async (req, res, next) => {
    try {
      const d = dataBulanan(req, res);
      if (!d) return;
      const { wb, namaFile } = excel.rekapBulanan(d, bacaPengaturan(db).nama_sekolah);
      await excel.kirim(res, wb, namaFile);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { buatRouterRekap };
