# Toko Bu Slamet — PHP + MySQL + PWA

Aplikasi web untuk kasir, penjualan, dan stok gudang. Frontend terhubung ke API PHP (`api.php`) dan database MySQL melalui PDO. `index.php` hanya berisi shell/layout; data produk, kategori, supplier, user, transaksi, dan stok dibaca dari database.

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
- `.github/workflows/deploy.yml` — GitHub Actions: `ci` syntax check PHP + JS, `deploy` SSH ke alwaysdata.

## Deploy (target host gratis + GitHub Actions)

> **Catatan jujur:** aplikasi ini **PHP + MySQL + PWA**, bukan situs statis.
> **GitHub Pages tidak bisa menjalankan PHP/MySQL**, jadi **bukan** target deploy.
> "Target host paling mudah + gratis" untuk proyek ini + **GitHub Actions** yang
> saya pilih: **alwaysdata** (Free; **PHP 8 + MySQL/MariaDB + PostgreSQL**;
> **SSH + SFTP + FTP + WebDAV**; **no credit card**; subdomain `*.alwaysdata.net`;
> Let's Encrypt; *Simple admin*). *(Pilihan lain gratis: **InfinityFree** + FTP,
> atau **Render** + Docker + MySQL eksternal — butuh lebih banyak setup.)*
>
> Otomasi ada di **`.github/workflows/deploy.yml`**: job `ci` menjalankan
> `php -l` + `node --check`, lalu job `deploy` (opsional) **upload aplikasi via
> SSH/SCP** ke alwaysdata. `config.php`, `.git`, `.env*`, log, `vendor/`,
> `node_modules/`, `tmp/`, `backups/` **dikecualikan**. Job `deploy` dilewati
> bila `ALWAYSDATA_SSH_HOST` belum di-set.

### Persiapan awal — **buat akun dulu**

Sebelum deploy pertama, kamu harus **membuat akun sendiri** (tidak bisa dibuat
untuk kamu oleh siapa pun dari repo ini):

1. **Buat akun gratis alwaysdata** di `https://www.alwaysdata.com`
   *(no credit card; daftar akun + akun hosting pertama gratis; perlu
   konfirmasi email)*. Pastikan **PHP 8.1+** & ekstensi `pdo_mysql`.
2. Di alwaysdata, buat **situs PHP**. Catat **direktori web** (mis. `~/www`
   atau `~/www/<nama-situs>`) untuk `ALWAYSDATA_TARGET_DIR`.
3. Buat **database MySQL/MariaDB**. **Backup** lalu **impor `database.sql`
   SEKALI**. Untuk database yang sudah berisi data, pakai **`update_users.sql`**
   (tidak menghapus transaksi). **Jangan impor ulang `database.sql` di produksi**
   (`DROP TABLE`).
4. **Buat `config.php` sekali di server** dari `config.example.php` (isi
   host/port/database/username/password DB alwaysdata) **atau** env `TBS_DB_*`.
   **`config.php` TIDAK di-commit ke GitHub dan TIDAK di-upload oleh Action.**
5. **Aktifkan SSH alwaysdata** (*Advanced → SSH*). Buat keypair; taruh **public
   key** di `~/.ssh/authorized_keys`; simpan **private key** sebagai *secret*.
6. Di GitHub repo `redilanrafa/tokobuslamet` → **Settings → Secrets and
   variables → Actions**, tambahkan **secrets** (jangan tempel di chat/README/
   commit):
   - `ALWAYSDATA_SSH_HOST` — host SSH alwaysdata
   - `ALWAYSDATA_SSH_USER` — username SSH
   - `ALWAYSDATA_SSH_KEY` — **private** SSH key (PEM)
   - `ALWAYSDATA_SSH_PORT` — *(opsional, default `22`)*
   - `ALWAYSDATA_TARGET_DIR` — direktori web di atas
7. **Ganti password akun demo** (`admin`/`admin123`, `kasir`/`kasir123`,
   `gudang`/`gudang123`, lihat *Akun Demo*) segera; simpan `PASSWORD_DEFAULT`
   hash. **Jangan** simpan password/DB credentials di GitHub secrets repo kode
   atau di README. 
8. **HTTPS** (PWA + `Secure` cookie). Verifikasi `config.php`, `src/`,
   `database.sql`, `update_users.sql` ditolak; `GET api.php?resource=products`
   tanpa login → `401`. Service worker `tbs-static-v7` — pengguna tutup/buka
   aplikasi.
9. **Deploy:** `git push origin main` (branch `main`) atau *Actions → Deploy
   (alwaysdata via SSH) → Run workflow*. `ci` lulus → `deploy` SSH. **Tidak
   force-push.** 

> Catatan XAMPP lokal: proyek ini juga bisa dijalankan di
> `C:\xampp\htdocs\tokobuslamet-main` dengan Apache+MySQL + `config.php` lokal;
> itu **bukan** deploy ke GitHub. Lihat `INSTALL_XAMPP.txt`.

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