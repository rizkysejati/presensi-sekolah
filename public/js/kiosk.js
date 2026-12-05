// Layar gerbang: hanya pemindaian QR, untuk ditaruh di laptop. Tanpa menu.
jalankan(async () => {
  const me = await fetch('/api/auth/me');
  if (!me.ok) { location.href = '/login.html'; return; }
  const { user } = (await me.json());
  if (!['petugas', 'admin', 'guru'].includes(user.role)) { location.href = beranda(user.role); return; }
  const { data: cfg } = await api('/api/pengaturan');
  document.title = `Gerbang - ${cfg.nama_sekolah}`;

  const jam = el('div', { className: 'kiosk-jam' });
  const tanggal = el('div', { className: 'kiosk-tanggal' });
  const panel = el('div', { className: 'hasil siap kiosk-panel' },
    el('div', { className: 'judul' }, 'Siap memindai'),
    el('div', { className: 'rinci' }, 'Tempelkan kartu QR ke kamera'));
  const kamera = el('div', { id: 'kamera' });
  const antreanInfo = el('div', { className: 'kiosk-antrean' });
  const riwayat = el('ul', { className: 'kiosk-riwayat' });
  const hitung = { masuk: 0, terlambat: 0, pulang: 0 };
  const cacah = el('div', { className: 'kiosk-cacah' });
  const kode = el('input', { type: 'text', id: 'kode', autocomplete: 'off', placeholder: 'Alat scan USB atau ketik NIS lalu Enter', 'aria-label': 'Kode scan, NIS, atau NISN' });

  function perbaruiCacah() {
    cacah.textContent = `Masuk ${hitung.masuk}  |  Terlambat ${hitung.terlambat}  |  Pulang ${hitung.pulang}  (sesi ini)`;
  }
  perbaruiCacah();

  async function proses(teks) {
    try {
      const h = await kirimKode(teks);
      isiPanel(panel, h);
      if (hitung[h.hasil] !== undefined) { hitung[h.hasil] += 1; perbaruiCacah(); }
      const [, judul, , kelasLencana] = TAMPIL[h.hasil] || TAMPIL.tidak_valid;
      riwayat.prepend(el('li', {},
        el('span', {}, h.siswa ? h.siswa.nama : 'Kode tidak dikenal'),
        el('span', { className: `lencana ${kelasLencana}` }, judul),
        el('small', {}, h.jam || '')));
      while (riwayat.children.length > 8) riwayat.lastChild.remove();
    } catch (err) {
      if (err.message !== 'login') pesan('Tidak bisa terhubung ke server', true);
    }
  }
  const antrean = buatAntrean(proses, (n) => { antreanInfo.textContent = n > 0 ? `Antrean: ${n}` : ''; });
  const pemindai = buatPemindai({ wadahId: 'kamera', saatKode: (t) => antrean.tambah(t) });

  const layarPenuh = el('button', { type: 'button', className: 'tombol sekunder', onclick: () => {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
  } }, 'Layar penuh');

  document.body.append(
    el('header', { className: 'kiosk-atas' },
      el('div', {}, el('strong', { className: 'kiosk-sekolah' }, cfg.nama_sekolah), el('div', { className: 'kiosk-sub' }, 'Presensi siswa')),
      el('div', { className: 'kiosk-waktu' }, jam, tanggal),
      el('div', { className: 'kiosk-alat' }, pemindai.pilih, pemindai.tombol, layarPenuh,
        el('a', { className: 'tombol sekunder', href: beranda(user.role) === '/kiosk.html' ? '/profil.html' : beranda(user.role) }, 'Keluar kiosk'))),
    el('main', { className: 'kiosk-isi' },
      el('section', { className: 'kiosk-kolom' }, kamera, pemindai.info),
      el('section', { className: 'kiosk-kolom' }, panel, antreanInfo, cacah, riwayat)),
    el('footer', { className: 'kiosk-bawah' }, kode));

  const putarJam = () => {
    const d = new Date();
    jam.textContent = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    tanggal.textContent = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };
  putarJam();
  setInterval(putarJam, 1000);

  kode.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const nilai = kode.value.trim();
    kode.value = '';
    if (nilai) antrean.tambah(nilai);
  });
  // Fokus kembali ke kolom scanner USB kalau pengguna mengklik area kosong
  document.addEventListener('click', (e) => { if (!e.target.closest('button, select, a, input')) kode.focus(); });
  kode.focus();

  // Jaga layar tetap menyala (kalau didukung browser)
  try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch { /* boleh gagal */ }

  await pemindai.mulai(); // kamera langsung menyala
});
