// Route: /api/profil (profil sendiri dan ganti password, untuk semua peran)
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { teks } = require('../utils/validasi');
const { catat } = require('../services/log');

function buatRouterProfil({ db, wajibLogin, loginMax }) {
  const router = express.Router();
  const batas = rateLimit({
    windowMs: 15 * 60 * 1000, limit: loginMax, standardHeaders: true, legacyHeaders: false,
    message: { pesan: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' },
  });

  router.get('/', wajibLogin, (req, res) => {
    const anak = db
      .prepare(
        `SELECT s.nis, s.nama, k.nama AS kelas FROM tautan_siswa t JOIN siswa s ON s.id = t.siswa_id
         LEFT JOIN kelas k ON k.id = s.kelas_id WHERE t.user_id = ? ORDER BY s.nama`
      )
      .all(req.user.id);
    res.json({ data: { user: req.user, anak } });
  });

  router.put('/', wajibLogin, (req, res) => {
    const nama = teks((req.body || {}).nama, 100);
    if (!nama) return res.status(400).json({ pesan: 'Nama wajib diisi' });
    db.prepare('UPDATE users SET nama = ? WHERE id = ?').run(nama, req.user.id);
    res.json({ data: { ...req.user, nama } });
  });

  router.put('/sandi', wajibLogin, batas, async (req, res, next) => {
    try {
      const { lama, baru } = req.body || {};
      if (typeof lama !== 'string' || typeof baru !== 'string' || baru.length < 8 || baru.length > 200) {
        return res.status(400).json({ pesan: 'Password baru minimal 8 karakter' });
      }
      const baris = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
      if (!(await bcrypt.compare(lama, baris.password_hash))) {
        return res.status(400).json({ pesan: 'Password lama salah' });
      }
      if (baru === lama) return res.status(400).json({ pesan: 'Password baru harus berbeda dari yang lama' });
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await bcrypt.hash(baru, 10), req.user.id);
      catat(db, req.user, 'sandi_diganti', 'user', req.user.id, null);
      res.json({ pesan: 'Password berhasil diganti' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { buatRouterProfil };
