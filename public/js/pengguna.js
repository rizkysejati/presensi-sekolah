// Semua akun: admin, guru, petugas gerbang, kepala sekolah, orang tua, dan siswa
jalankan(async () => {
  const { isi } = await mulaiHalaman('pengguna', 'Akun pengguna', ['admin']);
  const NAMA_PERAN = { admin: 'Admin', guru: 'Guru / wali kelas', petugas: 'Petugas gerbang', kepsek: 'Kepala sekolah', ortu: 'Orang tua', siswa: 'Siswa' };
  const crud = buatCrud({
    judul: 'Akun',
    url: '/api/pengguna',
    tanpaHapus: true,
    info: 'Akun orang tua dan siswa ditautkan ke siswa lewat NIS. Orang tua dengan beberapa anak: tulis NIS dipisah koma. Akun tidak dihapus, cukup dinonaktifkan.',
    field: [
      { n: 'username', l: 'Username', t: 'teks', hanyaBaru: true },
      { n: 'nama', l: 'Nama lengkap', t: 'teks' },
      { n: 'role', l: 'Peran', t: 'pilih', opsi: Object.entries(NAMA_PERAN) },
      { n: 'nis_siswa', l: 'NIS siswa (khusus peran Orang tua dan Siswa)', t: 'teks' },
      { n: 'password', l: 'Password (minimal 8 karakter)', t: 'sandi' },
      { n: 'aktif', l: 'Akun aktif', t: 'cek', hanyaUbah: true },
    ],
    kolom: [
      ['username', 'Username'], ['nama', 'Nama'], ['role', 'Peran', (v) => NAMA_PERAN[v] || v], ['nis_siswa', 'NIS tertaut'],
      ['aktif', 'Status', (v) => el('span', { className: `lencana ${v ? 's-hadir' : 's-belum'}` }, v ? 'Aktif' : 'Nonaktif')],
    ],
    aksi: [{
      label: 'Reset password',
      fn: async (row) => {
        if (!(await tanya({ judul: 'Reset password?', isi: `Password lama ${row.username} langsung tidak berlaku, diganti password sementara.`, ok: 'Reset password', bahaya: true }))) return;
        const r = await api(`/api/pengguna/${row.id}/reset-sandi`, 'POST');
        await beriInfo({
          judul: 'Password sementara dibuat',
          isi: `Berikan password ini kepada ${row.username}. Password hanya tampil sekali, jadi salin sekarang.`,
          salin: r.sandi_sementara,
        });
      },
    }],
  });
  isi.append(crud.elemen);
  await crud.muat();
});
