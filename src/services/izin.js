// Pengajuan izin/sakit dan dispensasi: validasi, cek berkas bukti, dan penerapan ke presensi
const { teks } = require('../utils/validasi');
const { tanggalValid, tambahHari } = require('./waktu');
const { hariSekolah, rentangTanggal } = require('./kalender');
const { baca: bacaPengaturan } = require('./pengaturan');

// Mengenali jenis berkas dari isinya (bukan dari nama file): JPG, PNG, atau PDF
function jenisBerkas(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return { ext: 'png', mime: 'image/png' };
  if (buf.subarray(0, 4).toString('latin1') === '%PDF') return { ext: 'pdf', mime: 'application/pdf' };
  return null;
}

// Memeriksa tanggal dan alasan. Mengembalikan { mulai, selesai, alasan } atau { galat }.
function periksaRentang(b, hariIni, { mundur }) {
  if (!tanggalValid(b.tanggal_mulai) || !tanggalValid(b.tanggal_selesai)) {
    return { galat: 'Tanggal harus berformat YYYY-MM-DD' };
  }
  if (b.tanggal_mulai > b.tanggal_selesai) return { galat: 'Tanggal selesai tidak boleh sebelum tanggal mulai' };
  if (tambahHari(b.tanggal_mulai, 30) < b.tanggal_selesai) return { galat: 'Rentang tanggal maksimal 31 hari' };
  if (b.tanggal_mulai < tambahHari(hariIni, -mundur)) return { galat: `Tanggal mulai tidak boleh lebih dari ${mundur} hari yang lalu` };
  if (b.tanggal_selesai > tambahHari(hariIni, 90)) return { galat: 'Tanggal selesai maksimal 90 hari ke depan' };
  const alasan = teks(b.alasan, 200);
  if (!alasan || alasan.length < 5) return { galat: 'Alasan wajib diisi (5 sampai 200 huruf)' };
  return { mulai: b.tanggal_mulai, selesai: b.tanggal_selesai, alasan };
}

// Menuliskan izin yang disetujui ke tabel presensi (hanya hari sekolah).
// Siswa yang sudah scan masuk pada hari itu tidak ditimpa.
function terapkan(db, izin, userId) {
  const cfg = bacaPengaturan(db);
  const status = izin.jenis === 'sakit' ? 'sakit' : 'izin';
  const ket = (izin.jenis === 'dispensasi' ? `Dispensasi: ${izin.alasan}` : izin.alasan).slice(0, 200);
  const upsert = db.prepare(`
    INSERT INTO presensi (siswa_id, tanggal, status, metode, keterangan, dicatat_oleh)
    VALUES (?, ?, ?, 'manual', ?, ?)
    ON CONFLICT(siswa_id, tanggal) DO UPDATE SET
      status = excluded.status, keterangan = excluded.keterangan,
      dicatat_oleh = excluded.dicatat_oleh, diubah_pada = datetime('now')
    WHERE presensi.jam_masuk IS NULL`);
  let hari = 0;
  for (const t of rentangTanggal(izin.tanggal_mulai, izin.tanggal_selesai)) {
    if (!hariSekolah(db, t, cfg).sekolah) continue;
    hari += upsert.run(izin.siswa_id, t, status, ket, userId).changes;
  }
  return hari;
}

module.exports = { jenisBerkas, periksaRentang, terapkan };
