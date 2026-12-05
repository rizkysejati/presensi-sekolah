// Rekap kehadiran per hari dan per bulan untuk satu kelas
const { rentangBulan } = require('./waktu');

function buatLayananRekap({ db, presensi }) {
  const ambilKelas = (kelasId) =>
    db
      .prepare(
        `SELECT k.id, k.nama, t.nama AS tahun_ajaran
         FROM kelas k JOIN tahun_ajaran t ON t.id = k.tahun_ajaran_id WHERE k.id = ?`
      )
      .get(kelasId);

  function harian(kelasId, tanggal) {
    const kelas = ambilKelas(kelasId);
    if (!kelas) return null;
    const baris = presensi.daftarKelas(kelasId, tanggal);
    const ringkasan = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0, belum: 0 };
    for (const b of baris) ringkasan[b.status || 'belum'] += 1;
    return { kelas, tanggal, ringkasan, baris };
  }

  // "Hari efektif" = jumlah tanggal yang ada catatan presensi untuk kelas itu pada bulan tsb.
  // Persentase hadir = (hadir + terlambat) / hari efektif.
  // hariIni (opsional): catatan setelah tanggal itu (misalnya izin yang dijadwalkan) tidak dihitung
  function bulanan(kelasId, bulan, hariIni) {
    const kelas = ambilKelas(kelasId);
    if (!kelas) return null;
    const rentang = rentangBulan(bulan);
    const awal = rentang.awal;
    const akhir = hariIni && hariIni < rentang.akhir ? hariIni : rentang.akhir;
    const hariEfektif = db
      .prepare(
        `SELECT COUNT(DISTINCT p.tanggal) AS n
         FROM presensi p JOIN siswa s ON s.id = p.siswa_id
         WHERE s.kelas_id = ? AND s.aktif = 1 AND p.tanggal BETWEEN ? AND ?`
      )
      .get(kelasId, awal, akhir).n;
    const dasar = db
      .prepare(
        `SELECT s.id, s.nis, s.nama,
                COALESCE(SUM(p.status = 'hadir'), 0)     AS hadir,
                COALESCE(SUM(p.status = 'terlambat'), 0) AS terlambat,
                COALESCE(SUM(p.status = 'izin'), 0)      AS izin,
                COALESCE(SUM(p.status = 'sakit'), 0)     AS sakit,
                COALESCE(SUM(p.status = 'alpa'), 0)      AS alpa,
                COUNT(p.id) AS tercatat
         FROM siswa s
         LEFT JOIN presensi p ON p.siswa_id = s.id AND p.tanggal BETWEEN ? AND ?
         WHERE s.kelas_id = ? AND s.aktif = 1
         GROUP BY s.id ORDER BY s.nama`
      )
      .all(awal, akhir, kelasId);
    const baris = dasar.map((b) => ({
      ...b,
      tanpa_data: Math.max(0, hariEfektif - b.tercatat),
      persen: hariEfektif ? Math.round(((b.hadir + b.terlambat) / hariEfektif) * 100) : 0,
    }));
    return { kelas, bulan, hari_efektif: hariEfektif, baris };
  }

  return { harian, bulanan };
}

module.exports = { buatLayananRekap };
