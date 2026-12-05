// Dashboard: ringkasan presensi hari ini
jalankan(async () => {
  const { isi } = await mulaiHalaman('dashboard', 'Dashboard', ['admin', 'guru', 'petugas', 'kepsek']);
  const d = (await api('/api/dashboard')).data;

  const kartuStat = (label, nilai, warna, ikonNama) =>
    el('div', { className: `stat w-${warna}` },
      el('span', { className: 'gelembung' }, ikon(ikonNama)),
      el('div', {}, el('small', {}, label), el('strong', {}, String(nilai))));

  isi.append(
    d.hari.sekolah ? null : el('div', { className: 'banner' }, `Hari ini bukan hari sekolah: ${d.hari.alasan}. Scan ditolak.`),
    el('p', { className: 'info' }, `Ringkasan hari ini, ${formatTanggal(d.tanggal)}`),
    el('div', { className: 'grid stat-grid' },
      kartuStat('Total siswa', d.total_siswa, 'ungu', 'siswa'),
      kartuStat('Hadir', d.status.hadir, 'hijau', 'cek'),
      kartuStat('Terlambat', d.status.terlambat, 'kuning', 'scan'),
      kartuStat('Izin', d.status.izin, 'biru', 'buku'),
      kartuStat('Sakit', d.status.sakit, 'abu', 'orang'),
      kartuStat('Alpa', d.status.alpa, 'merah', 'grafik'),
      kartuStat('Belum absen', d.belum_absen, 'abu', 'home')));

  // Grafik batang: siswa hadir 7 hari terakhir
  const maks = Math.max(1, ...d.tujuh_hari.map((h) => h.hadir));
  const grafik = el('div', { className: 'grafik' }, d.tujuh_hari.map((h) => {
    const batang = el('div', { className: 'batang', title: `${formatTanggal(h.tanggal)}: ${h.hadir} siswa` });
    batang.style.height = `${(h.hadir / maks) * 100}%`;
    return el('div', { className: 'kolom' }, el('b', {}, String(h.hadir)), batang, el('span', {}, namaHari(h.tanggal)));
  }));

  // Kartu persentase per kelas
  const kelas = d.per_kelas.length
    ? el('div', { className: 'kelas-grid' }, d.per_kelas.map((k, i) => {
        const persen = k.jumlah ? Math.round((k.hadir / k.jumlah) * 100) : 0;
        const bar = el('div');
        bar.style.width = `${persen}%`;
        return el('div', { className: `kelas-kartu v${i % 3}` },
          el('small', {}, k.nama), el('strong', {}, `${persen}%`),
          el('small', {}, `${k.hadir} dari ${k.jumlah} siswa`), el('div', { className: 'progres' }, bar));
      }))
    : el('p', { className: 'info' }, 'Belum ada kelas di tahun ajaran berjalan.');

  isi.append(el('div', { className: 'grid dua' },
    el('section', { className: 'kartu' }, el('h2', {}, 'Siswa hadir 7 hari terakhir'), grafik),
    el('section', { className: 'kartu' }, el('h2', {}, 'Kehadiran per kelas hari ini'), kelas)));

  // Aktivitas terbaru
  const baris = d.terbaru.length
    ? d.terbaru.map((t) => el('tr', {},
        el('td', {}, t.nama), el('td', {}, t.kelas || '-'), el('td', {}, lencana(t.status)),
        el('td', {}, `${hhmm(t.jam_masuk)} / ${hhmm(t.jam_pulang)}`)))
    : [el('tr', {}, el('td', { colSpan: 4 }, 'Belum ada yang absen hari ini.'))];
  isi.append(el('section', { className: 'kartu' }, el('h2', {}, 'Aktivitas terbaru'),
    el('div', { className: 'gulir' }, el('table', { className: 'tabel' },
      el('thead', {}, el('tr', {}, ['Nama', 'Kelas', 'Status', 'Masuk / pulang'].map((h) => el('th', {}, h)))),
      el('tbody', {}, baris)))));
});
