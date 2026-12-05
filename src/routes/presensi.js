// Route: /api/presensi (scan, aktivitas terbaru, presensi manual per kelas, tutup hari)
const express = require('express');
const { idAngka } = require('../utils/validasi');
const { tanggalValid } = require('../services/waktu');
const { bolehAksesKelas } = require('../services/akses');
const { tutupHari } = require('../services/penutupan');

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
    const h = presensi.simpanKelas(kelas.id, b.tanggal, b.data, req.user, b.alasan);
    if (h.galat) return res.status(400).json({ pesan: h.galat });
    res.json({ pesan: 'Presensi disimpan', tersimpan: h.tersimpan, koreksi: h.koreksi });
  });

  // Siswa yang belum punya catatan pada tanggal itu dicatat Alpa.
  // Admin boleh untuk semua kelas; guru hanya untuk kelas yang dia walikan (kirim kelas_id).
  router.post('/tutup-hari', ...pengajar, (req, res) => {
    const b = req.body || {};
    const tanggal = b.tanggal === undefined ? sekarang().tanggal : b.tanggal;
    if (!tanggalValid(tanggal)) return res.status(400).json({ pesan: 'Tanggal harus berformat YYYY-MM-DD' });
    if (tanggal > sekarang().tanggal) return res.status(400).json({ pesan: 'Tanggal tidak boleh di masa depan' });
    let kelasId = null;
    if (b.kelas_id !== undefined && b.kelas_id !== null && b.kelas_id !== '') {
      kelasId = idAngka(b.kelas_id);
      if (!kelasId || !db.prepare('SELECT 1 FROM kelas WHERE id = ?').get(kelasId)) {
        return res.status(404).json({ pesan: 'Kelas tidak ditemukan' });
      }
      if (!bolehAksesKelas(db, req.user, kelasId)) {
        return res.status(403).json({ pesan: 'Ini bukan kelas yang kamu walikan' });
      }
    } else if (req.user.role !== 'admin') {
      return res.status(403).json({ pesan: 'Hanya admin yang boleh menutup semua kelas sekaligus' });
    }
    const h = tutupHari(db, tanggal, { kelasId, user: req.user });
    if (h.galat) return res.status(400).json({ pesan: h.galat });
    res.json({ pesan: `${h.ditandai} siswa dicatat Alpa`, ditandai: h.ditandai });
  });

  return router;
}

module.exports = { buatRouterPresensi };
