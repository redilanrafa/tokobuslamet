# Toko Bu Slamet — PHP + MySQL + PWA

Web fresh untuk kasir, penjualan, dan stok gudang. Frontend terhubung ke API PHP (`api.php`) dan database MySQL melalui PDO. `index.php` hanya berisi shell/layout; data produk, kategori, supplier, user, transaksi, dan stok dibaca dari database.

## Struktur

- `index.php` — halaman aplikasi.
- `api.php` — endpoint dashboard, produk, penjualan, dan barang masuk.
- `config.php` — koneksi MySQL default XAMPP.
- `database.sql` — database dan tabel relasional untuk phpMyAdmin.
- `assets/app.js` — logika frontend dan fetch API.
- `assets/style.css` — tampilan biru-putih responsive.
- `assets/products/*.svg` — gambar produk lokal berbasis SVG.
- `manifest.webmanifest` dan `sw.js` — dukungan PWA.

## Instalasi XAMPP

1. Salin folder `toko-bu-slamet` ke `C:/xampp/htdocs/`.
2. Buka XAMPP, jalankan **Apache** dan **MySQL**.
3. Buka `http://localhost/phpmyadmin`.
4. Pilih menu **Import**, pilih `database.sql`, lalu jalankan import.
5. Pastikan `config.php` berisi kredensial MySQL yang benar:

```php
return [
    'host' => '127.0.0.1',
    'port' => '3306',
    'database' => 'toko_bu_slamet',
    'username' => 'root',
    'password' => '',
];
```

6. Buka:

```text
http://localhost/toko-bu-slamet/
```

## Relasi database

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

## Akun demo

Username: `admin`

Password demo belum digunakan pada halaman ini karena autentikasi adalah tahap berikutnya. Untuk produksi, tambahkan login PHP session, password verification, CSRF protection, dan pembatasan role.
