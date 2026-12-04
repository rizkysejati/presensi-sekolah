// Route: /api/tahun-ajaran
const express = require('express');
const { teks, idAngka, jenisError } = require('../utils/validasi');

function buatRouterTahunAjaran({ db, wajibLogin, wajibRole }) {
  const router = express.Router();
  const admin = [wajibLogin, wajibRole('admin')];
  const ambil = (id) => db.prepare('SELECT * FROM tahun_ajaran WHERE id = ?').get(id);

  function bacaInput(body) {
    const b = body || {};
    const nama = teks(b.nama, 9);
    const tahun = nama && /^(\d{4})\/(\d{4})$/.exec(nama);
    if (!tahun || Number(tahun[2]) !== Number(tahun[1]) + 1) {
      return { galat: 'Tahun ajaran harus berformat 2026/2027 (tahun kedua = tahun pertama + 1)' };
    }
    const semester = b.semester_aktif === undefined ? 'ganjil' : b.semester_aktif;
    if (semester !== 'ganjil' && semester !== 'genap') {
      return { galat: 'Semester harus ganjil atau genap' };
    }
    return { nama, semester, aktif: b.aktif === true ? 1 : 0 };
  }

  // Simpan dalam satu transaksi. Kalau dicentang "berjalan", yang lain otomatis dimatikan.
  const simpan = db.transaction((id, d) => {
    if (d.aktif) db.prepare('UPDATE tahun_ajaran SET aktif = 0').run();
    if (id === null) {
      return Number(
        db.prepare('INSERT INTO tahun_ajaran (nama, semester_aktif, aktif) VALUES (?,?,?)')
          .run(d.nama, d.semester, d.aktif).lastInsertRowid
      );
    }
    db.prepare('UPDATE tahun_ajaran SET nama = ?, semester_aktif = ?, aktif = ? WHERE id = ?')
      .run(d.nama, d.semester, d.aktif, id);
    return id;
  });

  router.get('/', wajibLogin, (req, res) => {
    res.json({ data: db.prepare('SELECT * FROM tahun_ajaran ORDER BY nama DESC').all() });
  });

  router.post('/', ...admin, (req, res, next) => {
    const d = bacaInput(req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    try {
      res.status(201).json({ data: ambil(simpan(null, d)) });
    } catch (err) {
      if (jenisError(err) === 'unik') return res.status(409).json({ pesan: 'Tahun ajaran itu sudah ada' });
      next(err);
    }
  });

  router.put('/:id', ...admin, (req, res, next) => {
    const id = idAngka(req.params.id);
    if (!id || !ambil(id)) return res.status(404).json({ pesan: 'Data tidak ditemukan' });
    const d = bacaInput(req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    try {
      res.json({ data: ambil(simpan(id, d)) });
    } catch (err) {
      if (jenisError(err) === 'unik') return res.status(409).json({ pesan: 'Tahun ajaran itu sudah ada' });
      next(err);
    }
  });

  router.delete('/:id', ...admin, (req, res, next) => {
    const id = idAngka(req.params.id);
    try {
      const r = id ? db.prepare('DELETE FROM tahun_ajaran WHERE id = ?').run(id) : { changes: 0 };
      if (!r.changes) return res.status(404).json({ pesan: 'Data tidak ditemukan' });
      res.json({ pesan: 'Tahun ajaran dihapus' });
    } catch (err) {
      if (jenisError(err) === 'relasi') {
        return res.status(409).json({ pesan: 'Tahun ajaran masih punya kelas. Hapus kelasnya dulu.' });
      }
      next(err);
    }
  });

  return router;
}

module.exports = { buatRouterTahunAjaran };
