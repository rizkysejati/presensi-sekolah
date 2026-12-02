// Cek login; kalau belum, kembali ke halaman login
(async () => {
  const res = await fetch('/api/auth/me');
  if (!res.ok) {
    location.href = '/login.html';
    return;
  }
  const { user } = await res.json();
  document.getElementById('nama').textContent = user.nama;
  document.getElementById('role').textContent = user.role;
})();

document.getElementById('btn-logout').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  location.href = '/login.html';
});
