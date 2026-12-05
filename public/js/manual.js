// Presensi manual per kelas: cadangan kalau QR gagal, izin/sakit/alpa, dan koreksi dengan alasan
jalankan(async () => {
  const { isi, hariIni, user } = await mulaiHalaman('manual', 'Presensi manual', ['admin', 'guru']);
  const kelas = (await api('/api/kelas')).data;
  if (kelas.length === 0) {
    isi.append(el('section', { className: 'kartu' }, el('p', { className: 'info' },
      'Belum ada kelas yang bisa kamu kelola. Guru harus ditetapkan sebagai wali kelas oleh admin (menu Kelas dan tahun ajaran).')));
    return;
  }

  const pilKelas = el('select', { id: 'm-kelas' }, kelas.map((k) => el('option', { value: String(k.id) }, `${k.nama} (${k.tahun_ajaran_nama})`)));
  const tanggal = el('input', { type: 'date', id: 'm-tanggal', value: hariIni, max: hariIni });
  const alasan = el('input', { type: 'text', id: 'm-alasan', maxLength: 200, placeholder: 'Wajib diisi kalau mengubah status yang sudah tercatat' });
  const badan = el('tbody');
  const ringkas = el('p', { className: 'info' });
  let baris = []; // { r, pilih, ket }

  async function muat() {
    if (!tanggal.value) return;
    const { data } = await api(`/api/presensi/kelas/${pilKelas.value}?tanggal=${tanggal.value}`);
    baris = data.map((r) => {
      const pilih = el('select', { 'aria-label': `Status ${r.nama}` },
        el('option', { value: '' }, '- belum diisi -'), STATUS.map(([v, l]) => el('option', { value: v }, l)));
      pilih.value = r.status || '';
      const ket = el('input', { type: 'text', maxLength: 200, placeholder: 'Keterangan', 'aria-label': `Keterangan ${r.nama}`, value: r.keterangan || '' });
      return { r, pilih, ket };
    });
    badan.replaceChildren(...(baris.length
      ? baris.map(({ r, pilih, ket }, i) => el('tr', {}, el('td', {}, String(i + 1)), el('td', {}, r.nis), el('td', {}, r.nama),
          el('td', {}, pilih), el('td', {}, `${hhmm(r.jam_masuk)} / ${hhmm(r.jam_pulang)}`), el('td', {}, ket)))
      : [el('tr', {}, el('td', { colSpan: 6 }, 'Belum ada siswa aktif di kelas ini.'))]));
    ringkas.textContent = `${baris.length} siswa, tanggal ${formatTanggal(tanggal.value)}`;
  }

  const isiKosong = (nilai) => baris.forEach((b) => { if (!b.pilih.value) b.pilih.value = nilai; });

  async function simpan() {
    const data = baris.map((b) => ({ siswa_id: b.r.siswa_id, status: b.pilih.value, keterangan: b.ket.value }));
    const h = await api(`/api/presensi/kelas/${pilKelas.value}`, 'PUT', { tanggal: tanggal.value, data, alasan: alasan.value });
    pesan(`${h.tersimpan} perubahan disimpan${h.koreksi ? ` (${h.koreksi} koreksi tercatat di log)` : ''}`);
    alasan.value = '';
    await muat();
  }

  // Siswa yang belum punya catatan dicatat Alpa langsung oleh server (kelas ini, atau semua kelas untuk admin)
  async function tutup(semuaKelas) {
    const lingkup = semuaKelas ? 'SEMUA kelas' : 'kelas ini';
    if (!(await tanya({ judul: 'Tutup hari?', isi: `Siswa yang belum punya catatan pada ${formatTanggal(tanggal.value)} di ${lingkup} akan dicatat Alpa.`, ok: 'Catat Alpa', bahaya: true }))) return;
    const r = await api('/api/presensi/tutup-hari', 'POST', { tanggal: tanggal.value, kelas_id: semuaKelas ? undefined : Number(pilKelas.value) });
    pesan(r.pesan);
    await muat();
  }

  pilKelas.addEventListener('change', () => jalankan(muat));
  tanggal.addEventListener('change', () => jalankan(muat));

  isi.append(el('section', { className: 'kartu' },
    el('div', { className: 'filter-bar' },
      el('div', { className: 'baris' }, el('label', { htmlFor: 'm-kelas' }, 'Kelas'), pilKelas),
      el('div', { className: 'baris' }, el('label', { htmlFor: 'm-tanggal' }, 'Tanggal'), tanggal)),
    ringkas,
    el('div', { className: 'aksi-form', style: 'margin-bottom:.8rem' },
      el('button', { type: 'button', className: 'tombol sekunder', onclick: () => isiKosong('hadir') }, 'Yang kosong jadi Hadir'),
      el('button', { type: 'button', className: 'tombol sekunder', onclick: () => isiKosong('alpa') }, 'Yang kosong jadi Alpa'),
      el('button', { type: 'button', className: 'tombol sekunder', onclick: () => jalankan(() => tutup(false)) }, 'Tutup hari kelas ini (Alpa otomatis)'),
      user.role === 'admin' ? el('button', { type: 'button', className: 'tombol sekunder', onclick: () => jalankan(() => tutup(true)) }, 'Tutup hari semua kelas') : null),
    el('div', { className: 'gulir' }, el('table', { className: 'tabel' },
      el('thead', {}, el('tr', {}, ['No', 'NIS', 'Nama', 'Status', 'Masuk / pulang', 'Keterangan'].map((h) => el('th', {}, h)))), badan)),
    el('div', { className: 'baris', style: 'margin-top:1rem' }, el('label', { htmlFor: 'm-alasan' }, 'Alasan koreksi'), alasan),
    el('button', { type: 'button', className: 'tombol', onclick: () => jalankan(simpan) }, 'Simpan presensi')));

  await muat();
});
