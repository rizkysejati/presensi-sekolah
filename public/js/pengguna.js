// Akun admin, guru, dan petugas gerbang
jalankan(async () => {
  const { isi } = await mulaiHalaman('pengguna', 'Guru dan petugas', ['admin']);
  const crud = buatCrud({
    judul: 'Pengguna',
    url: '/api/pengguna',
    tanpaHapus: true,
    field: [
      { n: 'username', l: 'Username', t: 'teks', hanyaBaru: true },
      { n: 'nama', l: 'Nama lengkap', t: 'teks' },
      { n: 'role', l: 'Peran', t: 'pilih', opsi: [['guru', 'Guru / wali kelas'], ['petugas', 'Petugas gerbang'], ['admin', 'Admin']] },
      { n: 'password', l: 'Password (minimal 8 karakter)', t: 'sandi' },
      { n: 'aktif', l: 'Akun aktif', t: 'cek', hanyaUbah: true },
    ],
    kolom: [
      ['username', 'Username'], ['nama', 'Nama'], ['role', 'Peran'],
      ['aktif', 'Status', (v) => el('span', { className: `lencana ${v ? 's-hadir' : 's-belum'}` }, v ? 'Aktif' : 'Nonaktif')],
    ],
  });
  isi.append(crud.elemen);
  await crud.muat();
});
