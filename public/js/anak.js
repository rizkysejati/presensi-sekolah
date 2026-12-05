// Untuk akun orang tua dan siswa: kehadiran anak per bulan dan pengajuan izin/sakit
jalankan(async () => {
  const { isi, hariIni } = await mulaiHalaman('anak', 'Kehadiran dan izin', ['ortu', 'siswa']);
  const anak = (await api('/api/anak')).data;
  if (anak.length === 0) {
    isi.append(el('section', { className: 'kartu' }, el('p', { className: 'info' }, 'Akunmu belum tertaut ke data siswa. Hubungi admin sekolah.')));
    return;
  }

  const pilAnak = el('select', { id: 'a-anak', 'aria-label': 'Pilih siswa' },
    anak.map((a) => el('option', { value: String(a.id) }, `${a.nama} (${a.kelas || 'tanpa kelas'})`)));
  const bulan = el('input', { type: 'month', id: 'a-bulan', value: hariIni.slice(0, 7), max: hariIni.slice(0, 7) });
  const ringkasan = el('div', { className: 'filter-bar' });
  const badan = el('tbody');

  // ----- Kehadiran -----
  async function muatKehadiran() {
    const { data } = await api(`/api/anak/${pilAnak.value}/presensi?bulan=${bulan.value}`);
    ringkasan.replaceChildren(...STATUS.map(([s]) => el('span', {}, lencana(s), ` ${data.ringkasan[s]}`)));
    badan.replaceChildren(...(data.baris.length
      ? data.baris.map((b) => el('tr', {}, el('td', {}, `${namaHari(b.tanggal)}, ${formatTanggal(b.tanggal)}`), el('td', {}, lencana(b.status)),
          el('td', {}, hhmm(b.jam_masuk)), el('td', {}, hhmm(b.jam_pulang)), el('td', {}, b.keterangan || '')))
      : [el('tr', {}, el('td', { colSpan: 5 }, 'Belum ada catatan kehadiran di bulan ini.'))]));
  }

  // ----- Pengajuan izin -----
  const jenis = el('select', { id: 'z-jenis' }, el('option', { value: 'izin' }, 'Izin'), el('option', { value: 'sakit' }, 'Sakit'));
  const mulai = el('input', { type: 'date', id: 'z-mulai', value: hariIni });
  const selesai = el('input', { type: 'date', id: 'z-selesai', value: hariIni });
  const alasan = el('textarea', { id: 'z-alasan', rows: 3, maxLength: 200, placeholder: 'Contoh: demam, ke dokter' });
  const bukti = el('input', { type: 'file', id: 'z-bukti', accept: 'image/jpeg,image/png,application/pdf' });
  const daftarIzin = el('tbody');

  async function kirimIzin() {
    const fd = new FormData();
    fd.append('siswa_id', pilAnak.value);
    fd.append('jenis', jenis.value);
    fd.append('tanggal_mulai', mulai.value);
    fd.append('tanggal_selesai', selesai.value);
    fd.append('alasan', alasan.value);
    if (bukti.files[0]) fd.append('bukti', bukti.files[0]);
    await api('/api/izin', 'POST', fd);
    pesan('Pengajuan terkirim. Menunggu persetujuan wali kelas.');
    alasan.value = '';
    bukti.value = '';
    await muatIzin();
  }

  async function batalkan(id) {
    if (!(await tanya({ judul: 'Batalkan pengajuan?', isi: 'Pengajuan ini akan dihapus dan tidak dikirim ke wali kelas.', ok: 'Ya, batalkan', batal: 'Tidak', bahaya: true }))) return;
    await api(`/api/izin/${id}`, 'DELETE');
    pesan('Pengajuan dibatalkan');
    await muatIzin();
  }

  const WARNA = { menunggu: 's-terlambat', disetujui: 's-hadir', ditolak: 's-alpa' };
  async function muatIzin() {
    const { data } = await api('/api/izin');
    daftarIzin.replaceChildren(...(data.length
      ? data.map((z) => el('tr', {},
          el('td', {}, z.siswa_nama), el('td', {}, z.jenis),
          el('td', {}, z.tanggal_mulai === z.tanggal_selesai ? formatTanggal(z.tanggal_mulai) : `${formatTanggal(z.tanggal_mulai)} - ${formatTanggal(z.tanggal_selesai)}`),
          el('td', {}, z.alasan),
          el('td', {}, el('span', { className: `lencana ${WARNA[z.status]}` }, z.status), z.catatan_proses ? el('div', { className: 'info' }, z.catatan_proses) : null),
          el('td', { className: 'aksi' },
            z.ada_bukti ? el('a', { className: 'tombol sekunder kecil', href: `/api/izin/${z.id}/bukti`, target: '_blank', rel: 'noopener' }, 'Lihat bukti') : null,
            z.status === 'menunggu' ? el('button', { type: 'button', className: 'tombol bahaya kecil', onclick: () => jalankan(() => batalkan(z.id)) }, 'Batalkan') : null)))
      : [el('tr', {}, el('td', { colSpan: 6 }, 'Belum ada pengajuan.'))]));
  }

  pilAnak.addEventListener('change', () => jalankan(muatKehadiran));
  bulan.addEventListener('change', () => jalankan(muatKehadiran));

  isi.append(
    el('section', { className: 'kartu' }, el('h2', {}, 'Kehadiran'),
      el('div', { className: 'filter-bar' },
        el('div', { className: 'baris' }, el('label', { htmlFor: 'a-anak' }, 'Siswa'), pilAnak),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'a-bulan' }, 'Bulan'), bulan)),
      ringkasan,
      el('div', { className: 'gulir' }, el('table', { className: 'tabel' },
        el('thead', {}, el('tr', {}, ['Tanggal', 'Status', 'Masuk', 'Pulang', 'Keterangan'].map((h) => el('th', {}, h)))), badan))),
    el('section', { className: 'kartu' }, el('h2', {}, 'Ajukan izin atau sakit'),
      el('form', { onsubmit: (e) => { e.preventDefault(); jalankan(kirimIzin); } },
        el('div', { className: 'baris' }, el('label', { htmlFor: 'z-jenis' }, 'Jenis'), jenis),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'z-mulai' }, 'Tanggal mulai'), mulai),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'z-selesai' }, 'Tanggal selesai'), selesai),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'z-alasan' }, 'Alasan'), alasan),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'z-bukti' }, 'Bukti (foto atau PDF, maksimal 2 MB, boleh kosong)'), bukti),
        el('button', { type: 'submit', className: 'tombol' }, 'Kirim pengajuan'))),
    el('section', { className: 'kartu' }, el('h2', {}, 'Pengajuan saya'),
      el('div', { className: 'gulir' }, el('table', { className: 'tabel' },
        el('thead', {}, el('tr', {}, ['Siswa', 'Jenis', 'Tanggal', 'Alasan', 'Status', 'Aksi'].map((h) => el('th', {}, h)))), daftarIzin))));

  await muatKehadiran();
  await muatIzin();
});
