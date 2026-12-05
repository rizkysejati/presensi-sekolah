// Mengisi database dengan DATA CONTOH untuk mencoba semua fitur: npm run seed:demo
// Jalankan sekali. Untuk mengulang dari awal: hentikan server, hapus folder data/, jalankan npm run seed:demo lagi.
// JANGAN dipakai di sekolah sungguhan (semua akun contoh memakai password yang sama dan mudah ditebak).
const bcrypt = require('bcryptjs');
const config = require('./config');
const { bukaDb } = require('./db/koneksi');
const { sekarangDi, tambahHari } = require('./services/waktu');
const { hariSekolah } = require('./services/kalender');
const { buatToken } = require('./services/siswa');
const pengaturan = require('./services/pengaturan');

const SANDI = 'demo12345';
const db = bukaDb(config.dbPath);

if (db.prepare("SELECT 1 FROM users WHERE username = 'guru.budi'").get()) {
  console.log('Data contoh sudah ada, tidak diubah. (Untuk mengulang: hapus folder data/ lalu jalankan lagi.)');
  process.exit(0);
}

// Data contoh tidak bisa digabung dengan data buatanmu sendiri kalau ada yang kembar (tahun ajaran, akun, NIS)
function periksaBentrok() {
  const bentrok = [];
  if (db.prepare("SELECT 1 FROM tahun_ajaran WHERE nama = '2026/2027'").get()) bentrok.push('tahun ajaran 2026/2027');
  const akunContoh = ['kepsek', 'guru.budi', 'guru.siti', 'guru.andi', 'guru.rina', 'petugas1', 'petugas2', 'ortu.fauzan', 'ortu.sri', 'siswa.rafi', 'siswa.salsa'];
  const adaAkun = akunContoh.filter((u) => db.prepare('SELECT 1 FROM users WHERE username = ?').get(u));
  if (adaAkun.length) bentrok.push(`akun ${adaAkun.join(', ')}`);
  const adaNis = db.prepare("SELECT COUNT(*) AS n FROM siswa WHERE nis BETWEEN '2601001' AND '2601008' OR nis BETWEEN '2601101' AND '2601108' OR nis BETWEEN '2501001' AND '2501008'").get().n;
  if (adaNis) bentrok.push(`${adaNis} siswa dengan NIS yang sama`);
  return bentrok;
}
const bentrok = periksaBentrok();
if (bentrok.length) {
  console.error('Data contoh TIDAK dibuat karena bentrok dengan data yang sudah ada:');
  for (const b of bentrok) console.error(`  - ${b}`);
  console.error('\nTidak ada data yang diubah. Untuk mencoba data contoh dari awal:');
  console.error('  1. Hentikan server (Ctrl + C)');
  console.error('  2. Hapus folder data/');
  console.error('  3. npm run seed        (membuat admin)');
  console.error('  4. npm run seed:demo   (data contoh)');
  process.exit(1);
}

const hash = bcrypt.hashSync(SANDI, 10);
const { tanggal: hariIni } = sekarangDi(config.zonaWaktu);

// Angka acak yang selalu sama setiap dijalankan (supaya data contoh konsisten)
let benih = 20261205;
const acak = () => { benih = (benih * 1664525 + 1013904223) % 4294967296; return benih / 4294967296; };
const antara = (a, b) => a + Math.floor(acak() * (b - a + 1));
const jam = (menit) => {
  const h = String(Math.floor(menit / 60)).padStart(2, '0');
  const m = String(menit % 60).padStart(2, '0');
  const s = String(antara(0, 59)).padStart(2, '0');
  return `${h}:${m}:${s}`;
};

const buatUser = db.prepare('INSERT INTO users (username, password_hash, nama, role) VALUES (?,?,?,?)');
const idUser = {};
const akun = [];
function user(username, nama, role) {
  idUser[username] = Number(buatUser.run(username, hash, nama, role).lastInsertRowid);
  akun.push([username, role, nama]);
}

try {
db.transaction(() => {
  // ----- Akun staf -----
  if (!db.prepare("SELECT 1 FROM users WHERE username = 'admin'").get()) user('admin', 'Administrator', 'admin');
  user('kepsek', 'Drs. Hendra Wijaya, M.Pd.', 'kepsek');
  user('guru.budi', 'Budi Hartono, S.Pd.', 'guru');
  user('guru.siti', 'Siti Rahmawati, S.Pd.', 'guru');
  user('guru.andi', 'Andi Prakoso, S.Si.', 'guru');
  user('guru.rina', 'Rina Marlina, S.Pd.', 'guru');
  user('petugas1', 'Pak Joko (Petugas Gerbang)', 'petugas');
  user('petugas2', 'Pak Darto (Petugas Gerbang)', 'petugas');
  const idAdmin = db.prepare("SELECT id FROM users WHERE username = 'admin'").get().id;

  // ----- Pengaturan, tahun ajaran, kelas -----
  pengaturan.simpan(db, { nama_sekolah: 'SMA Negeri 1 Contoh', jam_masuk: '07:00', toleransi_menit: 5, jam_pulang: '14:00', jeda_scan_detik: 10 });
  const tahun = Number(db.prepare("INSERT INTO tahun_ajaran (nama, semester_aktif, aktif) VALUES ('2026/2027', 'ganjil', 1)").run().lastInsertRowid);
  const buatKelas = db.prepare('INSERT INTO kelas (nama, tahun_ajaran_id, wali_id) VALUES (?,?,?)');
  const kelas = {
    ipa: Number(buatKelas.run('X IPA 1', tahun, idUser['guru.budi']).lastInsertRowid),
    ips: Number(buatKelas.run('X IPS 1', tahun, idUser['guru.siti']).lastInsertRowid),
    xi: Number(buatKelas.run('XI IPA 1', tahun, idUser['guru.andi']).lastInsertRowid),
  };

  // ----- Siswa (8 per kelas) -----
  const data = [
    [kelas.ipa, 2601001, [['Ahmad Fauzan', 'L'], ['Bunga Citra Lestari', 'P'], ['Dimas Pratama', 'L'], ['Eka Putri Wulandari', 'P'], ['Farhan Maulana', 'L'], ['Gita Safitri', 'P'], ['Hafiz Ramadhan', 'L'], ['Indah Permatasari', 'P']]],
    [kelas.ips, 2601101, [['Joko Susilo', 'L'], ['Kartika Dewi', 'P'], ['Lutfi Hakim', 'L'], ['Maya Anggraini', 'P'], ['Naufal Rizky', 'L'], ['Oktaviani Putri', 'P'], ['Putra Mahendra', 'L'], ['Qonita Azzahra', 'P']]],
    [kelas.xi, 2501001, [['Rafi Alfarizi', 'L'], ['Salsabila Nur', 'P'], ['Tegar Wicaksono', 'L'], ['Umi Kalsum', 'P'], ['Vino Aditya', 'L'], ['Windi Lestari', 'P'], ['Yusuf Hidayat', 'L'], ['Zahra Amalia', 'P']]],
  ];
  const buatSiswa = db.prepare('INSERT INTO siswa (nis, nisn, nama, jenis_kelamin, kelas_id, qr_token) VALUES (?,?,?,?,?,?)');
  const siswa = []; // { id, kelas }
  let urut = 0;
  for (const [kelasId, nisAwal, daftar] of data) {
    daftar.forEach(([nama, jk], i) => {
      urut += 1;
      const id = Number(buatSiswa.run(String(nisAwal + i), String(3100000000 + urut), nama, jk, kelasId, buatToken()).lastInsertRowid);
      siswa.push({ id, kelas: kelasId });
    });
  }
  const idByNis = (nis) => db.prepare('SELECT id FROM siswa WHERE nis = ?').get(String(nis)).id;

  // ----- Akun orang tua dan siswa -----
  const tautan = db.prepare('INSERT INTO tautan_siswa (user_id, siswa_id) VALUES (?, ?)');
  user('ortu.fauzan', 'Bapak Rizal Fauzan (ortu Ahmad Fauzan)', 'ortu');
  tautan.run(idUser['ortu.fauzan'], idByNis(2601001));
  user('ortu.sri', 'Ibu Sri Lestari (ortu Bunga dan Kartika)', 'ortu');
  tautan.run(idUser['ortu.sri'], idByNis(2601002));
  tautan.run(idUser['ortu.sri'], idByNis(2601102));
  user('siswa.rafi', 'Rafi Alfarizi', 'siswa');
  tautan.run(idUser['siswa.rafi'], idByNis(2501001));
  user('siswa.salsa', 'Salsabila Nur', 'siswa');
  tautan.run(idUser['siswa.salsa'], idByNis(2501002));

  // ----- Kalender dan jam khusus -----
  const libur = db.prepare('INSERT INTO libur (tanggal_mulai, tanggal_selesai, keterangan) VALUES (?,?,?)');
  libur.run('2026-12-25', '2026-12-25', 'Hari Raya Natal');
  libur.run('2027-01-01', '2027-01-01', 'Tahun Baru 2027');
  db.prepare('INSERT INTO jadwal_jam (kelas_id, hari, jam_masuk, jam_pulang) VALUES (NULL, 5, ?, ?)').run('07:00', '11:30'); // Jumat pulang lebih awal

  // ----- Riwayat presensi 14 hari terakhir (hanya hari sekolah, tidak termasuk hari ini) -----
  const catat = db.prepare(
    'INSERT INTO presensi (siswa_id, tanggal, status, jam_masuk, jam_pulang, metode, keterangan, dicatat_oleh) VALUES (?,?,?,?,?,?,?,?)'
  );
  for (let mundur = 14; mundur >= 1; mundur -= 1) {
    const t = tambahHari(hariIni, -mundur);
    if (!hariSekolah(db, t).sekolah) continue;
    const jumat = new Date(`${t}T00:00:00Z`).getUTCDay() === 5;
    for (const s of siswa) {
      const r = acak();
      if (r < 0.82) catat.run(s.id, t, 'hadir', jam(antara(395, 419)), jam(jumat ? antara(690, 700) : antara(840, 860)), 'qr', null, idUser.petugas1);
      else if (r < 0.90) catat.run(s.id, t, 'terlambat', jam(antara(426, 460)), jam(jumat ? antara(690, 700) : antara(840, 860)), 'qr', null, idUser.petugas1);
      else if (r < 0.94) catat.run(s.id, t, 'izin', null, null, 'manual', 'Keperluan keluarga', idAdmin);
      else if (r < 0.97) catat.run(s.id, t, 'sakit', null, null, 'manual', 'Demam', idAdmin);
      else catat.run(s.id, t, 'alpa', null, null, 'manual', 'Tanpa keterangan', idAdmin);
    }
  }

  // ----- Contoh pengajuan izin -----
  const izin = db.prepare(
    'INSERT INTO izin (siswa_id, jenis, tanggal_mulai, tanggal_selesai, alasan, status, diajukan_oleh, diproses_oleh, catatan_proses, diproses_pada) VALUES (?,?,?,?,?,?,?,?,?,?)'
  );
  izin.run(idByNis(2601001), 'sakit', hariIni, tambahHari(hariIni, 1), 'Demam dan batuk, disarankan istirahat', 'menunggu', idUser['ortu.fauzan'], null, null, null);
  izin.run(idByNis(2601102), 'izin', tambahHari(hariIni, 2), tambahHari(hariIni, 2), 'Acara keluarga di luar kota', 'menunggu', idUser['ortu.sri'], null, null, null);
  izin.run(idByNis(2601002), 'sakit', tambahHari(hariIni, -9), tambahHari(hariIni, -8), 'Sakit gigi, ke dokter', 'disetujui', idUser['ortu.sri'], idUser['guru.budi'], 'Cepat sembuh', tambahHari(hariIni, -9));
})();
} catch (err) {
  console.error('Data contoh gagal dibuat dan dibatalkan (tidak ada yang berubah).');
  console.error('Penyebab:', err.message);
  console.error('Coba mulai dari awal: hentikan server, hapus folder data/, npm run seed, lalu npm run seed:demo.');
  process.exit(1);
}

console.log('Data contoh berhasil dibuat: 1 tahun ajaran, 3 kelas, 24 siswa, riwayat presensi 14 hari, 3 pengajuan izin.\n');
console.log(`Semua akun contoh memakai password: ${SANDI}\n`);
console.log('Username        Peran      Nama');
for (const [u, r, n] of akun) console.log(`${u.padEnd(15)} ${r.padEnd(10)} ${n}`);
console.log('\nKalau akun admin sudah ada dari npm run seed, passwordnya tetap yang kamu isi di .env.');
console.log('Jalankan: npm start, lalu login.');
