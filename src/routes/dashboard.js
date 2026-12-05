// Route: /api/dashboard
const express = require('express');

function buatRouterDashboard({ wajibLogin, wajibRole, dashboard }) {
  const router = express.Router();
  router.get('/', wajibLogin, wajibRole('admin', 'guru', 'petugas', 'kepsek'), (req, res) => {
    res.json({ data: dashboard.ringkasan(req.user) });
  });
  return router;
}

module.exports = { buatRouterDashboard };
