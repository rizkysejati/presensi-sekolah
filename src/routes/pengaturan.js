// Route: /api/pengaturan (jam, toleransi, hari sekolah, nama sekolah, alpa otomatis)
const express = require('express');
const pengaturan = require('../services/pengaturan');
const { catat } = require('../services/log');

function buatRouterPengaturan({ db, wajibLogin, wajibRole, sekarang }) {
  const router = express.Router();

  // Semua pengguna yang login boleh membaca (dipakai menu dan halaman scan)
  router.get('/', wajibLogin, (req, res) => {
    res.json({ data: pengaturan.baca(db), hari_ini: sekarang().tanggal });
  });

  router.put('/', wajibLogin, wajibRole('admin'), (req, res) => {
    const h = pengaturan.periksa(req.body, pengaturan.baca(db));
    if (h.galat) return res.status(400).json({ pesan: h.galat });
    pengaturan.simpan(db, h.nilai);
    catat(db, req.user, 'pengaturan_diubah', 'pengaturan', null, h.nilai);
    res.json({ data: pengaturan.baca(db), hari_ini: sekarang().tanggal });
  });

  return router;
}

module.exports = { buatRouterPengaturan };
