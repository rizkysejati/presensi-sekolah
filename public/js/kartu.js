// Halaman cetak kartu QR siswa (ukuran kartu 85,6 x 54 mm, 8 kartu per halaman A4)
jalankan(async () => {
  const { isi } = await mulaiHalaman('siswa', 'Cetak kartu QR', ['admin']);
  const { sekolah, data } = await api(`/api/kartu${location.search}`);

  isi.append(el('div', { className: 'tidak-cetak', style: 'margin-bottom:1rem' },
    el('p', { className: 'info' }, `${data.length} kartu siap dicetak. Di jendela cetak pilih ukuran kertas A4 dan skala 100%.`),
    el('button', { type: 'button', className: 'tombol', onclick: () => window.print() }, 'Cetak'),
    ' ',
    el('a', { className: 'tombol sekunder', href: '/siswa.html' }, 'Kembali')));

  isi.append(el('div', { className: 'kartu-qr-grid' }, data.map((s) =>
    el('div', { className: 'kartu-qr' },
      el('header', {}, sekolah),
      el('div', { className: 'badan' },
        el('div', { className: 'data' }, el('strong', {}, s.nama), el('div', {}, `NIS: ${s.nis}`), el('div', {}, s.kelas || '')),
        el('img', { src: s.gambar, alt: `QR ${s.nama}` }))))));
});
