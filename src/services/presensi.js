// Inti presensi: scan QR/NIS, presensi manual (dengan alasan koreksi), dan daftar kehadiran
const { detikDariJam } = require('./waktu');
const { baca: bacaPengaturan } = require('./pengaturan');
const { lingkupSiswa } = require('./akses');
const { hariSekolah } = require('./kalender');
const { jamUntuk } = require('./jadwal');
const { catat } = require('./log');
const { teks, idAngka } = require('../utils/validasi');

const STATUS = ['hadir', 'terlambat', 'izin', 'sakit', 'alpa'];
const SQL_SISWA =
  'SELECT s.id, s.nis, s.nama, s.aktif, s.kelas_id, k.nama AS kelas FROM siswa s LEFT JOIN kelas k ON k.id = s.kelas_id';
const hhmm = (jam) => jam.slice(0, 5);

// "sekarang" adalah fungsi yang mengembalikan { tanggal, jam } (bisa diganti agar mudah dites)
function buatLayananPresensi({ db, sekarang }) {
  // ---------- Scan ----------
  function scan(kodeMentah, userId) {
    const kode = typeof kodeMentah === 'string' ? kodeMentah.trim() : '';
    if (!kode || kode.length > 64) return { hasil: 'tidak_valid', pesan: 'Kode kosong atau tidak dikenal' };

    // 1) cocokkan dengan token QR, 2) kalau tidak ada, anggap itu NIS atau NISN yang diketik
    let metode = 'qr';
    let s = db.prepare(`${SQL_SISWA} WHERE s.qr_token = ?`).get(kode);
    if (!s) {
      s = db.prepare(`${SQL_SISWA} WHERE s.nis = ? OR s.nisn = ?`).get(kode, kode);
      metode = 'nis';
    }
    if (!s) return { hasil: 'tidak_valid', pesan: 'Kode tidak dikenal' };

    const siswa = { id: s.id, nama: s.nama, nis: s.nis, kelas: s.kelas };
    if (!s.aktif) return { hasil: 'tidak_valid', pesan: 'Siswa ini sudah nonaktif', siswa };

    const cfg = bacaPengaturan(db);
    const { tanggal, jam } = sekarang();
    const kal = hariSekolah(db, tanggal, cfg);
    if (!kal.sekolah) return { hasil: 'libur', jam: hhmm(jam), pesan: `Hari ini libur: ${kal.alasan}`, siswa };

    const jadwal = jamUntuk(db, s.kelas_id, tanggal, cfg);
    const detik = detikDariJam(jam);
    const rec = db.prepare('SELECT * FROM presensi WHERE siswa_id = ? AND tanggal = ?').get(s.id, tanggal);

    // Scan pertama hari ini (atau baru ada catatan manual tanpa jam masuk) = masuk
    if (!rec || !rec.jam_masuk) {
      const masuk = detikDariJam(jadwal.jam_masuk);
      const terlambat = detik > masuk + cfg.toleransi_menit * 60;
      const status = terlambat ? 'terlambat' : 'hadir';
      if (!rec) {
        db.prepare(
          'INSERT INTO presensi (siswa_id, tanggal, status, jam_masuk, metode, dicatat_oleh) VALUES (?,?,?,?,?,?)'
        ).run(s.id, tanggal, status, jam, metode, userId);
      } else {
        db.prepare(
          "UPDATE presensi SET status = ?, jam_masuk = ?, metode = ?, dicatat_oleh = ?, diubah_pada = datetime('now') WHERE id = ?"
        ).run(status, jam, metode, userId, rec.id);
      }
      const menit = Math.ceil((detik - masuk) / 60);
      return {
        hasil: terlambat ? 'terlambat' : 'masuk',
        status,
        jam: hhmm(jam),
        pesan: terlambat ? `Terlambat ${menit} menit` : 'Hadir tepat waktu',
        siswa,
      };
    }

    // Scan beruntun dalam waktu singkat (kartu terbaca dua kali) diabaikan
    const terakhir = detikDariJam(rec.jam_pulang || rec.jam_masuk);
    if (cfg.jeda_scan_detik > 0 && detik >= terakhir && detik - terakhir < cfg.jeda_scan_detik) {
      return { hasil: 'ganda', status: rec.status, jam: hhmm(jam), pesan: 'Baru saja discan. Tunggu sebentar.', siswa };
    }

    if (rec.jam_pulang) {
      return {
        hasil: 'sudah_pulang', status: rec.status, jam: hhmm(rec.jam_pulang),
        pesan: `Sudah absen pulang pukul ${hhmm(rec.jam_pulang)}`, siswa,
      };
    }

    // Scan kedua = pulang, tapi hanya setelah jam pulang
    if (detik >= detikDariJam(jadwal.jam_pulang)) {
      db.prepare("UPDATE presensi SET jam_pulang = ?, dicatat_oleh = ?, diubah_pada = datetime('now') WHERE id = ?")
        .run(jam, userId, rec.id);
      return { hasil: 'pulang', status: rec.status, jam: hhmm(jam), pesan: 'Sampai jumpa besok', siswa };
    }
    return {
      hasil: 'sudah_masuk', status: rec.status, jam: hhmm(rec.jam_masuk),
      pesan: `Sudah absen masuk pukul ${hhmm(rec.jam_masuk)}. Pulang bisa discan mulai ${jadwal.jam_pulang}`, siswa,
    };
  }

  // ---------- Daftar ----------
  // Aktivitas presensi terbaru hari ini (untuk layar scan dan dashboard)
  function terbaru(user, limit = 15) {
    const { tanggal } = sekarang();
    const l = lingkupSiswa(user);
    return db
      .prepare(
        `SELECT s.nama, s.nis, k.nama AS kelas, p.status, p.jam_masuk, p.jam_pulang, p.metode
         FROM presensi p
         JOIN siswa s ON s.id = p.siswa_id
         LEFT JOIN kelas k ON k.id = s.kelas_id
         WHERE p.tanggal = ? ${l.sql}
         ORDER BY p.diubah_pada DESC, p.id DESC LIMIT ?`
      )
      .all(tanggal, ...l.param, limit);
  }

  // Semua siswa aktif di satu kelas beserta status pada tanggal tertentu
  function daftarKelas(kelasId, tanggal) {
    return db
      .prepare(
        `SELECT s.id AS siswa_id, s.nis, s.nama, s.jenis_kelamin,
                p.status, p.jam_masuk, p.jam_pulang, p.metode, p.keterangan
         FROM siswa s
         LEFT JOIN presensi p ON p.siswa_id = s.id AND p.tanggal = ?
         WHERE s.kelas_id = ? AND s.aktif = 1
         ORDER BY s.nama`
      )
      .all(tanggal, kelasId);
  }

  // ---------- Presensi manual ----------
  // data: [{ siswa_id, status, keterangan }]. Status kosong = dilewati. Baris yang tidak berubah dilewati.
  // Mengubah STATUS pada catatan yang sudah ada = koreksi, wajib disertai alasan dan masuk log.
  function simpanKelas(kelasId, tanggal, data, user, alasan) {
    if (tanggal > sekarang().tanggal) return { galat: 'Tanggal tidak boleh di masa depan' };
    if (!Array.isArray(data) || data.length === 0 || data.length > 500) {
      return { galat: 'Data presensi tidak valid' };
    }
    const anggota = new Map(
      db.prepare('SELECT id, nama FROM siswa WHERE kelas_id = ? AND aktif = 1').all(kelasId).map((r) => [r.id, r.nama])
    );
    const ada = new Map(
      db.prepare(
        'SELECT siswa_id, status, keterangan FROM presensi WHERE tanggal = ? AND siswa_id IN (SELECT id FROM siswa WHERE kelas_id = ?)'
      ).all(tanggal, kelasId).map((r) => [r.siswa_id, r])
    );

    const perubahan = [];
    for (const d of data) {
      const siswaId = idAngka(d && d.siswa_id);
      if (!siswaId || !anggota.has(siswaId)) return { galat: 'Ada siswa yang bukan anggota kelas ini' };
      if (d.status === undefined || d.status === null || d.status === '') continue;
      if (!STATUS.includes(d.status)) return { galat: 'Status presensi tidak valid' };
      let ket = null;
      if (d.keterangan !== undefined && d.keterangan !== null && d.keterangan !== '') {
        ket = teks(d.keterangan, 200);
        if (!ket) return { galat: 'Keterangan maksimal 200 karakter' };
      }
      const lama = ada.get(siswaId);
      if (lama && lama.status === d.status && (lama.keterangan || null) === ket) continue; // tidak berubah
      perubahan.push({ siswaId, status: d.status, ket, lama });
    }

    const koreksi = perubahan.filter((p) => p.lama && p.lama.status !== p.status);
    let alasanBersih = null;
    if (koreksi.length > 0) {
      alasanBersih = teks(alasan, 200);
      if (!alasanBersih || alasanBersih.length < 5) {
        return { galat: 'Mengubah catatan yang sudah ada wajib disertai alasan koreksi (minimal 5 huruf)' };
      }
    }

    const upsert = db.prepare(`
      INSERT INTO presensi (siswa_id, tanggal, status, metode, keterangan, dicatat_oleh)
      VALUES (?, ?, ?, 'manual', ?, ?)
      ON CONFLICT(siswa_id, tanggal) DO UPDATE SET
        status = excluded.status,
        keterangan = excluded.keterangan,
        dicatat_oleh = excluded.dicatat_oleh,
        metode = CASE WHEN presensi.jam_masuk IS NULL THEN 'manual' ELSE presensi.metode END,
        diubah_pada = datetime('now')`);
    db.transaction(() => {
      for (const p of perubahan) {
        upsert.run(p.siswaId, tanggal, p.status, p.ket, user.id);
        const koreksiIni = p.lama && p.lama.status !== p.status;
        catat(db, user, koreksiIni ? 'presensi_koreksi' : 'presensi_manual', 'siswa', p.siswaId, {
          siswa: anggota.get(p.siswaId), tanggal, dari: p.lama ? p.lama.status : null, ke: p.status,
          alasan: koreksiIni ? alasanBersih : undefined,
        });
      }
    })();
    return { tersimpan: perubahan.length, koreksi: koreksi.length };
  }

  return { scan, terbaru, daftarKelas, simpanKelas };
}

module.exports = { buatLayananPresensi, STATUS };
