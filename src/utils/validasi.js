// Fungsi bantu kecil untuk memeriksa input

// Teks tidak kosong dan tidak lebih panjang dari "maks". Hasilnya sudah di-trim, atau null.
function teks(nilai, maks = 100) {
  if (typeof nilai !== 'string') return null;
  const t = nilai.trim();
  return t.length > 0 && t.length <= maks ? t : null;
}

// Angka bulat positif (boleh berupa teks "5"), atau null
function idAngka(nilai) {
  if (typeof nilai !== 'number' && typeof nilai !== 'string') return null;
  const n = Number(nilai);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// Angka dari input, atau NaN kalau kosong/bukan angka
function angka(nilai) {
  if (typeof nilai === 'number') return nilai;
  if (typeof nilai === 'string' && nilai.trim() !== '') return Number(nilai);
  return NaN;
}

// Mengenali jenis error database: 'unik' (data kembar) atau 'relasi' (masih dipakai data lain)
function jenisError(err) {
  if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') return 'unik';
  if (err && err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') return 'relasi';
  return null;
}

module.exports = { teks, idAngka, angka, jenisError };
