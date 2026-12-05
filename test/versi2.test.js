// Tes Versi 2: peran baru, izin, dispensasi, kalender, jam khusus, koreksi, log, kenaikan kelas, dll.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { dengan, dasar, idPengguna, tautkan, PASS } = require('../tools/bantu-uji');
const { buatSkema } = require('../src/db/skema');
const { jalankanOtomatis } = require('../src/services/penutupan');

const scan = (api, kode, siapa = 'petugas1') => api('POST', '/api/presensi/scan', siapa, { kode });
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

// Mengajukan izin sebagai orang tua/siswa (form multipart)
async function ajukan(c, siapa, isi, berkas, namaBerkas = 'bukti.png') {
  const fd = new FormData();
  for (const [k, v] of Object.entries(isi)) fd.append(k, String(v));
  if (berkas) fd.append('bukti', new Blob([berkas]), namaBerkas);
  const res = await fetch(`${c.base}/api/izin`, { method: 'POST', headers: { Cookie: c.cookie[siapa] }, body: fd });
  const isiBalas = await res.json().catch(() => ({}));
  return { status: res.status, data: isiBalas.data, pesan: isiBalas.pesan };
}
const izinContoh = (siswaId, o = {}) => ({
  siswa_id: siswaId, jenis: 'izin', tanggal_mulai: '2026-12-08', tanggal_selesai: '2026-12-09', alasan: 'Acara keluarga besar', ...o,
});
const mentah = (c, url, siapa) => fetch(c.base + url, { headers: { Cookie: c.cookie[siapa] } });

test('42. peran baru: akun orang tua tertaut lewat NIS dan dibatasi aksesnya', () => dengan(async (c) => {
  const { api } = c;
  await dasar(api);
  const isi = { username: 'ortu.budi', nama: 'Ortu Budi', role: 'ortu', password: 'rahasia123', nis_siswa: '1001, 1002' };
  const r = await api('POST', '/api/pengguna', 'admin', isi);
  assert.equal(r.status, 201);
  assert.match(r.data.nis_siswa, /1001/);
  c.cookie.baru = (await c.login('ortu.budi', 'rahasia123')).cookie;
  assert.equal((await api('GET', '/api/anak', 'baru')).data.length, 2);
  for (const url of ['/api/siswa', '/api/dashboard', '/api/pengguna', '/api/kelas', '/api/log']) {
    assert.equal((await api('GET', url, 'baru')).status, 403, url);
  }
  assert.equal((await api('POST', '/api/pengguna', 'admin', { ...isi, username: 'ortu.x', nis_siswa: '' })).status, 400);
  assert.equal((await api('POST', '/api/pengguna', 'admin', { ...isi, username: 'ortu.y', nis_siswa: '99999' })).status, 400);
  assert.equal((await api('POST', '/api/pengguna', 'admin', { ...isi, username: 'siswa.z', role: 'siswa', nis_siswa: '1001, 1002' })).status, 400);
  assert.equal((await api('POST', '/api/pengguna', 'admin', { ...isi, username: 'siswa.z', role: 'siswa', nis_siswa: '1001' })).status, 201);
}));

test('43. orang tua melihat kehadiran anaknya saja', () => dengan(async (c) => {
  const { api, setWaktu } = c;
  const { budi, sari } = await dasar(api);
  tautkan(c, 'ortu1', budi.id);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  assert.equal((await api('GET', '/api/anak', 'ortu1')).data.length, 1);
  const r = await api('GET', `/api/anak/${budi.id}/presensi?bulan=2026-12`, 'ortu1');
  assert.equal(r.status, 200);
  assert.equal(r.data.ringkasan.hadir, 1);
  assert.equal(r.data.baris.length, 1);
  assert.equal((await api('GET', `/api/anak/${sari.id}/presensi`, 'ortu1')).status, 404);
  assert.equal((await api('GET', `/api/anak/${budi.id}/presensi`, 'siswa1')).status, 404);
  assert.equal((await api('GET', `/api/anak/${budi.id}/presensi?bulan=2026-13`, 'ortu1')).status, 400);
}));

test('44. pengajuan izin: data benar diterima, data salah ditolak', () => dengan(async (c) => {
  const { budi, sari } = await dasar(c.api);
  tautkan(c, 'ortu1', budi.id);
  c.setWaktu('2026-12-07', '06:50:00');
  const ok = await ajukan(c, 'ortu1', izinContoh(budi.id), PNG);
  assert.equal(ok.status, 201);
  assert.equal(ok.data.status, 'menunggu');
  assert.equal(ok.data.ada_bukti, 1);
  assert.equal((await ajukan(c, 'ortu1', izinContoh(budi.id))).status, 409); // bentrok tanggal
  assert.equal((await ajukan(c, 'ortu1', izinContoh(sari.id, { tanggal_mulai: '2026-12-20', tanggal_selesai: '2026-12-20' }))).status, 403);
  const salah = { tanggal_mulai: '2026-12-20', tanggal_selesai: '2026-12-20' };
  assert.equal((await ajukan(c, 'ortu1', izinContoh(budi.id, { ...salah }), Buffer.from('bukan gambar'), 'a.png')).status, 400);
  assert.equal((await ajukan(c, 'ortu1', izinContoh(budi.id, { tanggal_mulai: '2026-12-22', tanggal_selesai: '2026-12-21' }))).status, 400);
  assert.equal((await ajukan(c, 'ortu1', izinContoh(budi.id, { ...salah, alasan: 'abc' }))).status, 400);
  assert.equal((await ajukan(c, 'ortu1', izinContoh(budi.id, { ...salah, jenis: 'dispensasi' }))).status, 400);
  assert.equal((await ajukan(c, 'ortu1', izinContoh(budi.id, { tanggal_mulai: '2026-11-01', tanggal_selesai: '2026-11-02' }))).status, 400);
  assert.equal((await ajukan(c, 'guru1', izinContoh(budi.id, { ...salah }))).status, 403);
}));

test('45. persetujuan wali kelas: tercatat di presensi hanya pada hari sekolah', () => dengan(async (c) => {
  const { api, setWaktu } = c;
  const { budi, k1 } = await dasar(api);
  tautkan(c, 'ortu1', budi.id);
  setWaktu('2026-12-07', '06:50:00');
  const pengajuan = (await ajukan(c, 'ortu1', izinContoh(budi.id, { tanggal_mulai: '2026-12-11', tanggal_selesai: '2026-12-14' }))).data;
  assert.equal((await api('GET', '/api/izin', 'guru1')).data.length, 1);
  assert.equal((await api('GET', '/api/izin', 'guru2')).data.length, 0);
  assert.equal((await api('PUT', `/api/izin/${pengajuan.id}/proses`, 'guru2', { status: 'disetujui' })).status, 404);
  assert.equal((await api('PUT', `/api/izin/${pengajuan.id}/proses`, 'ortu1', { status: 'disetujui' })).status, 403);
  assert.equal((await api('PUT', `/api/izin/${pengajuan.id}/proses`, 'guru1', { status: 'mungkin' })).status, 400);
  const setuju = await api('PUT', `/api/izin/${pengajuan.id}/proses`, 'guru1', { status: 'disetujui', catatan: 'Disetujui' });
  assert.equal(setuju.status, 200);
  assert.equal(setuju.isi.hari_dicatat, 2); // Jumat 11 dan Senin 14; Sabtu dan Minggu dilewati
  const status = async (t) => (await api('GET', `/api/presensi/kelas/${k1}?tanggal=${t}`, 'guru1')).data.find((x) => x.siswa_id === budi.id).status;
  assert.equal(await status('2026-12-11'), 'izin');
  assert.equal(await status('2026-12-12'), null);
  assert.equal(await status('2026-12-14'), 'izin');
  assert.equal((await api('PUT', `/api/izin/${pengajuan.id}/proses`, 'guru1', { status: 'ditolak' })).status, 409);
}));

test('46. izin ditolak tidak tercatat; jenis sakit tercatat sebagai Sakit', () => dengan(async (c) => {
  const { api, setWaktu } = c;
  const { budi, k1 } = await dasar(api);
  tautkan(c, 'ortu1', budi.id);
  setWaktu('2026-12-07', '06:50:00');
  const a = (await ajukan(c, 'ortu1', izinContoh(budi.id, { jenis: 'sakit', tanggal_mulai: '2026-12-08', tanggal_selesai: '2026-12-08' }))).data;
  await api('PUT', `/api/izin/${a.id}/proses`, 'guru1', { status: 'ditolak', catatan: 'Mohon bawa surat dokter' });
  const b = (await ajukan(c, 'ortu1', izinContoh(budi.id, { jenis: 'sakit', tanggal_mulai: '2026-12-09', tanggal_selesai: '2026-12-09' }))).data;
  await api('PUT', `/api/izin/${b.id}/proses`, 'admin', { status: 'disetujui' });
  const st = async (t) => (await api('GET', `/api/presensi/kelas/${k1}?tanggal=${t}`, 'admin')).data.find((x) => x.siswa_id === budi.id).status;
  assert.equal(await st('2026-12-08'), null);
  assert.equal(await st('2026-12-09'), 'sakit');
  const daftar = (await api('GET', '/api/izin?status=ditolak', 'ortu1')).data;
  assert.equal(daftar[0].catatan_proses, 'Mohon bawa surat dokter');
}));

test('47. izin yang disetujui tidak menimpa siswa yang sudah scan masuk', () => dengan(async (c) => {
  const { api, setWaktu } = c;
  const { budi, k1 } = await dasar(api);
  tautkan(c, 'ortu1', budi.id);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  const p = (await ajukan(c, 'ortu1', izinContoh(budi.id, { tanggal_mulai: '2026-12-07', tanggal_selesai: '2026-12-07' }))).data;
  const r = await api('PUT', `/api/izin/${p.id}/proses`, 'guru1', { status: 'disetujui' });
  assert.equal(r.isi.hari_dicatat, 0);
  const b = (await api('GET', `/api/presensi/kelas/${k1}?tanggal=2026-12-07`, 'guru1')).data.find((x) => x.siswa_id === budi.id);
  assert.equal(b.status, 'hadir');
}));

test('48. berkas bukti hanya bisa dibuka yang berhak', () => dengan(async (c) => {
  const { budi, andi } = await dasar(c.api);
  tautkan(c, 'ortu1', budi.id);
  tautkan(c, 'ortu2', andi.id);
  c.setWaktu('2026-12-07', '06:50:00');
  const dengBukti = (await ajukan(c, 'ortu1', izinContoh(budi.id), PNG)).data;
  const tanpaBukti = (await ajukan(c, 'ortu1', izinContoh(budi.id, { tanggal_mulai: '2026-12-15', tanggal_selesai: '2026-12-15' }))).data;
  const buka = async (id, siapa) => (await mentah(c, `/api/izin/${id}/bukti`, siapa));
  const ok = await buka(dengBukti.id, 'ortu1');
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-type'), /image\/png/);
  assert.equal((await buka(dengBukti.id, 'guru1')).status, 200);
  assert.equal((await buka(dengBukti.id, 'kepsek1')).status, 200);
  assert.equal((await buka(dengBukti.id, 'admin')).status, 200);
  assert.equal((await buka(dengBukti.id, 'guru2')).status, 404);
  assert.equal((await buka(dengBukti.id, 'ortu2')).status, 404);
  assert.equal((await buka(dengBukti.id, 'petugas1')).status, 403);
  assert.equal((await buka(tanpaBukti.id, 'ortu1')).status, 404);
}));

test('49. pemohon bisa membatalkan pengajuan yang belum diproses', () => dengan(async (c) => {
  const { api } = c;
  const { budi } = await dasar(api);
  tautkan(c, 'ortu1', budi.id);
  tautkan(c, 'ortu2', budi.id);
  c.setWaktu('2026-12-07', '06:50:00');
  const a = (await ajukan(c, 'ortu1', izinContoh(budi.id), PNG)).data;
  assert.equal((await api('DELETE', `/api/izin/${a.id}`, 'guru1')).status, 403);
  assert.equal((await api('DELETE', `/api/izin/${a.id}`, 'ortu2')).status, 403); // bukan pengaju
  assert.equal((await api('DELETE', `/api/izin/${a.id}`, 'ortu1')).status, 200);
  const b = (await ajukan(c, 'ortu1', izinContoh(budi.id))).data;
  await api('PUT', `/api/izin/${b.id}/proses`, 'admin', { status: 'ditolak' });
  assert.equal((await api('DELETE', `/api/izin/${b.id}`, 'ortu1')).status, 409);
}));

test('50. dispensasi kegiatan sekolah untuk satu kelas atau beberapa siswa', () => dengan(async (c) => {
  const { api, setWaktu } = c;
  const { k1, k2, andi } = await dasar(api);
  setWaktu('2026-12-07', '06:50:00');
  const isi = { tanggal_mulai: '2026-12-08', tanggal_selesai: '2026-12-08', alasan: 'Lomba olimpiade sains' };
  const r = await api('POST', '/api/izin/dispensasi', 'guru1', { ...isi, kelas_id: k1 });
  assert.equal(r.status, 201);
  assert.equal(r.isi.jumlah_siswa, 2);
  const daftar = (await api('GET', `/api/presensi/kelas/${k1}?tanggal=2026-12-08`, 'guru1')).data;
  assert.deepEqual(daftar.map((x) => x.status), ['izin', 'izin']);
  assert.match(daftar[0].keterangan, /^Dispensasi: Lomba/);
  assert.equal((await api('POST', '/api/izin/dispensasi', 'guru1', { ...isi, kelas_id: k2 })).status, 403);
  assert.equal((await api('POST', '/api/izin/dispensasi', 'ortu1', { ...isi, kelas_id: k1 })).status, 403);
  assert.equal((await api('POST', '/api/izin/dispensasi', 'admin', { ...isi, siswa_ids: [andi.id] })).status, 201);
  assert.equal((await api('POST', '/api/izin/dispensasi', 'admin', isi)).status, 400);
}));

test('51. kalender: hari libur dan hari non-sekolah menolak scan', () => dengan(async (c) => {
  const { api, setWaktu } = c;
  const { budi, k1 } = await dasar(api);
  assert.equal((await api('POST', '/api/libur', 'guru1', { tanggal_mulai: '2026-12-08', tanggal_selesai: '2026-12-08', keterangan: 'x' })).status, 403);
  assert.equal((await api('POST', '/api/libur', 'admin', { tanggal_mulai: '2026-12-09', tanggal_selesai: '2026-12-08', keterangan: 'x' })).status, 400);
  const libur = await api('POST', '/api/libur', 'admin', { tanggal_mulai: '2026-12-08', tanggal_selesai: '2026-12-08', keterangan: 'Cuti bersama' });
  assert.equal(libur.status, 201);
  setWaktu('2026-12-08', '07:00:00');
  const r = await scan(api, budi.qr_token);
  assert.equal(r.status, 200);
  assert.equal(r.isi.hasil, 'libur');
  assert.match(r.isi.pesan, /Cuti bersama/);
  const rec = (await api('GET', `/api/presensi/kelas/${k1}?tanggal=2026-12-08`, 'admin')).data.find((x) => x.siswa_id === budi.id);
  assert.equal(rec.status, null);
  setWaktu('2026-12-06', '07:00:00'); // hari Minggu
  assert.equal((await scan(api, budi.qr_token)).isi.hasil, 'libur');
  // Minggu dijadikan hari sekolah -> scan diterima
  await api('PUT', '/api/pengaturan', 'admin', { hari_aktif: [1, 2, 3, 4, 5, 6, 7] });
  assert.equal((await scan(api, budi.qr_token)).isi.hasil, 'masuk');
  assert.equal((await api('GET', '/api/libur', 'guru1')).status, 200);
  assert.equal((await api('DELETE', `/api/libur/${libur.data.id}`, 'admin')).status, 200);
}));

test('52. jam khusus: kelas+hari > kelas > hari > jam umum', () => dengan(async (c) => {
  const { api, setWaktu } = c;
  const { k1, andi, sari } = await dasar(api);
  assert.equal((await api('POST', '/api/jadwal', 'admin', { kelas_id: k1, hari: 1, jam_masuk: '08:00', jam_pulang: '15:00' })).status, 201);
  assert.equal((await api('POST', '/api/jadwal', 'admin', { kelas_id: null, hari: 1, jam_masuk: '07:30', jam_pulang: '13:00' })).status, 201);
  assert.equal((await api('POST', '/api/jadwal', 'admin', { kelas_id: k1, hari: 1, jam_masuk: '09:00', jam_pulang: '16:00' })).status, 409);
  assert.equal((await api('POST', '/api/jadwal', 'admin', { kelas_id: k1, hari: 2, jam_masuk: '09:00', jam_pulang: '08:00' })).status, 400);
  assert.equal((await api('POST', '/api/jadwal', 'admin', { kelas_id: k1, hari: 9, jam_masuk: '07:00', jam_pulang: '14:00' })).status, 400);
  assert.equal((await api('POST', '/api/jadwal', 'guru1', { jam_masuk: '07:00', jam_pulang: '14:00' })).status, 403);
  assert.equal((await api('GET', '/api/jadwal', 'kepsek1')).status, 200);

  setWaktu('2026-12-07', '07:35:00'); // Senin: kelas lain memakai jam khusus hari (07:30 + toleransi 5 menit)
  assert.equal((await scan(api, andi.qr_token)).isi.status, 'hadir');
  setWaktu('2026-12-07', '07:50:00'); // X IPA 1 memakai jam khusus kelas (08:00), bukan jam khusus hari
  assert.equal((await scan(api, sari.qr_token)).isi.status, 'hadir');
  setWaktu('2026-12-07', '14:30:00'); // jam pulang X IPA 1 hari Senin adalah 15:00
  assert.equal((await scan(api, sari.qr_token)).isi.hasil, 'sudah_masuk');
  setWaktu('2026-12-07', '15:00:00');
  assert.equal((await scan(api, sari.qr_token)).isi.hasil, 'pulang');
}));

test('53. koreksi presensi wajib beralasan dan tercatat di log aktivitas', () => dengan(async (c) => {
  const { api, setWaktu } = c;
  const { budi, k1 } = await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  const kirim = (data, alasan) => api('PUT', `/api/presensi/kelas/${k1}`, 'guru1', { tanggal: '2026-12-07', data, alasan });
  assert.equal((await kirim([{ siswa_id: budi.id, status: 'izin' }])).status, 400);
  const ok = await kirim([{ siswa_id: budi.id, status: 'izin' }], 'Salah scan, sebenarnya izin');
  assert.equal(ok.status, 200);
  assert.equal(ok.isi.koreksi, 1);
  const ket = await kirim([{ siswa_id: budi.id, status: 'izin', keterangan: 'Surat menyusul' }]);
  assert.equal(ket.status, 200);
  assert.equal(ket.isi.koreksi, 0);
  assert.equal((await kirim([{ siswa_id: budi.id, status: 'izin', keterangan: 'Surat menyusul' }])).isi.tersimpan, 0);

  const log = await api('GET', '/api/log?aksi=presensi_koreksi', 'admin');
  assert.equal(log.data.length, 1);
  assert.equal(log.data[0].nama_user, 'Guru Satu');
  assert.equal(log.data[0].detail.alasan, 'Salah scan, sebenarnya izin');
  assert.equal(log.data[0].detail.dari, 'hadir');
  assert.equal((await api('GET', '/api/log', 'kepsek1')).status, 200);
  assert.equal((await api('GET', '/api/log', 'guru1')).status, 403);
}));

test('54. kepala sekolah: boleh melihat, tidak boleh mengubah', () => dengan(async (c) => {
  const { api } = c;
  const { k1, k2, budi } = await dasar(api);
  assert.equal((await api('GET', '/api/dashboard', 'kepsek1')).status, 200);
  assert.equal((await api('GET', '/api/kelas', 'kepsek1')).data.length, 2);
  assert.equal((await api('GET', `/api/rekap/harian?kelas_id=${k2}`, 'kepsek1')).status, 200);
  assert.equal((await api('GET', `/api/rekap/bulanan?kelas_id=${k1}&bulan=2026-12`, 'kepsek1')).status, 200);
  assert.equal((await api('GET', '/api/izin', 'kepsek1')).status, 200);
  assert.equal((await api('PUT', `/api/presensi/kelas/${k1}`, 'kepsek1', { tanggal: '2026-12-07', data: [{ siswa_id: budi.id, status: 'hadir' }] })).status, 403);
  assert.equal((await api('POST', '/api/pengguna', 'kepsek1', { username: 'x1', nama: 'X', role: 'guru', password: 'rahasia123' })).status, 403);
  assert.equal((await api('POST', '/api/presensi/scan', 'kepsek1', { kode: '1001' })).status, 403);
  assert.equal((await api('PUT', '/api/pengaturan', 'kepsek1', {})).status, 403);
}));

test('55. kenaikan kelas: pindah massal dan lulus', () => dengan(async (c) => {
  const { api } = c;
  const { k2, budi, sari, andi } = await dasar(api);
  const pindah = await api('POST', '/api/siswa/pindah-massal', 'admin', { siswa_ids: [budi.id, sari.id], aksi: 'pindah', kelas_id: k2 });
  assert.equal(pindah.isi.diproses, 2);
  assert.equal((await api('GET', `/api/siswa?kelas_id=${k2}`, 'admin')).data.length, 3);
  const lulus = await api('POST', '/api/siswa/pindah-massal', 'admin', { siswa_ids: [andi.id], aksi: 'lulus' });
  assert.equal(lulus.isi.diproses, 1);
  assert.equal((await api('GET', '/api/siswa?q=Andi', 'admin')).data[0].aktif, 0);
  assert.equal((await api('POST', '/api/siswa/pindah-massal', 'admin', { siswa_ids: [budi.id], aksi: 'pindah', kelas_id: 9999 })).status, 400);
  assert.equal((await api('POST', '/api/siswa/pindah-massal', 'admin', { siswa_ids: [], aksi: 'lulus' })).status, 400);
  assert.equal((await api('POST', '/api/siswa/pindah-massal', 'admin', { siswa_ids: [budi.id], aksi: 'hapus' })).status, 400);
  assert.equal((await api('POST', '/api/siswa/pindah-massal', 'guru1', { siswa_ids: [budi.id], aksi: 'lulus' })).status, 403);
  assert.equal((await api('GET', '/api/log?aksi=siswa_pindah_kelas', 'admin')).data.length, 1);
}));

test('56. profil: ganti password dengan pemeriksaan password lama', () => dengan(async (c) => {
  const { api, login } = c;
  const { budi } = await dasar(api);
  tautkan(c, 'ortu1', budi.id);
  assert.equal((await api('PUT', '/api/profil/sandi', 'guru1', { lama: 'salahsalah', baru: 'sandiBaru123' })).status, 400);
  assert.equal((await api('PUT', '/api/profil/sandi', 'guru1', { lama: PASS, baru: '123' })).status, 400);
  assert.equal((await api('PUT', '/api/profil/sandi', 'guru1', { lama: PASS, baru: PASS })).status, 400);
  assert.equal((await api('PUT', '/api/profil/sandi', 'guru1', { lama: PASS, baru: 'sandiBaru123' })).status, 200);
  assert.equal((await login('guru1', 'sandiBaru123')).res.status, 200);
  assert.equal((await login('guru1', PASS)).res.status, 401);
  assert.equal((await api('PUT', '/api/profil', 'guru1', { nama: 'Guru Baru' })).data.nama, 'Guru Baru');
  assert.equal((await api('GET', '/api/profil', 'ortu1')).data.anak.length, 1);
}));

test('57. reset password: sandi sementara dibuat, lama tidak berlaku, tercatat tanpa isi sandi', () => dengan(async (c) => {
  const { api, login } = c;
  const guru2 = await idPengguna(api, 'guru2');
  assert.equal((await api('POST', `/api/pengguna/${guru2}/reset-sandi`, 'guru1')).status, 403);
  const r = await api('POST', `/api/pengguna/${guru2}/reset-sandi`, 'admin');
  assert.equal(r.status, 200);
  assert.equal(r.isi.sandi_sementara.length, 10);
  assert.equal((await login('guru2', r.isi.sandi_sementara)).res.status, 200);
  assert.equal((await login('guru2', PASS)).res.status, 401);
  const log = await api('GET', '/api/log?aksi=sandi_direset', 'admin');
  assert.equal(log.data.length, 1);
  assert.equal(JSON.stringify(log.isi).includes(r.isi.sandi_sementara), false);
}));

test('58. tutup hari: siswa tanpa catatan dicatat Alpa', () => dengan(async (c) => {
  const { api, setWaktu } = c;
  const { budi, k1, k2 } = await dasar(api);
  setWaktu('2026-12-07', '16:00:00');
  await scan(api, budi.qr_token);
  assert.equal((await api('POST', '/api/presensi/tutup-hari', 'guru1', {})).status, 403);
  assert.equal((await api('POST', '/api/presensi/tutup-hari', 'guru1', { kelas_id: k2 })).status, 403);
  const kelas = await api('POST', '/api/presensi/tutup-hari', 'guru1', { kelas_id: k1 });
  assert.equal(kelas.isi.ditandai, 1);
  const sari = (await api('GET', `/api/presensi/kelas/${k1}`, 'guru1')).data.find((x) => x.nama === 'Sari Dewi');
  assert.equal(sari.status, 'alpa');
  assert.equal((await api('POST', '/api/presensi/tutup-hari', 'admin', {})).isi.ditandai, 1);
  assert.equal((await api('POST', '/api/presensi/tutup-hari', 'admin', {})).isi.ditandai, 0);
  assert.equal((await api('POST', '/api/presensi/tutup-hari', 'admin', { tanggal: '2026-12-06' })).status, 400); // Minggu
  assert.equal((await api('POST', '/api/presensi/tutup-hari', 'admin', { tanggal: '2026-12-08' })).status, 400); // masa depan
}));

test('59. alpa otomatis: sekali per hari sekolah, setelah jam tutup, hanya kalau dinyalakan', () => dengan(async ({ api, db }) => {
  await dasar(api);
  const jalan = (tanggal, jam) => jalankanOtomatis({ db, sekarang: () => ({ tanggal, jam }) });
  assert.equal(jalan('2026-12-07', '15:00:00'), null); // belum dinyalakan
  assert.equal((await api('PUT', '/api/pengaturan', 'admin', { alpa_otomatis: true })).status, 200);
  assert.equal(jalan('2026-12-07', '14:59:00'), null);
  assert.deepEqual(jalan('2026-12-07', '15:00:00'), { ditandai: 3 });
  assert.equal(jalan('2026-12-07', '15:30:00'), null); // sudah dijalankan hari itu
  assert.deepEqual(jalan('2026-12-08', '15:00:00'), { ditandai: 3 });
  assert.equal(jalan('2026-12-13', '15:00:00'), null); // Minggu
}));

test('60. pengaturan baru: hari sekolah, jam tutup, dan pembaruan sebagian', () => dengan(async ({ api }) => {
  const baca = (await api('GET', '/api/pengaturan', 'guru1')).data;
  assert.deepEqual(baca.hari_aktif, [1, 2, 3, 4, 5]);
  assert.equal(baca.jam_tutup_alpa, '15:00');
  assert.equal(baca.alpa_otomatis, false);
  assert.equal((await api('PUT', '/api/pengaturan', 'admin', { hari_aktif: [] })).status, 400);
  assert.equal((await api('PUT', '/api/pengaturan', 'admin', { hari_aktif: [8] })).status, 400);
  assert.equal((await api('PUT', '/api/pengaturan', 'admin', { jam_tutup_alpa: '06:00' })).status, 400);
  assert.equal((await api('PUT', '/api/pengaturan', 'admin', { alpa_otomatis: 'ya' })).status, 400);
  const sebagian = await api('PUT', '/api/pengaturan', 'admin', { nama_sekolah: 'SMA Baru', hari_aktif: [1, 2, 3, 4, 5, 6] });
  assert.equal(sebagian.status, 200);
  assert.equal(sebagian.data.nama_sekolah, 'SMA Baru');
  assert.equal(sebagian.data.jam_masuk, '07:00');
  assert.deepEqual(sebagian.data.hari_aktif, [1, 2, 3, 4, 5, 6]);
}));

test('61. halaman kiosk dan pemindai tersedia', () => dengan(async ({ base }) => {
  const kiosk = await fetch(`${base}/kiosk.html`);
  assert.equal(kiosk.status, 200);
  assert.match(await kiosk.text(), /\/js\/kiosk\.js/);
  assert.equal((await fetch(`${base}/js/pemindai.js`)).status, 200);
  assert.equal((await fetch(`${base}/vendor/html5-qrcode.min.js`)).status, 200); // butuh npm install
}));

test('62. migrasi database Versi 1: peran baru bisa dipakai, data lama aman', () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
      nama TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('admin','guru','petugas')), aktif INTEGER NOT NULL DEFAULT 1,
      dibuat_pada TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE tahun_ajaran (id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL UNIQUE,
      semester_aktif TEXT NOT NULL DEFAULT 'ganjil', aktif INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE kelas (id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL,
      tahun_ajaran_id INTEGER NOT NULL REFERENCES tahun_ajaran(id), wali_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      UNIQUE (nama, tahun_ajaran_id));
    CREATE TABLE siswa (id INTEGER PRIMARY KEY AUTOINCREMENT, nis TEXT NOT NULL UNIQUE, nisn TEXT UNIQUE, nama TEXT NOT NULL,
      jenis_kelamin TEXT NOT NULL, kelas_id INTEGER REFERENCES kelas(id), qr_token TEXT NOT NULL UNIQUE,
      dibuat_pada TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO users (username, password_hash, nama, role) VALUES ('admin', 'hash1', 'Admin', 'admin'), ('guru1', 'hash2', 'Guru', 'guru');
    INSERT INTO tahun_ajaran (nama, aktif) VALUES ('2026/2027', 1);
    INSERT INTO kelas (nama, tahun_ajaran_id, wali_id) VALUES ('X IPA 1', 1, 2);
    INSERT INTO siswa (nis, nama, jenis_kelamin, kelas_id, qr_token) VALUES ('1001', 'Budi', 'L', 1, 'tokenlama');
  `);
  buatSkema(db);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2);
  assert.equal(db.prepare("SELECT password_hash FROM users WHERE username = 'guru1'").get().password_hash, 'hash2');
  assert.equal(db.prepare('SELECT wali_id FROM kelas').get().wali_id, 2);
  assert.equal(db.prepare('SELECT aktif FROM siswa').get().aktif, 1);
  db.prepare("INSERT INTO users (username, password_hash, nama, role) VALUES ('kepsek', 'x', 'Kepsek', 'kepsek')").run();
  db.prepare("INSERT INTO users (username, password_hash, nama, role) VALUES ('ortu', 'x', 'Ortu', 'ortu')").run();
  assert.deepEqual(db.pragma('foreign_key_check'), []);
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
  buatSkema(db); // dijalankan lagi tidak boleh merusak apa pun
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 4);
});
