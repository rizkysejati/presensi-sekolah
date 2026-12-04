// Batasan data menurut peran: guru hanya mengurus kelas yang dia walikan

// Potongan SQL untuk membatasi daftar siswa (alias tabel siswa harus "s")
function lingkupSiswa(user) {
  if (user.role === 'guru') {
    return { sql: 'AND s.kelas_id IN (SELECT id FROM kelas WHERE wali_id = ?)', param: [user.id] };
  }
  return { sql: '', param: [] };
}

function bolehAksesKelas(db, user, kelasId) {
  if (user.role === 'admin') return true;
  if (user.role !== 'guru') return false;
  return !!db.prepare('SELECT 1 FROM kelas WHERE id = ? AND wali_id = ?').get(kelasId, user.id);
}

module.exports = { lingkupSiswa, bolehAksesKelas };
