# Catatan Warung

Aplikasi pencatatan penjualan warung untuk HP Android. Bentuknya aplikasi web (PWA): cukup dibuka di Chrome lalu dipasang ke layar utama, dan tetap jalan tanpa internet.

## Fitur
- **Jual** — pilih kategori (🍽️ Makan di Tempat, 🥡 Bungkus Tanpa Nasi, 🍱 Bungkus Pakai Nasi), ketuk barang, hitung kembalian otomatis. Satu pembeli boleh campur beberapa kategori.
- **Belanja** — catat uang keluar (kulakan, listrik, gas, dll).
- **Hitung** — kalkulator tombol besar; hasilnya bisa langsung dimasukkan ke belanjaan.
- **Rekap** — total penjualan, pengeluaran, dan selisihnya per hari atau per bulan, rincian per kategori, plus barang paling laku.
- **⚙️ Pengaturan** — daftar barang dan harga, cadangan data, dan catatan utang pelanggan.

## Pintasan (pengganti widget)
Setelah dipasang, **tekan lama ikon Warung** di layar HP untuk memunculkan pintasan: Makan di Tempat, Tanpa Nasi, Pakai Nasi, Kalkulator. Pintasan itu bisa diseret ke layar utama sehingga jadi ikon sendiri.
Widget Android yang sesungguhnya hanya bisa dibuat dengan aplikasi Android asli, bukan aplikasi web.

Semua data tersimpan **hanya di HP** (localStorage). Biasakan membuat cadangan seminggu sekali.

## Mencoba di komputer
```
python -m http.server 8765
```
Lalu buka http://localhost:8765

## Memasang di HP orang tua
Agar bisa dipasang dan jalan offline, aplikasi harus dibuka lewat alamat **https**. Cara termudah: GitHub Pages.
1. Unggah folder ini ke repository GitHub baru.
2. Settings → Pages → Branch `main`, folder `/ (root)` → Save.
3. Buka alamat `https://<username>.github.io/<nama-repo>/` di Chrome HP.
4. Menu ⋮ → **Tambahkan ke layar utama / Instal aplikasi**.

Setelah terpasang, ikon "Warung" muncul di layar HP dan bisa dipakai tanpa internet.

## Memperbarui aplikasi
Setiap mengubah file, naikkan `VERSI` di `sw.js` (misalnya `warung-v2`) supaya HP mengambil versi baru.
