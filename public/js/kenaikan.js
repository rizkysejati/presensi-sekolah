// Kenaikan kelas, pindah kelas, dan kelulusan untuk banyak siswa sekaligus
jalankan(async () => {
  const { isi } = await mulaiHalaman('kenaikan', 'Kenaikan kelas', ['admin']);
  const kelas = await muatRef('kelas');
  if (kelas.length === 0) {
    isi.append(el('section', { className: 'kartu' }, el('p', { className: 'info' }, 'Belum ada kelas. Buat dulu di menu Kelas dan tahun ajaran.')));
    return;
  }

  const dari = el('select', { id: 'k-dari' }, kelas.map(([v, l]) => el('option', { value: String(v) }, l)));
  const tujuan = el('select', { id: 'k-tujuan' }, kelas.map(([v, l]) => el('option', { value: String(v) }, l)));
  const aksiPilih = el('select', { id: 'k-aksi' }, el('option', { value: 'pindah' }, 'Naik / pindah ke kelas tujuan'), el('option', { value: 'lulus' }, 'Lulus (siswa dinonaktifkan)'));
  const badan = el('tbody');
  let daftar = []; // { id, centang }

  function aturTujuan() { tujuan.disabled = aksiPilih.value === 'lulus'; }

  async function muat() {
    const { data } = await api(`/api/siswa?kelas_id=${dari.value}`);
    daftar = data.filter((s) => s.aktif).map((s) => ({ s, centang: el('input', { type: 'checkbox', checked: true, 'aria-label': `Pilih ${s.nama}` }) }));
    badan.replaceChildren(...(daftar.length
      ? daftar.map(({ s, centang }) => el('tr', {}, el('td', {}, centang), el('td', {}, s.nis), el('td', {}, s.nama)))
      : [el('tr', {}, el('td', { colSpan: 3 }, 'Tidak ada siswa aktif di kelas ini.'))]));
  }

  async function proses() {
    const ids = daftar.filter((d) => d.centang.checked).map((d) => d.s.id);
    if (ids.length === 0) { pesan('Pilih minimal satu siswa', true); return; }
    const lulus = aksiPilih.value === 'lulus';
    const ket = lulus ? 'dinyatakan LULUS (dinonaktifkan)' : `dipindah ke kelas tujuan`;
    if (!(await tanya({ judul: lulus ? 'Luluskan siswa?' : 'Pindahkan siswa?', isi: `${ids.length} siswa akan ${ket}.`, ok: 'Proses', bahaya: lulus }))) return;
    const r = await api('/api/siswa/pindah-massal', 'POST', { siswa_ids: ids, aksi: aksiPilih.value, kelas_id: lulus ? undefined : Number(tujuan.value) });
    pesan(r.pesan);
    await muat();
  }

  dari.addEventListener('change', () => jalankan(muat));
  aksiPilih.addEventListener('change', aturTujuan);
  aturTujuan();

  isi.append(el('section', { className: 'kartu' }, el('h2', {}, 'Kenaikan dan pindah kelas'),
    el('p', { className: 'info' }, 'Pilih kelas asal, hilangkan centang siswa yang tinggal kelas, lalu pilih tujuan. Catatan: rekap per kelas mengikuti kelas siswa saat ini, jadi unduh dulu rekap Excel kelas lama sebelum memindahkan siswa.'),
    el('div', { className: 'filter-bar' },
      el('div', { className: 'baris' }, el('label', { htmlFor: 'k-dari' }, 'Dari kelas'), dari),
      el('div', { className: 'baris' }, el('label', { htmlFor: 'k-aksi' }, 'Tindakan'), aksiPilih),
      el('div', { className: 'baris' }, el('label', { htmlFor: 'k-tujuan' }, 'Ke kelas'), tujuan)),
    el('div', { className: 'aksi-form', style: 'margin-bottom:.8rem' },
      el('button', { type: 'button', className: 'tombol sekunder', onclick: () => daftar.forEach((d) => { d.centang.checked = true; }) }, 'Centang semua'),
      el('button', { type: 'button', className: 'tombol sekunder', onclick: () => daftar.forEach((d) => { d.centang.checked = false; }) }, 'Hapus semua centang'),
      el('button', { type: 'button', className: 'tombol', onclick: () => jalankan(proses) }, 'Proses')),
    el('div', { className: 'gulir' }, el('table', { className: 'tabel' },
      el('thead', {}, el('tr', {}, ['', 'NIS', 'Nama'].map((h) => el('th', {}, h)))), badan))));
  await muat();
});
