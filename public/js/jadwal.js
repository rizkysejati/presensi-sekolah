// Jam masuk/pulang khusus per kelas dan/atau per hari
jalankan(async () => {
  const { isi } = await mulaiHalaman('jadwal', 'Jam khusus', ['admin']);
  const crud = buatCrud({
    judul: 'Jam khusus',
    url: '/api/jadwal',
    info: 'Jam umum diatur di Pengaturan. Di sini kamu bisa mengubah jam untuk kelas tertentu, hari tertentu (misalnya Jumat lebih pendek), atau kombinasi keduanya. Prioritas: kelas + hari, lalu kelas saja, lalu hari saja, lalu jam umum.',
    namaBaris: (r) => `${r.kelas_nama || 'Semua kelas'} - ${NAMA_HARI[r.hari] || 'semua hari'}`,
    field: [
      { n: 'kelas_id', l: 'Kelas', t: 'pilih', ref: 'kelas', kosong: '(semua kelas)' },
      { n: 'hari', l: 'Hari', t: 'pilih', angka: true, kosong: '(semua hari)', opsi: [1, 2, 3, 4, 5, 6, 7].map((n) => [n, NAMA_HARI[n]]) },
      { n: 'jam_masuk', l: 'Jam masuk', t: 'jam' },
      { n: 'jam_pulang', l: 'Jam pulang', t: 'jam' },
    ],
    kolom: [
      ['kelas_nama', 'Kelas', (v) => v || 'Semua kelas'],
      ['hari', 'Hari', (v) => NAMA_HARI[v] || 'Semua hari'],
      ['jam_masuk', 'Jam masuk'],
      ['jam_pulang', 'Jam pulang'],
    ],
  });
  isi.append(crud.elemen);
  await crud.muat();
});
