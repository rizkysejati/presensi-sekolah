// Data siswa: tambah/ubah/hapus, impor Excel, dan cetak kartu QR
jalankan(async () => {
  const { isi } = await mulaiHalaman('siswa', 'Data siswa', ['admin']);

  const crud = buatCrud({
    judul: 'Siswa',
    url: '/api/siswa',
    saring: true,
    field: [
      { n: 'nis', l: 'NIS', t: 'teks' },
      { n: 'nisn', l: 'NISN (10 angka, boleh kosong)', t: 'teks' },
      { n: 'nama', l: 'Nama lengkap', t: 'teks' },
      { n: 'jenis_kelamin', l: 'Jenis kelamin', t: 'pilih', opsi: [['L', 'Laki-laki'], ['P', 'Perempuan']] },
      { n: 'kelas_id', l: 'Kelas', t: 'pilih', ref: 'kelas', kosong: '(belum ada kelas)' },
      { n: 'aktif', l: 'Siswa aktif', t: 'cek', hanyaUbah: true },
    ],
    kolom: [
      ['nis', 'NIS'], ['nama', 'Nama'], ['jenis_kelamin', 'L/P'], ['kelas_nama', 'Kelas'],
      ['aktif', 'Status', (v) => el('span', { className: `lencana ${v ? 's-hadir' : 's-belum'}` }, v ? 'Aktif' : 'Nonaktif')],
    ],
    aksi: [
      { label: 'Kartu QR', fn: (row) => { location.href = `/kartu.html?siswa_id=${row.id}`; } },
      {
        label: 'Token baru',
        fn: async (row) => {
          if (!(await tanya({ judul: 'Buat token QR baru?', isi: `Kartu QR lama milik ${row.nama} langsung tidak berlaku. Kartu baru perlu dicetak.`, ok: 'Buat token baru', bahaya: true }))) return;
          await api(`/api/siswa/${row.id}/token-baru`, 'POST');
          pesan('Token QR baru dibuat. Cetak ulang kartunya.');
        },
      },
    ],
  });

  // ----- Impor Excel -----
  const berkas = el('input', { type: 'file', accept: '.xlsx', 'aria-label': 'File Excel siswa' });
  const hasil = el('div');
  async function unggah() {
    if (!berkas.files[0]) { pesan('Pilih file .xlsx dulu', true); return; }
    const fd = new FormData();
    fd.append('file', berkas.files[0]);
    const r = await api('/api/siswa/impor', 'POST', fd);
    pesan(`${r.berhasil} siswa berhasil diimpor, ${r.gagal.length} baris gagal`, r.gagal.length > 0 && r.berhasil === 0);
    hasil.replaceChildren(...(r.gagal.length
      ? [el('h3', {}, 'Baris yang gagal'), el('ul', {}, r.gagal.map((g) => el('li', {}, `Baris ${g.baris}: ${g.pesan}`)))]
      : []));
    berkas.value = '';
    await crud.muat();
  }

  // ----- Cetak kartu -----
  const pilKartu = el('select', { 'aria-label': 'Kelas untuk dicetak' });
  const kelas = await muatRef('kelas');
  pilKartu.append(el('option', { value: '' }, 'Semua siswa aktif'), ...kelas.map(([v, l]) => el('option', { value: String(v) }, l)));

  isi.append(
    el('section', { className: 'kartu' },
      el('h2', {}, 'Impor dan cetak'),
      el('p', { className: 'info' }, 'Kolom Excel: NIS, NISN (boleh kosong), Nama, JK (L/P), Kelas (nama kelas di tahun ajaran berjalan, boleh kosong).'),
      el('div', { className: 'filter-bar' },
        el('a', { className: 'tombol sekunder', href: '/api/siswa/template' }, 'Unduh template Excel'),
        berkas,
        el('button', { type: 'button', className: 'tombol', onclick: () => jalankan(unggah) }, 'Impor')),
      hasil,
      el('div', { className: 'filter-bar' },
        pilKartu,
        el('button', { type: 'button', className: 'tombol', onclick: () => { location.href = pilKartu.value ? `/kartu.html?kelas_id=${pilKartu.value}` : '/kartu.html'; } }, 'Cetak kartu QR'))),
    crud.elemen);
  await crud.muat();
});
