// Route: /api/kelas
const express = require('express');
const { teks, idAngka, jenisError } = require('../utils/validasi');

function buatRouterKelas({ db, wajibLogin, wajibRole }) {
  const router = express.Router();
  const admin = [wajibLogin, wajibRole('admin')];

  const SELECT = `
    SELECT k.id, k.nama, k.tahun_ajaran_id, t.nama AS tahun_ajaran_nama,
           k.wali_id, u.nama AS wali_nama,
           (SELECT COUNT(*) FROM siswa s WHERE s.kelas_id = k.id AND s.aktif = 1) AS jumlah_siswa
    FROM kelas k
    JOIN tahun_ajaran t ON t.id = k.tahun_ajaran_id
    LEFT JOIN users u ON u.id = k.wali_id`;
  const ambil = (id) => db.prepare(`${SELECT} WHERE k.id = ?`).get(id);
  const pesanKembar = 'Nama kelas itu sudah ada di tahun ajaran ini';

  function bacaInput(body) {
    const b = body || {};
    const nama = teks(b.nama, 30);
    if (!nama) return { galat: 'Nama kelas wajib diisi (maksimal 30 karakter)' };
    const tahunId = idAngka(b.tahun_ajaran_id);
    if (!tahunId || !db.prepare('SELECT 1 FROM tahun_ajaran WHERE id = ?').get(tahunId)) {
      return { galat: 'Tahun ajaran tidak ditemukan' };
    }
    let waliId = null;
    if (b.wali_id !== undefined && b.wali_id !== null && b.wali_id !== '') {
      waliId = idAngka(b.wali_id);
      const guru = waliId &&
        db.prepare("SELECT 1 FROM users WHERE id = ? AND role = 'guru' AND aktif = 1").get(waliId);
      if (!guru) return { galat: 'Wali kelas harus berupa guru yang aktif' };
    }
    return { nama, tahunId, waliId };
  }

  // Admin dan kepala sekolah melihat semua kelas; guru hanya kelas yang dia walikan
  router.get('/', wajibLogin, wajibRole('admin', 'guru', 'kepsek'), (req, res) => {
    const syarat = [];
    const param = [];
    if (req.user.role === 'guru') {
      syarat.push('k.wali_id = ?');
      param.push(req.user.id);
    }
    if (req.query.tahun_ajaran_id !== undefined) {
      const t = idAngka(req.query.tahun_ajaran_id);
      if (!t) return res.status(400).json({ pesan: 'tahun_ajaran_id tidak valid' });
      syarat.push('k.tahun_ajaran_id = ?');
      param.push(t);
    }
    const where = syarat.length ? `WHERE ${syarat.join(' AND ')}` : '';
    res.json({ data: db.prepare(`${SELECT} ${where} ORDER BY t.nama DESC, k.nama`).all(...param) });
  });

  router.post('/', ...admin, (req, res, next) => {
    const d = bacaInput(req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    try {
      const r = db.prepare('INSERT INTO kelas (nama, tahun_ajaran_id, wali_id) VALUES (?,?,?)')
        .run(d.nama, d.tahunId, d.waliId);
      res.status(201).json({ data: ambil(Number(r.lastInsertRowid)) });
    } catch (err) {
      if (jenisError(err) === 'unik') return res.status(409).json({ pesan: pesanKembar });
      next(err);
    }
  });

  router.put('/:id', ...admin, (req, res, next) => {
    const id = idAngka(req.params.id);
    if (!id || !ambil(id)) return res.status(404).json({ pesan: 'Data tidak ditemukan' });
    const d = bacaInput(req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    try {
      db.prepare('UPDATE kelas SET nama = ?, tahun_ajaran_id = ?, wali_id = ? WHERE id = ?')
        .run(d.nama, d.tahunId, d.waliId, id);
      res.json({ data: ambil(id) });
    } catch (err) {
      if (jenisError(err) === 'unik') return res.status(409).json({ pesan: pesanKembar });
      next(err);
    }
  });

  router.delete('/:id', ...admin, (req, res) => {
    const id = idAngka(req.params.id);
    if (!id || !ambil(id)) return res.status(404).json({ pesan: 'Data tidak ditemukan' });
    const n = db.prepare('SELECT COUNT(*) AS n FROM siswa WHERE kelas_id = ?').get(id).n;
    if (n > 0) {
      return res.status(409).json({ pesan: 'Kelas masih berisi siswa. Pindahkan atau hapus siswanya dulu.' });
    }
    db.prepare('DELETE FROM kelas WHERE id = ?').run(id);
    res.json({ pesan: 'Kelas dihapus' });
  });

  return router;
}

module.exports = { buatRouterKelas };
