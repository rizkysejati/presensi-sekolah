// Layar scan: kamera (bisa pilih kamera), alat scan USB, atau ketik NIS/NISN. Dengan antrean.
jalankan(async () => {
  const { isi } = await mulaiHalaman('scan', 'Scan presensi', ['admin', 'guru', 'petugas']);

  const panel = el('div', { className: 'hasil siap' }, el('div', { className: 'judul' }, 'Siap memindai'),
    el('div', { className: 'rinci' }, 'Arahkan kartu QR ke kamera atau alat scan'));
  const kode = el('input', { type: 'text', id: 'kode', autocomplete: 'off', placeholder: 'Scan dengan alat atau ketik NIS/NISN lalu Enter', 'aria-label': 'Kode scan, NIS, atau NISN' });
  const kamera = el('div', { id: 'kamera' });
  const antreanInfo = el('p', { className: 'info' });
  const badan = el('tbody');

  async function muatTerbaru() {
    const { data } = await api('/api/presensi/terbaru?limit=15');
    badan.replaceChildren(...(data.length
      ? data.map((t) => el('tr', {}, el('td', {}, t.nama), el('td', {}, t.kelas || '-'), el('td', {}, lencana(t.status)),
          el('td', {}, `${hhmm(t.jam_masuk)} / ${hhmm(t.jam_pulang)}`), el('td', {}, t.metode)))
      : [el('tr', {}, el('td', { colSpan: 5 }, 'Belum ada scan hari ini.'))]));
  }

  async function proses(teks) {
    try {
      isiPanel(panel, await kirimKode(teks));
      await muatTerbaru();
    } catch (err) {
      if (err.message !== 'login') pesan('Tidak bisa terhubung ke server', true);
    }
  }
  const antrean = buatAntrean(proses, (n) => { antreanInfo.textContent = n > 0 ? `Antrean: ${n} kode menunggu` : ''; });

  const pemindai = buatPemindai({ wadahId: 'kamera', saatKode: (t) => antrean.tambah(t) });

  isi.append(
    el('div', { className: 'scan-grid' },
      el('section', { className: 'kartu' }, el('h2', {}, 'Hasil scan'), panel, antreanInfo,
        el('div', { className: 'baris', style: 'margin-top:1rem' }, el('label', { htmlFor: 'kode' }, 'Alat scan USB atau NIS/NISN'), kode),
        el('p', { className: 'info' }, 'Untuk layar penuh di laptop gerbang, buka menu "Layar gerbang (kiosk)".')),
      el('section', { className: 'kartu' }, el('h2', {}, 'Kamera'), kamera,
        el('div', { className: 'baris' }, el('label', {}, 'Pilih kamera'), pemindai.pilih), pemindai.info, pemindai.tombol)),
    el('section', { className: 'kartu' }, el('h2', {}, 'Scan terbaru hari ini'),
      el('div', { className: 'gulir' }, el('table', { className: 'tabel' },
        el('thead', {}, el('tr', {}, ['Nama', 'Kelas', 'Status', 'Masuk / pulang', 'Cara'].map((h) => el('th', {}, h)))), badan))));

  // Alat scan USB mengetik kode lalu menekan Enter
  kode.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const nilai = kode.value.trim();
    kode.value = '';
    if (nilai) antrean.tambah(nilai);
  });
  kode.focus();
  pemindai.siapkan();
  await muatTerbaru();
});
