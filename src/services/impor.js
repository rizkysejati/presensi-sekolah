// Membaca file Excel (.xlsx) berisi daftar siswa
const ExcelJS = require('exceljs');

const MAKS_BARIS = 2000;
// Nama judul kolom yang dikenali (huruf besar/kecil tidak berpengaruh)
const ALIAS = {
  nis: ['nis'],
  nisn: ['nisn'],
  nama: ['nama', 'nama siswa', 'nama lengkap'],
  jk: ['jk', 'l/p', 'jenis kelamin', 'jenis_kelamin', 'gender'],
  kelas: ['kelas'],
};

// Isi sel Excel bisa berupa angka, teks, rumus, atau teks berformat. Semuanya dijadikan teks.
function nilaiSel(sel) {
  let v = sel.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) v = v.richText.map((r) => r.text).join('');
    else if (v.result !== undefined) v = v.result;
    else if (v.text !== undefined) v = v.text;
    else return '';
  }
  return String(v).trim();
}

function normalJk(teks) {
  const t = teks.toLowerCase();
  if (['l', 'lk', 'laki-laki', 'laki laki', 'laki', 'pria'].includes(t)) return 'L';
  if (['p', 'pr', 'perempuan', 'wanita'].includes(t)) return 'P';
  return '';
}

// Hasil: { baris: [...] } atau { galat: 'pesan' }
async function bacaExcel(buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    return { galat: 'File tidak bisa dibaca. Pastikan formatnya .xlsx' };
  }
  const ws = wb.worksheets[0];
  if (!ws) return { galat: 'File Excel kosong' };

  const kolom = {};
  ws.getRow(1).eachCell((sel, no) => {
    const nama = nilaiSel(sel).toLowerCase();
    for (const [kunci, daftar] of Object.entries(ALIAS)) {
      if (daftar.includes(nama)) kolom[kunci] = no;
    }
  });
  if (!kolom.nis || !kolom.nama || !kolom.jk) {
    return { galat: 'Baris pertama harus berisi judul kolom: NIS, Nama, JK (boleh ditambah NISN dan Kelas)' };
  }
  if (ws.rowCount > MAKS_BARIS + 1) return { galat: `Maksimal ${MAKS_BARIS} baris per file` };

  const baris = [];
  for (let r = 2; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const ambil = (k) => (kolom[k] ? nilaiSel(row.getCell(kolom[k])) : '');
    const nis = ambil('nis');
    const nama = ambil('nama');
    if (!nis && !nama) continue; // baris kosong
    let nisn = ambil('nisn');
    if (/^\d{1,9}$/.test(nisn)) nisn = nisn.padStart(10, '0'); // Excel sering membuang angka 0 di depan
    baris.push({ baris: r, nis, nisn, nama, jk: normalJk(ambil('jk')), kelas: ambil('kelas') });
  }
  if (baris.length === 0) return { galat: 'Tidak ada data siswa di file ini' };
  return { baris };
}

module.exports = { bacaExcel };
