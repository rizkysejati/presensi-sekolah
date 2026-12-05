// Pengajuan izin: persetujuan oleh wali kelas/admin, dispensasi, dan pantauan kepala sekolah
jalankan(async () => {
  const { isi, user, hariIni } = await mulaiHalaman('izin', 'Pengajuan izin', ['admin', 'guru', 'kepsek']);
  const bolehProses = user.role === 'admin' || user.role === 'guru';
  const WARNA = { menunggu: 's-terlambat', disetujui: 's-hadir', ditolak: 's-alpa' };

  const status = el('select', { id: 'i-status', 'aria-label': 'Filter status' },
    el('option', { value: 'menunggu' }, 'Menunggu'), el('option', { value: 'disetujui' }, 'Disetujui'),
    el('option', { value: 'ditolak' }, 'Ditolak'), el('option', { value: '' }, 'Semua'));
  const badan = el('tbody');

  async function proses(z, hasil) {
    const setuju = hasil === 'disetujui';
    const catatan = await minta({
      judul: setuju ? 'Setujui pengajuan?' : 'Tolak pengajuan?',
      isi: `${z.siswa_nama} - ${z.jenis}, ${formatTanggal(z.tanggal_mulai)}${z.tanggal_selesai === z.tanggal_mulai ? '' : ` sampai ${formatTanggal(z.tanggal_selesai)}`}`,
      label: 'Catatan untuk pengaju (boleh kosong)',
      ok: setuju ? 'Setujui' : 'Tolak',
    });
    if (catatan === null) return;
    const r = await api(`/api/izin/${z.id}/proses`, 'PUT', { status: hasil, catatan });
    pesan(hasil === 'disetujui' ? `Disetujui. ${r.hari_dicatat} hari tercatat di presensi.` : 'Pengajuan ditolak');
    await muat();
  }

  async function muat() {
    const { data } = await api(`/api/izin${status.value ? `?status=${status.value}` : ''}`);
    badan.replaceChildren(...(data.length
      ? data.map((z) => el('tr', {},
          el('td', {}, z.siswa_nama), el('td', {}, z.kelas_nama || '-'), el('td', {}, z.jenis),
          el('td', {}, z.tanggal_mulai === z.tanggal_selesai ? formatTanggal(z.tanggal_mulai) : `${formatTanggal(z.tanggal_mulai)} - ${formatTanggal(z.tanggal_selesai)}`),
          el('td', {}, z.alasan), el('td', {}, z.pemohon_nama || '-'),
          el('td', {}, el('span', { className: `lencana ${WARNA[z.status]}` }, z.status),
            z.catatan_proses ? el('div', { className: 'info' }, `${z.diproses_nama || ''}: ${z.catatan_proses}`) : null),
          el('td', { className: 'aksi' },
            z.ada_bukti ? el('a', { className: 'tombol sekunder kecil', href: `/api/izin/${z.id}/bukti`, target: '_blank', rel: 'noopener' }, 'Bukti') : null,
            bolehProses && z.status === 'menunggu' ? el('button', { type: 'button', className: 'tombol kecil', onclick: () => jalankan(() => proses(z, 'disetujui')) }, 'Setujui') : null,
            bolehProses && z.status === 'menunggu' ? el('button', { type: 'button', className: 'tombol bahaya kecil', onclick: () => jalankan(() => proses(z, 'ditolak')) }, 'Tolak') : null)))
      : [el('tr', {}, el('td', { colSpan: 8 }, 'Tidak ada pengajuan.'))]));
  }
  status.addEventListener('change', () => jalankan(muat));

  isi.append(el('section', { className: 'kartu' }, el('h2', {}, 'Daftar pengajuan'),
    el('div', { className: 'filter-bar' }, el('div', { className: 'baris' }, el('label', { htmlFor: 'i-status' }, 'Tampilkan'), status)),
    el('div', { className: 'gulir' }, el('table', { className: 'tabel' },
      el('thead', {}, el('tr', {}, ['Siswa', 'Kelas', 'Jenis', 'Tanggal', 'Alasan', 'Pengaju', 'Status', 'Aksi'].map((h) => el('th', {}, h)))), badan))));

  // ----- Dispensasi (lomba, kegiatan sekolah) -----
  if (bolehProses) {
    const kelas = (await api('/api/kelas')).data;
    const pilKelas = el('select', { id: 'd-kelas' }, kelas.map((k) => el('option', { value: String(k.id) }, `${k.nama} (${k.tahun_ajaran_nama})`)));
    const mulai = el('input', { type: 'date', id: 'd-mulai', value: hariIni });
    const selesai = el('input', { type: 'date', id: 'd-selesai', value: hariIni });
    const alasan = el('input', { type: 'text', id: 'd-alasan', maxLength: 200, placeholder: 'Contoh: Lomba olimpiade sains tingkat kota' });
    isi.append(el('section', { className: 'kartu' }, el('h2', {}, 'Dispensasi kegiatan sekolah'),
      el('p', { className: 'info' }, 'Semua siswa aktif di kelas yang dipilih langsung dicatat Izin (dispensasi) pada hari sekolah di rentang tanggal itu. Siswa yang sudah scan masuk tidak diubah.'),
      el('form', { onsubmit: (e) => { e.preventDefault(); jalankan(async () => {
        if (!kelas.length) { pesan('Belum ada kelas', true); return; }
        const r = await api('/api/izin/dispensasi', 'POST', { kelas_id: Number(pilKelas.value), tanggal_mulai: mulai.value, tanggal_selesai: selesai.value, alasan: alasan.value });
        pesan(r.pesan);
        alasan.value = '';
        await muat();
      }); } },
        el('div', { className: 'baris' }, el('label', { htmlFor: 'd-kelas' }, 'Kelas'), pilKelas),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'd-mulai' }, 'Tanggal mulai'), mulai),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'd-selesai' }, 'Tanggal selesai'), selesai),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'd-alasan' }, 'Kegiatan / alasan'), alasan),
        el('button', { type: 'submit', className: 'tombol' }, 'Catat dispensasi'))));
  }

  await muat();
});
