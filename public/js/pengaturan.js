// Pengaturan jam, toleransi, hari sekolah, dan penutupan alpa otomatis
jalankan(async () => {
  const { isi, cfg } = await mulaiHalaman('pengaturan', 'Pengaturan', ['admin']);

  const kolom = [
    ['nama_sekolah', 'Nama sekolah (tampil di menu dan kartu QR)', 'text'],
    ['jam_masuk', 'Jam masuk umum', 'time'],
    ['toleransi_menit', 'Toleransi keterlambatan (menit)', 'number'],
    ['jam_pulang', 'Jam pulang umum (scan kedua dihitung pulang setelah jam ini)', 'time'],
    ['jeda_scan_detik', 'Jeda anti scan ganda (detik)', 'number'],
    ['jam_tutup_alpa', 'Jam tutup alpa (siswa tanpa catatan pada jam ini dicatat Alpa)', 'time'],
  ];
  const input = {};
  const baris = kolom.map(([n, label, tipe]) => {
    input[n] = el('input', { id: `p-${n}`, type: tipe, value: String(cfg[n]), required: true, ...(tipe === 'number' ? { min: '0' } : {}) });
    return el('div', { className: 'baris' }, el('label', { htmlFor: `p-${n}` }, label), input[n]);
  });

  const hari = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
    n, kotak: el('input', { type: 'checkbox', checked: cfg.hari_aktif.includes(n), 'aria-label': NAMA_HARI[n] }),
  }));
  const otomatis = el('input', { type: 'checkbox', id: 'p-otomatis', checked: cfg.alpa_otomatis });

  const form = el('form', {}, baris,
    el('div', { className: 'baris' }, el('label', {}, 'Hari sekolah'),
      el('div', { className: 'hari-pilih' }, hari.map((h) => el('label', { className: 'cek' }, h.kotak, ` ${NAMA_HARI[h.n]}`)))),
    el('label', { className: 'cek', htmlFor: 'p-otomatis' }, otomatis, ' Alpa otomatis: setiap hari sekolah pada jam tutup, siswa yang belum punya catatan dicatat Alpa'),
    el('div', { className: 'aksi-form' }, el('button', { type: 'submit', className: 'tombol' }, 'Simpan pengaturan')));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    jalankan(async () => {
      const body = {};
      for (const [n] of kolom) body[n] = input[n].value;
      body.hari_aktif = hari.filter((h) => h.kotak.checked).map((h) => h.n);
      body.alpa_otomatis = otomatis.checked;
      await api('/api/pengaturan', 'PUT', body);
      pesan('Pengaturan disimpan');
    });
  });

  isi.append(el('section', { className: 'kartu' }, el('h2', {}, 'Jam dan aturan presensi'),
    el('p', { className: 'info' }, 'Scan pertama hari itu = masuk (terlambat jika melewati jam masuk + toleransi). Scan kedua setelah jam pulang = pulang. Jam untuk kelas atau hari tertentu diatur di menu Jam khusus.'),
    form));
});
