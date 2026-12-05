// Angka-angka untuk halaman dashboard
const { lingkupSiswa } = require('./akses');
const { tambahHari } = require('./waktu');
const { hariSekolah } = require('./kalender');

function buatLayananDashboard({ db, presensi, sekarang }) {
  function ringkasan(user) {
    const { tanggal } = sekarang();
    const l = lingkupSiswa(user);

    const total = db
      .prepare(`SELECT COUNT(*) AS n FROM siswa s WHERE s.aktif = 1 ${l.sql}`)
      .get(...l.param).n;

    const status = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0 };
    const hariIni = db
      .prepare(
        `SELECT p.status, COUNT(*) AS n
         FROM presensi p JOIN siswa s ON s.id = p.siswa_id
         WHERE p.tanggal = ? AND s.aktif = 1 ${l.sql}
         GROUP BY p.status`
      )
      .all(tanggal, ...l.param);
    for (const r of hariIni) status[r.status] = r.n;
    const tercatat = Object.values(status).reduce((a, b) => a + b, 0);

    // Persentase kehadiran per kelas (tahun ajaran berjalan)
    const adaBatas = user.role === 'guru';
    const perKelas = db
      .prepare(
        `SELECT k.id, k.nama, COUNT(s.id) AS jumlah,
                COALESCE(SUM(CASE WHEN p.status IN ('hadir','terlambat') THEN 1 ELSE 0 END), 0) AS hadir
         FROM kelas k
         JOIN tahun_ajaran t ON t.id = k.tahun_ajaran_id AND t.aktif = 1
         LEFT JOIN siswa s ON s.kelas_id = k.id AND s.aktif = 1
         LEFT JOIN presensi p ON p.siswa_id = s.id AND p.tanggal = ?
         ${adaBatas ? 'WHERE k.wali_id = ?' : ''}
         GROUP BY k.id ORDER BY k.nama`
      )
      .all(...(adaBatas ? [tanggal, user.id] : [tanggal]));

    // Jumlah siswa hadir (termasuk terlambat) 7 hari terakhir
    const awal = tambahHari(tanggal, -6);
    const peta = new Map(
      db
        .prepare(
          `SELECT p.tanggal, COUNT(*) AS n
           FROM presensi p JOIN siswa s ON s.id = p.siswa_id
           WHERE p.tanggal BETWEEN ? AND ? AND p.status IN ('hadir','terlambat') AND s.aktif = 1 ${l.sql}
           GROUP BY p.tanggal`
        )
        .all(awal, tanggal, ...l.param)
        .map((r) => [r.tanggal, r.n])
    );
    const tujuhHari = Array.from({ length: 7 }, (_, i) => {
      const t = tambahHari(awal, i);
      return { tanggal: t, hadir: peta.get(t) || 0 };
    });

    return {
      tanggal,
      hari: hariSekolah(db, tanggal),
      total_siswa: total,
      status,
      belum_absen: Math.max(0, total - tercatat),
      per_kelas: perKelas,
      tujuh_hari: tujuhHari,
      terbaru: presensi.terbaru(user, 8),
    };
  }

  return { ringkasan };
}

module.exports = { buatLayananDashboard };
