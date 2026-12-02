-- Pembaruan aman untuk database yang SUDAH berjalan (data transaksi tidak dihapus).
-- Jalankan lewat phpMyAdmin: pilih database toko_bu_slamet > tab SQL > tempel > Go.
-- Akun demo: admin / admin123, kasir / kasir123, gudang / gudang123.
-- PENTING: segera ganti password demo setelah login pertama.
--
-- Catatan: INSERT tidak memakai id eksplisit agar tidak menimpa pengguna lain
-- yang kebetulan memiliki id sama. Konflik hanya diselesaikan lewat username unik.
USE toko_bu_slamet;

INSERT INTO users (name, username, password_hash, role, is_active) VALUES
('Admin', 'admin', '$2y$10$.Krk4dV3JFmKZIdfn58Laud23vZoIcq15QuHBE5APIShtW7416SKq', 'admin', 1)
ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin', is_active = 1;

INSERT INTO users (name, username, password_hash, role, is_active) VALUES
('Kasir Toko', 'kasir', '$2y$10$Yuzkl.P.3B12dftpXhAWDulgnFyvMeYJwC9dOBlBeYEYBbpdU1KR2', 'cashier', 1)
ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'cashier', is_active = 1;

INSERT INTO users (name, username, password_hash, role, is_active) VALUES
('Petugas Gudang', 'gudang', '$2y$10$4kd4RoCzw3Xb6km1Mo3BOuGD565L7UO6.AzmGtkg6zp9ucwXDB4R2', 'warehouse', 1)
ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'warehouse', is_active = 1;
