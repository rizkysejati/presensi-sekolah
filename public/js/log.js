// Log aktivitas: siapa mengubah apa (admin dan kepala sekolah)
jalankan(async () => {
  const { isi } = await mulaiHalaman('log', 'Log aktivitas', ['admin', 'kepsek']);
  const NAMA = {
    presensi_manual: 'Presensi manual', presensi_koreksi: 'Koreksi presensi', tutup_hari: 'Tutup hari (alpa)',
    izin_diajukan: 'Izin diajukan', izin_disetujui: 'Izin disetujui', izin_ditolak: 'Izin ditolak', izin_dibatalkan: 'Izin dibatalkan',
    dispensasi: 'Dispensasi', pengguna_dibuat: 'Akun dibuat', pengguna_diubah: 'Akun diubah', sandi_direset: 'Password direset',
    sandi_diganti: 'Password diganti', pengaturan_diubah: 'Pengaturan diubah', libur_ditambah: 'Libur ditambah', libur_diubah: 'Libur diubah',
    libur_dihapus: 'Libur dihapus', jadwal_ditambah: 'Jam khusus ditambah', jadwal_diubah: 'Jam khusus diubah', jadwal_dihapus: 'Jam khusus dihapus',
    siswa_impor: 'Impor siswa', siswa_pindah_kelas: 'Pindah kelas', siswa_lulus: 'Siswa lulus', token_qr_baru: 'Token QR baru', siswa_dihapus: 'Siswa dihapus',
  };
  const { data } = await api('/api/log?limit=300');

  const filter = el('select', { id: 'l-aksi', 'aria-label': 'Filter aksi' }, el('option', { value: '' }, 'Semua aksi'),
    [...new Set(data.map((d) => d.aksi))].sort().map((a) => el('option', { value: a }, NAMA[a] || a)));
  const badan = el('tbody');
  const ringkas = (d) => (d ? Object.entries(d).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}: ${v}`).join(', ') : '');

  function gambar() {
    const baris = data.filter((d) => !filter.value || d.aksi === filter.value);
    badan.replaceChildren(...(baris.length
      ? baris.map((d) => el('tr', {}, el('td', {}, waktuLokal(d.waktu)), el('td', {}, d.nama_user), el('td', {}, NAMA[d.aksi] || d.aksi), el('td', {}, ringkas(d.detail))))
      : [el('tr', {}, el('td', { colSpan: 4 }, 'Belum ada aktivitas tercatat.'))]));
  }
  filter.addEventListener('change', gambar);

  isi.append(el('section', { className: 'kartu' }, el('h2', {}, 'Aktivitas terbaru (300 terakhir)'),
    el('div', { className: 'filter-bar' }, el('div', { className: 'baris' }, el('label', { htmlFor: 'l-aksi' }, 'Filter'), filter)),
    el('div', { className: 'gulir' }, el('table', { className: 'tabel' },
      el('thead', {}, el('tr', {}, ['Waktu', 'Oleh', 'Aksi', 'Rincian'].map((h) => el('th', {}, h)))), badan))));
  gambar();
});
