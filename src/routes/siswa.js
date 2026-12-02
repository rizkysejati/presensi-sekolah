// Route: /api/siswa
const crypto = require('crypto');
const express = require('express');
const { teks, idAngka, jenisError } = require('../util');

// Token acak 24 karakter (144 bit), tidak bisa ditebak. Inilah isi QR siswa.
const buatToken = () => crypto.randomBytes(18).toString('base64url');

function pesanKembar(err) {
  if (err.message.includes('siswa.nisn')) return 'NISN sudah dipakai siswa lain';
  if (err.message.includes('siswa.nis')) return 'NIS sudah dipakai siswa lain';
  return 'Data sudah ada';
}

function buatRouterSiswa({ db, wajibLogin, wajibRole }) {
  const router = express.Router();
  const admin = [wajibLogin, wajibRole('admin')];

  const KOLOM = 's.id, s.nis, s.nisn, s.nama, s.jenis_kelamin, s.kelas_id, k.nama AS kelas_nama';
  const DARI = 'FROM siswa s LEFT JOIN kelas k ON k.id = s.kelas_id';
  const ambil = (id) => db.prepare(`SELECT ${KOLOM}, s.qr_token ${DARI} WHERE s.id = ?`).get(id);

  function bacaInput(body) {
    const b = body || {};
    const nis = teks(b.nis, 30);
    if (!nis || !/^[A-Za-z0-9.\-]+$/.test(nis)) {
      return { galat: 'NIS wajib diisi (huruf atau angka, tanpa spasi)' };
    }
    let nisn = null;
    if (b.nisn !== undefined && b.nisn !== null && b.nisn !== '') {
      nisn = teks(b.nisn, 10);
      if (!nisn || !/^\d{10}$/.test(nisn)) return { galat: 'NISN harus 10 angka' };
    }
    const nama = teks(b.nama, 100);
    if (!nama) return { galat: 'Nama siswa wajib diisi' };
    if (b.jenis_kelamin !== 'L' && b.jenis_kelamin !== 'P') {
      return { galat: 'Jenis kelamin harus L atau P' };
    }
    let kelasId = null;
    if (b.kelas_id !== undefined && b.kelas_id !== null && b.kelas_id !== '') {
      kelasId = idAngka(b.kelas_id);
      if (!kelasId || !db.prepare('SELECT 1 FROM kelas WHERE id = ?').get(kelasId)) {
        return { galat: 'Kelas tidak ditemukan' };
      }
    }
    return { nis, nisn, nama, jk: b.jenis_kelamin, kelasId };
  }

  // Admin dan guru boleh melihat daftar; token QR hanya terlihat oleh admin
  router.get('/', wajibLogin, wajibRole('admin', 'guru'), (req, res) => {
    const syarat = [];
    const param = [];
    if (req.query.kelas_id !== undefined) {
      const k = idAngka(req.query.kelas_id);
      if (!k) return res.status(400).json({ pesan: 'kelas_id tidak valid' });
      syarat.push('s.kelas_id = ?');
      param.push(k);
    }
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      const like = `%${req.query.q.trim().slice(0, 50)}%`;
      syarat.push('(s.nama LIKE ? OR s.nis LIKE ?)');
      param.push(like, like);
    }
    const kolom = req.user.role === 'admin' ? `${KOLOM}, s.qr_token` : KOLOM;
    const where = syarat.length ? `WHERE ${syarat.join(' AND ')}` : '';
    const data = db
      .prepare(`SELECT ${kolom} ${DARI} ${where} ORDER BY k.nama, s.nama LIMIT 1000`)
      .all(...param);
    res.json({ data });
  });

  router.post('/', ...admin, (req, res, next) => {
    const d = bacaInput(req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    try {
      const r = db
        .prepare('INSERT INTO siswa (nis, nisn, nama, jenis_kelamin, kelas_id, qr_token) VALUES (?,?,?,?,?,?)')
        .run(d.nis, d.nisn, d.nama, d.jk, d.kelasId, buatToken());
      res.status(201).json({ data: ambil(Number(r.lastInsertRowid)) });
    } catch (err) {
      if (jenisError(err) === 'unik') return res.status(409).json({ pesan: pesanKembar(err) });
      next(err);
    }
  });

  router.put('/:id', ...admin, (req, res, next) => {
    const id = idAngka(req.params.id);
    if (!id || !ambil(id)) return res.status(404).json({ pesan: 'Siswa tidak ditemukan' });
    const d = bacaInput(req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    try {
      db.prepare('UPDATE siswa SET nis = ?, nisn = ?, nama = ?, jenis_kelamin = ?, kelas_id = ? WHERE id = ?')
        .run(d.nis, d.nisn, d.nama, d.jk, d.kelasId, id);
      res.json({ data: ambil(id) });
    } catch (err) {
      if (jenisError(err) === 'unik') return res.status(409).json({ pesan: pesanKembar(err) });
      next(err);
    }
  });

  // Dipakai kalau kartu QR hilang: token lama langsung tidak berlaku
  router.post('/:id/token-baru', ...admin, (req, res) => {
    const id = idAngka(req.params.id);
    if (!id || !ambil(id)) return res.status(404).json({ pesan: 'Siswa tidak ditemukan' });
    db.prepare('UPDATE siswa SET qr_token = ? WHERE id = ?').run(buatToken(), id);
    res.json({ data: ambil(id) });
  });

  router.delete('/:id', ...admin, (req, res) => {
    const id = idAngka(req.params.id);
    const r = id ? db.prepare('DELETE FROM siswa WHERE id = ?').run(id) : { changes: 0 };
    if (!r.changes) return res.status(404).json({ pesan: 'Siswa tidak ditemukan' });
    res.json({ pesan: 'Siswa dihapus' });
  });

  return router;
}

module.exports = { buatRouterSiswa };
