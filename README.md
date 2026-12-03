# Toko Bu Slamet — PHP + MySQL + PWA

Aplikasi web untuk kasir, penjualan, dan stok gudang. Frontend terhubung ke API PHP (`api.php`) dan database MySQL melalui PDO. `index.php` hanya berisi shell/layout; data produk, kategori, supplier, user, transaksi, dan stok dibaca dari database.

## About

**Live deployment (alwaysdata):** [https://rafaredilan.alwaysdata.net](https://rafaredilan.alwaysdata.net)

GitHub Deployments `production` menunjuk ke `https://rafaredilan.alwaysdata.net`.

## Fitur Utama

- **Login & autentikasi** berbasis sesi PHP; password disimpan dalam bentuk hash.
- **Hak akses per peran** — menu dan endpoint API dibatasi sesuai peran user.
- **Proteksi CSRF** pada setiap permintaan yang mengubah data.
- **Kasir & penjualan** dengan database transaction agar stok tidak minus.
- **Manajemen produk, kategori, supplier, dan barang masuk** (stok gudang).
- **Dashboard** ringkasan penjualan dan stok.
- **PWA** — bisa dipasang di HP dan punya halaman offline (`offline.html`).
- **Responsif** — tampilan biru-putih yang nyaman di desktop dan HP.

## Peran dan Hak Akses



| Fitur | Admin | Kasir | Petugas Gudang |
|---|---|---|---|
| Dashboard | ✅ | ✅ | ✅ |
| Transaksi penjualan | ✅ | ✅ | ❌ |
| Riwayat penjualan (Kasir hanya milik sendiri) | ✅ | ✅ | ❌ |
| Kelola barang | ✅ | ❌ | ✅ |
| Kelola kategori | ✅ | ❌ | ❌ |
| Kelola supplier | ✅ | ❌ | ❌ |
| Barang masuk / stok gudang | ✅ | ❌ | ✅ |
| Riwayat pergerakan stok | ✅ | ❌ | ✅ |
| Laporan penjualan | ✅ | ❌ | ❌ |
| Ganti password sendiri | ✅ | ✅ | ✅ |
| Kelola user lain | ✅ via `update_users.sql`/database, bukan dari UI aplikasi | ❌ | ❌ |

## Struktur

- `index.php` — halaman aplikasi.
- `login.php` — halaman login.
- `api.php` — endpoint dashboard, produk, penjualan, dan barang masuk.
- `src/bootstrap.php` — sesi, autentikasi, pengecekan peran, dan CSRF.
- `config.example.php` — contoh konfigurasi koneksi MySQL (salin menjadi `config.php`).
- `database.sql` — database dan tabel relasional untuk phpMyAdmin.
- `update_users.sql` — pembaruan tabel user untuk autentikasi dan peran.
- `assets/app.js` — logika frontend dan fetch API.
- `assets/login.js` — logika halaman login.
- `assets/style.css` dan `assets/extra.css` — tampilan biru-putih responsive.
- `assets/products/*.svg` — gambar produk lokal berbasis SVG.
- `manifest.webmanifest`, `sw.js`, dan `offline.html` — dukungan PWA.
- `TESTING.md` — skenario dan hasil pengujian.

## Instalasi XAMPP

1. Salin seluruh isi repositori ini ke folder `htdocs` XAMPP dengan nama folder `toko-bu-slamet` (biasanya `C:/xampp/htdocs/toko-bu-slamet/`).
2. Buka XAMPP, jalankan Apache dan MySQL.
3. Buka `http://localhost/phpmyadmin`.
4. Pilih menu Import, pilih `database.sql`, lalu jalankan import.
5. Import juga `update_users.sql` agar tabel user mendukung login dan peran.
6. Salin `config.example.php` menjadi `config.php`, lalu sesuaikan kredensial MySQL:

```php
return [
    'host' => '127.0.0.1',
    'port' => '3306',
    'database' => 'toko_bu_slamet',
    'username' => 'root',
    'password' => '',
    'charset' => 'utf8mb4',
];
```

> `config.php` tidak diupload ke GitHub (ada di `.gitignore`).

7. Buka:

```
http://localhost/toko-bu-slamet/login.php
```

## Akun Demo

> Akun ini hanya untuk uji coba di komputer lokal.

| Peran | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Kasir | `kasir` | `kasir123` |
| Petugas Gudang | `gudang` | `gudang123` |

Ganti password demo jika aplikasi dipakai di luar komputer lokal.

## Relasi Database

- `categories` 1 ke banyak `products`
- `users` 1 ke banyak `sales`
- `sales` 1 ke banyak `sale_items`
- `products` 1 ke banyak `sale_items`
- `suppliers` 1 ke banyak `stock_receipts`
- `stock_receipts` 1 ke banyak `stock_receipt_items`
- `products` 1 ke banyak `stock_receipt_items`
- `products` 1 ke banyak `stock_movements`
- `users` 1 ke banyak `stock_movements`

Saat transaksi kasir disimpan, API memakai database transaction dan `SELECT ... FOR UPDATE` agar stok tidak minus ketika dipakai bersamaan.

## Keamanan

- Login memakai sesi PHP; password diverifikasi dari hash.
- Token CSRF pada setiap aksi yang mengubah data.
- Pembatasan peran dicek di sisi server, bukan hanya di tampilan.
- Query memakai prepared statement (PDO).
- `config.php` tidak disimpan di repositori.

## Pengujian

Skenario dan hasil pengujian ada di [`TESTING.md`](TESTING.md).

## Screenshot

> Simpan gambar di folder `docs/`, lalu hapus tanda komentar di bawah.

<!--
![Login](docs/login.png)
![Kasir](docs/kasir.png)
![Stok gudang](docs/stok.png)
![Tampilan HP](docs/mobile.png)
-->

## Lisensi

MIT License — lihat [`LICENSE`](LICENSE).