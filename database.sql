-- Import file ini melalui phpMyAdmin.
-- Peringatan: file ini menghapus dan membuat ulang tabel. Backup data lama
-- terlebih dahulu jika database sudah berisi transaksi penting.
CREATE DATABASE IF NOT EXISTS toko_bu_slamet CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE toko_bu_slamet;

SET NAMES utf8mb4;
SET time_zone = '+07:00';

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS stock_movements;
DROP TABLE IF EXISTS stock_receipt_items;
DROP TABLE IF EXISTS stock_receipts;
DROP TABLE IF EXISTS sale_items;
DROP TABLE IF EXISTS sales;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS suppliers;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','cashier','warehouse') NOT NULL DEFAULT 'cashier',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE suppliers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NULL,
  address VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE products (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(30) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  buy_price DECIMAL(14,2) NOT NULL DEFAULT 0,
  sell_price DECIMAL(14,2) NOT NULL DEFAULT 0,
  stock INT NOT NULL DEFAULT 0,
  minimum_stock INT NOT NULL DEFAULT 0,
  image_path VARCHAR(255) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id),
  INDEX idx_products_name (name),
  INDEX idx_products_stock (stock, minimum_stock)
) ENGINE=InnoDB;

CREATE TABLE sales (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  transaction_no VARCHAR(40) NOT NULL UNIQUE,
  sold_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  user_id BIGINT UNSIGNED NOT NULL,
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0,
  discount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total DECIMAL(14,2) NOT NULL DEFAULT 0,
  paid DECIMAL(14,2) NOT NULL DEFAULT 0,
  change_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT fk_sales_user FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_sales_sold_at (sold_at)
) ENGINE=InnoDB;

CREATE TABLE sale_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sale_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  quantity INT NOT NULL,
  price DECIMAL(14,2) NOT NULL,
  subtotal DECIMAL(14,2) NOT NULL,
  CONSTRAINT fk_sale_items_sale FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
  CONSTRAINT fk_sale_items_product FOREIGN KEY (product_id) REFERENCES products(id),
  INDEX idx_sale_items_sale (sale_id)
) ENGINE=InnoDB;

CREATE TABLE stock_receipts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  receipt_no VARCHAR(40) NOT NULL UNIQUE,
  received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  supplier_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  total_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  CONSTRAINT fk_receipts_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
  CONSTRAINT fk_receipts_user FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_receipts_received_at (received_at)
) ENGINE=InnoDB;

CREATE TABLE stock_receipt_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  receipt_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  quantity INT NOT NULL,
  buy_price DECIMAL(14,2) NOT NULL,
  subtotal DECIMAL(14,2) NOT NULL,
  CONSTRAINT fk_receipt_items_receipt FOREIGN KEY (receipt_id) REFERENCES stock_receipts(id) ON DELETE CASCADE,
  CONSTRAINT fk_receipt_items_product FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB;

CREATE TABLE stock_movements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  movement_type ENUM('IN','OUT','ADJUSTMENT') NOT NULL,
  quantity INT NOT NULL,
  reference_table VARCHAR(50) NULL,
  reference_id BIGINT UNSIGNED NULL,
  note VARCHAR(255) NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_movements_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT fk_movements_user FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_movements_product_date (product_id, created_at)
) ENGINE=InnoDB;

-- Akun demo. GANTI PASSWORD INI sebelum dipakai di lingkungan produksi.
-- admin / admin123, kasir / kasir123, gudang / gudang123
INSERT INTO users (id, name, username, password_hash, role, is_active) VALUES
(1, 'Admin', 'admin', '$2y$10$.Krk4dV3JFmKZIdfn58Laud23vZoIcq15QuHBE5APIShtW7416SKq', 'admin', 1),
(2, 'Kasir Toko', 'kasir', '$2y$10$Yuzkl.P.3B12dftpXhAWDulgnFyvMeYJwC9dOBlBeYEYBbpdU1KR2', 'cashier', 1),
(3, 'Petugas Gudang', 'gudang', '$2y$10$4kd4RoCzw3Xb6km1Mo3BOuGD565L7UO6.AzmGtkg6zp9ucwXDB4R2', 'warehouse', 1);

INSERT INTO categories (id, name) VALUES
(1, 'Sembako'), (2, 'Makanan'), (3, 'Minuman'), (4, 'Segar'), (5, 'Rumah Tangga');

INSERT INTO suppliers (id, name, phone, address) VALUES
(1, 'UD Sumber Pangan', '081200000001', 'Pasar Induk'),
(2, 'CV Makmur Jaya', '081200000002', 'Jl. Raya Toko'),
(3, 'Agen Telur Pak Budi', '081200000003', 'Kampung Sebelah');

INSERT INTO products (category_id, code, name, buy_price, sell_price, stock, minimum_stock, image_path) VALUES
(1, 'SMG-001', 'Beras Premium 5 kg', 68000, 78000, 24, 10, 'assets/products/beras.svg'),
(2, 'MIN-001', 'Mi Instan Goreng', 2600, 3500, 48, 20, 'assets/products/mi.svg'),
(1, 'GUL-001', 'Gula Pasir 1 kg', 14500, 17000, 9, 12, 'assets/products/gula.svg'),
(1, 'MNY-001', 'Minyak Goreng 1 L', 15500, 18500, 6, 10, 'assets/products/minyak.svg'),
(3, 'KOP-001', 'Kopi Bubuk 200 g', 12000, 15500, 16, 8, 'assets/products/kopi.svg'),
(3, 'TEH-001', 'Teh Celup 25 pcs', 6500, 8500, 31, 10, 'assets/products/teh.svg'),
(4, 'TEL-001', 'Telur Ayam 1 kg', 26500, 30000, 18, 8, 'assets/products/telur.svg'),
(5, 'SAB-001', 'Sabun Mandi Batang', 3200, 4500, 42, 15, 'assets/products/sabun.svg'),
(3, 'AIR-001', 'Air Mineral 600 ml', 2300, 3500, 60, 24, 'assets/products/air.svg');
