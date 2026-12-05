// Batasan data menurut peran

// Potongan SQL untuk membatasi daftar siswa (alias tabel siswa harus "s").
// Guru hanya melihat kelas yang dia walikan.
function lingkupSiswa(user) {
  if (user.role === 'guru') {
    return { sql: 'AND s.kelas_id IN (SELECT id FROM kelas WHERE wali_id = ?)', param: [user.id] };
  }
  return { sql: '', param: [] };
}

// Admin dan kepala sekolah boleh melihat semua kelas; guru hanya kelas yang dia walikan
function bolehAksesKelas(db, user, kelasId) {
  if (user.role === 'admin' || user.role === 'kepsek') return true;
  if (user.role !== 'guru') return false;
  return !!db.prepare('SELECT 1 FROM kelas WHERE id = ? AND wali_id = ?').get(kelasId, user.id);
}

// Boleh melihat data satu siswa? (orang tua dan siswa hanya data yang tertaut ke akunnya)
function bolehLihatSiswa(db, user, siswaId) {
  if (user.role === 'admin' || user.role === 'kepsek') return true;
  if (user.role === 'guru') {
    return !!db
      .prepare('SELECT 1 FROM siswa s JOIN kelas k ON k.id = s.kelas_id WHERE s.id = ? AND k.wali_id = ?')
      .get(siswaId, user.id);
  }
  if (user.role === 'ortu' || user.role === 'siswa') {
    return !!db.prepare('SELECT 1 FROM tautan_siswa WHERE user_id = ? AND siswa_id = ?').get(user.id, siswaId);
  }
  return false;
}

module.exports = { lingkupSiswa, bolehAksesKelas, bolehLihatSiswa };
