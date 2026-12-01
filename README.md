# Catatan Warung

Aplikasi pencatatan penjualan warung untuk HP Android. Bentuknya aplikasi web (PWA): cukup dibuka di Chrome lalu dipasang ke layar utama, dan tetap jalan tanpa internet.

## Fitur
- **Jual** — ketuk barang untuk menambah ke belanjaan, hitung kembalian otomatis, simpan lunas atau sebagai utang.
- **Belanja** — catat uang keluar (kulakan, listrik, gas, dll).
- **Utang** — daftar pelanggan yang belum bayar, bayar sebagian atau lunas, beserta riwayatnya.
- **Rekap** — total penjualan, pengeluaran, dan selisihnya per hari atau per bulan, plus barang paling laku.
- **⚙️ Pengaturan** — daftar barang dan harga, serta cadangan data (kirim ke WhatsApp/Drive, simpan, pulihkan).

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
