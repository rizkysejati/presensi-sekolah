// Tes scan, presensi manual, rekap, dashboard, pengaturan, kartu QR, dan impor Excel
const { test } = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { dengan, dasar } = require('../tools/bantu-uji');

const scan = (api, kode, siapa = 'petugas1') => api('POST', '/api/presensi/scan', siapa, { kode });

test('24. scan QR sebelum jam masuk -> hadir', () => dengan(async ({ api, setWaktu }) => {
  const { budi } = await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  const r = await scan(api, budi.qr_token);
  assert.equal(r.status, 200);
  assert.equal(r.isi.hasil, 'masuk');
  assert.equal(r.isi.status, 'hadir');
  assert.equal(r.isi.siswa.nama, 'Budi Santoso');
}));

test('25. batas toleransi: 07:05:00 masih hadir, 07:05:01 terlambat', () => dengan(async ({ api, setWaktu }) => {
  const { budi, sari } = await dasar(api);
  setWaktu('2026-12-07', '07:05:00');
  assert.equal((await scan(api, budi.qr_token)).isi.status, 'hadir');
  setWaktu('2026-12-07', '07:05:01');
  const r = await scan(api, sari.qr_token);
  assert.equal(r.isi.hasil, 'terlambat');
  assert.equal(r.isi.pesan, 'Terlambat 6 menit');
}));

test('26. scan ulang: dalam 10 detik = ganda, setelahnya = sudah masuk', () => dengan(async ({ api, setWaktu }) => {
  const { budi } = await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  setWaktu('2026-12-07', '06:55:05');
  assert.equal((await scan(api, budi.qr_token)).isi.hasil, 'ganda');
  setWaktu('2026-12-07', '06:56:00');
  assert.equal((await scan(api, budi.qr_token)).isi.hasil, 'sudah_masuk');
}));

test('27. scan setelah jam pulang = pulang, lalu sudah pulang', () => dengan(async ({ api, setWaktu }) => {
  const { budi } = await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  setWaktu('2026-12-07', '14:00:00');
  assert.equal((await scan(api, budi.qr_token)).isi.hasil, 'pulang');
  setWaktu('2026-12-07', '14:00:05');
  assert.equal((await scan(api, budi.qr_token)).isi.hasil, 'ganda');
  setWaktu('2026-12-07', '14:01:00');
  assert.equal((await scan(api, budi.qr_token)).isi.hasil, 'sudah_pulang');
}));

test('28. NIS dan NISN bisa diketik; kode asing -> 404 tidak dikenal', () => dengan(async ({ api, setWaktu }) => {
  await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  assert.equal((await scan(api, '1001')).isi.hasil, 'masuk');
  assert.equal((await scan(api, '2001')).isi.hasil, 'masuk');
  const terbaru = await api('GET', '/api/presensi/terbaru', 'petugas1');
  assert.equal(terbaru.data[0].metode, 'nis');
  const asing = await scan(api, 'kode-ngawur');
  assert.equal(asing.status, 404);
  assert.equal(asing.isi.hasil, 'tidak_valid');
  assert.equal((await scan(api, 'x'.repeat(80))).status, 404);
  assert.equal((await api('POST', '/api/presensi/scan', null, { kode: '1001' })).status, 401);
}));

test('29. siswa nonaktif tidak bisa scan', () => dengan(async ({ api }) => {
  const { budi, k1 } = await dasar(api);
  await api('PUT', `/api/siswa/${budi.id}`, 'admin', { nis: '1001', nisn: '0012345678', nama: 'Budi Santoso', jenis_kelamin: 'L', kelas_id: k1, aktif: false });
  const r = await scan(api, budi.qr_token);
  assert.equal(r.status, 404);
  assert.equal(r.isi.hasil, 'tidak_valid');
}));

test('30. catatan manual alpa berubah jadi terlambat saat siswa akhirnya scan', () => dengan(async ({ api, setWaktu }) => {
  const { budi, sari, k1 } = await dasar(api);
  const simpan = await api('PUT', `/api/presensi/kelas/${k1}`, 'guru1', {
    tanggal: '2026-12-07',
    data: [{ siswa_id: budi.id, status: 'alpa' }, { siswa_id: sari.id, status: '' }],
  });
  assert.equal(simpan.status, 200);
  assert.equal(simpan.isi.tersimpan, 1);
  setWaktu('2026-12-07', '07:30:00');
  assert.equal((await scan(api, budi.qr_token)).isi.hasil, 'terlambat');
  const daftar = (await api('GET', `/api/presensi/kelas/${k1}?tanggal=2026-12-07`, 'guru1')).data;
  const b = daftar.find((x) => x.siswa_id === budi.id);
  assert.equal(b.status, 'terlambat');
  assert.equal(b.jam_masuk, '07:30:00');
  assert.equal(daftar.find((x) => x.siswa_id === sari.id).status, null);
}));

test('31. presensi manual: guru hanya kelasnya, tanggal masa depan dan data salah ditolak', () => dengan(async ({ api }) => {
  const { budi, andi, k1, k2 } = await dasar(api);
  const isi = { tanggal: '2026-12-07', data: [{ siswa_id: budi.id, status: 'hadir' }] };
  assert.equal((await api('PUT', `/api/presensi/kelas/${k2}`, 'guru1', isi)).status, 403);
  assert.equal((await api('GET', `/api/presensi/kelas/${k1}`, 'guru2')).status, 403);
  assert.equal((await api('PUT', `/api/presensi/kelas/${k1}`, 'admin', isi)).status, 200);
  assert.equal((await api('PUT', `/api/presensi/kelas/${k1}`, 'petugas1', isi)).status, 403);
  assert.equal((await api('PUT', `/api/presensi/kelas/${k1}`, 'guru1', { ...isi, tanggal: '2026-12-08' })).status, 400);
  assert.equal((await api('PUT', `/api/presensi/kelas/${k1}`, 'guru1', { tanggal: '2026-12-07', data: [{ siswa_id: budi.id, status: 'ngantuk' }] })).status, 400);
  assert.equal((await api('PUT', `/api/presensi/kelas/${k1}`, 'guru1', { tanggal: '2026-12-07', data: [{ siswa_id: andi.id, status: 'hadir' }] })).status, 400);
  assert.equal((await api('GET', `/api/presensi/kelas/${k1}?tanggal=kemarin`, 'guru1')).status, 400);
}));

test('32. presensi manual bisa diubah ulang beserta keterangannya', () => dengan(async ({ api }) => {
  const { budi, k1 } = await dasar(api);
  const kirim = (status, keterangan, alasan) => api('PUT', `/api/presensi/kelas/${k1}`, 'guru1', {
    tanggal: '2026-12-07', data: [{ siswa_id: budi.id, status, keterangan }], alasan,
  });
  await kirim('sakit', 'Demam');
  assert.equal((await kirim('izin', 'Acara keluarga')).status, 400); // mengubah status yang ada wajib beralasan
  assert.equal((await kirim('izin', 'Acara keluarga', 'Surat dari orang tua')).status, 200);
  const b = (await api('GET', `/api/presensi/kelas/${k1}?tanggal=2026-12-07`, 'guru1')).data.find((x) => x.siswa_id === budi.id);
  assert.equal(b.status, 'izin');
  assert.equal(b.keterangan, 'Acara keluarga');
  assert.equal(b.metode, 'manual');
}));

test('33. rekap harian menghitung hadir, terlambat, dan belum absen', () => dengan(async ({ api, setWaktu }) => {
  const { budi, sari, k1 } = await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  setWaktu('2026-12-07', '07:30:00');
  await scan(api, sari.qr_token);
  const r = await api('GET', `/api/rekap/harian?kelas_id=${k1}&tanggal=2026-12-07`, 'guru1');
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.ringkasan, { hadir: 1, terlambat: 1, izin: 0, sakit: 0, alpa: 0, belum: 0 });
  const kosong = await api('GET', `/api/rekap/harian?kelas_id=${k1}&tanggal=2026-12-06`, 'guru1');
  assert.equal(kosong.data.ringkasan.belum, 2);
}));

test('34. rekap bulanan: hari efektif, tanpa data, dan persen', () => dengan(async ({ api, setWaktu }) => {
  const { budi, sari, k1 } = await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  await scan(api, sari.qr_token);
  setWaktu('2026-12-08', '06:50:00');
  await api('PUT', `/api/presensi/kelas/${k1}`, 'admin', { tanggal: '2026-12-08', data: [{ siswa_id: budi.id, status: 'izin' }] });
  const r = await api('GET', `/api/rekap/bulanan?kelas_id=${k1}&bulan=2026-12`, 'guru1');
  assert.equal(r.status, 200);
  assert.equal(r.data.hari_efektif, 2);
  const b = r.data.baris.find((x) => x.nama === 'Budi Santoso');
  const s = r.data.baris.find((x) => x.nama === 'Sari Dewi');
  assert.deepEqual([b.hadir, b.izin, b.tanpa_data, b.persen], [1, 1, 0, 50]);
  assert.deepEqual([s.hadir, s.izin, s.tanpa_data, s.persen], [1, 0, 1, 50]);
  assert.equal((await api('GET', `/api/rekap/bulanan?kelas_id=${k1}&bulan=2026-12`, 'guru2')).status, 403);
  assert.equal((await api('GET', `/api/rekap/bulanan?kelas_id=${k1}&bulan=2026-13`, 'admin')).status, 400);
  assert.equal((await api('GET', `/api/rekap/bulanan?kelas_id=${k1}&bulan=2026-12`, 'petugas1')).status, 403);
}));

test('35. ekspor Excel rekap harian, bulanan, dan template siswa', () => dengan(async ({ api, base, cookie }) => {
  const { k1 } = await dasar(api);
  const ambil = async (url) => {
    const res = await fetch(base + url, { headers: { Cookie: cookie.admin } });
    return { res, buf: Buffer.from(await res.arrayBuffer()) };
  };
  const h = await ambil(`/api/rekap/harian/export?kelas_id=${k1}&tanggal=2026-12-07`);
  assert.equal(h.res.status, 200);
  assert.match(h.res.headers.get('content-type'), /spreadsheetml/);
  assert.match(h.res.headers.get('content-disposition'), /rekap-harian-x-ipa-1-2026-12-07\.xlsx/);
  assert.equal(h.buf.subarray(0, 2).toString(), 'PK'); // file xlsx adalah zip
  const b = await ambil(`/api/rekap/bulanan/export?kelas_id=${k1}&bulan=2026-12`);
  assert.equal(b.res.status, 200);
  assert.equal(b.buf.subarray(0, 2).toString(), 'PK');
  const t = await ambil('/api/siswa/template');
  assert.equal(t.res.status, 200);
  assert.equal(t.buf.subarray(0, 2).toString(), 'PK');
}));

test('36. dashboard: angka hari ini, per kelas, dan batasan guru', () => dengan(async ({ api, setWaktu }) => {
  const { budi, sari } = await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  setWaktu('2026-12-07', '07:30:00');
  await scan(api, sari.qr_token);
  const d = (await api('GET', '/api/dashboard', 'admin')).data;
  assert.equal(d.total_siswa, 3);
  assert.equal(d.status.hadir, 1);
  assert.equal(d.status.terlambat, 1);
  assert.equal(d.belum_absen, 1);
  assert.equal(d.tujuh_hari.length, 7);
  assert.equal(d.tujuh_hari[6].hadir, 2);
  const k = d.per_kelas.find((x) => x.nama === 'X IPA 1');
  assert.deepEqual([k.jumlah, k.hadir], [2, 2]);
  assert.equal((await api('GET', '/api/dashboard', 'guru1')).data.total_siswa, 2);
  assert.equal((await api('GET', '/api/dashboard', 'guru2')).data.total_siswa, 1);
  assert.equal((await api('GET', '/api/dashboard', 'petugas1')).data.total_siswa, 3);
}));

test('37. scan terbaru: guru hanya melihat kelasnya', () => dengan(async ({ api, setWaktu }) => {
  const { budi, andi } = await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  await scan(api, andi.qr_token);
  assert.equal((await api('GET', '/api/presensi/terbaru', 'guru1')).data.length, 1);
  assert.equal((await api('GET', '/api/presensi/terbaru', 'petugas1')).data.length, 2);
}));

test('38. pengaturan: semua boleh baca, hanya admin yang ubah, nilai salah ditolak, jam baru dipakai', () => dengan(async ({ api, setWaktu }) => {
  const { budi } = await dasar(api);
  const baca = await api('GET', '/api/pengaturan', 'petugas1');
  assert.equal(baca.status, 200);
  assert.equal(baca.isi.hari_ini, '2026-12-07');
  assert.equal(baca.data.jam_masuk, '07:00');
  const baru = { nama_sekolah: 'SMA Tes', jam_masuk: '08:00', toleransi_menit: 5, jam_pulang: '15:00', jeda_scan_detik: 10 };
  assert.equal((await api('PUT', '/api/pengaturan', 'guru1', baru)).status, 403);
  assert.equal((await api('PUT', '/api/pengaturan', 'admin', { ...baru, jam_pulang: '07:00' })).status, 400);
  assert.equal((await api('PUT', '/api/pengaturan', 'admin', { ...baru, toleransi_menit: 500 })).status, 400);
  assert.equal((await api('PUT', '/api/pengaturan', 'admin', { ...baru, jam_masuk: '8 pagi' })).status, 400);
  assert.equal((await api('PUT', '/api/pengaturan', 'admin', baru)).status, 200);
  setWaktu('2026-12-07', '08:04:00');
  assert.equal((await scan(api, budi.qr_token)).isi.status, 'hadir');
}));

test('39. kartu QR: hanya admin, berisi gambar QR dan nama sekolah', () => dengan(async ({ api }) => {
  const { k1, budi } = await dasar(api);
  const r = await api('GET', `/api/kartu?kelas_id=${k1}`, 'admin');
  assert.equal(r.status, 200);
  assert.equal(r.data.length, 2);
  assert.match(r.data[0].gambar, /^data:image\/svg\+xml;base64,/);
  assert.equal(r.isi.sekolah, 'Sekolah Kita');
  assert.equal((await api('GET', `/api/kartu?siswa_id=${budi.id}`, 'admin')).data.length, 1);
  assert.equal((await api('GET', '/api/kartu', 'guru1')).status, 403);
}));

test('40. impor Excel: baris benar masuk, baris salah dilaporkan', () => dengan(async ({ api, base, cookie }) => {
  await dasar(api);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Siswa');
  ws.addRow(['NIS', 'NISN', 'Nama', 'JK', 'Kelas']);
  ws.addRow(['7001', 1234567890, 'Rina Putri', 'P', 'X IPA 1']);
  ws.addRow([7002, '', 'Doni Saputra', 'Laki-laki', '']);
  ws.addRow(['7001', '', 'NIS Kembar', 'L', '']);
  ws.addRow(['7003', '', 'Salah Kelas', 'L', 'XII IPS 9']);
  ws.addRow(['7004', '', 'Salah JK', 'Z', '']);
  const buf = await wb.xlsx.writeBuffer();
  const kirim = (isi, nama, siapa = 'admin') => {
    const fd = new FormData();
    if (isi) fd.append('file', new Blob([isi]), nama);
    else fd.append('catatan', 'tanpa file');
    return fetch(`${base}/api/siswa/impor`, { method: 'POST', headers: { Cookie: cookie[siapa] }, body: fd });
  };

  const res = await kirim(buf, 'siswa.xlsx');
  const hasil = await res.json();
  assert.equal(res.status, 200);
  assert.equal(hasil.berhasil, 2);
  assert.deepEqual(hasil.gagal.map((g) => g.baris), [4, 5, 6]);

  const daftar = (await api('GET', '/api/siswa?q=Rina', 'admin')).data;
  assert.equal(daftar[0].kelas_nama, 'X IPA 1');
  assert.equal(daftar[0].qr_token.length, 24);

  assert.equal((await kirim(null)).status, 400);
  assert.equal((await kirim(Buffer.from('bukan excel'), 'data.txt')).status, 400);
  assert.equal((await kirim(Buffer.from('bukan excel'), 'palsu.xlsx')).status, 400);
  assert.equal((await kirim(buf, 'siswa.xlsx', 'guru1')).status, 403);
}));

test('41. siswa yang sudah punya presensi tidak bisa dihapus, tapi bisa dinonaktifkan', () => dengan(async ({ api, setWaktu }) => {
  const { budi, k1 } = await dasar(api);
  setWaktu('2026-12-07', '06:55:00');
  await scan(api, budi.qr_token);
  assert.equal((await api('DELETE', `/api/siswa/${budi.id}`, 'admin')).status, 409);
  const off = await api('PUT', `/api/siswa/${budi.id}`, 'admin', { nis: '1001', nisn: '0012345678', nama: 'Budi Santoso', jenis_kelamin: 'L', kelas_id: k1, aktif: false });
  assert.equal(off.status, 200);
  assert.equal(off.data.aktif, 0);
}));
