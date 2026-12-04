// Layar scan: kamera, alat scan USB, atau ketik NIS/NISN
jalankan(async () => {
  const { isi } = await mulaiHalaman('scan', 'Scan presensi', ['admin', 'guru', 'petugas']);

  // [warna, judul, jenis bunyi] untuk tiap kemungkinan hasil
  const TAMPIL = {
    masuk: ['hijau', 'HADIR', 'sukses'],
    terlambat: ['kuning', 'TERLAMBAT', 'terlambat'],
    pulang: ['biru', 'PULANG', 'sukses'],
    sudah_masuk: ['abu', 'SUDAH ABSEN MASUK', 'gagal'],
    sudah_pulang: ['abu', 'SUDAH ABSEN PULANG', 'gagal'],
    ganda: ['abu', 'SCAN GANDA', 'gagal'],
    tidak_valid: ['merah', 'TIDAK DIKENAL', 'gagal'],
  };

  const panel = el('div', { className: 'hasil siap' }, el('div', { className: 'judul' }, 'Siap memindai'),
    el('div', { className: 'rinci' }, 'Arahkan kartu QR ke kamera atau alat scan'));
  const kode = el('input', { type: 'text', id: 'kode', autocomplete: 'off', placeholder: 'Scan dengan alat atau ketik NIS/NISN lalu Enter', 'aria-label': 'Kode scan, NIS, atau NISN' });
  const kamera = el('div', { id: 'kamera' });
  const info = el('p', { className: 'info' });
  const tombolKamera = el('button', { type: 'button', className: 'tombol' }, 'Nyalakan kamera');
  const badan = el('tbody');

  isi.append(
    el('div', { className: 'scan-grid' },
      el('section', { className: 'kartu' }, el('h2', {}, 'Hasil scan'), panel,
        el('div', { className: 'baris', style: 'margin-top:1rem' }, el('label', { htmlFor: 'kode' }, 'Alat scan USB atau NIS/NISN'), kode)),
      el('section', { className: 'kartu' }, el('h2', {}, 'Kamera'), kamera, info, tombolKamera)),
    el('section', { className: 'kartu' }, el('h2', {}, 'Scan terbaru hari ini'),
      el('div', { className: 'gulir' }, el('table', { className: 'tabel' },
        el('thead', {}, el('tr', {}, ['Nama', 'Kelas', 'Status', 'Masuk / pulang', 'Cara'].map((h) => el('th', {}, h)))), badan))));

  async function muatTerbaru() {
    const { data } = await api('/api/presensi/terbaru?limit=15');
    badan.replaceChildren(...(data.length
      ? data.map((t) => el('tr', {}, el('td', {}, t.nama), el('td', {}, t.kelas || '-'), el('td', {}, lencana(t.status)),
          el('td', {}, `${hhmm(t.jam_masuk)} / ${hhmm(t.jam_pulang)}`), el('td', {}, t.metode)))
      : [el('tr', {}, el('td', { colSpan: 5 }, 'Belum ada scan hari ini.'))]));
  }

  function tampilkan(h) {
    const [warna, judul, suara] = TAMPIL[h.hasil] || TAMPIL.tidak_valid;
    panel.className = `hasil ${warna}`;
    panel.replaceChildren(
      el('div', { className: 'judul' }, judul),
      h.siswa ? el('div', { className: 'nama' }, h.siswa.nama) : null,
      h.siswa ? el('div', { className: 'rinci' }, `${h.siswa.kelas || 'Tanpa kelas'} - NIS ${h.siswa.nis}`) : null,
      el('div', { className: 'rinci' }, h.pesan),
      h.jam ? el('div', { className: 'rinci' }, `Pukul ${h.jam}`) : null);
    bunyi(suara);
  }

  let sibuk = false;
  async function kirim(teks) {
    if (sibuk || !teks.trim()) return;
    sibuk = true;
    try {
      const res = await fetch('/api/presensi/scan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kode: teks.trim() }),
      });
      if (res.status === 401) { location.href = '/login.html'; return; }
      tampilkan(await res.json());
      await muatTerbaru();
    } catch {
      pesan('Tidak bisa terhubung ke server', true);
    } finally {
      sibuk = false;
    }
  }

  // Alat scan USB mengetik kode lalu menekan Enter
  kode.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const nilai = kode.value;
    kode.value = '';
    kirim(nilai);
  });
  kode.focus();

  // Kamera
  let pemindai = null;
  let kodeTerakhir = '';
  let waktuTerakhir = 0;
  if (typeof Html5Qrcode === 'undefined') {
    info.textContent = 'Library kamera belum terpasang (jalankan npm install). Pakai alat scan atau ketik NIS di samping.';
    tombolKamera.disabled = true;
  } else if (!window.isSecureContext) {
    info.textContent = 'Kamera hanya bisa dipakai lewat https atau http://localhost. Untuk HP, buka lewat alamat https.';
  }
  tombolKamera.addEventListener('click', () => jalankan(async () => {
    if (pemindai) {
      await pemindai.stop();
      pemindai.clear();
      pemindai = null;
      tombolKamera.textContent = 'Nyalakan kamera';
      return;
    }
    pemindai = new Html5Qrcode('kamera');
    try {
      await pemindai.start({ facingMode: 'environment' }, { fps: 10, qrbox: 240 }, (teks) => {
        // Kode yang sama tidak dikirim ulang dalam 3 detik
        const sekarang = Date.now();
        if (teks === kodeTerakhir && sekarang - waktuTerakhir < 3000) return;
        kodeTerakhir = teks;
        waktuTerakhir = sekarang;
        kirim(teks);
      }, () => {});
      tombolKamera.textContent = 'Matikan kamera';
    } catch {
      pemindai = null;
      pesan('Kamera tidak bisa dibuka. Cek izin kamera di browser dan pastikan memakai https atau localhost.', true);
    }
  }));

  await muatTerbaru();
});
