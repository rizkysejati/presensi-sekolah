// Route: /api/kartu (data kartu QR siswa untuk dicetak). Hanya admin.
const express = require('express');
const { idAngka } = require('../utils/validasi');
const { gambarQr } = require('../services/qr');
const { baca: bacaPengaturan } = require('../services/pengaturan');

function buatRouterKartu({ db, wajibLogin, wajibRole }) {
  const router = express.Router();

  // ?kelas_id=1 (satu kelas) atau ?siswa_id=5 (satu siswa) atau tanpa filter (semua siswa aktif)
  router.get('/', wajibLogin, wajibRole('admin'), async (req, res, next) => {
    try {
      const syarat = ['s.aktif = 1'];
      const param = [];
      for (const [kunci, kolom] of [['kelas_id', 's.kelas_id'], ['siswa_id', 's.id']]) {
        if (req.query[kunci] !== undefined) {
          const n = idAngka(req.query[kunci]);
          if (!n) return res.status(400).json({ pesan: `${kunci} tidak valid` });
          syarat.push(`${kolom} = ?`);
          param.push(n);
        }
      }
      const baris = db
        .prepare(
          `SELECT s.id, s.nama, s.nis, s.qr_token, k.nama AS kelas
           FROM siswa s LEFT JOIN kelas k ON k.id = s.kelas_id
           WHERE ${syarat.join(' AND ')} ORDER BY k.nama, s.nama LIMIT 1000`
        )
        .all(...param);
      const data = await Promise.all(
        baris.map(async (b) => ({ id: b.id, nama: b.nama, nis: b.nis, kelas: b.kelas, gambar: await gambarQr(b.qr_token) }))
      );
      res.json({ sekolah: bacaPengaturan(db).nama_sekolah, data });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { buatRouterKartu };
