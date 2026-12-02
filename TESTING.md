# Panduan Pengujian — Toko Bu Slamet

Dokumen ini menjelaskan cara menguji aplikasi secara aman, termasuk penggunaan
**database uji terpisah** agar data toko yang asli tidak tersentuh.

---

## 1. Prasyarat

- Apache + MySQL aktif (XAMPP).
- PHP 8.1+ dengan ekstensi `pdo_mysql`.
- Node.js (untuk `node --check`).
- Browser modern.

Perintah di bawah memakai path XAMPP Windows. Sesuaikan bila berbeda.

---

## 2. Gunakan database uji (disarankan)

Jangan menguji pada database produksi. Buat database terpisah:

1. Salin isi `database.sql`, ganti nama database menjadi `toko_bu_slamet_test`,
   lalu import lewat phpMyAdmin **atau** jalankan:

   ```powershell
   $src = Get-Content -Raw database.sql
   $sql = $src -replace 'toko_bu_slamet','toko_bu_slamet_test'
   Set-Content -Path "$env:TEMP\tbs_test.sql" -Value $sql -Encoding UTF8
   D:\xampp\mysql\bin\mysql.exe -u root --port=3306 -e "DROP DATABASE IF EXISTS toko_bu_slamet_test;"
   D:\xampp\mysql\bin\mysql.exe -u root --port=3306 --default-character-set=utf8mb4 -e "source $env:TEMP\tbs_test.sql"
   ```

2. Arahkan aplikasi ke database uji lewat environment variable, tanpa mengubah
   `config.php`:

   ```powershell
   cmd /c "set TBS_DB_DATABASE=toko_bu_slamet_test&& set TBS_DB_PORT=3306&& D:\xampp\php\php.exe -S 127.0.0.1:8099 -t D:\xampp\htdocs\toko-bu-slamet"
   ```

3. Buka `http://127.0.0.1:8099/`.

Setelah selesai, hentikan server uji dan (opsional) hapus database uji:

```sql
DROP DATABASE IF EXISTS toko_bu_slamet_test;
```

---

## 3. Pemeriksaan sintaks

```powershell
D:\xampp\php\php.exe -l api.php
D:\xampp\php\php.exe -l index.php
D:\xampp\php\php.exe -l login.php
D:\xampp\php\php.exe -l src\bootstrap.php
D:\xampp\php\php.exe -l config.php
node --check assets\app.js
node --check assets\login.js
node --check sw.js
```

Semua harus menghasilkan “No syntax errors detected” / tanpa keluaran error.

---

## 4. Pengujian API (otomatis/manual)

Gunakan cookie jar agar sesi tersimpan (`curl` contoh):

```bash
# 1. Ambil token CSRF dari halaman login
curl -c cookies.txt http://127.0.0.1:8099/login.php

# 2. Login (ganti TOKEN dengan isi meta csrf-token)
curl -b cookies.txt -c cookies.txt -X POST \
  -H "Content-Type: application/json" -H "X-CSRF-Token: TOKEN" \
  -d '{"username":"admin","password":"admin123"}' \
  "http://127.0.0.1:8099/api.php?resource=login"
```

### Daftar kasus wajib

| # | Kasus | Harapan |
| --- | --- | --- |
| 1 | `GET api.php?resource=products` tanpa login | `401` |
| 2 | `GET index.php` tanpa sesi | redirect ke `login.php` |
| 3 | Login password salah | `401`, pesan aman |
| 4 | Login benar | `200`, mengembalikan `csrf`, tanpa `password_hash` |
| 5 | `POST` tanpa header CSRF | `403` |
| 6 | Tambah kategori duplikat | `409` |
| 7 | Ubah/hapus kategori | `200` |
| 8 | Tambah produk kode duplikat | `409` |
| 9 | Tambah barang masuk | `201`, stok bertambah, harga beli diperbarui |
| 10 | Transaksi melebihi stok | `409` |
| 11 | Pembayaran kurang | `422` |
| 12 | Diskon melebihi subtotal | `422` |
| 13 | Transaksi valid | `201`, stok berkurang, total & kembalian benar |
| 14 | Detail transaksi | memuat item |
| 15 | Laporan periode | ringkasan, grafik, produk terlaris, kategori, kasir |
| 16 | Rentang tanggal terbalik | `422` |
| 17 | Kasir membuka laporan / barang masuk / tambah produk | `403` |
| 18 | Kasir hanya melihat transaksi miliknya | transaksi kasir lain tidak muncul |
| 19 | Gudang membuka laporan / tambah kategori | `403` |
| 20 | Ganti password lama salah | `422` |
| 21 | Ganti password benar | `200`, login dengan password baru berhasil |
| 22 | Hapus kategori yang dipakai produk | `409` |
| 23 | Hapus supplier yang punya riwayat penerimaan | `409` |
| 24 | Hapus produk | produk hilang dari daftar aktif, riwayat tetap ada |
| 25 | Resource tidak dikenal | `404` |
| 26 | Format tanggal salah | `422` |
| 27 | Logout | sesi tidak berlaku (`401` pada request berikutnya) |

> Catatan: jumlah maksimum baris/kuantitas dibatasi di server. Kuantitas di luar
> batas (mis. 100000) menghasilkan `422`, bukan `409`; gunakan kuantitas valid
> namun melebihi stok (mis. 50) untuk menguji konflik stok.

---

## 5. Pengujian UI manual

Login sebagai `admin`, lalu periksa:

1. **Dashboard**: empat kartu metrik, ringkasan stok, grafik 7 hari, transaksi terbaru.
2. **Kasir**: cari barang, filter kategori/stok, klik barang → masuk keranjang,
   ubah jumlah, isi diskon & pembayaran, tombol Bayar aktif, struk muncul.
3. **Data Barang**: tambah, ubah, hapus (nonaktif), modal kategori.
4. **Stok Gudang**: ringkasan, progress stok, tombol Riwayat menampilkan pergerakan.
5. **Barang Masuk**: catat penerimaan multi-baris, total modal, detail penerimaan.
6. **Penjualan**: filter tanggal & preset, cari, ekspor CSV.
7. **Laporan**: preset periode, grafik harian, produk terlaris, kategori, kasir, ekspor.
8. **Akun & Password**: ganti password, logout, login ulang.
9. **Notifikasi**: ikon lonceng menampilkan barang stok menipis.
10. **Pesan error/loading**: matikan MySQL sementara → halaman menampilkan pesan ramah;
    tombol simpan menampilkan spinner saat memproses.

Login sebagai `kasir`: menu hanya Kasir, Dashboard, Penjualan; transaksi orang lain tidak terlihat.

Login sebagai `gudang`: menu Dashboard, Data Barang, Stok Gudang, Barang Masuk; tanpa laporan.

---

## 6. Pengujian responsif

Uji minimal pada lebar:

| Lebar | Target |
| --- | --- |
| 1440 px | Sidebar tetap, grid 4 kolom, tabel nyaman |
| 1024 px | Sidebar drawer, grid menyesuaikan |
| 768 px | Tablet: metrik 2 kolom, katalog 2–3 kolom |
| 390 px | Ponsel: sidebar tersembunyi + tombol menu, katalog 2 kolom, form 1 kolom |

Periksa: tidak ada scroll horizontal tak diinginkan, tombol mudah ditekan,
tabel dapat digeser, modal tidak keluar layar, struk terbaca.

---

## 7. Pengujian PWA

1. Buka aplikasi di `http://localhost` atau HTTPS.
2. DevTools → **Application**:
   - Manifest terbaca, nama & ikon benar.
   - Service worker **activated** dan mengontrol halaman.
   - Cache hanya berisi aset statis — **tidak ada** `api.php`.
3. Matikan jaringan (DevTools → Network → Offline), lalu muat ulang:
   halaman `offline.html` tampil.
4. Kembalikan jaringan; transaksi harus kembali normal.
5. (Opsional) Pasang aplikasi dari menu browser; tombol “Instal Aplikasi” muncul
   di sidebar saat didukung.

---

## 8. Pengujian keamanan

- Akses langsung `config.php`, `database.sql`, `src/` harus ditolak (403) oleh `.htaccess`.
- Cookie sesi memiliki `HttpOnly` dan `SameSite=Lax`.
- ID sesi berubah setelah login.
- Payload XSS pada nama barang/kategori ditampilkan sebagai teks (di-escape), bukan HTML.
- SQL injection pada pencarian/filter tidak mengubah hasil tak wajar.
- Request `POST` tanpa CSRF ditolak.
- Rate limit login: setelah beberapa percobaan gagal, muncul `429`.
- Akun dinonaktifkan (`is_active = 0`) langsung tidak bisa memakai sesi lama.

---

## 9. Ringkasan hasil pengujian terakhir

Lingkungan: Windows, PHP 8.1.25, MariaDB 10.4.32, Chrome headless (CDP).
Database uji: `toko_bu_slamet_test` yang di-import ulang dari `database.sql`
(data asli `toko_bu_slamet` tidak disentuh).

| Area | Hasil |
| --- | --- |
| Sintaks PHP (`api.php`, `index.php`, `login.php`, `src/bootstrap.php`, `config*.php`) | Lulus |
| Sintaks JavaScript (`assets/app.js`, `assets/login.js`, `sw.js`) | Lulus |
| `manifest.webmanifest` (JSON valid, ikon, shortcut) | Lulus |
| `update_users.sql` pada database uji (idempoten, 3 akun, tanpa duplikat) | Lulus |
| API otomatis: auth, CSRF, CRUD, stok, transaksi, laporan, peran, validasi | **69 lulus, 0 gagal** |
| UI desktop 1440 px: login, dashboard, kasir, barang, stok, barang masuk, penjualan, laporan | Lulus |
| Transaksi kasir ujung-ke-ujung (keranjang → uang pas → bayar → struk) | Lulus |
| UI mobile 390 px: drawer, katalog 2 kolom, tanpa scroll horizontal | Lulus |
| UI tablet 1024 px & 768 px: drawer, tanpa scroll horizontal | Lulus |
| PWA: manifest, service worker aktif, cache tanpa `api.php`, halaman offline | Lulus |
| Error JavaScript / permintaan jaringan tak terduga di halaman | Tidak ada |

Catatan pengujian UI: tombol menu mobile memakai transisi CSS 240 ms; tunggu
sekitar 500 ms sebelum memeriksa posisi drawer. Kegagalan jaringan saat mode
offline dan respons `401` dari uji login salah adalah hal yang disengaja.

> Perbarui tabel ini setiap kali menjalankan pengujian baru.
