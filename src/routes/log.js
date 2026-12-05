// Route: /api/log (log aktivitas: siapa mengubah apa). Admin dan kepala sekolah.
const express = require('express');
const { idAngka } = require('../utils/validasi');

function buatRouterLog({ db, wajibLogin, wajibRole }) {
  const router = express.Router();

  router.get('/', wajibLogin, wajibRole('admin', 'kepsek'), (req, res) => {
    const batas = Math.min(idAngka(req.query.limit) || 200, 500);
    const syarat = [];
    const param = [];
    if (typeof req.query.aksi === 'string' && req.query.aksi) {
      syarat.push('aksi = ?');
      param.push(req.query.aksi.slice(0, 50));
    }
    const where = syarat.length ? `WHERE ${syarat.join(' AND ')}` : '';
    const data = db
      .prepare(`SELECT id, waktu, nama_user, aksi, objek, objek_id, detail FROM log_aktivitas ${where} ORDER BY id DESC LIMIT ?`)
      .all(...param, batas)
      .map((r) => {
        let detail = null;
        try { detail = r.detail ? JSON.parse(r.detail) : null; } catch { detail = null; }
        return { ...r, detail };
      });
    res.json({ data });
  });

  return router;
}

module.exports = { buatRouterLog };
