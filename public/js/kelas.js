// Tahun ajaran dan kelas (wali kelas dipilih dari daftar guru)
jalankan(async () => {
  const { isi } = await mulaiHalaman('kelas', 'Kelas dan tahun ajaran', ['admin']);

  const tahun = buatCrud({
    judul: 'Tahun ajaran',
    url: '/api/tahun-ajaran',
    field: [
      { n: 'nama', l: 'Tahun ajaran (contoh 2026/2027)', t: 'teks' },
      { n: 'semester_aktif', l: 'Semester', t: 'pilih', opsi: [['ganjil', 'Ganjil'], ['genap', 'Genap']] },
      { n: 'aktif', l: 'Tahun ajaran yang sedang berjalan', t: 'cek' },
    ],
    kolom: [['nama', 'Tahun ajaran'], ['semester_aktif', 'Semester'], ['aktif', 'Berjalan', (v) => (v ? 'Ya' : '')]],
  });
  const kelas = buatCrud({
    judul: 'Kelas',
    url: '/api/kelas',
    field: [
      { n: 'nama', l: 'Nama kelas (contoh X IPA 1)', t: 'teks' },
      { n: 'tahun_ajaran_id', l: 'Tahun ajaran', t: 'pilih', ref: 'tahun' },
      { n: 'wali_id', l: 'Wali kelas', t: 'pilih', ref: 'guru', kosong: '(belum ada)' },
    ],
    kolom: [['nama', 'Kelas'], ['tahun_ajaran_nama', 'Tahun ajaran'], ['wali_nama', 'Wali kelas'], ['jumlah_siswa', 'Jumlah siswa']],
  });

  const tab = { tahun, kelas };
  const wadah = el('div');
  const tombol = {
    tahun: el('button', { type: 'button' }, 'Tahun ajaran'),
    kelas: el('button', { type: 'button' }, 'Kelas'),
  };
  async function pilih(nama) {
    pesan('');
    for (const k of Object.keys(tombol)) tombol[k].className = k === nama ? 'aktif' : '';
    wadah.replaceChildren(tab[nama].elemen);
    await tab[nama].muat();
  }
  for (const k of Object.keys(tombol)) tombol[k].addEventListener('click', () => jalankan(() => pilih(k)));

  isi.append(el('div', { className: 'tab-bar' }, tombol.tahun, tombol.kelas), wadah);
  await pilih('tahun');
});
