// Aturan data siswa: validasi input, token QR, dan impor massal
const crypto = require('crypto');
const { teks, idAngka, jenisError } = require('../utils/validasi');

// Token acak 24 karakter (144 bit), tidak bisa ditebak. Inilah isi QR siswa.
const buatToken = () => crypto.randomBytes(18).toString('base64url');

// Mengembalikan { nis, nisn, nama, jk, kelasId } atau { galat }
function periksaSiswa(db, body) {
  const b = body || {};
  const nis = teks(b.nis, 30);
  if (!nis || !/^[A-Za-z0-9.\-]+$/.test(nis)) {
    return { galat: 'NIS wajib diisi (huruf atau angka, tanpa spasi)' };
  }
  let nisn = null;
  if (b.nisn !== undefined && b.nisn !== null && b.nisn !== '') {
    nisn = teks(b.nisn, 10);
    if (!nisn || !/^\d{10}$/.test(nisn)) return { galat: 'NISN harus 10 angka' };
  }
  const nama = teks(b.nama, 100);
  if (!nama) return { galat: 'Nama siswa wajib diisi' };
  if (b.jenis_kelamin !== 'L' && b.jenis_kelamin !== 'P') {
    return { galat: 'Jenis kelamin harus L atau P' };
  }
  let kelasId = null;
  if (b.kelas_id !== undefined && b.kelas_id !== null && b.kelas_id !== '') {
    kelasId = idAngka(b.kelas_id);
    if (!kelasId || !db.prepare('SELECT 1 FROM kelas WHERE id = ?').get(kelasId)) {
      return { galat: 'Kelas tidak ditemukan' };
    }
  }
  return { nis, nisn, nama, jk: b.jenis_kelamin, kelasId };
}

function pesanKembar(err) {
  if (err.message.includes('siswa.nisn')) return 'NISN sudah dipakai siswa lain';
  if (err.message.includes('siswa.nis')) return 'NIS sudah dipakai siswa lain';
  return 'Data sudah ada';
}

// Memasukkan banyak siswa dari hasil baca Excel. Baris yang benar masuk, yang salah dilaporkan.
function imporBaris(db, baris) {
  const tahun = db.prepare('SELECT id FROM tahun_ajaran WHERE aktif = 1').get();
  const peta = new Map();
  if (tahun) {
    for (const k of db.prepare('SELECT id, nama FROM kelas WHERE tahun_ajaran_id = ?').all(tahun.id)) {
      peta.set(k.nama.toLowerCase(), k.id);
    }
  }
  const masuk = db.prepare(
    'INSERT INTO siswa (nis, nisn, nama, jenis_kelamin, kelas_id, qr_token) VALUES (?,?,?,?,?,?)'
  );
  const hasil = { berhasil: 0, gagal: [] };

  db.transaction(() => {
    for (const b of baris) {
      let kelasId = null;
      if (b.kelas) {
        kelasId = peta.get(b.kelas.toLowerCase());
        if (!kelasId) {
          hasil.gagal.push({
            baris: b.baris,
            pesan: tahun
              ? `Kelas "${b.kelas}" tidak ada di tahun ajaran berjalan`
              : 'Belum ada tahun ajaran berjalan. Atur dulu di menu Kelas',
          });
          continue;
        }
      }
      const d = periksaSiswa(db, {
        nis: b.nis, nisn: b.nisn || null, nama: b.nama, jenis_kelamin: b.jk, kelas_id: kelasId,
      });
      if (d.galat) {
        hasil.gagal.push({ baris: b.baris, pesan: d.galat });
        continue;
      }
      try {
        masuk.run(d.nis, d.nisn, d.nama, d.jk, d.kelasId, buatToken());
        hasil.berhasil += 1;
      } catch (err) {
        if (jenisError(err) !== 'unik') throw err;
        hasil.gagal.push({ baris: b.baris, pesan: pesanKembar(err) });
      }
    }
  })();
  return hasil;
}

module.exports = { buatToken, periksaSiswa, pesanKembar, imporBaris };
