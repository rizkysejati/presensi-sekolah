// Kalender sekolah: hari aktif dalam seminggu dan hari libur
const { baca: bacaPengaturan } = require('./pengaturan');
const { hariKe, tambahHari } = require('./waktu');

// { sekolah: true } atau { sekolah: false, alasan: '...' }
function hariSekolah(db, tanggal, cfg = bacaPengaturan(db)) {
  if (!cfg.hari_aktif.includes(hariKe(tanggal))) return { sekolah: false, alasan: 'Bukan hari sekolah' };
  const libur = db
    .prepare('SELECT keterangan FROM libur WHERE ? BETWEEN tanggal_mulai AND tanggal_selesai ORDER BY id LIMIT 1')
    .get(tanggal);
  if (libur) return { sekolah: false, alasan: libur.keterangan };
  return { sekolah: true };
}

// Semua tanggal dari awal sampai akhir (maksimal 366 hari)
function rentangTanggal(awal, akhir) {
  const hasil = [];
  for (let t = awal; t <= akhir && hasil.length < 366; t = tambahHari(t, 1)) hasil.push(t);
  return hasil;
}

module.exports = { hariSekolah, rentangTanggal };
