// Membuat file Excel: rekap harian, rekap bulanan, dan template impor siswa
const ExcelJS = require('exceljs');

const LABEL = { hadir: 'Hadir', terlambat: 'Terlambat', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa' };
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const hhmm = (j) => (j ? j.slice(0, 5) : '');

function gayaKepala(row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.eachCell((sel) => {
    sel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5B4BB0' } };
    sel.alignment = { vertical: 'middle', horizontal: 'center' };
  });
}

function lebar(ws, daftar) {
  daftar.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
}

// Nama file aman: huruf kecil, angka, dan tanda minus
const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function kirim(res, wb, namaFile) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${namaFile}"`);
  await wb.xlsx.write(res);
  res.end();
}

function rekapHarian(d, sekolah) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Rekap harian');
  ws.addRow([sekolah]).font = { bold: true, size: 14 };
  ws.addRow([`Rekap presensi kelas ${d.kelas.nama} - tanggal ${d.tanggal}`]);
  ws.addRow([]);
  gayaKepala(ws.addRow(['No', 'NIS', 'Nama', 'Status', 'Jam masuk', 'Jam pulang', 'Keterangan']));
  d.baris.forEach((b, i) => {
    ws.addRow([i + 1, b.nis, b.nama, LABEL[b.status] || 'Belum absen', hhmm(b.jam_masuk), hhmm(b.jam_pulang), b.keterangan || '']);
  });
  ws.addRow([]);
  const r = d.ringkasan;
  ws.addRow(['', '', 'Hadir', r.hadir]);
  ws.addRow(['', '', 'Terlambat', r.terlambat]);
  ws.addRow(['', '', 'Izin', r.izin]);
  ws.addRow(['', '', 'Sakit', r.sakit]);
  ws.addRow(['', '', 'Alpa', r.alpa]);
  ws.addRow(['', '', 'Belum absen', r.belum]);
  lebar(ws, [6, 16, 32, 14, 12, 12, 32]);
  return { wb, namaFile: `rekap-harian-${slug(d.kelas.nama)}-${d.tanggal}.xlsx` };
}

function rekapBulanan(d, sekolah) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Rekap bulanan');
  const [th, bl] = d.bulan.split('-').map(Number);
  ws.addRow([sekolah]).font = { bold: true, size: 14 };
  ws.addRow([`Rekap presensi kelas ${d.kelas.nama} - ${NAMA_BULAN[bl - 1]} ${th}`]);
  ws.addRow([`Hari efektif (hari yang ada catatan presensi): ${d.hari_efektif}`]);
  ws.addRow([]);
  gayaKepala(ws.addRow(['No', 'NIS', 'Nama', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa', 'Tanpa data', 'Persen hadir']));
  d.baris.forEach((b, i) => {
    ws.addRow([i + 1, b.nis, b.nama, b.hadir, b.terlambat, b.izin, b.sakit, b.alpa, b.tanpa_data, `${b.persen}%`]);
  });
  lebar(ws, [6, 16, 32, 9, 11, 8, 8, 8, 12, 13]);
  return { wb, namaFile: `rekap-bulanan-${slug(d.kelas.nama)}-${d.bulan}.xlsx` };
}

function templateSiswa() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Siswa');
  gayaKepala(ws.addRow(['NIS', 'NISN', 'Nama', 'JK', 'Kelas']));
  ws.addRow(['1001', '0012345678', 'Budi Santoso', 'L', 'X IPA 1']);
  ws.addRow(['1002', '', 'Sari Dewi', 'P', 'X IPA 1']);
  // Kolom NIS dan NISN dibuat berformat teks agar angka 0 di depan tidak hilang
  ws.getColumn(1).numFmt = '@';
  ws.getColumn(2).numFmt = '@';
  lebar(ws, [14, 16, 32, 6, 14]);
  return { wb, namaFile: 'template-siswa.xlsx' };
}

module.exports = { kirim, rekapHarian, rekapBulanan, templateSiswa };
