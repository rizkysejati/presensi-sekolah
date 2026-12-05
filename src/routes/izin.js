// Route: /api/izin (pengajuan izin/sakit, persetujuan wali kelas, dispensasi, berkas bukti)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const { idAngka, teks } = require('../utils/validasi');
const { periksaRentang, jenisBerkas, terapkan } = require('../services/izin');
const { bolehLihatSiswa, bolehAksesKelas } = require('../services/akses');
const { catat } = require('../services/log');

// Berkas bukti disimpan sementara di memori (maksimal 2 MB), diperiksa isinya, baru ditulis ke disk
const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

const SELECT = `
  SELECT i.id, i.siswa_id, s.nama AS siswa_nama, s.nis, k.nama AS kelas_nama,
         i.jenis, i.tanggal_mulai, i.tanggal_selesai, i.alasan, (i.bukti IS NOT NULL) AS ada_bukti,
         i.status, i.catatan_proses, p.nama AS diproses_nama, u.nama AS pemohon_nama,
         i.dibuat_pada, i.diproses_pada
  FROM izin i
  JOIN siswa s ON s.id = i.siswa_id
  LEFT JOIN kelas k ON k.id = s.kelas_id
  LEFT JOIN users u ON u.id = i.diajukan_oleh
  LEFT JOIN users p ON p.id = i.diproses_oleh`;

function buatRouterIzin({ db, wajibLogin, wajibRole, sekarang, uploadDir }) {
  const router = express.Router();
  const semua = [wajibLogin, wajibRole('admin', 'kepsek', 'guru', 'ortu', 'siswa')];
  const pemohon = [wajibLogin, wajibRole('ortu', 'siswa')];
  const pengajar = [wajibLogin, wajibRole('admin', 'guru')];
  const folder = path.join(uploadDir, 'bukti');

  // Siapa boleh melihat apa: guru = kelasnya, orang tua/siswa = anaknya, admin dan kepsek = semua
  function lingkup(user) {
    if (user.role === 'guru') {
      return { sql: 'AND s.kelas_id IN (SELECT id FROM kelas WHERE wali_id = ?)', param: [user.id] };
    }
    if (user.role === 'ortu' || user.role === 'siswa') {
      return { sql: 'AND i.siswa_id IN (SELECT siswa_id FROM tautan_siswa WHERE user_id = ?)', param: [user.id] };
    }
    return { sql: '', param: [] };
  }
  const ambil = (id, user) => {
    const l = lingkup(user);
    return db.prepare(`${SELECT} WHERE i.id = ? ${l.sql}`).get(id, ...l.param);
  };

  router.get('/', ...semua, (req, res) => {
    const l = lingkup(req.user);
    const syarat = [];
    const param = [...l.param];
    if (req.query.status !== undefined) {
      if (!['menunggu', 'disetujui', 'ditolak'].includes(req.query.status)) {
        return res.status(400).json({ pesan: 'status tidak valid' });
      }
      syarat.push('i.status = ?');
      param.push(req.query.status);
    }
    const where = `WHERE 1 = 1 ${l.sql} ${syarat.map((x) => `AND ${x}`).join(' ')}`;
    res.json({
      data: db
        .prepare(`${SELECT} ${where} ORDER BY CASE i.status WHEN 'menunggu' THEN 0 ELSE 1 END, i.id DESC LIMIT 300`)
        .all(...param),
    });
  });

  // Orang tua atau siswa mengajukan izin/sakit (form multipart, berkas bukti boleh kosong)
  router.post('/', ...pemohon, unggah.single('bukti'), (req, res, next) => {
    try {
      const b = req.body || {};
      const siswaId = idAngka(b.siswa_id);
      if (!siswaId || !bolehLihatSiswa(db, req.user, siswaId)) {
        return res.status(403).json({ pesan: 'Siswa ini tidak tertaut ke akunmu' });
      }
      if (b.jenis !== 'izin' && b.jenis !== 'sakit') return res.status(400).json({ pesan: 'Jenis harus izin atau sakit' });
      const r = periksaRentang(b, sekarang().tanggal, { mundur: 14 });
      if (r.galat) return res.status(400).json({ pesan: r.galat });
      const bentrok = db
        .prepare(
          "SELECT 1 FROM izin WHERE siswa_id = ? AND status IN ('menunggu','disetujui') AND tanggal_mulai <= ? AND tanggal_selesai >= ?"
        )
        .get(siswaId, r.selesai, r.mulai);
      if (bentrok) return res.status(409).json({ pesan: 'Sudah ada pengajuan pada tanggal tersebut' });

      let namaFile = null;
      if (req.file) {
        const jenis = jenisBerkas(req.file.buffer);
        if (!jenis) return res.status(400).json({ pesan: 'Bukti harus berupa foto JPG/PNG atau file PDF' });
        fs.mkdirSync(folder, { recursive: true });
        namaFile = `${crypto.randomBytes(16).toString('hex')}.${jenis.ext}`;
        fs.writeFileSync(path.join(folder, namaFile), req.file.buffer, { flag: 'wx' });
      }
      const id = Number(
        db.prepare(
          'INSERT INTO izin (siswa_id, jenis, tanggal_mulai, tanggal_selesai, alasan, bukti, diajukan_oleh) VALUES (?,?,?,?,?,?,?)'
        ).run(siswaId, b.jenis, r.mulai, r.selesai, r.alasan, namaFile, req.user.id).lastInsertRowid
      );
      catat(db, req.user, 'izin_diajukan', 'izin', id, { jenis: b.jenis, dari: r.mulai, sampai: r.selesai });
      res.status(201).json({ data: ambil(id, req.user) });
    } catch (err) {
      next(err);
    }
  });

  // Wali kelas (atau admin) menyetujui atau menolak. Kalau disetujui, otomatis tercatat di presensi.
  router.put('/:id/proses', ...pengajar, (req, res, next) => {
    try {
      const id = idAngka(req.params.id);
      const izin = id && ambil(id, req.user);
      if (!izin) return res.status(404).json({ pesan: 'Pengajuan tidak ditemukan' });
      if (izin.status !== 'menunggu') return res.status(409).json({ pesan: 'Pengajuan ini sudah diproses' });
      const b = req.body || {};
      if (b.status !== 'disetujui' && b.status !== 'ditolak') {
        return res.status(400).json({ pesan: 'status harus disetujui atau ditolak' });
      }
      let catatan = null;
      if (b.catatan !== undefined && b.catatan !== null && b.catatan !== '') {
        catatan = teks(b.catatan, 200);
        if (!catatan) return res.status(400).json({ pesan: 'Catatan maksimal 200 karakter' });
      }
      let hari = 0;
      db.transaction(() => {
        db.prepare(
          "UPDATE izin SET status = ?, diproses_oleh = ?, catatan_proses = ?, diproses_pada = datetime('now') WHERE id = ?"
        ).run(b.status, req.user.id, catatan, id);
        if (b.status === 'disetujui') {
          hari = terapkan(db, {
            siswa_id: izin.siswa_id, jenis: izin.jenis, tanggal_mulai: izin.tanggal_mulai,
            tanggal_selesai: izin.tanggal_selesai, alasan: izin.alasan,
          }, req.user.id);
        }
        catat(db, req.user, `izin_${b.status}`, 'izin', id, { siswa: izin.siswa_nama, hari_dicatat: hari });
      })();
      res.json({ data: ambil(id, req.user), hari_dicatat: hari });
    } catch (err) {
      next(err);
    }
  });

  // Pemohon boleh membatalkan pengajuannya selama belum diproses
  router.delete('/:id', ...pemohon, (req, res) => {
    const id = idAngka(req.params.id);
    if (!id || !ambil(id, req.user)) return res.status(404).json({ pesan: 'Pengajuan tidak ditemukan' });
    const baris = db.prepare('SELECT diajukan_oleh, status, bukti FROM izin WHERE id = ?').get(id);
    if (baris.diajukan_oleh !== req.user.id) return res.status(403).json({ pesan: 'Hanya pengaju yang boleh membatalkan' });
    if (baris.status !== 'menunggu') return res.status(409).json({ pesan: 'Pengajuan yang sudah diproses tidak bisa dibatalkan' });
    db.prepare('DELETE FROM izin WHERE id = ?').run(id);
    if (baris.bukti) fs.rmSync(path.join(folder, baris.bukti), { force: true });
    catat(db, req.user, 'izin_dibatalkan', 'izin', id, null);
    res.json({ pesan: 'Pengajuan dibatalkan' });
  });

  // Berkas bukti hanya bisa dibuka oleh yang berhak melihat pengajuan itu
  router.get('/:id/bukti', ...semua, (req, res) => {
    const id = idAngka(req.params.id);
    if (!id || !ambil(id, req.user)) return res.status(404).json({ pesan: 'Pengajuan tidak ditemukan' });
    const baris = db.prepare('SELECT bukti FROM izin WHERE id = ?').get(id);
    if (!baris || !baris.bukti) return res.status(404).json({ pesan: 'Pengajuan ini tidak punya bukti' });
    const file = path.resolve(folder, baris.bukti);
    if (!file.startsWith(path.resolve(folder) + path.sep)) return res.status(404).json({ pesan: 'Berkas tidak ditemukan' });
    res.sendFile(file, (err) => {
      if (err && !res.headersSent) res.status(404).json({ pesan: 'Berkas tidak ditemukan' });
    });
  });

  // Dispensasi (lomba, kegiatan sekolah): langsung disetujui dan tercatat di presensi
  // { kelas_id } atau { siswa_ids: [..] }, tanggal_mulai, tanggal_selesai, alasan
  router.post('/dispensasi', ...pengajar, (req, res, next) => {
    try {
      const b = req.body || {};
      const r = periksaRentang(b, sekarang().tanggal, { mundur: 30 });
      if (r.galat) return res.status(400).json({ pesan: r.galat });

      let ids;
      if (Array.isArray(b.siswa_ids)) {
        ids = [...new Set(b.siswa_ids.map(idAngka))];
        if (ids.includes(null)) return res.status(400).json({ pesan: 'Daftar siswa tidak valid' });
      } else if (b.kelas_id !== undefined && b.kelas_id !== null && b.kelas_id !== '') {
        const kelasId = idAngka(b.kelas_id);
        if (!kelasId || !db.prepare('SELECT 1 FROM kelas WHERE id = ?').get(kelasId)) {
          return res.status(404).json({ pesan: 'Kelas tidak ditemukan' });
        }
        if (!bolehAksesKelas(db, req.user, kelasId)) return res.status(403).json({ pesan: 'Ini bukan kelas yang kamu walikan' });
        ids = db.prepare('SELECT id FROM siswa WHERE kelas_id = ? AND aktif = 1').all(kelasId).map((x) => x.id);
      } else {
        return res.status(400).json({ pesan: 'Pilih kelas atau daftar siswa' });
      }
      if (ids.length === 0 || ids.length > 200) return res.status(400).json({ pesan: 'Pilih 1 sampai 200 siswa' });
      for (const sid of ids) {
        const s = db.prepare('SELECT 1 FROM siswa WHERE id = ? AND aktif = 1').get(sid);
        if (!s || !bolehLihatSiswa(db, req.user, sid)) {
          return res.status(403).json({ pesan: 'Ada siswa yang tidak bisa kamu beri dispensasi' });
        }
      }
      const masuk = db.prepare(
        `INSERT INTO izin (siswa_id, jenis, tanggal_mulai, tanggal_selesai, alasan, status, diajukan_oleh, diproses_oleh, diproses_pada)
         VALUES (?, 'dispensasi', ?, ?, ?, 'disetujui', ?, ?, datetime('now'))`
      );
      db.transaction(() => {
        for (const sid of ids) {
          masuk.run(sid, r.mulai, r.selesai, r.alasan, req.user.id, req.user.id);
          terapkan(db, { siswa_id: sid, jenis: 'dispensasi', tanggal_mulai: r.mulai, tanggal_selesai: r.selesai, alasan: r.alasan }, req.user.id);
        }
        catat(db, req.user, 'dispensasi', 'izin', null, { jumlah_siswa: ids.length, dari: r.mulai, sampai: r.selesai, alasan: r.alasan });
      })();
      res.status(201).json({ pesan: `Dispensasi dicatat untuk ${ids.length} siswa`, jumlah_siswa: ids.length });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { buatRouterIzin };
