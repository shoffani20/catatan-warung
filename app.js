/* Catatan Warung — pencatatan penjualan sederhana, semua data tersimpan di HP (localStorage). */
'use strict';

const KUNCI = 'catatanWarung.v1';

// ---------- Data ----------
function muatData() {
  try {
    const d = JSON.parse(localStorage.getItem(KUNCI));
    if (d && Array.isArray(d.barang)) {
      return { barang: d.barang, transaksi: d.transaksi || [], utang: d.utang || [], backupTerakhir: d.backupTerakhir || null };
    }
  } catch (e) { /* data rusak: mulai baru */ }
  return { barang: [], transaksi: [], utang: [], backupTerakhir: null };
}
let data = muatData();
function simpan() { localStorage.setItem(KUNCI, JSON.stringify(data)); }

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

function layarJual() {
  const barang = data.barang
    .filter(b => !cari || b.nama.toLowerCase().includes(cari.toLowerCase()))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  const qtyDi = id => { const b = data.barang.find(x => x.id === id); const i = b && keranjang.find(k => k.kunci === kategoriAktif + '|' + namaKunci(b.nama) + '|' + hargaBarang(b, kategoriAktif)); return i ? i.qty : 0; };
  const total = totalKeranjang();
  const kat = infoKategori(kategoriAktif);
  const grupKeranjang = KATEGORI.map(k => ({ k, isi: keranjang.map((i, idx) => ({ i, idx })).filter(x => x.i.kategori === k.id) })).filter(g => g.isi.length);

  layar.innerHTML = `
    <div class="kategori">
      ${KATEGORI.map(k => `<button data-kat="${k.id}" class="${k.id === kategoriAktif ? 'aktif' : ''}" style="--warna:${k.warna}"><span>${k.ikon}</span>${k.nama}</button>`).join('')}
    </div>
    <p class="petunjuk" style="color:${kat.warna}">Sekarang mencatat: <b>${kat.ikon} ${kat.nama}</b></p>
    ${data.barang.length === 0 ? `
      <div class="kartu">
        <b>Belum ada daftar barang.</b>
        <p style="margin:6px 0 0">Tambahkan barang dan harganya dulu supaya tinggal ketuk saat menjual. Atau pakai tombol "Nominal bebas" di bawah.</p>
        <button class="tombol garis" id="keBarang">➕ Tambah daftar barang</button>
      </div>` : `
      ${data.barang.length > 8 ? `<input id="cari" placeholder="🔍 Cari barang..." value="${esc(cari)}" style="margin-bottom:10px">` : ''}
      <div class="grid-barang">
        ${barang.map(b => {
          const q = qtyDi(b.id);
          return `<button class="barang" data-id="${b.id}">${q ? `<span class="jumlah">${q}</span>` : ''}<b>${esc(b.nama)}</b><small style="--warna:${kat.warna}">${rp(hargaBarang(b, kategoriAktif))}</small></button>`;
        }).join('') || '<p class="kosong">Barang tidak ditemukan.</p>'}
      </div>`}

    <button class="tombol garis tombol-kecil" id="nominalBebas">✏️ Nominal bebas / barang lain</button>

    <div class="kartu" style="margin-top:14px">
      <h2>Belanjaan pembeli</h2>
      ${keranjang.length === 0 ? '<p class="kosong">Ketuk barang di atas untuk menambahkan.</p>' : `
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
        <button class="tombol" id="simpanLunas">✅ Simpan</button>
        <button class="tombol garis" id="batal" style="border-color:var(--merah);color:var(--merah)">Kosongkan</button>`}
    </div>`;

  layar.querySelectorAll('[data-kat]').forEach(el => el.onclick = () => { kategoriAktif = el.dataset.kat; layarJual(); });

  const keBarang = $('#keBarang');
  if (keBarang) keBarang.onclick = () => gantiTab('pengaturan');

  const inCari = $('#cari');
  if (inCari) inCari.oninput = () => { cari = inCari.value; const pos = inCari.selectionStart; layarJual(); const n = $('#cari'); n.focus(); n.setSelectionRange(pos, pos); };

  layar.querySelectorAll('.barang').forEach(el => el.onclick = () => {
    const b = data.barang.find(x => x.id === el.dataset.id);
    tambahKeKeranjang(b.nama, hargaBarang(b, kategoriAktif));
    layarJual();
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
    <input id="mNama" placeholder="contoh: Gas 3 kg">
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

  const lunas = $('#simpanLunas');
  if (lunas) lunas.onclick = () => simpanPenjualan(null);
  const batal = $('#batal');
  if (batal) batal.onclick = () => { if (confirm('Kosongkan belanjaan ini?')) { keranjang = []; layarJual(); } };
}

function daftarPelanggan() {
  const peta = new Map();
  data.utang.forEach(u => { const k = namaKunci(u.pelanggan); if (!peta.has(k)) peta.set(k, u.pelanggan); });
  return [...peta.values()].sort((a, b) => a.localeCompare(b, 'id'));
}

function pilihPelanggan(lanjut) {
  bukaModal(`
    <h3>Utang atas nama siapa?</h3>
    <label for="mPelanggan">Nama pelanggan</label>
    <input id="mPelanggan" list="dlPelanggan" placeholder="contoh: Bu Siti" autofocus autocomplete="off">
    <datalist id="dlPelanggan">${daftarPelanggan().map(p => `<option value="${esc(p)}">`).join('')}</datalist>
    <button class="tombol oranye" id="mOk">Simpan sebagai utang</button>`, m => {
    m.querySelector('#mOk').onclick = () => {
      const nama = m.querySelector('#mPelanggan').value.trim();
      if (!nama) return toast('Isi nama pelanggan dulu');
      tutupModal(); lanjut(nama);
    };
  });
}

function simpanPenjualan(pelanggan) {
  if (!keranjang.length) return;
  const t = {
    id: idBaru(), waktu: Date.now(), jenis: 'jual',
    item: keranjang.map(({ nama, harga, qty, kategori }) => ({ nama, harga, qty, kategori })),
    total: totalKeranjang(), pelanggan: pelanggan || null,
  };
  data.transaksi.push(t);
  if (pelanggan) {
    data.utang.push({ id: idBaru(), waktu: t.waktu, pelanggan, nominal: t.total, catatan: t.item.map(i => `${i.nama} ×${i.qty}`).join(', '), transaksiId: t.id });
  }
  simpan();
  keranjang = [];
  toast(pelanggan ? `Tersimpan sebagai utang ${pelanggan}` : `Penjualan ${rp(t.total)} tersimpan ✅`);
  layarJual();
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
    data.transaksi.push({ id: idBaru(), waktu: Date.now(), jenis: 'keluar', item: [], total: n, catatan: $('#kKet').value.trim() || 'Pengeluaran' });
    simpan(); toast('Pengeluaran tersimpan'); layarBelanja();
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

function layarRekap() {
  const cocok = modeRekap === 'hari' ? t => kunciHari(t.waktu) === pilihHari : t => kunciBulan(t.waktu) === pilihBulan;
  const list = data.transaksi.filter(cocok).sort((a, b) => b.waktu - a.waktu);
  const jual = list.filter(t => t.jenis === 'jual');
  const keluar = list.filter(t => t.jenis === 'keluar');
  const totJual = jual.reduce((s, t) => s + t.total, 0);
  const totKeluar = keluar.reduce((s, t) => s + t.total, 0);
  const bersih = totJual - totKeluar;

  // Per kategori
  const perKat = new Map();
  jual.forEach(t => t.item.forEach(i => {
    const id = i.kategori || 'lain'; const x = perKat.get(id) || { uang: 0, porsi: 0 };
    x.uang += i.harga * i.qty; x.porsi += i.qty; perKat.set(id, x);
  }));
  const daftarKat = [...KATEGORI.map(k => k.id), 'lain'].filter(id => perKat.has(id)).map(id => ({ k: infoKategori(id), ...perKat.get(id) }));

  // Barang terlaris
  const laris = new Map();
  jual.forEach(t => t.item.forEach(i => {
    const k = namaKunci(i.nama); const x = laris.get(k) || { nama: i.nama, qty: 0, uang: 0 };
    x.qty += i.qty; x.uang += i.harga * i.qty; laris.set(k, x);
  }));
  const top = [...laris.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);

  // Per hari (mode bulan)
  let perHari = [];
  if (modeRekap === 'bulan') {
    const peta = new Map();
    list.forEach(t => {
      const k = kunciHari(t.waktu); const x = peta.get(k) || { k, jual: 0, keluar: 0 };
      if (t.jenis === 'jual') x.jual += t.total; else x.keluar += t.total;
      peta.set(k, x);
    });
    perHari = [...peta.values()].sort((a, b) => b.k.localeCompare(a.k));
  }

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
      <div class="kotak"><small>Penjualan</small><b style="color:var(--hijau)">${rp(totJual)}</b></div>
      <div class="kotak"><small>Pengeluaran</small><b style="color:var(--merah)">${rp(totKeluar)}</b></div>
      <div class="kotak besar ${bersih < 0 ? 'rugi' : ''}"><small>Penjualan − Pengeluaran</small><b>${rp(bersih)}</b></div>
      <div class="kotak" style="grid-column:span 2"><small>Jumlah pembeli</small><b>${jual.length}</b></div>
    </div>

    ${daftarKat.length ? `<div class="kartu"><h2>Per kategori</h2><ul class="daftar">${daftarKat.map(x => `
      <li><div class="info"><b style="color:${x.k.warna}">${x.k.ikon} ${x.k.nama}</b><small>${x.porsi} porsi/barang</small></div><span class="nominal">${rp(x.uang)}</span></li>`).join('')}</ul></div>` : ''}

    ${top.length ? `<div class="kartu"><h2>Barang paling laku</h2><ul class="daftar">${top.map(x => `
      <li><div class="info"><b>${esc(x.nama)}</b><small>${rp(x.uang)}</small></div><span class="nominal">${x.qty}×</span></li>`).join('')}</ul></div>` : ''}

    ${modeRekap === 'bulan' ? `<div class="kartu"><h2>Per hari</h2>${perHari.length ? `<ul class="daftar">${perHari.map(h => `
      <li data-hari="${h.k}" style="cursor:pointer"><div class="info"><b>${tanggalPanjang(h.k)}</b><small>Keluar ${rp(h.keluar)}</small></div><span class="nominal plus">${rp(h.jual)}</span></li>`).join('')}</ul>`
      : '<p class="kosong">Belum ada catatan bulan ini.</p>'}</div>` : `
    <div class="kartu"><h2>Semua catatan</h2>${list.length ? `<ul class="daftar">${list.map(t => `
      <li><div class="info"><b>${t.jenis === 'jual' ? (t.pelanggan ? '📒 Utang ' + esc(t.pelanggan) : '🛒 Penjualan') : '📦 ' + esc(t.catatan)}</b>
        <small>${jam(t.waktu)}${t.item.length ? ' — ' + esc(t.item.map(i => `${i.kategori ? infoKategori(i.kategori).ikon + ' ' : ''}${i.nama} ×${i.qty}`).join(', ')) : ''}</small></div>
        <span class="nominal ${t.jenis === 'jual' ? 'plus' : 'minus'}">${rp(t.total)}</span>
        <button class="hapus" data-hapus="${t.id}" aria-label="Hapus">🗑️</button></li>`).join('')}</ul>`
      : '<p class="kosong">Belum ada catatan di hari ini.</p>'}</div>`}

    <p style="color:var(--abu);font-size:0.85rem">"Penjualan − Pengeluaran" adalah selisih uang masuk dan keluar, bukan untung bersih yang pasti (karena kulakan bisa untuk stok beberapa hari).</p>`;

  layar.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { modeRekap = b.dataset.mode; layarRekap(); });
  const tgl = $('#tgl'); if (tgl) tgl.onchange = () => { if (tgl.value) { pilihHari = tgl.value; layarRekap(); } };
  const bln = $('#bln'); if (bln) bln.onchange = () => { if (bln.value) { pilihBulan = bln.value; layarRekap(); } };
  layar.querySelectorAll('[data-hari]').forEach(el => el.onclick = () => { pilihHari = el.dataset.hari; modeRekap = 'hari'; layarRekap(); });
  pasangHapus(layarRekap);
}

function pasangHapus(segarkan) {
  layar.querySelectorAll('[data-hapus]').forEach(el => el.onclick = () => {
    const t = data.transaksi.find(x => x.id === el.dataset.hapus);
    if (!t || !confirm(`Hapus catatan ${rp(t.total)} ini?`)) return;
    data.transaksi = data.transaksi.filter(x => x.id !== t.id);
    data.utang = data.utang.filter(u => u.transaksiId !== t.id); // utang dari penjualan ini ikut terhapus
    simpan(); toast('Catatan dihapus'); segarkan();
  });
}

// ================= IMPOR SPREADSHEET =================
// Baris spreadsheet -> [{nama, hargaKat}]. Baris judul dicari dari kolom A yang memuat "nama".
function barisKeMenu(baris) {
  const mulai = baris.findIndex(r => /nama/i.test(String(r[0] || '')));
  const hasil = new Map();
  baris.slice(mulai + 1).forEach(r => {
    const nama = String(r[0] ?? '').trim();
    if (!nama) return;
    const harga = KATEGORI.map((k, i) => {
      const v = r[i + 1];
      return typeof v === 'number' ? Math.round(v) : angka(v);
    });
    let terakhir = harga.find(n => n > 0);
    if (!terakhir) return;
    const hargaKat = {};
    KATEGORI.forEach((k, i) => { if (harga[i]) terakhir = harga[i]; hargaKat[k.id] = terakhir; });
    hasil.set(namaKunci(nama), { nama, hargaKat }); // nama dobel: baris terakhir yang dipakai
  });
  return [...hasil.values()];
}

function bacaCsv(teks) {
  const pemisah = (teks.split('\n')[0].match(/;/g) || []).length > (teks.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const baris = []; let r = [], sel = '', kutip = false;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (kutip) { if (c === '"' && teks[i + 1] === '"') { sel += '"'; i++; } else if (c === '"') kutip = false; else sel += c; }
    else if (c === '"') kutip = true;
    else if (c === pemisah) { r.push(sel); sel = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && teks[i + 1] === '\n') i++; r.push(sel); baris.push(r); r = []; sel = ''; }
    else sel += c;
  }
  if (sel || r.length) { r.push(sel); baris.push(r); }
  return baris;
}

// Pembaca .xlsx kecil tanpa pustaka luar: buka zip, ambil sheet pertama.
async function bacaXlsx(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('bukan zip');
  const jumlah = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const isi = {};
  const dek = new TextDecoder();
  for (let n = 0; n < jumlah; n++) {
    const metode = dv.getUint16(p + 10, true), ukuran = dv.getUint32(p + 20, true);
    const pjNama = dv.getUint16(p + 28, true), pjExtra = dv.getUint16(p + 30, true), pjKom = dv.getUint16(p + 32, true);
    const lokal = dv.getUint32(p + 42, true);
    const nama = dek.decode(u8.subarray(p + 46, p + 46 + pjNama));
    isi[nama] = { metode, ukuran, lokal };
    p += 46 + pjNama + pjExtra + pjKom;
  }
  async function baca(nama) {
    const e = isi[nama]; if (!e) return null;
    const awal = e.lokal + 30 + dv.getUint16(e.lokal + 26, true) + dv.getUint16(e.lokal + 28, true);
    const data = u8.subarray(awal, awal + e.ukuran);
    if (e.metode === 0) return dek.decode(data);
    const s = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(s).text();
  }
  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  // Cari file sheet pertama lewat workbook.xml + relasinya
  let jalurSheet = 'xl/worksheets/sheet1.xml';
  const wb = await baca('xl/workbook.xml'), rels = await baca('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const sheet = xml(wb).getElementsByTagName('sheet')[0];
    const rid = sheet && (sheet.getAttribute('r:id') || sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
    const rel = [...xml(rels).getElementsByTagName('Relationship')].find(r => r.getAttribute('Id') === rid);
    if (rel) { const t = rel.getAttribute('Target'); jalurSheet = t.startsWith('/') ? t.slice(1) : 'xl/' + t; }
  }
  const ss = await baca('xl/sharedStrings.xml');
  const teksBersama = ss ? [...xml(ss).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const sh = await baca(jalurSheet);
  if (!sh) throw new Error('sheet tidak ada');
  const kolom = ref => ref.replace(/\d+/g, '').split('').reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0) - 1;
  return [...xml(sh).getElementsByTagName('row')].map(row => {
    const r = [];
    [...row.getElementsByTagName('c')].forEach(c => {
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
      let nilai = '';
      if (t === 's') nilai = teksBersama[+v?.textContent] ?? '';
      else if (t === 'inlineStr') nilai = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
      else if (t === 'str' || t === 'b') nilai = v?.textContent ?? '';
      else if (v) nilai = parseFloat(v.textContent);
      r[kolom(c.getAttribute('r'))] = nilai;
    });
    return r;
  });
}

// ================= PENGATURAN =================
function layarPengaturan() {
  const barang = [...data.barang].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  const hariSejakBackup = data.backupTerakhir ? Math.floor((Date.now() - data.backupTerakhir) / 86400000) : null;
  layar.innerHTML = `
    <div class="kartu">
      <h2>Tambah menu</h2>
      <label for="bNama">Nama menu</label>
      <input id="bNama" placeholder="contoh: Ayam Goreng">
      ${isianHargaKat('bHarga')}
      <button class="tombol" id="bTambah">➕ Tambah</button>
    </div>
    <div class="kartu">
      <h2>Isi menu lewat spreadsheet</h2>
      <p style="margin:0">Isi banyak menu sekaligus di Excel / Google Sheets, lalu impor ke sini.</p>
      <a class="tombol garis" href="template-menu.xlsx" download style="text-align:center;text-decoration:none">📄 Unduh contoh spreadsheet</a>
      <button class="tombol" id="impMenu">📥 Impor menu dari spreadsheet</button>
      <input type="file" id="impFile" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden>
    </div>
    <div class="kartu">
      <h2>Daftar menu (${barang.length}) — ketuk untuk ubah harga</h2>
      ${barang.length ? `<ul class="daftar">${barang.map(b => `
        <li data-edit="${b.id}" style="cursor:pointer"><div class="info"><b>${esc(b.nama)}</b>
          <div class="harga-mini">${KATEGORI.map(k => `<span style="--warna:${k.warna}">${k.ikon} ${rp(hargaBarang(b, k.id))}</span>`).join('')}</div>
        </div></li>`).join('')}</ul>`
        : '<p class="kosong">Belum ada barang.</p>'}
    </div>
    <div class="kartu">
      <h2>Cadangan data</h2>
      <p style="margin:0 0 6px">Semua catatan hanya tersimpan di HP ini. Simpan cadangan secara rutin (misalnya seminggu sekali) supaya tidak hilang kalau HP rusak atau ganti HP.</p>
      <p style="margin:0;font-weight:700;color:${hariSejakBackup === null || hariSejakBackup > 7 ? 'var(--merah)' : 'var(--hijau)'}">
        ${hariSejakBackup === null ? 'Belum pernah dicadangkan.' : hariSejakBackup === 0 ? 'Terakhir dicadangkan hari ini.' : `Terakhir dicadangkan ${hariSejakBackup} hari lalu.`}</p>
      ${navigator.canShare ? '<button class="tombol" id="cKirim">📤 Kirim cadangan (WhatsApp/Drive)</button>' : ''}
      <button class="tombol garis" id="cUnduh">💾 Simpan cadangan ke HP</button>
      <button class="tombol garis" id="cPulih">📥 Pulihkan dari cadangan</button>
      <input type="file" id="cFile" accept=".json,application/json" hidden>
    </div>
    <div class="kartu">
      <h2>Lainnya</h2>
      <button class="tombol garis" id="keUtang" style="margin-top:0">📒 Catatan utang pelanggan</button>
    </div>
    <button class="tombol garis" id="kembali">← Kembali ke Jual</button>`;

  $('#keUtang').onclick = () => gantiTab('utang');

  $('#impMenu').onclick = () => $('#impFile').click();
  $('#impFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    let baris;
    try { baris = /\.csv$/i.test(f.name) ? bacaCsv(await f.text()) : await bacaXlsx(await f.arrayBuffer()); }
    catch (err) { return toast('File tidak bisa dibaca. Pakai file .xlsx atau .csv'); }
    const menu = barisKeMenu(baris);
    if (!menu.length) return toast('Tidak ada menu yang bisa dibaca di file itu');
    const ada = new Map(data.barang.map(b => [namaKunci(b.nama), b]));
    const baru = menu.filter(m => !ada.has(namaKunci(m.nama))).length;
    const ubah = menu.length - baru;
    if (!confirm(`Ditemukan ${menu.length} menu:\n• ${baru} menu baru ditambahkan\n• ${ubah} menu lama diperbarui harganya\n\nLanjutkan?`)) return;
    menu.forEach(m => {
      const b = ada.get(namaKunci(m.nama));
      if (b) { b.nama = m.nama; b.hargaKat = m.hargaKat; b.harga = m.hargaKat[KATEGORI[0].id]; }
      else data.barang.push({ id: idBaru(), nama: m.nama, harga: m.hargaKat[KATEGORI[0].id], hargaKat: m.hargaKat });
    });
    simpan(); toast(`${menu.length} menu berhasil diimpor`); layarPengaturan();
  };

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
      <button class="tombol" id="eSimpan">Simpan</button>
      <button class="tombol merah" id="eHapus">Hapus menu ini</button>`, m => {
      m.querySelector('#eSimpan').onclick = () => {
        const nama = m.querySelector('#eNama').value.trim(); const hargaKat = bacaHargaKat(m, 'eHarga');
        if (!nama || !hargaKat) return toast('Isi nama dan harganya');
        b.nama = nama; b.hargaKat = hargaKat; b.harga = hargaKat[KATEGORI[0].id];
        simpan(); tutupModal(); toast('Tersimpan'); layarPengaturan();
      };
      m.querySelector('#eHapus').onclick = () => {
        if (!confirm(`Hapus ${b.nama} dari daftar? (Catatan penjualan lama tetap ada)`)) return;
        data.barang = data.barang.filter(x => x.id !== b.id); simpan(); tutupModal(); layarPengaturan();
      };
    });
  });

  const fileCadangan = () => {
    const isi = JSON.stringify({ aplikasi: 'catatan-warung', versi: 1, dibuat: new Date().toISOString(), ...data, backupTerakhir: undefined });
    return new File([isi], `cadangan-warung-${kunciHari(Date.now())}.json`, { type: 'application/json' });
  };
  const tandaiBackup = () => { data.backupTerakhir = Date.now(); simpan(); layarPengaturan(); };

  const kirim = $('#cKirim');
  if (kirim) kirim.onclick = async () => {
    const f = fileCadangan();
    if (!navigator.canShare({ files: [f] })) return toast('HP ini tidak bisa mengirim file, pakai "Simpan cadangan ke HP"');
    try { await navigator.share({ files: [f], title: 'Cadangan Catatan Warung' }); tandaiBackup(); toast('Cadangan terkirim'); }
    catch (e) { /* dibatalkan */ }
  };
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
      data = { barang: d.barang, transaksi: d.transaksi || [], utang: d.utang || [], backupTerakhir: Date.now() };
      simpan(); toast('Data berhasil dipulihkan'); layarPengaturan();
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
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
