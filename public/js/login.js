const form = document.getElementById('form-login');
const pesan = document.getElementById('login-pesan');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  pesan.textContent = '';
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: document.getElementById('username').value,
        password: document.getElementById('password').value,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      pesan.textContent = data.pesan;
      return;
    }
    location.href = '/dashboard.html';
  } catch {
    pesan.textContent = 'Tidak bisa terhubung ke server';
  }
});
