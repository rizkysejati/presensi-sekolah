// Rekap harian dan bulanan per kelas
jalankan(async () => {
  const { isi, hariIni } = await mulaiHalaman('rekap', 'Rekap', ['admin', 'guru']);
  const kelas = (await api('/api/kelas')).data;
  if (kelas.length === 0) {
    isi.append(el('section', { className: 'kartu' }, el('p', { className: 'info' }, 'Belum ada kelas yang bisa kamu lihat rekapnya.')));
    return;
  }

  let mode = 'harian';
  const pilKelas = el('select', { id: 'r-kelas' }, kelas.map((k) => el('option', { value: String(k.id) }, `${k.nama} (${k.tahun_ajaran_nama})`)));
  const tanggal = el('input', { type: 'date', id: 'r-tanggal', value: hariIni, max: hariIni });
  const bulan = el('input', { type: 'month', id: 'r-bulan', value: hariIni.slice(0, 7) });
  const kolomTanggal = el('div', { className: 'baris' }, el('label', { htmlFor: 'r-tanggal' }, 'Tanggal'), tanggal);
  const kolomBulan = el('div', { className: 'baris' }, el('label', { htmlFor: 'r-bulan' }, 'Bulan'), bulan);
  const ringkasan = el('div', { className: 'filter-bar' });
  const kepala = el('thead');
  const badan = el('tbody');
  const tabHarian = el('button', { type: 'button', className: 'aktif' }, 'Harian');
  const tabBulanan = el('button', { type: 'button' }, 'Bulanan');

  const param = () => (mode === 'harian'
    ? `kelas_id=${pilKelas.value}&tanggal=${tanggal.value}`
    : `kelas_id=${pilKelas.value}&bulan=${bulan.value}`);

  async function muat() {
    kolomTanggal.hidden = mode !== 'harian';
    kolomBulan.hidden = mode !== 'bulanan';
    tabHarian.className = mode === 'harian' ? 'aktif' : '';
    tabBulanan.className = mode === 'bulanan' ? 'aktif' : '';
    const { data } = await api(`/api/rekap/${mode}?${param()}`);
    if (mode === 'harian') {
      const r = data.ringkasan;
      ringkasan.replaceChildren(...[['hadir', r.hadir], ['terlambat', r.terlambat], ['izin', r.izin], ['sakit', r.sakit], ['alpa', r.alpa], ['belum', r.belum]]
        .map(([s, n]) => el('span', {}, lencana(s === 'belum' ? '' : s), ` ${n}`)));
      kepala.replaceChildren(el('tr', {}, ['No', 'NIS', 'Nama', 'Status', 'Masuk', 'Pulang', 'Keterangan'].map((h) => el('th', {}, h))));
      badan.replaceChildren(...data.baris.map((b, i) => el('tr', {}, el('td', {}, String(i + 1)), el('td', {}, b.nis), el('td', {}, b.nama),
        el('td', {}, lencana(b.status)), el('td', {}, hhmm(b.jam_masuk)), el('td', {}, hhmm(b.jam_pulang)), el('td', {}, b.keterangan || ''))));
    } else {
      ringkasan.replaceChildren(el('span', { className: 'info' }, `Hari efektif (ada catatan presensi): ${data.hari_efektif}`));
      kepala.replaceChildren(el('tr', {}, ['No', 'NIS', 'Nama', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa', 'Tanpa data', 'Persen'].map((h) => el('th', {}, h))));
      badan.replaceChildren(...data.baris.map((b, i) => el('tr', {}, el('td', {}, String(i + 1)), el('td', {}, b.nis), el('td', {}, b.nama),
        el('td', {}, String(b.hadir)), el('td', {}, String(b.terlambat)), el('td', {}, String(b.izin)), el('td', {}, String(b.sakit)),
        el('td', {}, String(b.alpa)), el('td', {}, String(b.tanpa_data)), el('td', {}, `${b.persen}%`))));
    }
    if (!badan.children.length) badan.append(el('tr', {}, el('td', { colSpan: 10 }, 'Belum ada siswa aktif di kelas ini.')));
  }

  function ganti(m) { mode = m; jalankan(muat); }
  tabHarian.addEventListener('click', () => ganti('harian'));
  tabBulanan.addEventListener('click', () => ganti('bulanan'));
  for (const i of [pilKelas, tanggal, bulan]) i.addEventListener('change', () => jalankan(muat));

  isi.append(el('section', { className: 'kartu' },
    el('div', { className: 'tab-bar' }, tabHarian, tabBulanan),
    el('div', { className: 'filter-bar' },
      el('div', { className: 'baris' }, el('label', { htmlFor: 'r-kelas' }, 'Kelas'), pilKelas),
      kolomTanggal, kolomBulan,
      el('div', { className: 'baris' }, el('button', { type: 'button', className: 'tombol', onclick: () => { location.href = `/api/rekap/${mode}/export?${param()}`; } }, 'Unduh Excel'))),
    ringkasan,
    el('div', { className: 'gulir' }, el('table', { className: 'tabel' }, kepala, badan))));

  await muat();
});
