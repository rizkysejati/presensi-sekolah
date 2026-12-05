// Route: /api/jadwal (jam masuk/pulang khusus per kelas dan/atau per hari)
const express = require('express');
const { idAngka, jenisError } = require('../utils/validasi');
const { jamValid } = require('../services/waktu');
const { catat } = require('../services/log');

function buatRouterJadwal({ db, wajibLogin, wajibRole }) {
  const router = express.Router();
  const admin = [wajibLogin, wajibRole('admin')];

  const SELECT = `SELECT j.id, j.kelas_id, k.nama AS kelas_nama, j.hari, j.jam_masuk, j.jam_pulang
                  FROM jadwal_jam j LEFT JOIN kelas k ON k.id = j.kelas_id`;
  const ambil = (id) => db.prepare(`${SELECT} WHERE j.id = ?`).get(id);
  const kosong = (v) => v === undefined || v === null || v === '';

  function bacaInput(b) {
    b = b || {};
    let kelasId = null;
    if (!kosong(b.kelas_id)) {
      kelasId = idAngka(b.kelas_id);
      if (!kelasId || !db.prepare('SELECT 1 FROM kelas WHERE id = ?').get(kelasId)) return { galat: 'Kelas tidak ditemukan' };
    }
    let hari = null;
    if (!kosong(b.hari)) {
      hari = Number(b.hari);
      if (!Number.isInteger(hari) || hari < 1 || hari > 7) return { galat: 'Hari harus 1 (Senin) sampai 7 (Minggu)' };
    }
    if (!jamValid(b.jam_masuk) || !jamValid(b.jam_pulang)) return { galat: 'Jam harus berformat HH:MM' };
    if (b.jam_pulang <= b.jam_masuk) return { galat: 'Jam pulang harus setelah jam masuk' };
    return { kelasId, hari, masuk: b.jam_masuk, pulang: b.jam_pulang };
  }
  const pesanKembar = 'Jadwal untuk kombinasi kelas dan hari itu sudah ada';

  router.get('/', wajibLogin, wajibRole('admin', 'kepsek'), (req, res) => {
    res.json({ data: db.prepare(`${SELECT} ORDER BY k.nama, j.hari`).all() });
  });

  router.post('/', ...admin, (req, res, next) => {
    const d = bacaInput(req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    try {
      const id = Number(
        db.prepare('INSERT INTO jadwal_jam (kelas_id, hari, jam_masuk, jam_pulang) VALUES (?,?,?,?)')
          .run(d.kelasId, d.hari, d.masuk, d.pulang).lastInsertRowid
      );
      catat(db, req.user, 'jadwal_ditambah', 'jadwal', id, d);
      res.status(201).json({ data: ambil(id) });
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
      db.prepare('UPDATE jadwal_jam SET kelas_id = ?, hari = ?, jam_masuk = ?, jam_pulang = ? WHERE id = ?')
        .run(d.kelasId, d.hari, d.masuk, d.pulang, id);
      catat(db, req.user, 'jadwal_diubah', 'jadwal', id, d);
      res.json({ data: ambil(id) });
    } catch (err) {
      if (jenisError(err) === 'unik') return res.status(409).json({ pesan: pesanKembar });
      next(err);
    }
  });

  router.delete('/:id', ...admin, (req, res) => {
    const id = idAngka(req.params.id);
    if (!id || !ambil(id)) return res.status(404).json({ pesan: 'Data tidak ditemukan' });
    db.prepare('DELETE FROM jadwal_jam WHERE id = ?').run(id);
    catat(db, req.user, 'jadwal_dihapus', 'jadwal', id, null);
    res.json({ pesan: 'Jadwal dihapus' });
  });

  return router;
}

module.exports = { buatRouterJadwal };
