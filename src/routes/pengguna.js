// Route: /api/pengguna (semua akun: admin, guru, petugas, kepala sekolah, orang tua, siswa). Hanya admin.
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { teks, idAngka, jenisError } = require('../utils/validasi');
const { catat } = require('../services/log');

const ROLE = ['admin', 'guru', 'petugas', 'kepsek', 'ortu', 'siswa'];
const sandiValid = (s) => typeof s === 'string' && s.length >= 8 && s.length <= 200;

const SELECT = `
  SELECT u.id, u.username, u.nama, u.role, u.aktif,
         (SELECT GROUP_CONCAT(s.nis, ', ') FROM tautan_siswa t JOIN siswa s ON s.id = t.siswa_id WHERE t.user_id = u.id) AS nis_siswa
  FROM users u`;

// Password sementara acak, tanpa huruf yang mirip (0/O, 1/l/I)
function sandiAcak() {
  const abjad = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 10 }, () => abjad[crypto.randomInt(abjad.length)]).join('');
}

function buatRouterPengguna({ db, wajibLogin, wajibRole }) {
  const router = express.Router();
  const admin = [wajibLogin, wajibRole('admin')];
  const ambil = (id) => db.prepare(`${SELECT} WHERE u.id = ?`).get(id);

  // Akun orang tua dan siswa terhubung ke siswa lewat NIS (orang tua boleh beberapa anak)
  function cariSiswa(role, nisMentah) {
    if (role !== 'ortu' && role !== 'siswa') return { ids: [] };
    const daftar = typeof nisMentah === 'string'
      ? [...new Set(nisMentah.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean))]
      : [];
    const maks = role === 'siswa' ? 1 : 5;
    if (daftar.length < 1 || daftar.length > maks) {
      return { galat: role === 'siswa' ? 'Akun siswa harus tertaut ke tepat 1 NIS' : 'Akun orang tua harus tertaut ke 1 sampai 5 NIS' };
    }
    const ids = [];
    for (const nis of daftar) {
      const s = db.prepare('SELECT id FROM siswa WHERE nis = ?').get(nis);
      if (!s) return { galat: `NIS ${nis} tidak ditemukan` };
      ids.push(s.id);
    }
    return { ids };
  }

  const gantiTautan = (userId, ids) => {
    db.prepare('DELETE FROM tautan_siswa WHERE user_id = ?').run(userId);
    const ins = db.prepare('INSERT INTO tautan_siswa (user_id, siswa_id) VALUES (?, ?)');
    for (const sid of ids) ins.run(userId, sid);
  };

  router.get('/', ...admin, (req, res) => {
    res.json({ data: db.prepare(`${SELECT} ORDER BY u.role, u.nama`).all() });
  });

  router.post('/', ...admin, async (req, res, next) => {
    try {
      const b = req.body || {};
      const username = (teks(b.username, 30) || '').toLowerCase();
      const nama = teks(b.nama, 100);
      if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
        return res.status(400).json({ pesan: 'Username 3-30 karakter: huruf, angka, titik, strip' });
      }
      if (!nama) return res.status(400).json({ pesan: 'Nama wajib diisi' });
      if (!ROLE.includes(b.role)) return res.status(400).json({ pesan: 'Peran tidak valid' });
      if (!sandiValid(b.password)) return res.status(400).json({ pesan: 'Password minimal 8 karakter' });
      const tautan = cariSiswa(b.role, b.nis_siswa);
      if (tautan.galat) return res.status(400).json({ pesan: tautan.galat });
      const hash = await bcrypt.hash(b.password, 10);
      let id;
      db.transaction(() => {
        id = Number(
          db.prepare('INSERT INTO users (username, password_hash, nama, role) VALUES (?,?,?,?)')
            .run(username, hash, nama, b.role).lastInsertRowid
        );
        gantiTautan(id, tautan.ids);
        catat(db, req.user, 'pengguna_dibuat', 'user', id, { username, role: b.role });
      })();
      res.status(201).json({ data: ambil(id) });
    } catch (err) {
      if (jenisError(err) === 'unik') return res.status(409).json({ pesan: 'Username sudah dipakai' });
      next(err);
    }
  });

  // Ubah nama, peran, status aktif. Password hanya diganti kalau diisi.
  router.put('/:id', ...admin, async (req, res, next) => {
    try {
      const id = idAngka(req.params.id);
      if (!id || !ambil(id)) return res.status(404).json({ pesan: 'Pengguna tidak ditemukan' });
      const b = req.body || {};
      const nama = teks(b.nama, 100);
      if (!nama) return res.status(400).json({ pesan: 'Nama wajib diisi' });
      if (!ROLE.includes(b.role)) return res.status(400).json({ pesan: 'Peran tidak valid' });
      if (typeof b.aktif !== 'boolean') return res.status(400).json({ pesan: 'aktif harus true atau false' });
      const ubahSandi = b.password !== undefined && b.password !== '';
      if (ubahSandi && !sandiValid(b.password)) {
        return res.status(400).json({ pesan: 'Password minimal 8 karakter' });
      }
      if (id === req.user.id && (!b.aktif || b.role !== 'admin')) {
        return res.status(400).json({ pesan: 'Kamu tidak bisa menonaktifkan atau menurunkan akunmu sendiri' });
      }
      const tautan = cariSiswa(b.role, b.nis_siswa);
      if (tautan.galat) return res.status(400).json({ pesan: tautan.galat });
      const hash = ubahSandi ? await bcrypt.hash(b.password, 10) : null;
      db.transaction(() => {
        db.prepare('UPDATE users SET nama = ?, role = ?, aktif = ? WHERE id = ?')
          .run(nama, b.role, b.aktif ? 1 : 0, id);
        if (hash) db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id);
        gantiTautan(id, tautan.ids);
        // Bukan guru aktif lagi -> otomatis dicabut dari jabatan wali kelas
        if (b.role !== 'guru' || !b.aktif) {
          db.prepare('UPDATE kelas SET wali_id = NULL WHERE wali_id = ?').run(id);
        }
        catat(db, req.user, 'pengguna_diubah', 'user', id, { role: b.role, aktif: b.aktif, sandi_diganti: !!hash });
      })();
      res.json({ data: ambil(id) });
    } catch (err) {
      next(err);
    }
  });

  // Membuat password sementara baru (ditampilkan sekali ke admin)
  router.post('/:id/reset-sandi', ...admin, async (req, res, next) => {
    try {
      const id = idAngka(req.params.id);
      if (!id || !ambil(id)) return res.status(404).json({ pesan: 'Pengguna tidak ditemukan' });
      const sementara = sandiAcak();
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await bcrypt.hash(sementara, 10), id);
      catat(db, req.user, 'sandi_direset', 'user', id, null);
      res.json({ sandi_sementara: sementara });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { buatRouterPengguna };
