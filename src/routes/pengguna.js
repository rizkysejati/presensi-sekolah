// Route: /api/pengguna (akun admin, guru, petugas). Hanya admin.
const express = require('express');
const bcrypt = require('bcryptjs');
const { teks, idAngka, jenisError } = require('../util');

const ROLE = ['admin', 'guru', 'petugas'];
const sandiValid = (s) => typeof s === 'string' && s.length >= 8 && s.length <= 200;

function buatRouterPengguna({ db, wajibLogin, wajibRole }) {
  const router = express.Router();
  const admin = [wajibLogin, wajibRole('admin')];
  const ambil = (id) =>
    db.prepare('SELECT id, username, nama, role, aktif FROM users WHERE id = ?').get(id);

  router.get('/', ...admin, (req, res) => {
    res.json({
      data: db.prepare('SELECT id, username, nama, role, aktif FROM users ORDER BY role, nama').all(),
    });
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
      if (!sandiValid(b.password)) {
        return res.status(400).json({ pesan: 'Password minimal 8 karakter' });
      }
      const hash = await bcrypt.hash(b.password, 10);
      const r = db
        .prepare('INSERT INTO users (username, password_hash, nama, role) VALUES (?,?,?,?)')
        .run(username, hash, nama, b.role);
      res.status(201).json({ data: ambil(Number(r.lastInsertRowid)) });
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
      const hash = ubahSandi ? await bcrypt.hash(b.password, 10) : null;
      db.transaction(() => {
        db.prepare('UPDATE users SET nama = ?, role = ?, aktif = ? WHERE id = ?')
          .run(nama, b.role, b.aktif ? 1 : 0, id);
        if (hash) db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id);
        // Bukan guru aktif lagi -> otomatis dicabut dari jabatan wali kelas
        if (b.role !== 'guru' || !b.aktif) {
          db.prepare('UPDATE kelas SET wali_id = NULL WHERE wali_id = ?').run(id);
        }
      })();
      res.json({ data: ambil(id) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { buatRouterPengguna };
