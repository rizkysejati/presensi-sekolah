// Komponen tabel + formulir tambah/ubah/hapus, dipakai di banyak halaman data master

async function muatRef(ref) {
  if (ref === 'tahun') return (await api('/api/tahun-ajaran')).data.map((r) => [r.id, r.nama]);
  if (ref === 'kelas') return (await api('/api/kelas')).data.map((r) => [r.id, `${r.nama} (${r.tahun_ajaran_nama})`]);
  if (ref === 'guru') {
    return (await api('/api/pengguna')).data.filter((r) => r.role === 'guru' && r.aktif).map((r) => [r.id, r.nama]);
  }
  return [];
}

// Opsi:
//  judul, url, info, field[], kolom[], aksi[] (tombol tambahan per baris), tanpaHapus,
//  namaBaris(row) (nama untuk konfirmasi hapus), saring (kotak cari + filter kelas)
//  field: { n, l, t: 'teks'|'sandi'|'pilih'|'cek'|'tanggal'|'jam'|'area', opsi, ref, kosong, angka, hanyaBaru, hanyaUbah }
//  kolom: [kunci, label, fungsiFormat(nilai, baris)]
function buatCrud(o) {
  let sedangUbah = null;
  let waktuCari;

  const judulForm = el('h2');
  const isiForm = el('div');
  const form = el('form', {}, isiForm, el('div', { className: 'aksi-form' },
    el('button', { type: 'submit', className: 'tombol' }, 'Simpan'),
    el('button', { type: 'button', className: 'tombol sekunder', onclick: () => jalankan(batal) }, 'Batal')));
  const kepala = el('thead');
  const badan = el('tbody');
  const cari = o.saring ? el('input', { type: 'search', placeholder: 'Cari nama atau NIS', 'aria-label': 'Cari nama atau NIS' }) : null;
  const filter = o.saring ? el('select', { 'aria-label': 'Filter kelas' }) : null;

  const elemen = el('div', {},
    el('section', { className: 'kartu' }, judulForm, o.info ? el('p', { className: 'info' }, o.info) : null, form),
    el('section', { className: 'kartu' },
      o.saring ? el('div', { className: 'saring' }, cari, filter) : null,
      el('div', { className: 'gulir' }, el('table', { className: 'tabel' }, kepala, badan))));

  async function buatForm() {
    judulForm.textContent = `${sedangUbah ? 'Ubah' : 'Tambah'} ${o.judul.toLowerCase()}`;
    isiForm.replaceChildren();
    for (const f of o.field) {
      if (f.hanyaUbah && !sedangUbah) continue;
      const id = `f-${o.url.replace(/\W/g, '')}-${f.n}`;
      if (f.t === 'cek') {
        isiForm.append(el('label', { className: 'cek' }, el('input', { id, type: 'checkbox', name: f.n }), ` ${f.l}`));
        continue;
      }
      let input;
      if (f.t === 'pilih') {
        const opsi = f.ref ? await muatRef(f.ref) : f.opsi;
        input = el('select', { id, name: f.n },
          f.kosong ? el('option', { value: '' }, f.kosong) : null,
          opsi.map(([v, l]) => el('option', { value: String(v) }, l)));
      } else if (f.t === 'area') {
        input = el('textarea', { id, name: f.n, rows: 3, maxLength: 200 });
      } else if (f.t === 'sandi') {
        input = el('input', {
          id, name: f.n, type: 'password', autocomplete: 'new-password', maxLength: 200,
          placeholder: sedangUbah ? 'Kosongkan jika tidak diganti' : '',
        });
        input = bungkusSandi(input);
      } else {
        input = el('input', {
          id, name: f.n, type: { tanggal: 'date', jam: 'time' }[f.t] || 'text', autocomplete: 'off', maxLength: 100,
        });
      }
      isiForm.append(el('div', { className: 'baris' }, el('label', { htmlFor: id }, f.l), input));
    }
    if (sedangUbah) isikan(sedangUbah);
  }

  const kolomForm = (n) => $(`[name="${n}"]`, isiForm);

  function isikan(row) {
    for (const f of o.field) {
      const i = kolomForm(f.n);
      if (!i) continue;
      if (f.t === 'cek') i.checked = !!row[f.n];
      else if (f.t === 'sandi') i.value = '';
      else i.value = row[f.n] === null || row[f.n] === undefined ? '' : String(row[f.n]);
      if (f.hanyaBaru) i.disabled = true;
    }
  }

  function ambilNilai() {
    const hasil = {};
    for (const f of o.field) {
      const i = kolomForm(f.n);
      if (!i || (sedangUbah && f.hanyaBaru)) continue;
      if (f.t === 'cek') hasil[f.n] = i.checked;
      else if (f.t === 'pilih' && (f.ref || f.angka)) hasil[f.n] = i.value === '' ? null : Number(i.value);
      else if (f.t === 'sandi') { if (i.value !== '') hasil[f.n] = i.value; }
      else hasil[f.n] = i.value;
    }
    return hasil;
  }

  async function muatDaftar() {
    let url = o.url;
    if (o.saring) {
      const p = new URLSearchParams();
      if (cari.value.trim()) p.set('q', cari.value.trim());
      if (filter.value) p.set('kelas_id', filter.value);
      if ([...p].length) url += `?${p}`;
    }
    const { data } = await api(url);
    kepala.replaceChildren(el('tr', {}, o.kolom.map(([, l]) => el('th', {}, l)), el('th', {}, 'Aksi')));
    const baris = data.length
      ? data.map((row) => el('tr', {},
          o.kolom.map(([k, , fmt]) => el('td', {}, fmt ? fmt(row[k], row) : (row[k] ?? ''))),
          el('td', { className: 'aksi' },
            el('button', { type: 'button', className: 'tombol sekunder kecil', onclick: () => jalankan(() => mulaiUbah(row)) }, 'Ubah'),
            o.tanpaHapus ? null : el('button', { type: 'button', className: 'tombol bahaya kecil', onclick: () => jalankan(() => hapus(row)) }, 'Hapus'),
            (o.aksi || []).map((a) => el('button', { type: 'button', className: 'tombol sekunder kecil', onclick: () => jalankan(() => a.fn(row, muat)) }, a.label)))))
      : [el('tr', {}, el('td', { colSpan: o.kolom.length + 1 }, 'Belum ada data. Isi formulir di atas untuk menambah.'))];
    badan.replaceChildren(...baris);
  }

  async function mulaiUbah(row) {
    sedangUbah = row;
    await buatForm();
    form.scrollIntoView({ behavior: 'smooth' });
  }

  async function batal() {
    sedangUbah = null;
    pesan('');
    await buatForm();
  }

  async function hapus(row) {
    const nama = o.namaBaris ? o.namaBaris(row) : (row.nama || row.username || 'data ini');
    if (!(await tanya({ judul: 'Hapus data?', isi: `"${nama}" akan dihapus. Data yang dihapus tidak bisa dikembalikan.`, ok: 'Hapus', bahaya: true }))) return;
    await api(`${o.url}/${row.id}`, 'DELETE');
    pesan('Data dihapus');
    sedangUbah = null;
    await buatForm();
    await muatDaftar();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    jalankan(async () => {
      await api(sedangUbah ? `${o.url}/${sedangUbah.id}` : o.url, sedangUbah ? 'PUT' : 'POST', ambilNilai());
      pesan(sedangUbah ? 'Perubahan disimpan' : 'Data ditambahkan');
      sedangUbah = null;
      await buatForm();
      await muatDaftar();
    });
  });

  if (o.saring) {
    cari.addEventListener('input', () => {
      clearTimeout(waktuCari);
      waktuCari = setTimeout(() => jalankan(muatDaftar), 300);
    });
    filter.addEventListener('change', () => jalankan(muatDaftar));
  }

  // Memuat ulang formulir dan tabel (dipanggil saat halaman dibuka atau data berubah dari luar)
  async function muat() {
    if (o.saring) {
      const opsi = await muatRef('kelas');
      const pilihan = filter.value;
      filter.replaceChildren(el('option', { value: '' }, 'Semua kelas'), opsi.map(([v, l]) => el('option', { value: String(v) }, l)));
      filter.value = pilihan;
    }
    await buatForm();
    await muatDaftar();
  }

  return { elemen, muat, muatDaftar };
}
