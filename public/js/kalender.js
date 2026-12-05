// Kalender akademik: hari libur sekolah (libur nasional, cuti bersama, ujian, dan sebagainya)
jalankan(async () => {
  const { isi } = await mulaiHalaman('kalender', 'Kalender libur', ['admin']);
  const crud = buatCrud({
    judul: 'Hari libur',
    url: '/api/libur',
    info: 'Pada tanggal libur, scan ditolak dan izin tidak dicatat. Hari sekolah dalam seminggu (misalnya Sabtu dan Minggu libur) diatur di menu Pengaturan.',
    namaBaris: (r) => r.keterangan,
    field: [
      { n: 'tanggal_mulai', l: 'Tanggal mulai', t: 'tanggal' },
      { n: 'tanggal_selesai', l: 'Tanggal selesai (sama dengan mulai kalau cuma sehari)', t: 'tanggal' },
      { n: 'keterangan', l: 'Keterangan (contoh: Hari Natal)', t: 'teks' },
    ],
    kolom: [
      ['tanggal_mulai', 'Mulai', (v) => formatTanggal(v)],
      ['tanggal_selesai', 'Selesai', (v) => formatTanggal(v)],
      ['keterangan', 'Keterangan'],
    ],
  });
  isi.append(crud.elemen);
  await crud.muat();
});
