// Middleware: pengecekan login dan peran (role)
const jwt = require('jsonwebtoken');

function buatAuth(db, jwtSecret) {
  // Wajib login: baca token dari cookie, cek ke database
  function wajibLogin(req, res, next) {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ pesan: 'Belum login' });
    try {
      const data = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
      const user = db
        .prepare('SELECT id, username, nama, role FROM users WHERE id = ? AND aktif = 1')
        .get(data.id);
      if (!user) return res.status(401).json({ pesan: 'Akun tidak valid' });
      req.user = user;
      next();
    } catch {
      res.status(401).json({ pesan: 'Sesi tidak valid, silakan login lagi' });
    }
  }

  // Wajib peran tertentu, contoh: wajibRole('admin', 'guru')
  function wajibRole(...daftarRole) {
    return (req, res, next) => {
      if (!daftarRole.includes(req.user.role)) {
        return res.status(403).json({ pesan: 'Tidak punya akses' });
      }
      next();
    };
  }

  return { wajibLogin, wajibRole };
}

module.exports = { buatAuth };
