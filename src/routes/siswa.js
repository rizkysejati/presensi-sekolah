// Route: /api/siswa (data siswa, token QR, impor/template Excel, pindah dan lulus massal)
const express = require('express');
const multer = require('multer');
const { idAngka, jenisError } = require('../utils/validasi');
const { lingkupSiswa } = require('../services/akses');
const { buatToken, periksaSiswa, pesanKembar, imporBaris } = require('../services/siswa');
const { bacaExcel } = require('../services/impor');
const { catat } = require('../services/log');
const excel = require('../services/excel');

// File impor disimpan sementara di memori, maksimal 2 MB
const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

function buatRouterSiswa({ db, wajibLogin, wajibRole }) {
  const router = express.Router();
  const admin = [wajibLogin, wajibRole('admin')];

  const KOLOM = 's.id, s.nis, s.nisn, s.nama, s.jenis_kelamin, s.kelas_id, s.aktif, k.nama AS kelas_nama';
  const DARI = 'FROM siswa s LEFT JOIN kelas k ON k.id = s.kelas_id';
  const ambil = (id) => db.prepare(`SELECT ${KOLOM}, s.qr_token ${DARI} WHERE s.id = ?`).get(id);

  // Admin dan guru boleh melihat daftar (guru hanya kelasnya). Token QR hanya terlihat oleh admin.
  router.get('/', wajibLogin, wajibRole('admin', 'guru'), (req, res) => {
    const l = lingkupSiswa(req.user);
    const syarat = [];
    const param = [...l.param];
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
    const where = `WHERE 1 = 1 ${l.sql} ${syarat.map((x) => `AND ${x}`).join(' ')}`;
    const data = db
      .prepare(`SELECT ${kolom} ${DARI} ${where} ORDER BY k.nama, s.nama LIMIT 1000`)
      .all(...param);
    res.json({ data });
  });

  router.get('/template', ...admin, async (req, res, next) => {
    try {
      const { wb, namaFile } = excel.templateSiswa();
      await excel.kirim(res, wb, namaFile);
    } catch (err) {
      next(err);
    }
  });

  router.post('/impor', ...admin, unggah.single('file'), async (req, res, next) => {
    try {
      if (!req.file) return res.status(400).json({ pesan: 'Pilih file Excel (.xlsx) dulu' });
      if (!/\.xlsx$/i.test(req.file.originalname)) {
        return res.status(400).json({ pesan: 'Format file harus .xlsx' });
      }
      const baca = await bacaExcel(req.file.buffer);
      if (baca.galat) return res.status(400).json({ pesan: baca.galat });
      const hasil = imporBaris(db, baca.baris);
      catat(db, req.user, 'siswa_impor', 'siswa', null, { berhasil: hasil.berhasil, gagal: hasil.gagal.length });
      res.json(hasil);
    } catch (err) {
      next(err);
    }
  });

  // Kenaikan kelas / pindah kelas / lulus untuk banyak siswa sekaligus
  // { siswa_ids: [..], aksi: 'pindah' | 'lulus', kelas_id }  ('lulus' = siswa dinonaktifkan)
  router.post('/pindah-massal', ...admin, (req, res) => {
    const b = req.body || {};
    const ids = Array.isArray(b.siswa_ids) ? [...new Set(b.siswa_ids.map(idAngka))] : [];
    if (ids.length === 0 || ids.length > 1000 || ids.includes(null)) {
      return res.status(400).json({ pesan: 'Pilih 1 sampai 1000 siswa' });
    }
    if (b.aksi !== 'pindah' && b.aksi !== 'lulus') return res.status(400).json({ pesan: 'aksi harus pindah atau lulus' });
    let kelas = null;
    if (b.aksi === 'pindah') {
      const kelasId = idAngka(b.kelas_id);
      kelas = kelasId && db.prepare('SELECT id, nama FROM kelas WHERE id = ?').get(kelasId);
      if (!kelas) return res.status(400).json({ pesan: 'Kelas tujuan tidak ditemukan' });
    }
    let diproses = 0;
    db.transaction(() => {
      const ubah = b.aksi === 'pindah'
        ? db.prepare('UPDATE siswa SET kelas_id = ? WHERE id = ? AND aktif = 1')
        : db.prepare('UPDATE siswa SET aktif = 0 WHERE id = ? AND aktif = 1');
      for (const id of ids) diproses += (b.aksi === 'pindah' ? ubah.run(kelas.id, id) : ubah.run(id)).changes;
      catat(db, req.user, b.aksi === 'pindah' ? 'siswa_pindah_kelas' : 'siswa_lulus', 'siswa', null, {
        jumlah: diproses, ke_kelas: kelas ? kelas.nama : null,
      });
    })();
    res.json({ pesan: `${diproses} siswa diproses`, diproses });
  });

  router.post('/', ...admin, (req, res, next) => {
    const d = periksaSiswa(db, req.body);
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
    const lama = id && ambil(id);
    if (!lama) return res.status(404).json({ pesan: 'Siswa tidak ditemukan' });
    const d = periksaSiswa(db, req.body);
    if (d.galat) return res.status(400).json({ pesan: d.galat });
    const aktif = typeof (req.body || {}).aktif === 'boolean' ? (req.body.aktif ? 1 : 0) : lama.aktif;
    try {
      db.prepare('UPDATE siswa SET nis = ?, nisn = ?, nama = ?, jenis_kelamin = ?, kelas_id = ?, aktif = ? WHERE id = ?')
        .run(d.nis, d.nisn, d.nama, d.jk, d.kelasId, aktif, id);
      res.json({ data: ambil(id) });
    } catch (err) {
      if (jenisError(err) === 'unik') return res.status(409).json({ pesan: pesanKembar(err) });
      next(err);
    }
  });

  // Dipakai kalau kartu QR hilang: token lama langsung tidak berlaku
  router.post('/:id/token-baru', ...admin, (req, res) => {
    const id = idAngka(req.params.id);
    const s = id && ambil(id);
    if (!s) return res.status(404).json({ pesan: 'Siswa tidak ditemukan' });
    db.prepare('UPDATE siswa SET qr_token = ? WHERE id = ?').run(buatToken(), id);
    catat(db, req.user, 'token_qr_baru', 'siswa', id, { siswa: s.nama });
    res.json({ data: ambil(id) });
  });

  // Siswa yang sudah punya data presensi atau izin tidak boleh dihapus (nonaktifkan saja)
  router.delete('/:id', ...admin, (req, res) => {
    const id = idAngka(req.params.id);
    const s = id && ambil(id);
    if (!s) return res.status(404).json({ pesan: 'Siswa tidak ditemukan' });
    const pakai =
      db.prepare('SELECT COUNT(*) AS n FROM presensi WHERE siswa_id = ?').get(id).n +
      db.prepare('SELECT COUNT(*) AS n FROM izin WHERE siswa_id = ?').get(id).n;
    if (pakai > 0) {
      return res.status(409).json({ pesan: 'Siswa ini sudah punya data presensi atau izin. Nonaktifkan saja lewat tombol Ubah.' });
    }
    db.prepare('DELETE FROM siswa WHERE id = ?').run(id);
    catat(db, req.user, 'siswa_dihapus', 'siswa', id, { siswa: s.nama, nis: s.nis });
    res.json({ pesan: 'Siswa dihapus' });
  });

  return router;
}

module.exports = { buatRouterSiswa };
