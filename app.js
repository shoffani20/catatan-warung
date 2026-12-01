/* Catatan Warung — pencatatan penjualan sederhana, semua data tersimpan di HP (localStorage). */
'use strict';

const KUNCI = 'catatanWarung.v1';

// Alamat Google Apps Script (Web App) untuk sinkron otomatis ke Google Sheets.
// Kosong = sinkron mati. Lihat google-apps-script.gs dan README.
const SYNC_URL = 'https://script.google.com/macros/s/AKfycbwQC_ePp2gOiBGlG6xApeEv2oEirXs47uutLLUc1vjBjct5tOujXPbEndyVXode71t3/exec';

// ---------- Data ----------
function rapikanData(d) {
  return {
    barang: d.barang || [], transaksi: d.transaksi || [], utang: d.utang || [],
    backupTerakhir: d.backupTerakhir || null,
    pengaturan: Object.assign({ ukuran: 'normal' }, d.pengaturan || {}),
  };
}
function muatData() {
  try {
    const d = JSON.parse(localStorage.getItem(KUNCI));
    if (d && Array.isArray(d.barang)) return rapikanData(d);
  } catch (e) { /* data rusak: mulai baru */ }
  return rapikanData({});
}
let data = muatData();
function simpan() { localStorage.setItem(KUNCI, JSON.stringify(data)); }

// ---------- Ukuran tulisan ----------
const UKURAN = { normal: { nama: 'Normal', px: 19 }, besar: { nama: 'Besar', px: 22 }, sangat: { nama: 'Sangat besar', px: 25 } };
function terapkanUkuran() { document.documentElement.style.fontSize = (UKURAN[data.pengaturan.ukuran] || UKURAN.normal).px + 'px'; }
terapkanUkuran();

const idBaru = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- Utilitas ----------
const rp = n => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID');
const angka = s => parseInt(String(s || '').replace(/\D/g, ''), 10) || 0;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const kunciHari = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const kunciBulan = t => kunciHari(t).slice(0, 7);
const jam = t => { const d = new Date(t); return `${pad(d.getHours())}.${pad(d.getMinutes())}`; };
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function tanggalPanjang(kunci) {
  const [y, m, d] = kunci.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${NAMA_HARI[dt.getDay()]}, ${d} ${NAMA_BULAN[m - 1]} ${y}`;
}
function bulanPanjang(kunci) { const [y, m] = kunci.split('-').map(Number); return `${NAMA_BULAN[m - 1]} ${y}`; }
const namaKunci = s => s.trim().toLowerCase();

const $ = sel => document.querySelector(sel);
const layar = $('#layar');

function toast(pesan) {
  const t = $('#toast');
  t.textContent = pesan;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2200);
}

// Input uang: otomatis diberi titik ribuan saat diketik
document.addEventListener('input', e => {
  if (e.target.classList && e.target.classList.contains('uang')) {
    const n = angka(e.target.value);
    e.target.value = n ? n.toLocaleString('id-ID') : '';
  }
});

// ---------- Modal ----------
function bukaModal(html, setelahBuka) {
  tutupModal();
  const latar = document.createElement('div');
  latar.className = 'modal-latar';
  latar.innerHTML = `<div class="modal">${html}<button class="tombol garis" data-tutup>Tutup</button></div>`;
  latar.addEventListener('click', e => { if (e.target === latar || e.target.hasAttribute('data-tutup')) tutupModal(); });
  document.body.appendChild(latar);
  if (setelahBuka) setelahBuka(latar);
  const fokus = latar.querySelector('[autofocus]');
  if (fokus) setTimeout(() => fokus.focus(), 50);
}
function tutupModal() { document.querySelectorAll('.modal-latar').forEach(m => m.remove()); }

// ---------- Sinkron otomatis ke Google Sheets ----------
// Setiap transaksi masuk antrian lalu dikirim diam-diam. Kalau offline, dikirim nanti.
const KUNCI_ANTRIAN = 'catatanWarung.antrian';
const NAMA_METODE = { tunai: 'Tunai', qris: 'QRIS' };
let sedangKirim = false;

function bacaAntrian() { try { return JSON.parse(localStorage.getItem(KUNCI_ANTRIAN)) || []; } catch (e) { return []; } }
function simpanAntrian(a) { localStorage.setItem(KUNCI_ANTRIAN, JSON.stringify(a)); }

function catatSinkron(aksi, t) {
  if (!SYNC_URL) return;
  const d = new Date(t.waktu);
  const antrian = bacaAntrian();
  antrian.push({
    aksi, id: t.id,
    tanggal: kunciHari(t.waktu), jam: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    jenis: t.jenis === 'jual' ? 'Penjualan' : 'Pengeluaran',
    metode: t.jenis === 'jual' ? NAMA_METODE[t.metode || 'tunai'] : '',
    rincian: t.item.map(i => `${i.kategori ? infoKategori(i.kategori).nama + ': ' : ''}${i.nama} x${i.qty}`).join(', '),
    total: t.total, catatan: t.catatan || '',
  });
  simpanAntrian(antrian);
  kirimAntrian();
}

async function kirimAntrian() {
  if (!SYNC_URL || sedangKirim || !navigator.onLine) return;
  const antrian = bacaAntrian();
  if (!antrian.length) return;
  sedangKirim = true;
  let berhasil = false;
  try {
    // text/plain + no-cors: tanpa preflight, cocok untuk Apps Script. Server menolak ID ganda, jadi kirim ulang aman.
    await fetch(SYNC_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ kejadian: antrian }) });
    const sisa = bacaAntrian().slice(antrian.length); // yang masuk selama pengiriman tetap disimpan
    simpanAntrian(sisa);
    berhasil = true;
  } catch (e) { /* offline / gagal: coba lagi nanti */ }
  sedangKirim = false;
  if (berhasil && bacaAntrian().length) kirimAntrian(); // kirim yang masuk selama pengiriman tadi
}
window.addEventListener('online', kirimAntrian);
setInterval(kirimAntrian, 60000);

// ---------- Cadangan ----------
function fileCadangan() {
  const isi = JSON.stringify({ aplikasi: 'catatan-warung', versi: 1, dibuat: new Date().toISOString(), ...data, backupTerakhir: undefined });
  return new File([isi], `cadangan-warung-${kunciHari(Date.now())}.json`, { type: 'application/json' });
}
const hariSejakBackup = () => data.backupTerakhir ? Math.floor((Date.now() - data.backupTerakhir) / 86400000) : null;
async function kirimCadangan(segarkan) {
  const f = fileCadangan();
  if (!navigator.canShare || !navigator.canShare({ files: [f] })) return toast('HP ini tidak bisa mengirim file, pakai "Simpan cadangan ke HP" di Pengaturan');
  try {
    await navigator.share({ files: [f], title: 'Cadangan Catatan Warung' });
    data.backupTerakhir = Date.now(); simpan(); toast('Cadangan terkirim'); segarkan && segarkan();
  } catch (e) { /* dibatalkan */ }
}

// ---------- Navigasi ----------
let tab = 'jual';
const JUDUL = { jual: 'Jual', belanja: 'Belanja / Pengeluaran', kalkulator: 'Kalkulator', utang: 'Catatan Utang', rekap: 'Rekap', pengaturan: 'Pengaturan' };

function gantiTab(t) {
  tab = t;
  tutupModal();
  document.querySelectorAll('nav.bawah button').forEach(b => b.classList.toggle('aktif', b.dataset.tab === t));
  $('#judul').textContent = JUDUL[t];
  tampilkan();
  window.scrollTo(0, 0);
}
document.querySelectorAll('nav.bawah button').forEach(b => b.addEventListener('click', () => gantiTab(b.dataset.tab)));
$('#btnPengaturan').addEventListener('click', () => gantiTab('pengaturan'));

function tampilkan() {
  ({ jual: layarJual, belanja: layarBelanja, kalkulator: layarKalkulator, utang: layarUtang, rekap: layarRekap, pengaturan: layarPengaturan })[tab]();
}

// ================= JUAL =================
let keranjang = []; // {kunci, nama, harga, qty}
let cari = '';

const KATEGORI = [
  { id: 'tempat', nama: 'Makan di Tempat', ikon: '🍽️', warna: '#16a34a' },
  { id: 'tanpa', nama: 'Bungkus Tanpa Nasi', ikon: '🥡', warna: '#2563eb' },
  { id: 'nasi', nama: 'Bungkus Pakai Nasi', ikon: '🍱', warna: '#ea580c' },
];
const infoKategori = id => KATEGORI.find(k => k.id === id) || { id: 'lain', nama: 'Lainnya', ikon: '📦', warna: '#6b6b6b' };
let kategoriAktif = 'tempat';

function tambahKeKeranjang(nama, harga) {
  const k = kategoriAktif + '|' + namaKunci(nama) + '|' + harga;
  const ada = keranjang.find(i => i.kunci === k);
  if (ada) ada.qty++;
  else keranjang.push({ kunci: k, nama, harga, qty: 1, kategori: kategoriAktif });
}
const totalKeranjang = () => keranjang.reduce((s, i) => s + i.harga * i.qty, 0);

// Harga menu sesuai kategori. Barang lama (satu harga) dipakai untuk semua kategori.
const hargaBarang = (b, kat) => (b.hargaKat && b.hargaKat[kat]) || b.harga;

// Baca 3 isian harga; yang kosong disamakan dengan harga terisi di atasnya.
function bacaHargaKat(root, awalan) {
  const isi = {};
  KATEGORI.forEach(k => { isi[k.id] = angka(root.querySelector(`#${awalan}-${k.id}`).value); });
  let terakhir = KATEGORI.map(k => isi[k.id]).find(n => n > 0) || 0;
  if (!terakhir) return null;
  KATEGORI.forEach(k => { if (isi[k.id]) terakhir = isi[k.id]; else isi[k.id] = terakhir; });
  return isi;
}
const isianHargaKat = (awalan, b) => `
  <div class="harga-kat">
    ${KATEGORI.map(k => `
      <label for="${awalan}-${k.id}" style="color:${k.warna}">${k.ikon} ${k.nama}</label>
      <input id="${awalan}-${k.id}" class="uang" inputmode="numeric" placeholder="contoh: 12.000"
        value="${b ? hargaBarang(b, k.id).toLocaleString('id-ID') : ''}">`).join('')}
  </div>
  <p class="catatan-kecil">Kosongkan kalau harganya sama dengan yang di atas.</p>`;

// Menu yang sedang habis: berlaku untuk hari ini saja, besok otomatis tersedia lagi.
const sedangHabis = b => b.habis === kunciHari(Date.now());
function aturHabis(b, habis) {
  b.habis = habis ? kunciHari(Date.now()) : null;
  simpan();
  toast(habis ? `${b.nama} ditandai HABIS hari ini` : `${b.nama} tersedia lagi`);
}

// Seberapa sering tiap menu terjual dalam 30 hari terakhir (untuk urutan favorit).
function hitungFavorit() {
  const batas = Date.now() - 30 * 86400000;
  const n = new Map();
  data.transaksi.forEach(t => {
    if (t.jenis !== 'jual' || t.waktu < batas) return;
    t.item.forEach(i => { const k = namaKunci(i.nama); n.set(k, (n.get(k) || 0) + i.qty); });
  });
  return n;
}

let idTerakhir = null; // transaksi terakhir yang disimpan, untuk tombol Batalkan

function layarJual() {
  const fav = hitungFavorit();
  const barang = data.barang
    .filter(b => !cari || b.nama.toLowerCase().includes(cari.toLowerCase()))
    .sort((a, b) => (sedangHabis(a) - sedangHabis(b)) || ((fav.get(namaKunci(b.nama)) || 0) - (fav.get(namaKunci(a.nama)) || 0)) || a.nama.localeCompare(b.nama, 'id'));
  const qtyDi = id => { const b = data.barang.find(x => x.id === id); const i = b && keranjang.find(k => k.kunci === kategoriAktif + '|' + namaKunci(b.nama) + '|' + hargaBarang(b, kategoriAktif)); return i ? i.qty : 0; };
  const total = totalKeranjang();
  const kat = infoKategori(kategoriAktif);
  const grupKeranjang = KATEGORI.map(k => ({ k, isi: keranjang.map((i, idx) => ({ i, idx })).filter(x => x.i.kategori === k.id) })).filter(g => g.isi.length);

  // Ringkasan hari ini
  const hariIni = kunciHari(Date.now());
  const jualHariIni = data.transaksi.filter(t => t.jenis === 'jual' && kunciHari(t.waktu) === hariIni);
  const totHariIni = jualHariIni.reduce((s, t) => s + t.total, 0);

  // Transaksi terakhir (bisa dibatalkan selama 10 menit)
  const terakhir = idTerakhir && data.transaksi.find(t => t.id === idTerakhir && Date.now() - t.waktu < 600000);

  // Pengingat cadangan
  const hsb = hariSejakBackup();
  const perluCadangan = data.transaksi.length >= 10 && (hsb === null || hsb > 7);

  layar.innerHTML = `
    <div class="ringkas-hari">
      <span>📅 Hari ini</span>
      <b>${jualHariIni.length} pembeli</b>
      <b class="uangnya">${rp(totHariIni)}</b>
    </div>

    ${terakhir ? `
      <div class="pita pita-hijau">
        <span>✅ Tersimpan ${rp(terakhir.total)} · ${NAMA_METODE[terakhir.metode || 'tunai']}</span>
        <button id="batalkanTerakhir">↩️ Batalkan</button>
      </div>` : ''}

    ${perluCadangan ? `
      <div class="pita pita-kuning">
        <span>⚠️ ${hsb === null ? 'Data belum pernah dicadangkan' : `Sudah ${hsb} hari belum kirim cadangan`}</span>
        <button id="ingatCadangan">📤 Kirim</button>
      </div>` : ''}

    <div class="kategori">
      ${KATEGORI.map(k => `<button data-kat="${k.id}" class="${k.id === kategoriAktif ? 'aktif' : ''}" style="--warna:${k.warna}"><span>${k.ikon}</span>${k.nama}</button>`).join('')}
    </div>
    <p class="petunjuk" style="color:${kat.warna}">Sekarang mencatat: <b>${kat.ikon} ${kat.nama}</b></p>
    ${data.barang.length === 0 ? `
      <div class="kartu">
        <b>Belum ada daftar menu.</b>
        <p style="margin:6px 0 0">Tambahkan menu dan harganya dulu supaya tinggal ketuk saat menjual. Atau pakai tombol "Nominal bebas" di bawah.</p>
        <button class="tombol garis" id="keBarang">➕ Tambah daftar menu</button>
      </div>` : `
      ${data.barang.length > 8 ? `<input id="cari" placeholder="🔍 Cari menu..." value="${esc(cari)}" style="margin-bottom:10px">` : ''}
      <div class="grid-barang">
        ${barang.map(b => {
          const q = qtyDi(b.id);
          const habis = sedangHabis(b);
          return `<button class="barang ${habis ? 'habis' : ''}" data-id="${b.id}">${q ? `<span class="jumlah">${q}</span>` : ''}${habis ? '<span class="cap-habis">HABIS</span>' : ''}<b>${esc(b.nama)}</b><small style="--warna:${kat.warna}">${rp(hargaBarang(b, kategoriAktif))}</small></button>`;
        }).join('') || '<p class="kosong">Menu tidak ditemukan.</p>'}
      </div>
      <p class="catatan-kecil" style="text-align:center">Tekan lama menu untuk menandai habis / tersedia lagi.</p>`}

    <button class="tombol garis tombol-kecil" id="nominalBebas">✏️ Nominal bebas / barang lain</button>

    <div class="kartu" style="margin-top:14px">
      <h2>Belanjaan pembeli</h2>
      ${keranjang.length === 0 ? '<p class="kosong">Ketuk menu di atas untuk menambahkan.</p>' : `
        ${grupKeranjang.map(g => `
        <div class="grup-kat" style="color:${g.k.warna}">${g.k.ikon} ${g.k.nama}</div>
        <ul class="daftar">
          ${g.isi.map(({ i, idx }) => `
            <li>
              <div class="info"><b>${esc(i.nama)}</b><small>${rp(i.harga)} × ${i.qty} = ${rp(i.harga * i.qty)}</small></div>
              <div class="qty"><button data-kurang="${idx}">−</button><span>${i.qty}</span><button data-tambah="${idx}">+</button></div>
            </li>`).join('')}
        </ul>`).join('')}
        <div class="total"><span>TOTAL</span><span class="angka">${rp(total)}</span></div>
        <label for="dibayar">Uang dari pembeli</label>
        <input id="dibayar" class="uang" inputmode="numeric" placeholder="contoh: 50.000">
        <div class="uang-cepat">
          ${[50000, 100000, 150000, 200000].map(n => `<button data-uang="${n}">${n.toLocaleString('id-ID')}</button>`).join('')}
        </div>
        <div class="kembalian" id="kembalian"></div>
        <div class="baris-tombol">
          <button class="tombol" id="bayarTunai">💵 Tunai</button>
          <button class="tombol biru" id="bayarQris">📱 QRIS</button>
        </div>
        <button class="tombol garis" id="batal" style="border-color:var(--merah);color:var(--merah)">Kosongkan</button>`}
    </div>`;

  layar.querySelectorAll('[data-kat]').forEach(el => el.onclick = () => { kategoriAktif = el.dataset.kat; layarJual(); });

  const keBarang = $('#keBarang');
  if (keBarang) keBarang.onclick = () => gantiTab('pengaturan');

  const inCari = $('#cari');
  if (inCari) inCari.oninput = () => { cari = inCari.value; const pos = inCari.selectionStart; layarJual(); const n = $('#cari'); n.focus(); n.setSelectionRange(pos, pos); };

  // Ketuk = tambah; tekan lama = tandai habis / tersedia
  layar.querySelectorAll('.barang').forEach(el => {
    const b = data.barang.find(x => x.id === el.dataset.id);
    let timer = null, tekanLama = false;
    const mulai = () => { tekanLama = false; timer = setTimeout(() => {
      tekanLama = true;
      if (navigator.vibrate) navigator.vibrate(40);
      const habis = sedangHabis(b);
      if (confirm(habis ? `${b.nama} sudah ada lagi?` : `Tandai ${b.nama} HABIS untuk hari ini?`)) { aturHabis(b, !habis); layarJual(); }
    }, 600); };
    const henti = () => clearTimeout(timer);
    el.addEventListener('pointerdown', mulai);
    el.addEventListener('pointerup', henti);
    el.addEventListener('pointerleave', henti);
    el.addEventListener('pointercancel', henti);
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.onclick = () => {
      if (tekanLama) return;
      if (sedangHabis(b)) return toast(`${b.nama} sedang habis`);
      tambahKeKeranjang(b.nama, hargaBarang(b, kategoriAktif));
      layarJual();
    };
  });
  layar.querySelectorAll('[data-tambah]').forEach(el => el.onclick = () => { keranjang[el.dataset.tambah].qty++; layarJual(); });
  layar.querySelectorAll('[data-kurang]').forEach(el => el.onclick = () => {
    const i = keranjang[el.dataset.kurang];
    i.qty--; if (i.qty <= 0) keranjang.splice(el.dataset.kurang, 1);
    layarJual();
  });

  $('#nominalBebas').onclick = () => bukaModal(`
    <h3>Nominal bebas</h3>
    <label for="mNama">Nama barang (boleh dikosongkan)</label>
    <input id="mNama" placeholder="contoh: Kerupuk">
    <label for="mHarga">Harga</label>
    <input id="mHarga" class="uang" inputmode="numeric" placeholder="contoh: 22.000" autofocus>
    <button class="tombol" id="mTambah">Tambahkan</button>`, m => {
    m.querySelector('#mTambah').onclick = () => {
      const harga = angka(m.querySelector('#mHarga').value);
      if (!harga) return toast('Isi harganya dulu');
      tambahKeKeranjang(m.querySelector('#mNama').value.trim() || 'Lain-lain', harga);
      tutupModal(); layarJual();
    };
  });

  const dibayar = $('#dibayar');
  if (dibayar) dibayar.addEventListener('input', () => {
    const uang = angka(dibayar.value);
    const el = $('#kembalian');
    if (!uang) el.textContent = '';
    else if (uang < total) { el.textContent = `Kurang ${rp(total - uang)}`; el.style.color = 'var(--merah)'; }
    else { el.textContent = `Kembalian: ${rp(uang - total)}`; el.style.color = 'var(--hijau)'; }
  });
  layar.querySelectorAll('[data-uang]').forEach(b => b.onclick = () => {
    dibayar.value = b.dataset.uang;
    dibayar.dispatchEvent(new Event('input', { bubbles: true }));
    layar.querySelectorAll('[data-uang]').forEach(x => x.classList.toggle('aktif', x === b));
  });

  const tunai = $('#bayarTunai');
  if (tunai) tunai.onclick = () => simpanPenjualan('tunai');
  const qris = $('#bayarQris');
  if (qris) qris.onclick = () => tampilkanQris(total);
  const batal = $('#batal');
  if (batal) batal.onclick = () => { if (confirm('Kosongkan belanjaan ini?')) { keranjang = []; layarJual(); } };

  const btnBatalkan = $('#batalkanTerakhir');
  if (btnBatalkan) btnBatalkan.onclick = () => {
    if (!confirm(`Batalkan penjualan ${rp(terakhir.total)}? Pesanannya dikembalikan ke belanjaan.`)) return;
    hapusTransaksi(terakhir);
    keranjang = terakhir.item.map(i => ({ ...i, kategori: i.kategori || kategoriAktif, kunci: (i.kategori || kategoriAktif) + '|' + namaKunci(i.nama) + '|' + i.harga }));
    idTerakhir = null;
    toast('Penjualan dibatalkan'); layarJual();
  };
  const btnCadangan = $('#ingatCadangan');
  if (btnCadangan) btnCadangan.onclick = () => kirimCadangan(layarJual);
}

function daftarPelanggan() {
  const peta = new Map();
  data.utang.forEach(u => { const k = namaKunci(u.pelanggan); if (!peta.has(k)) peta.set(k, u.pelanggan); });
  return [...peta.values()].sort((a, b) => a.localeCompare(b, 'id'));
}

// Layar QRIS untuk dipindai pembeli
function tampilkanQris(total) {
  bukaModal(`
    <div class="qris-wadah">
      <p class="qris-label">Total yang harus dibayar</p>
      <p class="qris-total">${rp(total)}</p>
      <img src="qris.png" alt="QRIS WR Sunan Drajad - Food" class="qris-gambar">
      <p class="catatan-kecil">Minta pembeli memindai, lalu ketik nominal <b>${rp(total)}</b>. Cek notifikasi uang masuk sebelum menekan tombol di bawah.</p>
      <button class="tombol biru" id="qrisLunas">✅ Sudah dibayar</button>
    </div>`, m => {
    m.querySelector('#qrisLunas').onclick = () => { tutupModal(); simpanPenjualan('qris'); };
  });
}

function simpanPenjualan(metode) {
  if (!keranjang.length) return;
  const t = {
    id: idBaru(), waktu: Date.now(), jenis: 'jual', metode,
    item: keranjang.map(({ nama, harga, qty, kategori }) => ({ nama, harga, qty, kategori })),
    total: totalKeranjang(),
  };
  data.transaksi.push(t);
  simpan();
  catatSinkron('tambah', t);
  keranjang = [];
  idTerakhir = t.id;
  toast(`Penjualan ${rp(t.total)} tersimpan ✅`);
  layarJual();
  window.scrollTo(0, 0);
}

function hapusTransaksi(t) {
  data.transaksi = data.transaksi.filter(x => x.id !== t.id);
  data.utang = data.utang.filter(u => u.transaksiId !== t.id); // utang dari penjualan ini ikut terhapus
  simpan();
  catatSinkron('hapus', t);
}

// ================= BELANJA / PENGELUARAN =================
const CONTOH_KELUAR = ['Kulakan barang', 'Listrik', 'Gas', 'Plastik', 'Transport'];

function layarBelanja() {
  const hariIni = kunciHari(Date.now());
  const list = data.transaksi.filter(t => t.jenis === 'keluar' && kunciHari(t.waktu) === hariIni).sort((a, b) => b.waktu - a.waktu);
  layar.innerHTML = `
    <div class="kartu">
      <h2>Catat uang keluar (modal / kulakan / biaya)</h2>
      <label for="kNominal">Jumlah uang</label>
      <input id="kNominal" class="uang" inputmode="numeric" placeholder="contoh: 300.000">
      <label for="kKet">Untuk apa?</label>
      <input id="kKet" list="dlKeluar" placeholder="contoh: Kulakan ke pasar">
      <datalist id="dlKeluar">${CONTOH_KELUAR.map(c => `<option value="${c}">`).join('')}</datalist>
      <button class="tombol merah" id="kSimpan">Simpan pengeluaran</button>
    </div>
    <div class="kartu">
      <h2>Pengeluaran hari ini</h2>
      ${list.length ? `<ul class="daftar">${list.map(t => `
        <li><div class="info"><b>${esc(t.catatan || 'Pengeluaran')}</b><small>${jam(t.waktu)}</small></div>
        <span class="nominal minus">${rp(t.total)}</span>
        <button class="hapus" data-hapus="${t.id}" aria-label="Hapus">🗑️</button></li>`).join('')}</ul>
        <div class="total"><span>Total</span><span class="nominal minus">${rp(list.reduce((s, t) => s + t.total, 0))}</span></div>`
        : '<p class="kosong">Belum ada pengeluaran hari ini.</p>'}
    </div>`;

  $('#kSimpan').onclick = () => {
    const n = angka($('#kNominal').value);
    if (!n) return toast('Isi jumlah uangnya dulu');
    const t = { id: idBaru(), waktu: Date.now(), jenis: 'keluar', item: [], total: n, catatan: $('#kKet').value.trim() || 'Pengeluaran' };
    data.transaksi.push(t);
    simpan(); catatSinkron('tambah', t); toast('Pengeluaran tersimpan'); layarBelanja();
  };
  pasangHapus(layarBelanja);
}

// ================= UTANG =================
function saldoUtang() {
  const peta = new Map();
  data.utang.forEach(u => {
    const k = namaKunci(u.pelanggan);
    const p = peta.get(k) || { nama: u.pelanggan, saldo: 0, terakhir: 0 };
    p.saldo += u.nominal; p.terakhir = Math.max(p.terakhir, u.waktu);
    peta.set(k, p);
  });
  return [...peta.values()];
}

function layarUtang() {
  const semua = saldoUtang();
  const belum = semua.filter(p => p.saldo > 0).sort((a, b) => b.saldo - a.saldo);
  const lunas = semua.filter(p => p.saldo <= 0).sort((a, b) => b.terakhir - a.terakhir);
  const total = belum.reduce((s, p) => s + p.saldo, 0);

  layar.innerHTML = `
    <div class="ringkas"><div class="kotak besar"><small>Total utang belum dibayar</small><b>${rp(total)}</b></div></div>
    <button class="tombol oranye" id="uBaru" style="margin-bottom:14px">➕ Catat utang baru</button>
    <div class="kartu">
      <h2>Belum lunas — ketuk nama untuk bayar</h2>
      ${belum.length ? `<ul class="daftar">${belum.map(p => `
        <li data-pelanggan="${esc(p.nama)}" style="cursor:pointer">
          <div class="info"><b>${esc(p.nama)}</b><small>Terakhir: ${tanggalPanjang(kunciHari(p.terakhir))}</small></div>
          <span class="nominal minus">${rp(p.saldo)}</span></li>`).join('')}</ul>`
        : '<p class="kosong">Tidak ada utang. 👍</p>'}
    </div>
    ${lunas.length ? `<div class="kartu"><h2>Sudah lunas</h2><ul class="daftar">${lunas.map(p => `
      <li data-pelanggan="${esc(p.nama)}" style="cursor:pointer"><div class="info"><b>${esc(p.nama)}</b></div><span class="nominal plus">Lunas</span></li>`).join('')}</ul></div>` : ''}`;

  $('#uBaru').onclick = () => bukaModal(`
    <h3>Catat utang baru</h3>
    <label for="mPel">Nama pelanggan</label>
    <input id="mPel" list="dlPel2" placeholder="contoh: Pak Budi" autocomplete="off" autofocus>
    <datalist id="dlPel2">${daftarPelanggan().map(p => `<option value="${esc(p)}">`).join('')}</datalist>
    <label for="mNom">Jumlah utang</label>
    <input id="mNom" class="uang" inputmode="numeric" placeholder="contoh: 25.000">
    <label for="mCat">Keterangan (boleh kosong)</label>
    <input id="mCat" placeholder="contoh: Rokok + kopi">
    <p style="color:var(--abu);font-size:0.9rem">Catatan: ini hanya mencatat utang, tidak dihitung sebagai penjualan. Kalau dari belanjaan, lebih baik pakai tombol "Utang" di menu Jual.</p>
    <button class="tombol oranye" id="mSimpan">Simpan</button>`, m => {
    m.querySelector('#mSimpan').onclick = () => {
      const nama = m.querySelector('#mPel').value.trim();
      const n = angka(m.querySelector('#mNom').value);
      if (!nama || !n) return toast('Isi nama dan jumlahnya');
      data.utang.push({ id: idBaru(), waktu: Date.now(), pelanggan: nama, nominal: n, catatan: m.querySelector('#mCat').value.trim() });
      simpan(); tutupModal(); toast('Utang tercatat'); layarUtang();
    };
  });

  layar.querySelectorAll('[data-pelanggan]').forEach(el => el.onclick = () => detailUtang(el.dataset.pelanggan));
}

function detailUtang(nama) {
  const k = namaKunci(nama);
  const riwayat = data.utang.filter(u => namaKunci(u.pelanggan) === k).sort((a, b) => b.waktu - a.waktu);
  const saldo = riwayat.reduce((s, u) => s + u.nominal, 0);
  bukaModal(`
    <h3>${esc(nama)}</h3>
    <div class="total" style="padding-top:0"><span>Sisa utang</span><span class="angka" style="color:${saldo > 0 ? 'var(--merah)' : 'var(--hijau)'}">${rp(Math.max(saldo, 0))}</span></div>
    ${saldo > 0 ? `
      <label for="mBayar">Bayar sebagian</label>
      <input id="mBayar" class="uang" inputmode="numeric" placeholder="contoh: 10.000">
      <div class="baris-tombol">
        <button class="tombol" id="mBayarBtn">Bayar</button>
        <button class="tombol" id="mLunas">Lunas semua</button>
      </div>` : ''}
    <h2 style="font-size:1rem;color:var(--abu);margin:16px 0 0">Riwayat</h2>
    <ul class="daftar">${riwayat.map(u => `
      <li><div class="info"><b>${u.nominal > 0 ? 'Utang' : 'Bayar'}</b><small>${tanggalPanjang(kunciHari(u.waktu))} ${jam(u.waktu)}${u.catatan ? ' — ' + esc(u.catatan) : ''}</small></div>
      <span class="nominal ${u.nominal > 0 ? 'minus' : 'plus'}">${rp(Math.abs(u.nominal))}</span></li>`).join('')}</ul>`, m => {
    const bayar = n => {
      data.utang.push({ id: idBaru(), waktu: Date.now(), pelanggan: nama, nominal: -n, catatan: '' });
      simpan(); tutupModal(); toast(`${nama} bayar ${rp(n)}`); layarUtang();
    };
    const b = m.querySelector('#mBayarBtn');
    if (b) b.onclick = () => {
      const n = angka(m.querySelector('#mBayar').value);
      if (!n) return toast('Isi jumlah bayarnya');
      if (n > saldo) return toast(`Lebih dari sisa utang (${rp(saldo)})`);
      bayar(n);
    };
    const l = m.querySelector('#mLunas');
    if (l) l.onclick = () => { if (confirm(`${nama} melunasi ${rp(saldo)}?`)) bayar(saldo); };
  });
}

// ================= KALKULATOR =================
const kalk = { tampil: '0', nilai: null, op: null, baru: true };
const SIMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷' };

function hitung(a, op, b) {
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '*') return a * b;
  if (op === '/') return b === 0 ? NaN : a / b;
  return b;
}
const fmtKalk = n => Number.isFinite(n) ? n.toLocaleString('id-ID', { maximumFractionDigits: 2 }) : 'Error';

function tekanKalk(t) {
  const sekarang = parseFloat(kalk.tampil) || 0;
  if (/^\d+$/.test(t)) {
    if (kalk.baru || kalk.tampil === '0') { kalk.tampil = t === '000' ? '0' : t; kalk.baru = false; }
    else if (kalk.tampil.length < 12) kalk.tampil += t;
  } else if (t === 'C') { Object.assign(kalk, { tampil: '0', nilai: null, op: null, baru: true }); }
  else if (t === '⌫') { kalk.tampil = kalk.baru ? '0' : (kalk.tampil.slice(0, -1) || '0'); }
  else if (t === '=') {
    if (kalk.op) { kalk.tampil = String(hitung(kalk.nilai, kalk.op, sekarang)); kalk.nilai = null; kalk.op = null; kalk.baru = true; }
  } else { // operator
    if (kalk.op && !kalk.baru) kalk.nilai = hitung(kalk.nilai, kalk.op, sekarang);
    else if (kalk.nilai === null || !kalk.op) kalk.nilai = sekarang;
    kalk.op = t; kalk.baru = true;
    kalk.tampil = String(kalk.nilai);
  }
}

function layarKalkulator() {
  const n = parseFloat(kalk.tampil);
  const TOMBOL = ['C', '⌫', '/', '*', '7', '8', '9', '-', '4', '5', '6', '+', '1', '2', '3', '=', '0', '000'];
  layar.innerHTML = `
    <div class="kalk-layar">
      <small>${kalk.op ? fmtKalk(kalk.nilai) + ' ' + SIMBOL[kalk.op] : '&nbsp;'}</small>
      <div>${fmtKalk(n)}</div>
    </div>
    <div class="kalk">
      ${TOMBOL.map(t => `<button data-k="${t}" class="${t === '=' ? 'sama' : /[+\-*/]/.test(t) ? 'op' : t === 'C' || t === '⌫' ? 'hapus-k' : ''}">${SIMBOL[t] || t}</button>`).join('')}
    </div>`;
  layar.querySelectorAll('[data-k]').forEach(el => el.onclick = () => { tekanKalk(el.dataset.k); layarKalkulator(); });
}

// ================= REKAP =================
let modeRekap = 'hari';
let pilihHari = kunciHari(Date.now());
let pilihBulan = kunciBulan(Date.now());

const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const rpPendek = n => n >= 1e6 ? (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + 'jt' : n >= 1e3 ? Math.round(n / 1e3) + 'rb' : String(n);
const geserHari = (kunci, n) => { const [y, m, d] = kunci.split('-').map(Number); return kunciHari(new Date(y, m - 1, d + n).getTime()); };

// Grafik batang sederhana. titik = [{label, nilai, kunci, sorot}]
function grafikBatang(titik, tampilNilai) {
  const maks = Math.max(1, ...titik.map(t => t.nilai));
  return `<div class="grafik">${titik.map(t => `
    <div class="kolom-grafik ${t.sorot ? 'sorot' : ''}" ${t.kunci ? `data-hari="${t.kunci}"` : ''}>
      ${tampilNilai ? `<span class="nilai-grafik">${t.nilai ? rpPendek(t.nilai) : ''}</span>` : ''}
      <div class="batang" style="height:${Math.max(t.nilai ? 4 : 0, Math.round(t.nilai / maks * 100))}%"></div>
      <span class="label-grafik">${t.label}</span>
    </div>`).join('')}</div>`;
}

function hitungRekap(list) {
  const jual = list.filter(t => t.jenis === 'jual');
  const keluar = list.filter(t => t.jenis === 'keluar');
  const totJual = jual.reduce((s, t) => s + t.total, 0);
  const totKeluar = keluar.reduce((s, t) => s + t.total, 0);
  const totQris = jual.filter(t => t.metode === 'qris').reduce((s, t) => s + t.total, 0);
  const perKat = new Map();
  jual.forEach(t => t.item.forEach(i => {
    const id = i.kategori || 'lain'; const x = perKat.get(id) || { uang: 0, porsi: 0 };
    x.uang += i.harga * i.qty; x.porsi += i.qty; perKat.set(id, x);
  }));
  const daftarKat = [...KATEGORI.map(k => k.id), 'lain'].filter(id => perKat.has(id)).map(id => ({ k: infoKategori(id), ...perKat.get(id) }));
  const laris = new Map();
  jual.forEach(t => t.item.forEach(i => {
    const k = namaKunci(i.nama); const x = laris.get(k) || { nama: i.nama, qty: 0, uang: 0 };
    x.qty += i.qty; x.uang += i.harga * i.qty; laris.set(k, x);
  }));
  const top = [...laris.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  const perJam = Array(24).fill(0);
  jual.forEach(t => perJam[new Date(t.waktu).getHours()]++);
  return { jual, keluar, totJual, totKeluar, totQris, totTunai: totJual - totQris, bersih: totJual - totKeluar, daftarKat, top, perJam };
}

function layarRekap() {
  const cocok = modeRekap === 'hari' ? t => kunciHari(t.waktu) === pilihHari : t => kunciBulan(t.waktu) === pilihBulan;
  const list = data.transaksi.filter(cocok).sort((a, b) => b.waktu - a.waktu);
  const r = hitungRekap(list);

  // Grafik penjualan: 7 hari sampai tanggal dipilih, atau semua hari dalam bulan
  const jualPerHari = new Map();
  data.transaksi.forEach(t => { if (t.jenis === 'jual') { const k = kunciHari(t.waktu); jualPerHari.set(k, (jualPerHari.get(k) || 0) + t.total); } });
  let titikGrafik;
  if (modeRekap === 'hari') {
    titikGrafik = Array.from({ length: 7 }, (_, i) => {
      const k = geserHari(pilihHari, i - 6);
      const [y, m, d] = k.split('-').map(Number);
      return { kunci: k, nilai: jualPerHari.get(k) || 0, label: `${HARI_PENDEK[new Date(y, m - 1, d).getDay()]}<br>${d}`, sorot: k === pilihHari };
    });
  } else {
    const [y, m] = pilihBulan.split('-').map(Number);
    const jumlahHari = new Date(y, m, 0).getDate();
    titikGrafik = Array.from({ length: jumlahHari }, (_, i) => {
      const k = `${pilihBulan}-${pad(i + 1)}`;
      return { kunci: k, nilai: jualPerHari.get(k) || 0, label: (i + 1) % 5 === 0 || i === 0 ? String(i + 1) : '' };
    });
  }

  // Jam ramai
  const jamAda = r.perJam.map((n, j) => ({ n, j })).filter(x => x.n > 0);
  const jamMaks = jamAda.reduce((a, b) => (b.n > a.n ? b : a), { n: 0, j: -1 });
  const jamAwal = jamAda.length ? Math.min(jamAda[0].j, 7) : 7;
  const jamAkhir = jamAda.length ? Math.max(jamAda[jamAda.length - 1].j, 20) : 20;
  const titikJam = [];
  for (let j = jamAwal; j <= jamAkhir; j++) titikJam.push({ nilai: r.perJam[j], label: j % 2 === 0 ? String(j) : '', sorot: j === jamMaks.j });

  layar.innerHTML = `
    <div class="segmen">
      <button data-mode="hari" class="${modeRekap === 'hari' ? 'aktif' : ''}">Harian</button>
      <button data-mode="bulan" class="${modeRekap === 'bulan' ? 'aktif' : ''}">Bulanan</button>
    </div>
    ${modeRekap === 'hari'
      ? `<input type="date" id="tgl" value="${pilihHari}" max="${kunciHari(Date.now())}">`
      : `<input type="month" id="bln" value="${pilihBulan}" max="${kunciBulan(Date.now())}">`}
    <h2 style="font-size:1.1rem;margin:12px 0">${modeRekap === 'hari' ? tanggalPanjang(pilihHari) : bulanPanjang(pilihBulan)}</h2>

    <div class="ringkas">
      <div class="kotak"><small>Penjualan</small><b style="color:var(--hijau)">${rp(r.totJual)}</b></div>
      <div class="kotak"><small>Pengeluaran</small><b style="color:var(--merah)">${rp(r.totKeluar)}</b></div>
      <div class="kotak besar ${r.bersih < 0 ? 'rugi' : ''}"><small>Penjualan − Pengeluaran</small><b>${rp(r.bersih)}</b></div>
      <div class="kotak"><small>💵 Tunai</small><b>${rp(r.totTunai)}</b></div>
      <div class="kotak"><small>📱 QRIS</small><b style="color:var(--biru)">${rp(r.totQris)}</b></div>
      <div class="kotak" style="grid-column:span 2"><small>Jumlah pembeli</small><b>${r.jual.length}</b></div>
    </div>

    <button class="tombol wa" id="kirimWa">💬 Kirim rekap ke WhatsApp</button>

    <div class="kartu" style="margin-top:14px">
      <h2>${modeRekap === 'hari' ? 'Penjualan 7 hari terakhir' : 'Penjualan per hari'}</h2>
      ${grafikBatang(titikGrafik, modeRekap === 'hari')}
      <p class="catatan-kecil">Ketuk batang untuk melihat hari itu.</p>
    </div>

    <div class="kartu">
      <h2>Jam ramai</h2>
      ${jamMaks.n ? `<p style="margin:0 0 8px">Paling ramai jam <b>${pad(jamMaks.j)}.00–${pad(jamMaks.j + 1)}.00</b> (${jamMaks.n} pembeli)</p>
        ${grafikBatang(titikJam, false)}` : '<p class="kosong">Belum ada penjualan.</p>'}
    </div>

    ${r.daftarKat.length ? `<div class="kartu"><h2>Per kategori</h2><ul class="daftar">${r.daftarKat.map(x => `
      <li><div class="info"><b style="color:${x.k.warna}">${x.k.ikon} ${x.k.nama}</b><small>${x.porsi} porsi/barang</small></div><span class="nominal">${rp(x.uang)}</span></li>`).join('')}</ul></div>` : ''}

    ${r.top.length ? `<div class="kartu"><h2>Menu paling laku</h2><ul class="daftar">${r.top.map(x => `
      <li><div class="info"><b>${esc(x.nama)}</b><small>${rp(x.uang)}</small></div><span class="nominal">${x.qty}×</span></li>`).join('')}</ul></div>` : ''}

    ${modeRekap === 'hari' ? `
    <div class="kartu"><h2>Semua catatan</h2>${list.length ? `<ul class="daftar">${list.map(t => `
      <li><div class="info"><b>${t.jenis === 'jual' ? (t.pelanggan ? '📒 Utang ' + esc(t.pelanggan) : (t.metode === 'qris' ? '📱 QRIS' : '💵 Tunai')) : '📦 ' + esc(t.catatan)}</b>
        <small>${jam(t.waktu)}${t.item.length ? ' — ' + esc(t.item.map(i => `${i.kategori ? infoKategori(i.kategori).ikon + ' ' : ''}${i.nama} ×${i.qty}`).join(', ')) : ''}</small></div>
        <span class="nominal ${t.jenis === 'jual' ? 'plus' : 'minus'}">${rp(t.total)}</span>
        <button class="hapus" data-hapus="${t.id}" aria-label="Hapus">🗑️</button></li>`).join('')}</ul>`
      : '<p class="kosong">Belum ada catatan di hari ini.</p>'}</div>` : ''}

    <p style="color:var(--abu);font-size:0.85rem">"Penjualan − Pengeluaran" adalah selisih uang masuk dan keluar, bukan untung bersih yang pasti (karena kulakan bisa untuk stok beberapa hari).</p>`;

  layar.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { modeRekap = b.dataset.mode; layarRekap(); });
  const tgl = $('#tgl'); if (tgl) tgl.onchange = () => { if (tgl.value) { pilihHari = tgl.value; layarRekap(); } };
  const bln = $('#bln'); if (bln) bln.onchange = () => { if (bln.value) { pilihBulan = bln.value; layarRekap(); } };
  layar.querySelectorAll('[data-hari]').forEach(el => el.onclick = () => {
    if (el.dataset.hari > kunciHari(Date.now())) return;
    pilihHari = el.dataset.hari; modeRekap = 'hari'; layarRekap();
  });
  $('#kirimWa').onclick = () => {
    const judul = modeRekap === 'hari' ? tanggalPanjang(pilihHari) : bulanPanjang(pilihBulan);
    const baris = [
      `*Rekap Warung Sunan Drajad*`, judul, '',
      `Penjualan: ${rp(r.totJual)}`,
      `  • Tunai: ${rp(r.totTunai)}`,
      `  • QRIS: ${rp(r.totQris)}`,
      `Pengeluaran: ${rp(r.totKeluar)}`,
      `Selisih: ${rp(r.bersih)}`,
      `Jumlah pembeli: ${r.jual.length}`,
    ];
    if (r.daftarKat.length) { baris.push('', '*Per kategori*'); r.daftarKat.forEach(x => baris.push(`${x.k.ikon} ${x.k.nama}: ${rp(x.uang)} (${x.porsi})`)); }
    if (r.top.length) { baris.push('', '*Paling laku*'); r.top.slice(0, 3).forEach((x, i) => baris.push(`${i + 1}. ${x.nama} — ${x.qty}×`)); }
    if (jamMaks.n) baris.push('', `Jam ramai: ${pad(jamMaks.j)}.00–${pad(jamMaks.j + 1)}.00`);
    window.open('https://wa.me/?text=' + encodeURIComponent(baris.join('\n')), '_blank');
  };
  pasangHapus(layarRekap);
}

function pasangHapus(segarkan) {
  layar.querySelectorAll('[data-hapus]').forEach(el => el.onclick = () => {
    const t = data.transaksi.find(x => x.id === el.dataset.hapus);
    if (!t || !confirm(`Hapus catatan ${rp(t.total)} ini?`)) return;
    hapusTransaksi(t); toast('Catatan dihapus'); segarkan();
  });
}

// ================= PENGATURAN =================
function layarPengaturan() {
  const barang = [...data.barang].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  const hsb = hariSejakBackup();
  const antrian = bacaAntrian().length;
  layar.innerHTML = `
    <div class="kartu">
      <h2>Ukuran tulisan</h2>
      <div class="segmen segmen-3">
        ${Object.entries(UKURAN).map(([k, u]) => `<button data-ukuran="${k}" class="${data.pengaturan.ukuran === k ? 'aktif' : ''}" style="font-size:${u.px * 0.85}px">${u.nama}</button>`).join('')}
      </div>
    </div>
    <div class="kartu">
      <h2>Tambah menu</h2>
      <label for="bNama">Nama menu</label>
      <input id="bNama" placeholder="contoh: Ayam Goreng">
      ${isianHargaKat('bHarga')}
      <button class="tombol" id="bTambah">➕ Tambah</button>
    </div>
    <div class="kartu">
      <h2>Daftar menu (${barang.length}) — ketuk untuk ubah harga</h2>
      ${barang.length ? `<ul class="daftar">${barang.map(b => `
        <li data-edit="${b.id}" style="cursor:pointer"><div class="info"><b>${esc(b.nama)}</b>${sedangHabis(b) ? ' <span class="cap-habis kecil">HABIS</span>' : ''}
          <div class="harga-mini">${KATEGORI.map(k => `<span style="--warna:${k.warna}">${k.ikon} ${rp(hargaBarang(b, k.id))}</span>`).join('')}</div>
        </div></li>`).join('')}</ul>`
        : '<p class="kosong">Belum ada barang.</p>'}
    </div>
    <div class="kartu">
      <h2>Cadangan data</h2>
      <p style="margin:0 0 6px">Semua catatan hanya tersimpan di HP ini. Simpan cadangan secara rutin (misalnya seminggu sekali) supaya tidak hilang kalau HP rusak atau ganti HP.</p>
      <p style="margin:0;font-weight:700;color:${hsb === null || hsb > 7 ? 'var(--merah)' : 'var(--hijau)'}">
        ${hsb === null ? 'Belum pernah dicadangkan.' : hsb === 0 ? 'Terakhir dicadangkan hari ini.' : `Terakhir dicadangkan ${hsb} hari lalu.`}</p>
      ${navigator.canShare ? '<button class="tombol" id="cKirim">📤 Kirim cadangan (WhatsApp/Drive)</button>' : ''}
      <button class="tombol garis" id="cUnduh">💾 Simpan cadangan ke HP</button>
      <button class="tombol garis" id="cPulih">📥 Pulihkan dari cadangan</button>
      <input type="file" id="cFile" accept=".json,application/json" hidden>
    </div>
    <div class="kartu">
      <h2>Lainnya</h2>
      <button class="tombol garis" id="keUtang" style="margin-top:0">📒 Catatan utang pelanggan</button>
      <p class="catatan-kecil" style="margin-top:12px">
        Sinkron Google Sheets: ${SYNC_URL ? (antrian ? `⏳ ${antrian} catatan menunggu dikirim` : '✅ semua catatan terkirim') : 'belum diatur'}
      </p>
    </div>
    <button class="tombol garis" id="kembali">← Kembali ke Jual</button>`;

  $('#keUtang').onclick = () => gantiTab('utang');
  layar.querySelectorAll('[data-ukuran]').forEach(el => el.onclick = () => {
    data.pengaturan.ukuran = el.dataset.ukuran; simpan(); terapkanUkuran(); layarPengaturan();
  });

  $('#bTambah').onclick = () => {
    const nama = $('#bNama').value.trim();
    const hargaKat = bacaHargaKat(layar, 'bHarga');
    if (!nama || !hargaKat) return toast('Isi nama dan harganya');
    if (data.barang.some(b => namaKunci(b.nama) === namaKunci(nama))) return toast('Menu itu sudah ada di daftar');
    data.barang.push({ id: idBaru(), nama, harga: hargaKat[KATEGORI[0].id], hargaKat });
    simpan(); toast(`${nama} ditambahkan`); layarPengaturan();
    $('#bNama').focus();
  };

  layar.querySelectorAll('[data-edit]').forEach(el => el.onclick = () => {
    const b = data.barang.find(x => x.id === el.dataset.edit);
    bukaModal(`
      <h3>Ubah menu</h3>
      <label for="eNama">Nama</label><input id="eNama" value="${esc(b.nama)}">
      ${isianHargaKat('eHarga', b)}
      <label class="centang"><input type="checkbox" id="eHabis" ${sedangHabis(b) ? 'checked' : ''}> Habis hari ini</label>
      <button class="tombol" id="eSimpan">Simpan</button>
      <button class="tombol merah" id="eHapus">Hapus menu ini</button>`, m => {
      m.querySelector('#eSimpan').onclick = () => {
        const nama = m.querySelector('#eNama').value.trim(); const hargaKat = bacaHargaKat(m, 'eHarga');
        if (!nama || !hargaKat) return toast('Isi nama dan harganya');
        b.nama = nama; b.hargaKat = hargaKat; b.harga = hargaKat[KATEGORI[0].id];
        b.habis = m.querySelector('#eHabis').checked ? kunciHari(Date.now()) : null;
        simpan(); tutupModal(); toast('Tersimpan'); layarPengaturan();
      };
      m.querySelector('#eHapus').onclick = () => {
        if (!confirm(`Hapus ${b.nama} dari daftar? (Catatan penjualan lama tetap ada)`)) return;
        data.barang = data.barang.filter(x => x.id !== b.id); simpan(); tutupModal(); layarPengaturan();
      };
    });
  });

  const tandaiBackup = () => { data.backupTerakhir = Date.now(); simpan(); layarPengaturan(); };

  const kirim = $('#cKirim');
  if (kirim) kirim.onclick = () => kirimCadangan(layarPengaturan);
  $('#cUnduh').onclick = () => {
    const f = fileCadangan(); const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    tandaiBackup(); toast('Cadangan disimpan di folder Download');
  };
  $('#cPulih').onclick = () => $('#cFile').click();
  $('#cFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.aplikasi !== 'catatan-warung' || !Array.isArray(d.barang)) throw new Error();
      if (!confirm(`Ganti semua data di HP ini dengan cadangan tanggal ${String(d.dibuat).slice(0, 10)}?`)) return;
      data = rapikanData({ ...d, backupTerakhir: Date.now() });
      simpan(); terapkanUkuran(); toast('Data berhasil dipulihkan'); layarPengaturan();
    } catch (err) { toast('File cadangan tidak dikenali'); }
  };
  $('#kembali').onclick = () => gantiTab('jual');
}

// ---------- Mulai ----------
// Pintasan dari ikon di layar HP: ?kategori=nasi atau ?tab=kalkulator
(() => {
  const p = new URLSearchParams(location.search);
  if (KATEGORI.some(k => k.id === p.get('kategori'))) kategoriAktif = p.get('kategori');
  if (p.get('tab') && JUDUL[p.get('tab')]) gantiTab(p.get('tab')); else tampilkan();
})();
kirimAntrian();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
