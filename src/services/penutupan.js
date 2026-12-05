// Penutupan hari: siswa yang tidak punya catatan presensi dicatat Alpa
const { baca: bacaPengaturan } = require('./pengaturan');
const { hariSekolah } = require('./kalender');
const { catat } = require('./log');

// Hasil: { ditandai: n } atau { galat }. kelasId kosong = semua kelas.
function tutupHari(db, tanggal, { kelasId = null, user = null } = {}) {
  const kal = hariSekolah(db, tanggal);
  if (!kal.sekolah) return { galat: `Tanggal itu bukan hari sekolah (${kal.alasan})` };
  const param = [tanggal, user ? user.id : null];
  if (kelasId) param.push(kelasId);
  param.push(tanggal);
  const r = db
    .prepare(
      `INSERT INTO presensi (siswa_id, tanggal, status, metode, keterangan, dicatat_oleh)
       SELECT s.id, ?, 'alpa', 'manual', 'Otomatis: tidak ada catatan presensi', ?
       FROM siswa s
       WHERE s.aktif = 1 AND ${kelasId ? 's.kelas_id = ?' : 's.kelas_id IS NOT NULL'}
         AND NOT EXISTS (SELECT 1 FROM presensi p WHERE p.siswa_id = s.id AND p.tanggal = ?)`
    )
    .run(...param);
  catat(db, user, 'tutup_hari', 'kelas', kelasId, { tanggal, ditandai: r.changes });
  return { ditandai: r.changes };
}

// Dipanggil server tiap menit. Menutup hari sekali saja per tanggal, kalau fitur dinyalakan.
function jalankanOtomatis({ db, sekarang }) {
  const cfg = bacaPengaturan(db);
  if (!cfg.alpa_otomatis) return null;
  const { tanggal, jam } = sekarang();
  if (jam.slice(0, 5) < cfg.jam_tutup_alpa) return null;
  const terakhir = db.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'terakhir_tutup'").get();
  if (terakhir && terakhir.nilai === tanggal) return null;
  if (!hariSekolah(db, tanggal, cfg).sekolah) return null;
  const hasil = tutupHari(db, tanggal);
  db.prepare(
    "INSERT INTO pengaturan (kunci, nilai) VALUES ('terakhir_tutup', ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai"
  ).run(tanggal);
  return hasil;
}

module.exports = { tutupHari, jalankanOtomatis };
