// Route: /api/tahun-ajaran dan /api/kelas
const express = require('express');
const { teks, idAngka, jenisError } = require('../util');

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

function buatRouterKelas({ db, wajibLogin, wajibRole }) {
  const router = express.Router();
  const admin = [wajibLogin, wajibRole('admin')];

  const SELECT = `
    SELECT k.id, k.nama, k.tahun_ajaran_id, t.nama AS tahun_ajaran_nama,
           k.wali_id, u.nama AS wali_nama,
           (SELECT COUNT(*) FROM siswa s WHERE s.kelas_id = k.id) AS jumlah_siswa
    FROM kelas k
    JOIN tahun_ajaran t ON t.id = k.tahun_ajaran_id
    LEFT JOIN users u ON u.id = k.wali_id`;
  const ambil = (id) => db.prepare(`${SELECT} WHERE k.id = ?`).get(id);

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

  const pesanKembar = 'Nama kelas itu sudah ada di tahun ajaran ini';

  router.get('/', wajibLogin, (req, res) => {
    if (req.query.tahun_ajaran_id !== undefined) {
      const t = idAngka(req.query.tahun_ajaran_id);
      if (!t) return res.status(400).json({ pesan: 'tahun_ajaran_id tidak valid' });
      return res.json({ data: db.prepare(`${SELECT} WHERE k.tahun_ajaran_id = ? ORDER BY k.nama`).all(t) });
    }
    res.json({ data: db.prepare(`${SELECT} ORDER BY t.nama DESC, k.nama`).all() });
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

module.exports = { buatRouterTahunAjaran, buatRouterKelas };
