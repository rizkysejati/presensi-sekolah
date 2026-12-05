// Halaman login: kolom password punya ikon mata, dan tujuan setelah login mengikuti peran
const form = document.getElementById('form-login');
const teksPesan = document.getElementById('login-pesan');
const kolomSandi = el('input', { id: 'password', type: 'password', autocomplete: 'current-password', required: true });
document.getElementById('slot-sandi').append(bungkusSandi(kolomSandi));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  teksPesan.textContent = '';
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: document.getElementById('username').value, password: kolomSandi.value }),
    });
    const data = await res.json();
    if (!res.ok) {
      teksPesan.textContent = data.pesan;
      return;
    }
    location.href = beranda(data.user.role);
  } catch {
    teksPesan.textContent = 'Tidak bisa terhubung ke server';
  }
});
