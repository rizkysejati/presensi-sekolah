// Kerangka halaman: sidebar ungu, header, dan pemeriksaan login/peran
const IKON = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  scan: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><line x1="7" y1="12" x2="17" y2="12"/>',
  cek: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  grafik: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  siswa: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  buku: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  orang: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  atur: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  keluar: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
};

// Ikon berupa teks SVG tetap (bukan data pengguna), jadi aman dipasang lewat innerHTML
function ikon(nama) {
  const s = el('span', { className: 'ikon' });
  s.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[nama]}</svg>`;
  return s;
}

const MENU = [
  { kunci: 'dashboard', judul: 'Dashboard', href: '/dashboard.html', ikon: 'home', role: ['admin', 'guru', 'petugas'] },
  { kunci: 'scan', judul: 'Scan presensi', href: '/scan.html', ikon: 'scan', role: ['admin', 'guru', 'petugas'] },
  { kunci: 'manual', judul: 'Presensi manual', href: '/manual.html', ikon: 'cek', role: ['admin', 'guru'] },
  { kunci: 'rekap', judul: 'Rekap', href: '/rekap.html', ikon: 'grafik', role: ['admin', 'guru'] },
  { kunci: 'siswa', judul: 'Data siswa', href: '/siswa.html', ikon: 'siswa', role: ['admin'] },
  { kunci: 'kelas', judul: 'Kelas dan tahun ajaran', href: '/kelas.html', ikon: 'buku', role: ['admin'] },
  { kunci: 'pengguna', judul: 'Guru dan petugas', href: '/pengguna.html', ikon: 'orang', role: ['admin'] },
  { kunci: 'pengaturan', judul: 'Pengaturan', href: '/pengaturan.html', ikon: 'atur', role: ['admin'] },
];

async function keluar() {
  await fetch('/api/auth/logout', { method: 'POST' });
  location.href = '/login.html';
}

// Dipanggil oleh tiap halaman. Mengembalikan { user, isi, cfg, hariIni }.
// Kalau belum login atau perannya tidak cocok, pengguna dialihkan dan fungsi ini tidak selesai.
async function mulaiHalaman(kunci, judul, perankan) {
  const me = await fetch('/api/auth/me');
  if (!me.ok) {
    location.href = '/login.html';
    return new Promise(() => {});
  }
  const { user } = await me.json();
  if (!perankan.includes(user.role)) {
    location.href = '/dashboard.html';
    return new Promise(() => {});
  }
  const pengaturan = await api('/api/pengaturan');

  document.title = `${judul} - Presensi Sekolah`;
  const sidebar = el('aside', { className: 'sidebar' },
    el('div', { className: 'merek' },
      el('span', { className: 'logo' }, 'P'),
      el('div', {}, el('strong', {}, 'Presensi'), el('small', {}, pengaturan.data.nama_sekolah))),
    el('nav', {}, MENU.filter((m) => m.role.includes(user.role)).map((m) =>
      el('a', { href: m.href, className: m.kunci === kunci ? 'aktif' : '' }, ikon(m.ikon), m.judul))),
    el('button', { type: 'button', className: 'keluar', onclick: () => jalankan(keluar) }, ikon('keluar'), 'Keluar'));

  const header = el('header', { className: 'atas' },
    el('button', { type: 'button', className: 'burger', 'aria-label': 'Buka menu', onclick: () => document.body.classList.toggle('menu-buka') }, '☰'),
    el('h1', {}, judul),
    el('div', { className: 'profil' },
      el('span', { className: 'avatar' }, user.nama.slice(0, 1).toUpperCase()),
      el('div', {}, el('strong', {}, user.nama), el('small', {}, user.role))));

  const isi = el('main', { className: 'isi' });
  document.body.append(sidebar, el('div', { className: 'konten' }, header, el('p', { id: 'pesan', role: 'status' }), isi));
  return { user, isi, cfg: pengaturan.data, hariIni: pengaturan.hari_ini };
}
