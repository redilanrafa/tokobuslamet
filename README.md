# Toko Bu Slamet — Aplikasi Kasir, Stok & Laporan

Aplikasi web toko berbasis **PHP Native + MySQL + JavaScript + CSS** dengan dukungan **PWA**.
Dipakai untuk transaksi kasir, pengelolaan barang dan stok gudang, pencatatan barang masuk,
riwayat penjualan, dan laporan penjualan per periode.

Tampilan mempertahankan identitas biru–putih Toko Bu Slamet dan responsif di ponsel,
tablet, serta desktop.

---

## 1. Fitur

### Autentikasi & peran
- Login/logout dengan **password hash** (`password_hash` / `password_verify`).
- Sesi aman: cookie `HttpOnly` + `SameSite=Lax`, `secure` otomatis saat HTTPS,
  regenerasi ID sesi saat login, batas idle dan batas absolut sesi.
- Validasi ulang akun ke database: akun yang dinonaktifkan langsung kehilangan akses.
- Pembatasan percobaan login per sesi dan per alamat IP.
- Proteksi **CSRF** untuk semua permintaan yang mengubah data.
- Otorisasi per peran di setiap endpoint API.

| Peran | Kode | Akses |
| --- | --- | --- |
| Administrator | `admin` | Semua fitur: kasir, dashboard, barang, stok, barang masuk, penjualan, laporan, kategori, supplier |
| Kasir | `cashier` | Kasir, dashboard, riwayat penjualannya sendiri |
| Petugas Gudang | `warehouse` | Dashboard, data barang, stok gudang, barang masuk |

### Operasional
- **Dashboard**: omzet hari ini, jumlah transaksi, omzet bulan berjalan, stok menipis,
  nilai persediaan, grafik 7 hari, transaksi terbaru.
- **Kasir**: pencarian produk, filter kategori/stok, keranjang, ubah jumlah, diskon,
  pembayaran, kembalian, pesanan ditahan (local perangkat), struk cetak.
- **Data barang**: tambah/ubah/nonaktifkan barang, kode unik, harga beli/jual, stok minimum, foto.
- **Kategori & supplier**: CRUD oleh administrator, dengan proteksi relasi
  (tidak bisa dihapus jika masih dipakai).
- **Stok gudang**: ringkasan stok, nilai persediaan, status aman/menipis/habis,
  riwayat pergerakan stok per barang.
- **Barang masuk**: satu penerimaan berisi banyak barang, total modal, pembaruan stok
  dan harga beli, detail penerimaan.
- **Penjualan**: riwayat dengan filter tanggal/pencarian, detail struk, ekspor CSV.
- **Laporan**: omzet, transaksi, item terjual, rata-rata belanja, diskon,
  estimasi laba, grafik harian, produk terlaris, kontribusi kategori, performa kasir,
  ekspor CSV.
- **Akun**: ganti password sendiri.

### Keamanan data transaksi
- Semua query memakai **prepared statement** (PDO, `ATTR_EMULATE_PREPARES = false`).
- Transaksi kasir memakai database transaction + `SELECT ... FOR UPDATE`
  sehingga stok tidak minus saat dipakai bersamaan.
- Stok awal, barang masuk, penjualan, dan penyesuaian tercatat di `stock_movements`.
- Barang dihapus secara **lunak** (`is_active = 0`) agar riwayat transaksi tetap utuh.
- API mengembalikan JSON dengan `Cache-Control: no-store`.

### PWA
- `manifest.webmanifest` valid (nama, ikon, warna, mode standalone).
- Service worker hanya menyimpan **aset statis**; `api.php` dan halaman PHP **tidak pernah**
  di-cache agar data transaksi tidak basi/salah.
- Halaman `offline.html` tampil saat perangkat offline.
- Tombol “Instal Aplikasi” muncul saat browser mendukung pemasangan.

---

## 2. Teknologi

- PHP 8.1+ (diuji pada PHP 8.1.25)
- MySQL/MariaDB (diuji pada MariaDB 10.4)
- PDO MySQL
- HTML, CSS, JavaScript (tanpa framework)
- Service Worker + Web App Manifest

---

## 3. Struktur berkas

```text
toko-bu-slamet/
├─ index.php                 # shell aplikasi (wajib login)
├─ login.php                 # halaman login
├─ api.php                   # API JSON: auth, master data, transaksi, laporan
├─ src/bootstrap.php         # config, koneksi, sesi, CSRF, otorisasi, helper
├─ config.php                # konfigurasi lokal (TIDAK di-commit)
├─ config.example.php        # contoh konfigurasi
├─ database.sql              # skema + data demo (membuat ulang tabel)
├─ update_users.sql          # perbaikan akun demo untuk database yang sudah ada
├─ assets/
│  ├─ style.css              # gaya dasar
│  ├─ extra.css              # komponen UI, login, struk, laporan, responsif
│  ├─ app.js                 # logika aplikasi + PWA
│  ├─ login.js               # logika halaman login
│  ├─ icons/                 # ikon PWA
│  └─ products/              # gambar produk SVG
├─ manifest.webmanifest
├─ sw.js
├─ offline.html
├─ .htaccess                 # proteksi berkas sensitif + header keamanan
├─ README.md
├─ INSTALL_XAMPP.txt
└─ TESTING.md
```

---

## 4. Skema database

Database: `toko_bu_slamet` (utf8mb4).

| Tabel | Keterangan |
| --- | --- |
| `users` | Akun pengguna, `password_hash`, `role`, `is_active` |
| `categories` | Kategori barang (nama unik) |
| `suppliers` | Data supplier |
| `products` | Barang: kode unik, harga beli/jual, stok, stok minimum, foto, `is_active` |
| `sales` | Header transaksi: nomor, waktu, kasir, subtotal, diskon, total, bayar, kembalian |
| `sale_items` | Rincian barang per transaksi (harga saat transaksi disimpan) |
| `stock_receipts` | Header penerimaan barang (supplier, petugas, total modal, catatan) |
| `stock_receipt_items` | Rincian barang pada penerimaan |
| `stock_movements` | Jejak pergerakan stok: `IN`, `OUT`, `ADJUSTMENT` |

Relasi utama:

- `categories` 1 → banyak `products`
- `users` 1 → banyak `sales`
- `sales` 1 → banyak `sale_items`
- `products` 1 → banyak `sale_items`, `stock_receipt_items`, `stock_movements`
- `suppliers` 1 → banyak `stock_receipts`
- `stock_receipts` 1 → banyak `stock_receipt_items`
- `users` 1 → banyak `stock_receipts` dan `stock_movements`

> `database.sql` menjalankan `DROP TABLE` lalu membuat ulang tabel. **Backup data lama**
> sebelum import ulang pada instalasi yang sudah berisi transaksi penting.

---

## 5. Konfigurasi

Salin contoh konfigurasi, lalu sesuaikan:

```bash
copy config.example.php config.php
```

Isi `config.php`:

```php
return [
    'host' => '127.0.0.1',
    'port' => '3306',
    'database' => 'toko_bu_slamet',
    'username' => 'root',
    'password' => '',
    'charset' => 'utf8mb4',
    'timezone' => 'Asia/Jakarta',
];
```

Nilai juga dapat diisi lewat environment variable (cocok untuk hosting):

| Variabel | Default |
| --- | --- |
| `TBS_DB_HOST` | `127.0.0.1` |
| `TBS_DB_PORT` | `3306` |
| `TBS_DB_DATABASE` | `toko_bu_slamet` |
| `TBS_DB_USERNAME` | `root` |
| `TBS_DB_PASSWORD` | *(kosong)* |
| `TBS_TIMEZONE` | `Asia/Jakarta` |

`config.php` sudah masuk `.gitignore`. **Jangan pernah** menaruh kredensial atau password
asli di repository.

---

## 6. Instalasi XAMPP

Ringkas (detail: `INSTALL_XAMPP.txt`):

1. Salin folder proyek ke `C:\xampp\htdocs\toko-bu-slamet`.
2. Jalankan **Apache** dan **MySQL** dari XAMPP.
3. Buka `http://localhost/phpmyadmin`.
4. Import `database.sql` (membuat database `toko_bu_slamet` + data demo).
5. Salin `config.example.php` menjadi `config.php` dan sesuaikan kredensial.
6. Buka `http://localhost/toko-bu-slamet/`.
7. Login dengan akun demo, lalu **ganti password**.

### Database yang sudah berjalan

Jika database sudah berisi transaksi dan tidak ingin import ulang, jalankan
`update_users.sql` melalui phpMyAdmin. File ini hanya memperbarui akun demo
tanpa menghapus data.

### Akun demo

| Username | Password | Peran |
| --- | --- | --- |
| `admin` | `admin123` | Administrator |
| `kasir` | `kasir123` | Kasir |
| `gudang` | `gudang123` | Petugas Gudang |

> Akun di atas hanya untuk pengembangan/demo. **Wajib ganti password** sebelum
> dipakai di lingkungan produksi.

---

## 7. Menjalankan & menguji

Pemeriksaan sintaks:

```powershell
D:\xampp\php\php.exe -l api.php
D:\xampp\php\php.exe -l index.php
D:\xampp\php\php.exe -l login.php
D:\xampp\php\php.exe -l src\bootstrap.php
node --check assets\app.js
node --check assets\login.js
```

Panduan pengujian lengkap (API, peran, stok, UI, PWA) ada di `TESTING.md`.

---

## 8. Catatan keamanan & produksi

- Aktifkan HTTPS. Cookie sesi otomatis memakai flag `secure` saat HTTPS.
- Batasi akses langsung ke `src/`, `config.php`, dan file `.sql` (sudah diatur `.htaccess`;
  gunakan konfigurasi setara pada Nginx).
- Ganti seluruh password demo dan gunakan akun database khusus aplikasi
  (bukan `root`) dengan hak minimum.
- Backup database secara berkala.
- Penghapusan barang bersifat lunak agar laporan lama tetap valid.
- Estimasi laba pada laporan memakai **harga beli terbaru**, bukan harga beli saat transaksi.
  Anggap sebagai perkiraan, bukan laporan akuntansi final.

---

## 9. Pemecahan masalah

| Gejala | Penyebab & solusi |
| --- | --- |
| “Database belum dapat dihubungi” | MySQL belum aktif, database belum di-import, atau `config.php` salah |
| “could not find driver” | Aktifkan `extension=pdo_mysql` di `php.ini`, lalu restart Apache |
| Login selalu gagal | Pastikan akun demo di-import (`database.sql` / `update_users.sql`), cek `is_active = 1` |
| “Token keamanan tidak valid” | Halaman kedaluwarsa; muat ulang halaman lalu coba lagi |
| Data tidak berubah | Browser memakai cache lama; lakukan hard reload (Ctrl+F5) |
| PWA tidak bisa dipasang | Harus diakses via `http://localhost` atau HTTPS |

---

## 10. Lisensi

Lihat berkas `LICENSE`.
