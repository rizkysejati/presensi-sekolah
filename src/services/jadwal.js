// Jam masuk dan pulang yang berbeda per kelas dan/atau per hari
const { hariKe } = require('./waktu');

// Urutan prioritas: kelas + hari  >  kelas saja  >  hari saja  >  jam umum di Pengaturan
function jamUntuk(db, kelasId, tanggal, cfg) {
  const baris = db
    .prepare(
      `SELECT kelas_id, hari, jam_masuk, jam_pulang FROM jadwal_jam
       WHERE (kelas_id IS NULL OR kelas_id = ?) AND (hari IS NULL OR hari = ?)`
    )
    .all(kelasId === null || kelasId === undefined ? -1 : kelasId, hariKe(tanggal));
  let terbaik = null;
  let skorTerbaik = -1;
  for (const b of baris) {
    const skor = (b.kelas_id !== null ? 2 : 0) + (b.hari !== null ? 1 : 0);
    if (skor > skorTerbaik) { terbaik = b; skorTerbaik = skor; }
  }
  return terbaik
    ? { jam_masuk: terbaik.jam_masuk, jam_pulang: terbaik.jam_pulang }
    : { jam_masuk: cfg.jam_masuk, jam_pulang: cfg.jam_pulang };
}

module.exports = { jamUntuk };
