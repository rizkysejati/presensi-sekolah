// Pengaturan jam masuk, jam pulang, toleransi, dan nama sekolah
jalankan(async () => {
  const { isi, cfg } = await mulaiHalaman('pengaturan', 'Pengaturan', ['admin']);

  const kolom = [
    ['nama_sekolah', 'Nama sekolah (tampil di menu dan kartu QR)', 'text'],
    ['jam_masuk', 'Jam masuk', 'time'],
    ['toleransi_menit', 'Toleransi keterlambatan (menit)', 'number'],
    ['jam_pulang', 'Jam pulang (scan kedua dihitung pulang setelah jam ini)', 'time'],
    ['jeda_scan_detik', 'Jeda anti scan ganda (detik)', 'number'],
  ];
  const input = {};
  const form = el('form', {}, kolom.map(([n, label, tipe]) => {
    input[n] = el('input', { id: `p-${n}`, type: tipe, value: String(cfg[n]), required: true, ...(tipe === 'number' ? { min: '0' } : {}) });
    return el('div', { className: 'baris' }, el('label', { htmlFor: `p-${n}` }, label), input[n]);
  }), el('div', { className: 'aksi-form' }, el('button', { type: 'submit', className: 'tombol' }, 'Simpan pengaturan')));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    jalankan(async () => {
      const body = {};
      for (const [n] of kolom) body[n] = input[n].value;
      await api('/api/pengaturan', 'PUT', body);
      pesan('Pengaturan disimpan');
    });
  });

  isi.append(el('section', { className: 'kartu' }, el('h2', {}, 'Jam dan aturan presensi'),
    el('p', { className: 'info' }, 'Scan pertama hari itu = masuk (terlambat jika melewati jam masuk + toleransi). Scan kedua setelah jam pulang = pulang.'),
    form));
});
