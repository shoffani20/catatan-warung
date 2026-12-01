# Catatan Warung

Aplikasi pencatatan penjualan **Warung Sunan Drajad** untuk HP Android. Bentuknya aplikasi web (PWA): cukup dibuka di Chrome lalu dipasang ke layar utama, dan tetap jalan tanpa internet.

Alamat: https://shoffani20.github.io/catatan-warung/

## Fitur
- **Jual**
  - Ringkasan hari ini (jumlah pembeli dan total) di bagian atas.
  - Kategori 🍽️ Makan di Tempat, 🥡 Bungkus Tanpa Nasi, 🍱 Bungkus Pakai Nasi, dengan harga berbeda per kategori.
  - Menu yang paling sering terjual (30 hari terakhir) otomatis di urutan atas.
  - **Tekan lama** menu untuk menandai HABIS hari ini; besok otomatis tersedia lagi.
  - Bayar **💵 Tunai** (dengan tombol uang cepat dan kembalian) atau **📱 QRIS** (menampilkan QRIS warung beserta totalnya).
  - Tombol **↩️ Batalkan** untuk penjualan terakhir (10 menit), pesanannya kembali ke belanjaan.
  - Pengingat kirim cadangan kalau lebih dari 7 hari.
- **Belanja**: catat uang keluar.
- **Hitung**: kalkulator tombol besar.
- **Rekap**: harian/bulanan, Tunai vs QRIS, grafik penjualan, jam ramai, per kategori, menu paling laku, dan tombol **💬 Kirim rekap ke WhatsApp**.
- **⚙️ Pengaturan**: ukuran tulisan (Normal/Besar/Sangat besar), daftar menu, cadangan data, catatan utang, status sinkron.

## Sinkron otomatis ke Google Sheets
Setiap penjualan dan pengeluaran otomatis dikirim ke Google Sheet tanpa tombol dan tanpa pemberitahuan. Kalau sedang offline, dikirim nanti saat ada internet. Pembatalan/penghapusan ditandai `DIHAPUS` di sheet.

Cara mengaktifkan (sekali saja):
1. Buat Google Sheet baru.
2. Ekstensi → Apps Script → tempel isi `google-apps-script.gs` → Simpan.
3. Terapkan → Penerapan baru → Aplikasi web. *Jalankan sebagai: Saya*, *Akses: Siapa saja*.
4. Salin URL yang berakhiran `/exec`, isi ke `SYNC_URL` di `app.js`, naikkan `VERSI` di `sw.js`, lalu push.

Catatan: karena repo ini publik, URL tersebut bisa dilihat orang. Orang lain secara teori bisa mengirim baris palsu ke sheet, tapi tidak bisa membaca isinya.

## Pintasan (pengganti widget)
Tekan lama ikon Warung di layar HP untuk pintasan Makan di Tempat, Tanpa Nasi, Pakai Nasi, Kalkulator. Pintasan bisa diseret ke layar utama.

## Data
Semua data tersimpan di HP (localStorage). Biasakan mengirim cadangan seminggu sekali dari Pengaturan.

## Mencoba di komputer
```
python -m http.server 8765
```
Lalu buka http://localhost:8765

## Memperbarui aplikasi
Setiap mengubah file, naikkan `VERSI` di `sw.js` supaya HP mengambil versi baru.
