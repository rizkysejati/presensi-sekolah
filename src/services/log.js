// Log aktivitas: mencatat siapa mengubah apa
// user: objek pengguna yang login (atau null untuk tindakan otomatis oleh sistem)
function catat(db, user, aksi, objek, objekId, detail) {
  db.prepare(
    'INSERT INTO log_aktivitas (user_id, nama_user, aksi, objek, objek_id, detail) VALUES (?,?,?,?,?,?)'
  ).run(
    user ? user.id : null,
    user ? user.nama || user.username : 'sistem',
    aksi,
    objek || null,
    objekId === undefined ? null : objekId,
    detail ? JSON.stringify(detail) : null
  );
}

module.exports = { catat };
