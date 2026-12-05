// Bantuan tanggal dan jam. Semua memakai zona waktu sekolah, bukan zona server.

// Tanggal dan jam sekarang di zona tertentu: { tanggal: '2026-12-07', jam: '07:05:30' }
function sekarangDi(zona, date = new Date()) {
  const bagian = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const p = Object.fromEntries(bagian.map((x) => [x.type, x.value]));
  return { tanggal: `${p.year}-${p.month}-${p.day}`, jam: `${p.hour}:${p.minute}:${p.second}` };
}

// '07:05' atau '07:05:30' -> jumlah detik sejak tengah malam
function detikDariJam(jam) {
  const [h, m, s = 0] = jam.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

const jamValid = (j) => typeof j === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(j);

function tanggalValid(t) {
  if (typeof t !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const d = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

const bulanValid = (b) => typeof b === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(b);

// '2026-12' -> { awal: '2026-12-01', akhir: '2026-12-31' }
function rentangBulan(bulan) {
  const [th, bl] = bulan.split('-').map(Number);
  const hari = new Date(Date.UTC(th, bl, 0)).getUTCDate();
  return { awal: `${bulan}-01`, akhir: `${bulan}-${String(hari).padStart(2, '0')}` };
}

function tambahHari(tanggal, n) {
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// '2026-12-07' -> 1 (Senin) ... 7 (Minggu)
function hariKe(tanggal) {
  const h = new Date(`${tanggal}T00:00:00Z`).getUTCDay();
  return h === 0 ? 7 : h;
}

module.exports = { sekarangDi, detikDariJam, jamValid, tanggalValid, bulanValid, rentangBulan, tambahHari, hariKe };
