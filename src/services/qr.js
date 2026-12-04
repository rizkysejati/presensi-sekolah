// Membuat gambar QR dari teks token
const QRCode = require('qrcode');

// Hasilnya berupa "data URL" gambar SVG, langsung bisa dipakai di <img src="...">
async function gambarQr(teks) {
  const svg = await QRCode.toString(teks, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

module.exports = { gambarQr };
