// Route: /api/libur (kalender akademik: hari libur sekolah)
const express = require('express');
const { teks, idAngka } = require('../utils/validasi');
const { tanggalValid } = require('../services/waktu');
const { catat } = require('../services/log');

function buatRouterLibur({ db, wajibLogin, wajibRole }) {
  const router = express.Router();
  const admin = [wajibLogin, wajibRole('admin')];
  const ambil = (id) => db.prepare('SELECT * FROM libur WHERE id = ?').get(id);

  function bacaInput(b) {
    b = b || {};
    if (!tanggalValid(b.tanggal_mulai) || !tanggalValid(b.tanggal_selesai)) {
      return { galat: 'Tanggal harus berformat YYYY-MM-DD' };
    }
    if (b.tanggal_mulai > b.tanggal_selesai) return { galat: 'Tanggal selesai tidak boleh sebelum tanggal mulai' };
    const ket = teks(b.keterangan, 100);
    if (!ket) return { galat: 'Keterangan wajib diisi (maksimal 100 huruf)' };
    return { mulai: b.tanggal_mulai, selesai: b.tanggal_selesai, ket };
  }

  router.get('/', wajibLogin, (req, res) => {
    res.json({ data: db.prepare('SELECT * FROM libur ORDER BY tanggal_mulai DESC LIMIT 500').all() });
  });

  router.post('/', ...admin, (req, res) => {
    const d = bacaInput(req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    const id = Number(
      db.prepare('INSERT INTO libur (tanggal_mulai, tanggal_selesai, keterangan) VALUES (?,?,?)')
        .run(d.mulai, d.selesai, d.ket).lastInsertRowid
    );
    catat(db, req.user, 'libur_ditambah', 'libur', id, { dari: d.mulai, sampai: d.selesai, ket: d.ket });
    res.status(201).json({ data: ambil(id) });
  });

  router.put('/:id', ...admin, (req, res) => {
    const id = idAngka(req.params.id);
    if (!id || !ambil(id)) return res.status(404).json({ pesan: 'Data tidak ditemukan' });
    const d = bacaInput(req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    db.prepare('UPDATE libur SET tanggal_mulai = ?, tanggal_selesai = ?, keterangan = ? WHERE id = ?').run(d.mulai, d.selesai, d.ket, id);
    catat(db, req.user, 'libur_diubah', 'libur', id, { dari: d.mulai, sampai: d.selesai, ket: d.ket });
    res.json({ data: ambil(id) });
  });

  router.delete('/:id', ...admin, (req, res) => {
    const id = idAngka(req.params.id);
    const lama = id && ambil(id);
    if (!lama) return res.status(404).json({ pesan: 'Data tidak ditemukan' });
    db.prepare('DELETE FROM libur WHERE id = ?').run(id);
    catat(db, req.user, 'libur_dihapus', 'libur', id, { ket: lama.keterangan });
    res.json({ pesan: 'Hari libur dihapus' });
  });

  return router;
}

module.exports = { buatRouterLibur };
