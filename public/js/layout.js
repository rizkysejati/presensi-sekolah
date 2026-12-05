// Kerangka halaman: sidebar ungu dengan menu berkelompok (muat di layar), header, dan pemeriksaan login/peran
const SEMUA_PERAN = ['admin', 'guru', 'petugas', 'kepsek', 'ortu', 'siswa'];

// grup: tidak diisi = di bagian atas; 'bawah' = di dekat tombol Keluar
const GRUP = { presensi: 'Presensi', data: 'Data sekolah', sistem: 'Pengaturan dan log' };
const MENU = [
  { kunci: 'dashboard', judul: 'Dashboard', href: '/dashboard.html', ikon: 'home', role: ['admin', 'guru', 'petugas', 'kepsek'] },
  { kunci: 'anak', judul: 'Kehadiran dan izin', href: '/anak.html', ikon: 'siswa', role: ['ortu', 'siswa'] },

  { kunci: 'kiosk', judul: 'Layar gerbang (kiosk)', href: '/kiosk.html', ikon: 'monitor', role: ['admin', 'guru', 'petugas'], grup: 'presensi' },
  { kunci: 'scan', judul: 'Scan presensi', href: '/scan.html', ikon: 'scan', role: ['admin', 'guru', 'petugas'], grup: 'presensi' },
  { kunci: 'manual', judul: 'Presensi manual', href: '/manual.html', ikon: 'cek', role: ['admin', 'guru'], grup: 'presensi' },
  { kunci: 'izin', judul: 'Pengajuan izin', href: '/izin.html', ikon: 'berkas', role: ['admin', 'guru', 'kepsek'], grup: 'presensi' },
  { kunci: 'rekap', judul: 'Rekap', href: '/rekap.html', ikon: 'grafik', role: ['admin', 'guru', 'kepsek'], grup: 'presensi' },

  { kunci: 'siswa', judul: 'Data siswa', href: '/siswa.html', ikon: 'siswa', role: ['admin'], grup: 'data' },
  { kunci: 'kenaikan', judul: 'Kenaikan kelas', href: '/kenaikan.html', ikon: 'naik', role: ['admin'], grup: 'data' },
  { kunci: 'kelas', judul: 'Kelas dan tahun ajaran', href: '/kelas.html', ikon: 'buku', role: ['admin'], grup: 'data' },
  { kunci: 'pengguna', judul: 'Akun pengguna', href: '/pengguna.html', ikon: 'orang', role: ['admin'], grup: 'data' },

  { kunci: 'kalender', judul: 'Kalender libur', href: '/kalender.html', ikon: 'kalender', role: ['admin'], grup: 'sistem' },
  { kunci: 'jadwal', judul: 'Jam khusus', href: '/jadwal.html', ikon: 'jam', role: ['admin'], grup: 'sistem' },
  { kunci: 'pengaturan', judul: 'Pengaturan', href: '/pengaturan.html', ikon: 'atur', role: ['admin'], grup: 'sistem' },
  { kunci: 'log', judul: 'Log aktivitas', href: '/log.html', ikon: 'daftar', role: ['admin', 'kepsek'], grup: 'sistem' },

  { kunci: 'profil', judul: 'Profil dan password', href: '/profil.html', ikon: 'orang', role: SEMUA_PERAN, grup: 'bawah' },
];

async function keluar() {
  await fetch('/api/auth/logout', { method: 'POST' });
  location.href = '/login.html';
}

// Grup menu yang sedang terbuka diingat di browser. Grup yang berisi halaman aktif selalu terbuka.
const KUNCI_GRUP = 'presensi.grupMenuTerbuka';
function bacaGrupTerbuka() {
  try { return JSON.parse(localStorage.getItem(KUNCI_GRUP)) || []; } catch { return []; }
}
function simpanGrup(kunci, terbuka) {
  const sisa = bacaGrupTerbuka().filter((k) => k !== kunci);
  if (terbuka) sisa.push(kunci);
  try { localStorage.setItem(KUNCI_GRUP, JSON.stringify(sisa)); } catch { /* boleh gagal */ }
}

function bangunMenu(peran, kunciAktif) {
  const boleh = MENU.filter((m) => m.role.includes(peran));
  const tautan = (m) => el('a', { href: m.href, className: m.kunci === kunciAktif ? 'aktif' : '', ...(m.kunci === kunciAktif ? { 'aria-current': 'page' } : {}) }, ikon(m.ikon), m.judul);
  const nav = el('nav', { 'aria-label': 'Menu utama' }, boleh.filter((m) => !m.grup).map(tautan));
  const tersimpan = bacaGrupTerbuka();

  for (const [kunciGrup, namaGrup] of Object.entries(GRUP)) {
    const isi = boleh.filter((m) => m.grup === kunciGrup);
    if (isi.length === 0) continue;
    const terbuka = isi.some((m) => m.kunci === kunciAktif) || tersimpan.includes(kunciGrup);
    const daftar = el('div', { className: 'grup-isi', id: `grup-${kunciGrup}`, hidden: !terbuka }, isi.map(tautan));
    const kepala = el('button', {
      type: 'button', className: `grup-kepala${terbuka ? ' buka' : ''}`, 'aria-expanded': String(terbuka), 'aria-controls': `grup-${kunciGrup}`,
    }, el('span', {}, namaGrup), ikon('panah'));
    kepala.addEventListener('click', () => {
      const buka = daftar.hidden; // hidden = sedang tertutup -> akan dibuka
      daftar.hidden = !buka;
      kepala.classList.toggle('buka', buka);
      kepala.setAttribute('aria-expanded', String(buka));
      simpanGrup(kunciGrup, buka);
    });
    nav.append(el('div', { className: 'grup' }, kepala, daftar));
  }
  return { nav, bawah: boleh.filter((m) => m.grup === 'bawah').map(tautan) };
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
    location.href = beranda(user.role);
    return new Promise(() => {});
  }
  const pengaturan = await api('/api/pengaturan');

  document.title = `${judul} - Presensi Sekolah`;
  const menu = bangunMenu(user.role, kunci);
  const sidebar = el('aside', { className: 'sidebar' },
    el('div', { className: 'merek' },
      el('span', { className: 'logo' }, 'P'),
      el('div', {}, el('strong', {}, 'Presensi'), el('small', {}, pengaturan.data.nama_sekolah))),
    menu.nav,
    el('div', { className: 'sidebar-bawah' }, menu.bawah,
      el('button', { type: 'button', className: 'keluar', onclick: () => jalankan(keluar) }, ikon('keluar'), 'Keluar')));

  const header = el('header', { className: 'atas' },
    el('button', { type: 'button', className: 'burger', 'aria-label': 'Buka menu', onclick: () => document.body.classList.toggle('menu-buka') }, '☰'),
    el('h1', {}, judul),
    el('div', { className: 'profil' },
      el('span', { className: 'avatar' }, user.nama.slice(0, 1).toUpperCase()),
      el('div', {}, el('strong', {}, user.nama), el('small', {}, user.role))));

  const isi = el('main', { className: 'isi' });
  document.body.append(sidebar, el('div', { className: 'konten' }, header, isi));
  return { user, isi, cfg: pengaturan.data, hariIni: pengaturan.hari_ini };
}
