/**
 * Catatan Warung — penerima sinkron otomatis ke Google Sheets.
 *
 * Cara pasang (sekali saja):
 * 1. Buat Google Sheet baru, misalnya "Penjualan Warung Sunan Drajad".
 * 2. Menu Ekstensi → Apps Script. Hapus isi editor, tempel seluruh isi file ini, lalu Simpan.
 * 3. Klik Terapkan (Deploy) → Penerapan baru (New deployment) → jenis: Aplikasi web (Web app).
 *      - Jalankan sebagai (Execute as): Saya (Me)
 *      - Siapa yang memiliki akses (Who has access): Siapa saja (Anyone)
 * 4. Klik Terapkan, izinkan akses, lalu salin "URL aplikasi web" (berakhiran /exec).
 * 5. Masukkan URL itu ke SYNC_URL di app.js.
 *
 * Setiap transaksi dari aplikasi menjadi satu baris di sheet "Transaksi".
 * Transaksi yang dihapus di aplikasi tidak dihapus dari sheet, hanya ditandai DIHAPUS.
 */

const NAMA_SHEET = 'Transaksi';
const JUDUL = ['ID', 'Tanggal', 'Jam', 'Jenis', 'Pembayaran', 'Rincian', 'Total', 'Catatan', 'Status'];

function doPost(e) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(20000);
  try {
    const isi = JSON.parse(e.postData.contents);
    const sheet = ambilSheet_();
    const barisAkhir = sheet.getLastRow();
    const ids = barisAkhir > 1 ? sheet.getRange(2, 1, barisAkhir - 1, 1).getValues().map(r => String(r[0])) : [];

    (isi.kejadian || []).forEach(k => {
      const posisi = ids.indexOf(String(k.id));
      if (k.aksi === 'hapus') {
        if (posisi >= 0) sheet.getRange(posisi + 2, 9).setValue('DIHAPUS');
        return;
      }
      if (posisi >= 0) return; // sudah tercatat (kiriman ulang)
      sheet.appendRow([k.id, k.tanggal, k.jam, k.jenis, k.metode, k.rincian, Number(k.total) || 0, k.catatan, 'OK']);
      ids.push(String(k.id));
    });
    return ContentService.createTextOutput('ok');
  } finally {
    kunci.releaseLock();
  }
}

function ambilSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(NAMA_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(NAMA_SHEET);
    sheet.appendRow(JUDUL);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, JUDUL.length).setFontWeight('bold').setBackground('#16a34a').setFontColor('#ffffff');
    sheet.getRange('G:G').setNumberFormat('"Rp "#,##0');
    sheet.getRange('B:C').setNumberFormat('@'); // tanggal & jam disimpan sebagai teks apa adanya
  }
  return sheet;
}
