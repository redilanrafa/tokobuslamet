<?php
declare(strict_types=1);

/**
 * API JSON Toko Bu Slamet.
 * Alur: autentikasi + hak akses per peran -> routing -> handler per resource.
 * Semua query memakai prepared statement (PDO).
 */

require __DIR__ . '/src/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header('Permissions-Policy: geolocation=(), microphone=(), camera=()');

/* =============================== Auth =============================== */

function handleLogin(array $input): never
{
    // Login juga dilindungi CSRF agar penyerang tidak bisa memaksa sesi korban.
    verifyCsrf();

    $username = trim((string)($input['username'] ?? ''));
    $password = (string)($input['password'] ?? '');

    if ($username === '' || $password === '' || mb_strlen($username) > 50 || mb_strlen($password) > 200) {
        throw new ApiException('Username dan password wajib diisi dengan benar.', 422);
    }

    startSession();
    loginThrottleCheck();

    $stmt = db()->prepare('SELECT id, name, username, password_hash, role FROM users WHERE username = ? AND is_active = 1 LIMIT 1');
    $stmt->execute([$username]);
    $row = $stmt->fetch();

    $valid = password_verify($password, $row ? (string)$row['password_hash'] : DUMMY_HASH);
    if (!$row || !$valid) {
        loginThrottleFail();
        usleep(300000);
        throw new ApiException('Username atau password salah.', 401);
    }

    if (password_needs_rehash((string)$row['password_hash'], PASSWORD_DEFAULT)) {
        $rehash = db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
        $rehash->execute([password_hash($password, PASSWORD_DEFAULT), (int)$row['id']]);
    }

    session_regenerate_id(true);
    unset($_SESSION['csrf']);
    loginThrottleClear();

    $_SESSION['user'] = [
        'id' => (int)$row['id'],
        'name' => $row['name'],
        'username' => $row['username'],
        'role' => $row['role'],
    ];
    $_SESSION['created_at'] = time();
    $_SESSION['last_seen'] = time();

    respond(publicUser($_SESSION['user']));
}

function handleLogout(): never
{
    if (currentUser() !== null) {
        verifyCsrf();
    }
    logoutUser();
    respond(['logged_out' => true]);
}

function handleCurrentUser(): never
{
    $user = currentUser();
    if ($user === null) {
        throw new ApiException('Silakan masuk terlebih dahulu.', 401);
    }
    respond(publicUser($user));
}

function handleChangePassword(array $input, array $user): never
{
    $current = (string)($input['current_password'] ?? '');
    $new = (string)($input['new_password'] ?? '');
    $confirm = (string)($input['confirm_password'] ?? '');

    if ($current === '' || $new === '' || $confirm === '') {
        throw new ApiException('Semua kolom password wajib diisi.', 422);
    }
    if (mb_strlen($new) < 8 || mb_strlen($new) > 72) {
        throw new ApiException('Password baru harus 8 sampai 72 karakter.', 422);
    }
    if ($new !== $confirm) {
        throw new ApiException('Konfirmasi password baru tidak sama.', 422);
    }
    if ($new === $current) {
        throw new ApiException('Password baru harus berbeda dari password lama.', 422);
    }

    $stmt = db()->prepare('SELECT password_hash FROM users WHERE id = ? AND is_active = 1 LIMIT 1');
    $stmt->execute([(int)$user['id']]);
    $row = $stmt->fetch();
    if (!$row || !password_verify($current, (string)$row['password_hash'])) {
        throw new ApiException('Password lama tidak sesuai.', 422);
    }

    $update = db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
    $update->execute([password_hash($new, PASSWORD_DEFAULT), (int)$user['id']]);

    session_regenerate_id(true);
    rotateCsrf();
    respond(publicUser($user));
}

/* ============================= Dashboard ============================= */

function handleDashboard(): never
{
    $pdo = db();
    $metrics = $pdo->query("SELECT
        COALESCE(SUM(CASE WHEN sold_at >= CURDATE() AND sold_at < DATE_ADD(CURDATE(), INTERVAL 1 DAY) THEN total ELSE 0 END), 0) AS today_sales,
        COUNT(CASE WHEN sold_at >= CURDATE() AND sold_at < DATE_ADD(CURDATE(), INTERVAL 1 DAY) THEN 1 END) AS today_transactions,
        COALESCE(SUM(CASE WHEN sold_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01') THEN total ELSE 0 END), 0) AS month_sales
      FROM sales")->fetch();

    $productStats = $pdo->query("SELECT
        COUNT(*) AS product_count,
        COALESCE(SUM(stock), 0) AS total_stock,
        COALESCE(SUM(stock * buy_price), 0) AS inventory_value,
        COALESCE(SUM(CASE WHEN stock <= minimum_stock THEN 1 ELSE 0 END), 0) AS low_stock_count
      FROM products WHERE is_active = 1")->fetch();

    $low = $pdo->query("SELECT p.id, p.name, p.stock, p.minimum_stock, p.image_path, c.name AS category
      FROM products p JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = 1 AND p.stock <= p.minimum_stock ORDER BY p.stock ASC, p.name ASC LIMIT 5")->fetchAll();

    $recent = $pdo->query("SELECT s.id, s.transaction_no, DATE_FORMAT(s.sold_at, '%Y-%m-%d %H:%i') AS sold_at,
        s.subtotal, s.discount, s.total, u.name AS cashier, COUNT(si.id) AS line_count, COALESCE(SUM(si.quantity), 0) AS item_count
      FROM sales s JOIN users u ON u.id = s.user_id LEFT JOIN sale_items si ON si.sale_id = s.id
      GROUP BY s.id, s.transaction_no, s.sold_at, s.subtotal, s.discount, s.total, u.name
      ORDER BY s.sold_at DESC LIMIT 8")->fetchAll();

    $chartRows = $pdo->query("SELECT DATE(sold_at) AS date, COALESCE(SUM(total), 0) AS total
      FROM sales WHERE sold_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
      GROUP BY DATE(sold_at) ORDER BY date ASC")->fetchAll();

    $byDate = [];
    foreach ($chartRows as $row) {
        $byDate[(string)$row['date']] = (float)$row['total'];
    }
    $chart = [];
    $start = new DateTimeImmutable('today -6 days');
    for ($i = 0; $i < 7; $i++) {
        $day = $start->modify("+{$i} days")->format('Y-m-d');
        $chart[] = ['date' => $day, 'total' => $byDate[$day] ?? 0.0];
    }

    respond([
        'metrics' => array_merge($metrics ?: [], $productStats ?: []),
        'low_stock' => $low,
        'recent_sales' => $recent,
        'chart' => $chart,
    ]);
}

/* ============================== Kategori ============================== */

function validateCategory(array $input, ?int $ignoreId = null): string
{
    $name = textField($input, 'name', 'Nama kategori', 2, 80);
    $stmt = db()->prepare('SELECT id FROM categories WHERE name = ? AND id <> ? LIMIT 1');
    $stmt->execute([$name, $ignoreId ?? 0]);
    if ($stmt->fetch()) {
        throw new ApiException('Nama kategori sudah digunakan.', 409);
    }
    return $name;
}

function handleCategoriesList(): never
{
    $rows = db()->query("SELECT c.id, c.name, COUNT(p.id) AS product_count
      FROM categories c LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id, c.name ORDER BY c.name")->fetchAll();
    respond($rows);
}

function handleCategoryCreate(array $input): never
{
    $name = validateCategory($input);
    $stmt = db()->prepare('INSERT INTO categories (name) VALUES (?)');
    $stmt->execute([$name]);
    respond(['id' => (int)db()->lastInsertId(), 'name' => $name], 201);
}

function handleCategoryUpdate(array $input): never
{
    $id = requestId($input);
    $name = validateCategory($input, $id);
    $stmt = db()->prepare('UPDATE categories SET name = ? WHERE id = ?');
    $stmt->execute([$name, $id]);
    if ($stmt->rowCount() === 0) {
        $check = db()->prepare('SELECT id FROM categories WHERE id = ?');
        $check->execute([$id]);
        if (!$check->fetch()) {
            throw new ApiException('Kategori tidak ditemukan.', 404);
        }
    }
    respond(['id' => $id, 'name' => $name]);
}

function handleCategoryDelete(array $input): never
{
    $id = requestId($input);
    $check = db()->prepare('SELECT COUNT(*) AS total FROM products WHERE category_id = ?');
    $check->execute([$id]);
    if ((int)$check->fetch()['total'] > 0) {
        throw new ApiException('Kategori masih dipakai oleh barang. Pindahkan barang ke kategori lain terlebih dahulu.', 409);
    }
    $stmt = db()->prepare('DELETE FROM categories WHERE id = ?');
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) {
        throw new ApiException('Kategori tidak ditemukan.', 404);
    }
    respond(['deleted' => $id]);
}

/* ============================== Supplier ============================== */

function validateSupplier(array $input): array
{
    return [
        'name' => textField($input, 'name', 'Nama supplier', 2, 150),
        'phone' => textField($input, 'phone', 'Telepon', 0, 30, false),
        'address' => textField($input, 'address', 'Alamat', 0, 255, false),
    ];
}

function handleSuppliersList(): never
{
    $rows = db()->query("SELECT s.id, s.name, s.phone, s.address, COUNT(r.id) AS receipt_count
      FROM suppliers s LEFT JOIN stock_receipts r ON r.supplier_id = s.id
      GROUP BY s.id, s.name, s.phone, s.address ORDER BY s.name")->fetchAll();
    respond($rows);
}

function handleSupplierCreate(array $input): never
{
    $s = validateSupplier($input);
    $stmt = db()->prepare('INSERT INTO suppliers (name, phone, address) VALUES (?, ?, ?)');
    $stmt->execute([$s['name'], $s['phone'] ?: null, $s['address'] ?: null]);
    respond(['id' => (int)db()->lastInsertId()], 201);
}

function handleSupplierUpdate(array $input): never
{
    $id = requestId($input);
    $s = validateSupplier($input);
    $exists = db()->prepare('SELECT id FROM suppliers WHERE id = ?');
    $exists->execute([$id]);
    if (!$exists->fetch()) {
        throw new ApiException('Supplier tidak ditemukan.', 404);
    }
    $stmt = db()->prepare('UPDATE suppliers SET name = ?, phone = ?, address = ? WHERE id = ?');
    $stmt->execute([$s['name'], $s['phone'] ?: null, $s['address'] ?: null, $id]);
    respond(['id' => $id]);
}

function handleSupplierDelete(array $input): never
{
    $id = requestId($input);
    $check = db()->prepare('SELECT COUNT(*) AS total FROM stock_receipts WHERE supplier_id = ?');
    $check->execute([$id]);
    if ((int)$check->fetch()['total'] > 0) {
        throw new ApiException('Supplier masih memiliki riwayat barang masuk sehingga tidak dapat dihapus.', 409);
    }
    $stmt = db()->prepare('DELETE FROM suppliers WHERE id = ?');
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) {
        throw new ApiException('Supplier tidak ditemukan.', 404);
    }
    respond(['deleted' => $id]);
}

/* ============================== Produk ============================== */

/** Validasi dan rapikan input produk (dipakai untuk tambah dan ubah). */
function validateProduct(array $in): array
{
    $name = textField($in, 'name', 'Nama barang', 2, 150);
    $code = strtoupper(trim((string)($in['code'] ?? '')));
    $image = trim((string)($in['image_path'] ?? ''));
    if ($image === '') {
        $image = 'assets/products/box.svg';
    }

    if (!preg_match('/^[A-Z0-9_-]{2,30}$/', $code)) {
        throw new ApiException('Kode barang hanya boleh huruf, angka, strip, atau garis bawah (2-30 karakter).', 422);
    }
    if (!preg_match('#^assets/products/[A-Za-z0-9_-]+\.(svg|png|jpg|jpeg|webp)$#', $image)) {
        throw new ApiException('Path foto harus berada di assets/products/ (svg, png, jpg, jpeg, atau webp).', 422);
    }

    $categoryId = (int)($in['category_id'] ?? 0);
    $check = db()->prepare('SELECT id FROM categories WHERE id = ?');
    $check->execute([$categoryId]);
    if (!$check->fetch()) {
        throw new ApiException('Kategori tidak ditemukan.', 422);
    }

    return [
        'category_id' => $categoryId,
        'code' => $code,
        'name' => $name,
        'buy_price' => numberField($in, 'buy_price', 'Harga beli'),
        'sell_price' => numberField($in, 'sell_price', 'Harga jual'),
        'minimum_stock' => intField($in, 'minimum_stock', 'Stok minimum'),
        'image_path' => $image,
    ];
}

function isDuplicateKey(PDOException $e): bool
{
    return (int)($e->errorInfo[1] ?? 0) === 1062;
}

function handleProductsList(): never
{
    $search = searchParam('search');
    $category = (int)($_GET['category_id'] ?? 0);
    $stockStatus = (string)($_GET['stock_status'] ?? '');

    $sql = "SELECT p.id, p.code, p.name, p.buy_price, p.sell_price, p.stock, p.minimum_stock,
            p.image_path, p.category_id, c.name AS category
            FROM products p JOIN categories c ON c.id = p.category_id WHERE p.is_active = 1";
    $params = [];

    if ($search !== '') {
        $sql .= ' AND (p.name LIKE ? OR p.code LIKE ?)';
        $params[] = "%{$search}%";
        $params[] = "%{$search}%";
    }
    if ($category > 0) {
        $sql .= ' AND p.category_id = ?';
        $params[] = $category;
    }
    if ($stockStatus === 'low') {
        $sql .= ' AND p.stock <= p.minimum_stock';
    } elseif ($stockStatus === 'out') {
        $sql .= ' AND p.stock <= 0';
    } elseif ($stockStatus === 'safe') {
        $sql .= ' AND p.stock > p.minimum_stock';
    } elseif ($stockStatus !== '') {
        throw new ApiException('Filter stok tidak valid.', 422);
    }

    $sql .= ' ORDER BY p.name ASC';
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    respond($stmt->fetchAll());
}

function handleProductCreate(array $input, array $user): never
{
    $p = validateProduct($input);
    $stock = intField($input, 'stock', 'Stok awal');
    $pdo = db();

    try {
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('INSERT INTO products (category_id, code, name, buy_price, sell_price, stock, minimum_stock, image_path) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([$p['category_id'], $p['code'], $p['name'], $p['buy_price'], $p['sell_price'], $stock, $p['minimum_stock'], $p['image_path']]);
        $id = (int)$pdo->lastInsertId();
        if ($stock > 0) {
            $move = $pdo->prepare("INSERT INTO stock_movements (product_id, movement_type, quantity, reference_table, reference_id, note, created_by) VALUES (?, 'ADJUSTMENT', ?, 'products', ?, 'Stok awal barang baru', ?)");
            $move->execute([$id, $stock, $id, $user['id']]);
        }
        $pdo->commit();
    } catch (PDOException $e) {
        rollbackIfNeeded();
        if (isDuplicateKey($e)) {
            throw new ApiException('Kode barang sudah digunakan.', 409);
        }
        throw $e;
    } catch (Throwable $e) {
        rollbackIfNeeded();
        throw $e;
    }

    respond(['id' => $id], 201);
}

function handleProductUpdate(array $input): never
{
    $id = requestId($input);
    $p = validateProduct($input);

    $exists = db()->prepare('SELECT id FROM products WHERE id = ? AND is_active = 1');
    $exists->execute([$id]);
    if (!$exists->fetch()) {
        throw new ApiException('Barang tidak ditemukan.', 404);
    }

    try {
        $stmt = db()->prepare('UPDATE products SET category_id = ?, code = ?, name = ?, buy_price = ?, sell_price = ?, minimum_stock = ?, image_path = ? WHERE id = ? AND is_active = 1');
        $stmt->execute([$p['category_id'], $p['code'], $p['name'], $p['buy_price'], $p['sell_price'], $p['minimum_stock'], $p['image_path'], $id]);
    } catch (PDOException $e) {
        if (isDuplicateKey($e)) {
            throw new ApiException('Kode barang sudah digunakan.', 409);
        }
        throw $e;
    }
    respond(['id' => $id]);
}

/** Hapus lunak: barang dinonaktifkan agar riwayat transaksi tetap utuh. */
function handleProductDelete(array $input): never
{
    $id = requestId($input);
    $stmt = db()->prepare('UPDATE products SET is_active = 0 WHERE id = ? AND is_active = 1');
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) {
        throw new ApiException('Barang tidak ditemukan.', 404);
    }
    respond(['deleted' => $id]);
}

/* ============================== Penjualan ============================== */

function handleSalesList(array $user): never
{
    $from = dateParam('from');
    $to = dateParam('to');
    $search = searchParam('q');
    $limit = min(500, max(1, (int)($_GET['limit'] ?? 100)));

    if ($from !== null && $to !== null && $from > $to) {
        throw new ApiException('Tanggal awal tidak boleh melebihi tanggal akhir.', 422);
    }

    $where = [];
    $params = [];
    if ($from !== null) {
        $where[] = 's.sold_at >= ?';
        $params[] = $from;
    }
    if ($to !== null) {
        $where[] = 's.sold_at < DATE_ADD(?, INTERVAL 1 DAY)';
        $params[] = $to;
    }
    if ($search !== '') {
        $where[] = '(s.transaction_no LIKE ? OR u.name LIKE ?)';
        $params[] = "%{$search}%";
        $params[] = "%{$search}%";
    }
    if ($user['role'] === 'cashier') {
        // Kasir hanya melihat transaksinya sendiri.
        $where[] = 's.user_id = ?';
        $params[] = $user['id'];
    } elseif (isset($_GET['user_id']) && (int)$_GET['user_id'] > 0) {
        $where[] = 's.user_id = ?';
        $params[] = (int)$_GET['user_id'];
    }

    $sql = "SELECT s.id, s.transaction_no, DATE_FORMAT(s.sold_at, '%Y-%m-%d %H:%i') AS sold_at,
        s.subtotal, s.discount, s.total, s.paid, s.change_amount, u.name AS cashier,
        COALESCE(SUM(si.quantity), 0) AS item_count
      FROM sales s JOIN users u ON u.id = s.user_id LEFT JOIN sale_items si ON si.sale_id = s.id"
        . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
        . " GROUP BY s.id, s.transaction_no, s.sold_at, s.subtotal, s.discount, s.total, s.paid, s.change_amount, u.name
            ORDER BY s.sold_at DESC LIMIT {$limit}";

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    respond($stmt->fetchAll());
}

function handleSaleDetail(array $user): never
{
    $id = requestId([]);
    $stmt = db()->prepare("SELECT s.id, s.transaction_no, DATE_FORMAT(s.sold_at, '%Y-%m-%d %H:%i') AS sold_at,
        s.subtotal, s.discount, s.total, s.paid, s.change_amount, s.user_id, u.name AS cashier
      FROM sales s JOIN users u ON u.id = s.user_id WHERE s.id = ?");
    $stmt->execute([$id]);
    $sale = $stmt->fetch();
    if (!$sale || ($user['role'] === 'cashier' && (int)$sale['user_id'] !== (int)$user['id'])) {
        throw new ApiException('Transaksi tidak ditemukan.', 404);
    }

    $items = db()->prepare('SELECT si.product_id, p.code, p.name, si.quantity, si.price, si.subtotal
      FROM sale_items si JOIN products p ON p.id = si.product_id WHERE si.sale_id = ? ORDER BY si.id');
    $items->execute([$id]);
    $sale['items'] = $items->fetchAll();
    respond($sale);
}

function handleSaleCreate(array $input, array $user): never
{
    $rawItems = $input['items'] ?? [];
    if (!is_array($rawItems) || !$rawItems) {
        throw new ApiException('Keranjang masih kosong.', 422);
    }
    if (count($rawItems) > 200) {
        throw new ApiException('Jumlah baris barang terlalu banyak.', 422);
    }

    // Gabungkan baris dengan produk yang sama agar pengecekan stok akurat.
    $wanted = [];
    foreach ($rawItems as $item) {
        if (!is_array($item)) {
            throw new ApiException('Detail barang tidak valid.', 422);
        }
        // Validasi ketat: produk & jumlah wajib bilangan bulat, bukan sekadar (int) truncation.
        $productId = intField($item, 'product_id', 'Produk');
        $quantity = intField($item, 'quantity', 'Jumlah', 10000);
        if ($productId < 1 || $quantity < 1) {
            throw new ApiException('Detail barang tidak valid.', 422);
        }
        $wanted[$productId] = ($wanted[$productId] ?? 0) + $quantity;
    }
    ksort($wanted); // urutan tetap mencegah deadlock saat mengunci baris

    $paid = numberField($input, 'paid', 'Pembayaran');
    $discount = (isset($input['discount']) && $input['discount'] !== '')
        ? numberField($input, 'discount', 'Diskon')
        : 0.0;

    $pdo = db();
    $pdo->beginTransaction();

    $lines = [];
    $subtotal = 0.0;
    $select = $pdo->prepare('SELECT id, name, sell_price, stock FROM products WHERE id = ? AND is_active = 1 FOR UPDATE');
    foreach ($wanted as $productId => $quantity) {
        $select->execute([$productId]);
        $product = $select->fetch();
        if (!$product) {
            throw new ApiException('Produk tidak ditemukan atau sudah tidak aktif.', 404);
        }
        if ((int)$product['stock'] < $quantity) {
            throw new ApiException("Stok {$product['name']} tidak mencukupi (tersisa {$product['stock']}).", 409);
        }
        $lineTotal = round((float)$product['sell_price'] * $quantity, 2);
        $subtotal += $lineTotal;
        $lines[] = ['product' => $product, 'quantity' => $quantity, 'subtotal' => $lineTotal];
    }

    if ($discount > $subtotal) {
        throw new ApiException('Diskon tidak boleh melebihi subtotal.', 422);
    }
    $total = round($subtotal - $discount, 2);
    if ($paid < $total) {
        throw new ApiException('Pembayaran kurang dari total transaksi.', 422);
    }
    $change = round($paid - $total, 2);
    $transactionNo = transactionNo('TRX-');

    $sale = $pdo->prepare('INSERT INTO sales (transaction_no, user_id, subtotal, discount, total, paid, change_amount) VALUES (?, ?, ?, ?, ?, ?, ?)');
    $sale->execute([$transactionNo, $user['id'], $subtotal, $discount, $total, $paid, $change]);
    $saleId = (int)$pdo->lastInsertId();

    $lineStmt = $pdo->prepare('INSERT INTO sale_items (sale_id, product_id, quantity, price, subtotal) VALUES (?, ?, ?, ?, ?)');
    $stockStmt = $pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
    $moveStmt = $pdo->prepare("INSERT INTO stock_movements (product_id, movement_type, quantity, reference_table, reference_id, note, created_by) VALUES (?, 'OUT', ?, 'sales', ?, ?, ?)");
    foreach ($lines as $row) {
        $product = $row['product'];
        $lineStmt->execute([$saleId, $product['id'], $row['quantity'], $product['sell_price'], $row['subtotal']]);
        $stockStmt->execute([$row['quantity'], $product['id']]);
        $moveStmt->execute([$product['id'], $row['quantity'], $saleId, 'Penjualan kasir ' . $transactionNo, $user['id']]);
    }
    $pdo->commit();

    respond([
        'sale_id' => $saleId,
        'transaction_no' => $transactionNo,
        'sold_at' => date('Y-m-d H:i'),
        'subtotal' => $subtotal,
        'discount' => $discount,
        'total' => $total,
        'paid' => $paid,
        'change' => $change,
        'cashier' => $user['name'],
    ], 201);
}

/* ============================= Barang masuk ============================= */

function handleStockInList(): never
{
    $from = dateParam('from');
    $to = dateParam('to');
    $search = searchParam('q');
    $limit = min(500, max(1, (int)($_GET['limit'] ?? 100)));

    if ($from !== null && $to !== null && $from > $to) {
        throw new ApiException('Tanggal awal tidak boleh melebihi tanggal akhir.', 422);
    }

    $where = [];
    $params = [];
    if ($from !== null) {
        $where[] = 'r.received_at >= ?';
        $params[] = $from;
    }
    if ($to !== null) {
        $where[] = 'r.received_at < DATE_ADD(?, INTERVAL 1 DAY)';
        $params[] = $to;
    }
    if ($search !== '') {
        $where[] = '(r.receipt_no LIKE ? OR s.name LIKE ?)';
        $params[] = "%{$search}%";
        $params[] = "%{$search}%";
    }

    $sql = "SELECT r.id, r.receipt_no, DATE_FORMAT(r.received_at, '%Y-%m-%d %H:%i') AS received_at,
      s.name AS supplier, u.name AS user_name, r.total_cost, COUNT(ri.id) AS line_count,
      GROUP_CONCAT(CONCAT(p.name, ' x', ri.quantity) SEPARATOR ', ') AS items
      FROM stock_receipts r JOIN suppliers s ON s.id = r.supplier_id JOIN users u ON u.id = r.user_id
      JOIN stock_receipt_items ri ON ri.receipt_id = r.id JOIN products p ON p.id = ri.product_id"
        . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
        . " GROUP BY r.id, r.receipt_no, r.received_at, s.name, u.name, r.total_cost
            ORDER BY r.received_at DESC LIMIT {$limit}";
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    respond($stmt->fetchAll());
}

function handleStockInDetail(): never
{
    $id = requestId([]);
    $stmt = db()->prepare("SELECT r.id, r.receipt_no, DATE_FORMAT(r.received_at, '%Y-%m-%d %H:%i') AS received_at,
        r.total_cost, r.notes, s.name AS supplier, u.name AS user_name
      FROM stock_receipts r JOIN suppliers s ON s.id = r.supplier_id JOIN users u ON u.id = r.user_id
      WHERE r.id = ?");
    $stmt->execute([$id]);
    $receipt = $stmt->fetch();
    if (!$receipt) {
        throw new ApiException('Penerimaan barang tidak ditemukan.', 404);
    }
    $items = db()->prepare('SELECT ri.product_id, p.code, p.name, ri.quantity, ri.buy_price, ri.subtotal
      FROM stock_receipt_items ri JOIN products p ON p.id = ri.product_id
      WHERE ri.receipt_id = ? ORDER BY ri.id');
    $items->execute([$id]);
    $receipt['items'] = $items->fetchAll();
    respond($receipt);
}

function handleStockInCreate(array $input, array $user): never
{
    $supplierId = (int)($input['supplier_id'] ?? 0);
    $items = $input['items'] ?? [];
    if ($supplierId < 1 || !is_array($items) || !$items) {
        throw new ApiException('Supplier dan item stok masuk wajib diisi.', 422);
    }
    if (count($items) > 200) {
        throw new ApiException('Jumlah baris barang masuk terlalu banyak.', 422);
    }

    $pdo = db();
    $supplier = $pdo->prepare('SELECT id FROM suppliers WHERE id = ?');
    $supplier->execute([$supplierId]);
    if (!$supplier->fetch()) {
        throw new ApiException('Supplier tidak ditemukan.', 422);
    }

    // Gabungkan produk yang sama agar stok dan harga beli dihitung sekali.
    $merged = [];
    foreach ($items as $item) {
        if (!is_array($item)) {
            throw new ApiException('Detail stok masuk tidak valid.', 422);
        }
        // Validasi ketat: produk & jumlah wajib bilangan bulat, bukan sekadar (int) truncation.
        $productId = intField($item, 'product_id', 'Produk');
        $quantity = intField($item, 'quantity', 'Jumlah', 100000);
        $buyPrice = numberField($item, 'buy_price', 'Harga beli');
        if ($productId < 1 || $quantity < 1) {
            throw new ApiException('Detail stok masuk tidak valid.', 422);
        }
        if (!isset($merged[$productId])) {
            $merged[$productId] = ['quantity' => 0, 'cost' => 0.0];
        }
        $merged[$productId]['quantity'] += $quantity;
        $merged[$productId]['cost'] += round($quantity * $buyPrice, 2);
    }
    ksort($merged);

    // Validasi catatan sebelum membuka transaksi agar tidak menahan lock tanpa perlu.
    $notes = textField($input, 'notes', 'Catatan', 0, 255, false);

    $pdo->beginTransaction();
    $totalCost = 0.0;
    $rows = [];
    $check = $pdo->prepare('SELECT id, name FROM products WHERE id = ? AND is_active = 1 FOR UPDATE');
    foreach ($merged as $productId => $data) {
        $check->execute([$productId]);
        $product = $check->fetch();
        if (!$product) {
            throw new ApiException('Produk stok masuk tidak ditemukan atau sudah tidak aktif.', 404);
        }
        $quantity = (int)$data['quantity'];
        $buyPrice = round((float)$data['cost'] / $quantity, 2);
        $line = round($quantity * $buyPrice, 2);
        $totalCost += $line;
        $rows[] = [$productId, $quantity, $buyPrice, $line];
    }

    $receipt = $pdo->prepare('INSERT INTO stock_receipts (receipt_no, supplier_id, user_id, total_cost, notes) VALUES (?, ?, ?, ?, ?)');
    $receipt->execute([transactionNo('IN-'), $supplierId, $user['id'], $totalCost, $notes ?: null]);
    $receiptId = (int)$pdo->lastInsertId();

    $lineStmt = $pdo->prepare('INSERT INTO stock_receipt_items (receipt_id, product_id, quantity, buy_price, subtotal) VALUES (?, ?, ?, ?, ?)');
    $stockStmt = $pdo->prepare('UPDATE products SET stock = stock + ?, buy_price = ? WHERE id = ?');
    $moveStmt = $pdo->prepare("INSERT INTO stock_movements (product_id, movement_type, quantity, reference_table, reference_id, note, created_by) VALUES (?, 'IN', ?, 'stock_receipts', ?, 'Penerimaan barang', ?)");
    foreach ($rows as [$productId, $quantity, $buyPrice, $line]) {
        $lineStmt->execute([$receiptId, $productId, $quantity, $buyPrice, $line]);
        $stockStmt->execute([$quantity, $buyPrice, $productId]);
        $moveStmt->execute([$productId, $quantity, $receiptId, $user['id']]);
    }
    $pdo->commit();

    respond(['receipt_id' => $receiptId, 'total_cost' => $totalCost], 201);
}

function handleStockMovements(): never
{
    $productId = (int)($_GET['product_id'] ?? 0);
    $type = strtoupper(trim((string)($_GET['type'] ?? '')));
    $from = dateParam('from');
    $to = dateParam('to');
    $limit = min(500, max(1, (int)($_GET['limit'] ?? 100)));

    if ($type !== '' && !in_array($type, ['IN', 'OUT', 'ADJUSTMENT'], true)) {
        throw new ApiException('Tipe pergerakan stok tidak valid.', 422);
    }
    if ($from !== null && $to !== null && $from > $to) {
        throw new ApiException('Tanggal awal tidak boleh melebihi tanggal akhir.', 422);
    }

    $where = [];
    $params = [];
    if ($productId > 0) {
        $where[] = 'm.product_id = ?';
        $params[] = $productId;
    }
    if ($type !== '') {
        $where[] = 'm.movement_type = ?';
        $params[] = $type;
    }
    if ($from !== null) {
        $where[] = 'm.created_at >= ?';
        $params[] = $from;
    }
    if ($to !== null) {
        $where[] = 'm.created_at < DATE_ADD(?, INTERVAL 1 DAY)';
        $params[] = $to;
    }

    $sql = "SELECT m.id, m.product_id, p.code, p.name, m.movement_type, m.quantity, m.reference_table,
        m.reference_id, m.note, DATE_FORMAT(m.created_at, '%Y-%m-%d %H:%i') AS created_at, u.name AS user_name
      FROM stock_movements m JOIN products p ON p.id = m.product_id JOIN users u ON u.id = m.created_by"
        . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
        . " ORDER BY m.created_at DESC, m.id DESC LIMIT {$limit}";
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    respond($stmt->fetchAll());
}

/* =============================== Laporan =============================== */

function handleReports(): never
{
    $from = dateParam('from') ?? date('Y-m-d', strtotime('-29 days'));
    $to = dateParam('to') ?? date('Y-m-d');
    if ($from > $to) {
        throw new ApiException('Tanggal awal tidak boleh melebihi tanggal akhir.', 422);
    }

    $start = new DateTimeImmutable($from);
    $end = new DateTimeImmutable($to);
    if ($start->diff($end)->days > 366) {
        throw new ApiException('Rentang laporan maksimal 366 hari.', 422);
    }

    $range = [$from, $to];
    $pdo = db();

    $summary = $pdo->prepare('SELECT COUNT(*) AS transactions, COALESCE(SUM(total), 0) AS revenue,
        COALESCE(SUM(discount), 0) AS discounts, COALESCE(SUM(subtotal), 0) AS subtotal
      FROM sales WHERE sold_at >= ? AND sold_at < DATE_ADD(?, INTERVAL 1 DAY)');
    $summary->execute($range);
    $summaryRow = $summary->fetch();

    $items = $pdo->prepare('SELECT COALESCE(SUM(si.quantity), 0) AS items_sold,
        COALESCE(SUM(si.subtotal - si.quantity * p.buy_price), 0) AS margin
      FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products p ON p.id = si.product_id
      WHERE s.sold_at >= ? AND s.sold_at < DATE_ADD(?, INTERVAL 1 DAY)');
    $items->execute($range);
    $itemsRow = $items->fetch();

    $daily = $pdo->prepare('SELECT DATE(sold_at) AS date, COUNT(*) AS transactions, COALESCE(SUM(total), 0) AS total
      FROM sales WHERE sold_at >= ? AND sold_at < DATE_ADD(?, INTERVAL 1 DAY)
      GROUP BY DATE(sold_at) ORDER BY date ASC');
    $daily->execute($range);

    $top = $pdo->prepare('SELECT p.id, p.code, p.name, SUM(si.quantity) AS quantity, SUM(si.subtotal) AS revenue
      FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products p ON p.id = si.product_id
      WHERE s.sold_at >= ? AND s.sold_at < DATE_ADD(?, INTERVAL 1 DAY)
      GROUP BY p.id, p.code, p.name ORDER BY quantity DESC, revenue DESC LIMIT 10');
    $top->execute($range);

    $byCategory = $pdo->prepare('SELECT c.name AS category, SUM(si.quantity) AS quantity, SUM(si.subtotal) AS revenue
      FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products p ON p.id = si.product_id
      JOIN categories c ON c.id = p.category_id
      WHERE s.sold_at >= ? AND s.sold_at < DATE_ADD(?, INTERVAL 1 DAY)
      GROUP BY c.id, c.name ORDER BY revenue DESC');
    $byCategory->execute($range);

    $byCashier = $pdo->prepare('SELECT u.name AS cashier, COUNT(*) AS transactions, COALESCE(SUM(s.total), 0) AS revenue
      FROM sales s JOIN users u ON u.id = s.user_id
      WHERE s.sold_at >= ? AND s.sold_at < DATE_ADD(?, INTERVAL 1 DAY)
      GROUP BY u.id, u.name ORDER BY revenue DESC');
    $byCashier->execute($range);

    $transactions = (int)$summaryRow['transactions'];
    $revenue = (float)$summaryRow['revenue'];

    respond([
        'from' => $from,
        'to' => $to,
        'summary' => [
            'transactions' => $transactions,
            'revenue' => $revenue,
            'subtotal' => (float)$summaryRow['subtotal'],
            'discounts' => (float)$summaryRow['discounts'],
            'items_sold' => (int)$itemsRow['items_sold'],
            'average_basket' => $transactions > 0 ? round($revenue / $transactions, 2) : 0,
            // Estimasi memakai harga beli terbaru, dikurangi total diskon.
            'estimated_profit' => round((float)$itemsRow['margin'] - (float)$summaryRow['discounts'], 2),
        ],
        'daily' => $daily->fetchAll(),
        'top_products' => $top->fetchAll(),
        'by_category' => $byCategory->fetchAll(),
        'by_cashier' => $byCashier->fetchAll(),
    ]);
}

/* ============================== Routing ============================== */

function rollbackIfNeeded(): void
{
    try {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
    } catch (Throwable) {
        // Abaikan kegagalan rollback; error asli tetap dilaporkan.
    }
}

try {
    $resource = (string)($_GET['resource'] ?? 'dashboard');
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    $input = requestBody();
    $route = "{$method} {$resource}";

    // Route publik (belum perlu login). Login tetap wajib CSRF.
    switch ($route) {
        case 'POST login':
            handleLogin($input);
        case 'POST logout':
            handleLogout();
        case 'GET current-user':
            handleCurrentUser();
    }

    // Route lain wajib login dan sesuai peran.
    $user = authorize($resource, $method);

    switch ($route) {
        case 'GET dashboard':
            handleDashboard();
        case 'GET categories':
            handleCategoriesList();
        case 'POST categories':
            handleCategoryCreate($input);
        case 'PUT categories':
            handleCategoryUpdate($input);
        case 'DELETE categories':
            handleCategoryDelete($input);
        case 'GET suppliers':
            handleSuppliersList();
        case 'POST suppliers':
            handleSupplierCreate($input);
        case 'PUT suppliers':
            handleSupplierUpdate($input);
        case 'DELETE suppliers':
            handleSupplierDelete($input);
        case 'GET products':
            handleProductsList();
        case 'POST products':
            handleProductCreate($input, $user);
        case 'PUT products':
            handleProductUpdate($input);
        case 'DELETE products':
            handleProductDelete($input);
        case 'GET sales':
            handleSalesList($user);
        case 'GET sale-detail':
            handleSaleDetail($user);
        case 'POST sales':
            handleSaleCreate($input, $user);
        case 'GET stock-in':
            handleStockInList();
        case 'GET stock-in-detail':
            handleStockInDetail();
        case 'POST stock-in':
            handleStockInCreate($input, $user);
        case 'GET stock-movements':
            handleStockMovements();
        case 'GET reports':
            handleReports();
        case 'POST change-password':
            handleChangePassword($input, $user);
    }

    throw new ApiException('Resource tidak ditemukan.', 404);
} catch (ApiException $e) {
    rollbackIfNeeded();
    respond(['message' => $e->getMessage()], $e->status());
} catch (Throwable $e) {
    rollbackIfNeeded();
    error_log('[tokobuslamet] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    respond(['message' => 'Terjadi kesalahan pada server. Pastikan database sudah di-import dan config.php benar.'], 500);
}
