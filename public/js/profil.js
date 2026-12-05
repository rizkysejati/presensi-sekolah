// Profil sendiri dan ganti password (semua peran)
jalankan(async () => {
  const { isi } = await mulaiHalaman('profil', 'Profil dan password', ['admin', 'guru', 'petugas', 'kepsek', 'ortu', 'siswa']);
  const { user, anak } = (await api('/api/profil')).data;

  const nama = el('input', { type: 'text', id: 'p-nama', maxLength: 100, value: user.nama });
  const lama = el('input', { type: 'password', id: 'p-lama', autocomplete: 'current-password' });
  const baru = el('input', { type: 'password', id: 'p-baru', autocomplete: 'new-password' });
  const ulang = el('input', { type: 'password', id: 'p-ulang', autocomplete: 'new-password' });

  isi.append(
    el('section', { className: 'kartu' }, el('h2', {}, 'Profil'),
      el('p', { className: 'info' }, `Username: ${user.username}  |  Peran: ${user.role}`),
      anak.length ? el('p', { className: 'info' }, `Tertaut ke: ${anak.map((a) => `${a.nama} (${a.kelas || 'tanpa kelas'})`).join(', ')}`) : null,
      el('form', { onsubmit: (e) => { e.preventDefault(); jalankan(async () => {
        await api('/api/profil', 'PUT', { nama: nama.value });
        pesan('Nama disimpan');
      }); } },
        el('div', { className: 'baris' }, el('label', { htmlFor: 'p-nama' }, 'Nama'), nama),
        el('button', { type: 'submit', className: 'tombol' }, 'Simpan nama'))),
    el('section', { className: 'kartu' }, el('h2', {}, 'Ganti password'),
      el('p', { className: 'info' }, 'Klik ikon mata untuk melihat apa yang kamu ketik. Password baru minimal 8 karakter.'),
      el('form', { onsubmit: (e) => { e.preventDefault(); jalankan(async () => {
        if (baru.value !== ulang.value) { pesan('Ulangi password baru tidak sama', true); return; }
        await api('/api/profil/sandi', 'PUT', { lama: lama.value, baru: baru.value });
        pesan('Password berhasil diganti');
        lama.value = ''; baru.value = ''; ulang.value = '';
      }); } },
        el('div', { className: 'baris' }, el('label', { htmlFor: 'p-lama' }, 'Password lama'), bungkusSandi(lama)),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'p-baru' }, 'Password baru'), bungkusSandi(baru)),
        el('div', { className: 'baris' }, el('label', { htmlFor: 'p-ulang' }, 'Ulangi password baru'), bungkusSandi(ulang)),
        el('button', { type: 'submit', className: 'tombol' }, 'Ganti password'))));
});
