// Pengaturan sekolah: jam, toleransi, hari sekolah, dan penutupan alpa otomatis
const { teks, angka } = require('../utils/validasi');
const { jamValid } = require('./waktu');

// Nilai awal (disimpan sebagai teks di tabel pengaturan)
const AWAL = {
  nama_sekolah: 'Sekolah Kita',
  jam_masuk: '07:00',
  toleransi_menit: '5',
  jam_pulang: '14:00',
  jeda_scan_detik: '10',
  hari_aktif: '1,2,3,4,5', // 1 = Senin ... 7 = Minggu
  jam_tutup_alpa: '15:00',
  alpa_otomatis: '0',
};

function baca(db) {
  const o = { ...AWAL };
  for (const r of db.prepare('SELECT kunci, nilai FROM pengaturan').all()) {
    if (r.kunci in AWAL) o[r.kunci] = r.nilai;
  }
  return {
    nama_sekolah: o.nama_sekolah,
    jam_masuk: o.jam_masuk,
    toleransi_menit: Number(o.toleransi_menit),
    jam_pulang: o.jam_pulang,
    jeda_scan_detik: Number(o.jeda_scan_detik),
    hari_aktif: o.hari_aktif.split(',').map(Number).filter((n) => n >= 1 && n <= 7),
    jam_tutup_alpa: o.jam_tutup_alpa,
    alpa_otomatis: o.alpa_otomatis === '1',
  };
}

// Mengembalikan { nilai } kalau benar, atau { galat } berisi pesan.
// Isian yang tidak dikirim memakai nilai lama (parameter "lama").
function periksa(b, lama) {
  b = { ...lama, ...(b || {}) };
  const nama = teks(b.nama_sekolah, 100);
  if (!nama) return { galat: 'Nama sekolah wajib diisi' };
  if (!jamValid(b.jam_masuk)) return { galat: 'Jam masuk harus berformat HH:MM (contoh 07:00)' };
  if (!jamValid(b.jam_pulang)) return { galat: 'Jam pulang harus berformat HH:MM (contoh 14:00)' };
  if (b.jam_pulang <= b.jam_masuk) return { galat: 'Jam pulang harus setelah jam masuk' };
  const tol = angka(b.toleransi_menit);
  if (!Number.isInteger(tol) || tol < 0 || tol > 120) return { galat: 'Toleransi harus 0 sampai 120 menit' };
  const jeda = angka(b.jeda_scan_detik);
  if (!Number.isInteger(jeda) || jeda < 0 || jeda > 300) return { galat: 'Jeda scan harus 0 sampai 300 detik' };
  const hari = Array.isArray(b.hari_aktif) ? [...new Set(b.hari_aktif.map(Number))].sort() : null;
  if (!hari || hari.length === 0 || hari.some((h) => !Number.isInteger(h) || h < 1 || h > 7)) {
    return { galat: 'Pilih minimal satu hari sekolah' };
  }
  if (!jamValid(b.jam_tutup_alpa) || b.jam_tutup_alpa <= b.jam_masuk) {
    return { galat: 'Jam tutup alpa harus berformat HH:MM dan setelah jam masuk' };
  }
  if (typeof b.alpa_otomatis !== 'boolean') return { galat: 'alpa_otomatis harus true atau false' };
  return {
    nilai: {
      nama_sekolah: nama,
      jam_masuk: b.jam_masuk,
      toleransi_menit: tol,
      jam_pulang: b.jam_pulang,
      jeda_scan_detik: jeda,
      hari_aktif: hari.join(','),
      jam_tutup_alpa: b.jam_tutup_alpa,
      alpa_otomatis: b.alpa_otomatis ? '1' : '0',
    },
  };
}

function simpan(db, nilai) {
  const upsert = db.prepare(
    'INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai'
  );
  db.transaction(() => {
    for (const [k, v] of Object.entries(nilai)) upsert.run(k, String(v));
  })();
}

module.exports = { AWAL, baca, periksa, simpan };
