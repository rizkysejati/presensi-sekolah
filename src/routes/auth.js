// Route: /api/auth/login, /api/auth/logout, /api/auth/me
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');

// Hash palsu: dipakai supaya waktu proses sama walau username tidak ada
const HASH_PALSU = bcrypt.hashSync('password-palsu', 10);

function buatRouterAuth({ db, jwtSecret, secureCookie, loginMax, wajibLogin }) {
  const router = express.Router();

  // Batasi percobaan login (anti tebak password)
  const batasLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { pesan: 'Terlalu banyak percobaan login. Coba lagi 15 menit lagi.' },
  });

  const opsiCookie = { httpOnly: true, sameSite: 'lax', secure: secureCookie };

  router.post('/login', batasLogin, async (req, res, next) => {
    try {
      const { username, password } = req.body || {};
      if (
        typeof username !== 'string' || typeof password !== 'string' ||
        !username.trim() || !password || password.length > 200
      ) {
        return res.status(400).json({ pesan: 'Username dan password wajib diisi' });
      }

      const user = db
        .prepare('SELECT * FROM users WHERE username = ? AND aktif = 1')
        .get(username.trim().toLowerCase());

      const cocok = await bcrypt.compare(password, user ? user.password_hash : HASH_PALSU);
      if (!user || !cocok) {
        return res.status(401).json({ pesan: 'Username atau password salah' });
      }

      const token = jwt.sign({ id: user.id }, jwtSecret, { algorithm: 'HS256', expiresIn: '8h' });
      res.cookie('token', token, { ...opsiCookie, maxAge: 8 * 60 * 60 * 1000 });
      res.json({ user: { id: user.id, username: user.username, nama: user.nama, role: user.role } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (req, res) => {
    res.clearCookie('token', opsiCookie);
    res.json({ pesan: 'Berhasil logout' });
  });

  router.get('/me', wajibLogin, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}

module.exports = { buatRouterAuth };
