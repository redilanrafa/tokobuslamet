<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$config = require __DIR__ . '/config.php';

function db(): PDO {
    static $pdo = null;
    global $config;
    if ($pdo instanceof PDO) return $pdo;
    $dsn = "mysql:host={$config['host']};port={$config['port']};dbname={$config['database']};charset={$config['charset']}";
    $pdo = new PDO($dsn, $config['username'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function body(): array {
    $json = json_decode(file_get_contents('php://input'), true);
    return is_array($json) ? $json : [];
}

function respond(mixed $data, int $status = 200): never {
    http_response_code($status);
    echo json_encode(['success' => $status < 400, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $message, int $status = 400): never {
    respond(['message' => $message], $status);
}

function requireMethod(string $expected): void {
    if ($_SERVER['REQUEST_METHOD'] !== $expected) fail('Method tidak diizinkan.', 405);
}

function requestId(array $input): int {
    $id = (int)($input['id'] ?? $_GET['id'] ?? 0);
    if ($id < 1) fail('ID tidak valid.');
    return $id;
}

function transactionNo(string $prefix): string {
    return $prefix . date('ymdHis') . random_int(10, 99);
}

try {
    $pdo = db();
    $resource = $_GET['resource'] ?? 'dashboard';
    $method = $_SERVER['REQUEST_METHOD'];
    $input = body();

    if ($resource === 'dashboard' && $method === 'GET') {
        $metrics = $pdo->query("SELECT
            COALESCE(SUM(CASE WHEN DATE(sold_at) = CURDATE() THEN total ELSE 0 END), 0) AS today_sales,
            COUNT(CASE WHEN DATE(sold_at) = CURDATE() THEN 1 END) AS today_transactions,
            (SELECT COALESCE(SUM(stock), 0) FROM products WHERE is_active = 1) AS total_stock,
            (SELECT COUNT(*) FROM products WHERE is_active = 1 AND stock <= minimum_stock) AS low_stock_count
          FROM sales")->fetch();
        $low = $pdo->query("SELECT p.id, p.name, p.stock, p.minimum_stock, p.image_path, c.name AS category
          FROM products p JOIN categories c ON c.id = p.category_id
          WHERE p.is_active = 1 AND p.stock <= p.minimum_stock ORDER BY p.stock ASC LIMIT 5")->fetchAll();
        $recent = $pdo->query("SELECT s.id, s.transaction_no, DATE_FORMAT(s.sold_at, '%Y-%m-%d %H:%i') AS sold_at,
            s.total, u.name AS cashier, COUNT(si.id) AS line_count, COALESCE(SUM(si.quantity), 0) AS item_count
          FROM sales s JOIN users u ON u.id = s.user_id LEFT JOIN sale_items si ON si.sale_id = s.id
          GROUP BY s.id ORDER BY s.sold_at DESC LIMIT 8")->fetchAll();
        $chart = $pdo->query("SELECT DATE(sold_at) AS date, COALESCE(SUM(total), 0) AS total
          FROM sales WHERE sold_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
          GROUP BY DATE(sold_at) ORDER BY date ASC")->fetchAll();
        respond(['metrics' => $metrics, 'low_stock' => $low, 'recent_sales' => $recent, 'chart' => $chart]);
    }

    if ($resource === 'current-user' && $method === 'GET') {
        $user = $pdo->query("SELECT id, name, username, role, CASE role WHEN 'admin' THEN 'Administrator' WHEN 'cashier' THEN 'Kasir' ELSE 'Petugas Gudang' END AS role_label FROM users WHERE is_active = 1 ORDER BY id LIMIT 1")->fetch();
        if (!$user) fail('Belum ada pengguna aktif di database.', 404);
        respond($user);
    }

    if ($resource === 'categories' && $method === 'GET') {
        respond($pdo->query('SELECT id, name FROM categories ORDER BY name')->fetchAll());
    }

    if ($resource === 'suppliers' && $method === 'GET') {
        respond($pdo->query('SELECT id, name, phone FROM suppliers ORDER BY name')->fetchAll());
    }

    if ($resource === 'products' && $method === 'GET') {
        $search = trim((string)($_GET['search'] ?? ''));
        $category = (int)($_GET['category_id'] ?? 0);
        $sql = "SELECT p.id, p.code, p.name, p.buy_price, p.sell_price, p.stock, p.minimum_stock,
                p.image_path, p.category_id, c.name AS category
                FROM products p JOIN categories c ON c.id = p.category_id WHERE p.is_active = 1";
        $params = [];
        if ($search !== '') { $sql .= ' AND (p.name LIKE ? OR p.code LIKE ?)'; $params[] = "%{$search}%"; $params[] = "%{$search}%"; }
        if ($category > 0) { $sql .= ' AND p.category_id = ?'; $params[] = $category; }
        $sql .= ' ORDER BY p.name';
        $stmt = $pdo->prepare($sql); $stmt->execute($params);
        respond($stmt->fetchAll());
    }

    if ($resource === 'products' && $method === 'POST') {
        $required = ['category_id', 'code', 'name', 'buy_price', 'sell_price', 'stock', 'minimum_stock', 'image_path'];
        foreach ($required as $field) if (!array_key_exists($field, $input)) fail("Field {$field} wajib diisi.");
        $stmt = $pdo->prepare("INSERT INTO products (category_id, code, name, buy_price, sell_price, stock, minimum_stock, image_path)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([(int)$input['category_id'], trim($input['code']), trim($input['name']), (float)$input['buy_price'], (float)$input['sell_price'], (int)$input['stock'], (int)$input['minimum_stock'], trim($input['image_path'])]);
        respond(['id' => (int)$pdo->lastInsertId()], 201);
    }

    if ($resource === 'products' && $method === 'PUT') {
        $id = requestId($input);
        $stmt = $pdo->prepare("UPDATE products SET category_id = ?, code = ?, name = ?, buy_price = ?, sell_price = ?, minimum_stock = ?, image_path = ? WHERE id = ?");
        $stmt->execute([(int)$input['category_id'], trim($input['code']), trim($input['name']), (float)$input['buy_price'], (float)$input['sell_price'], (int)$input['minimum_stock'], trim($input['image_path']), $id]);
        respond(['updated' => $stmt->rowCount()]);
    }

    if ($resource === 'sales' && $method === 'GET') {
        $stmt = $pdo->query("SELECT s.id, s.transaction_no, DATE_FORMAT(s.sold_at, '%Y-%m-%d %H:%i') AS sold_at,
          s.subtotal, s.discount, s.total, s.paid, s.change_amount, u.name AS cashier
          FROM sales s JOIN users u ON u.id = s.user_id ORDER BY s.sold_at DESC LIMIT 100");
        respond($stmt->fetchAll());
    }

    if ($resource === 'sales' && $method === 'POST') {
        $items = $input['items'] ?? [];
        $paid = (float)($input['paid'] ?? 0);
        $userId = (int)($input['user_id'] ?? 0);
        if ($userId < 1 || !$items || $paid < 0) fail('Pengguna, item transaksi, dan pembayaran wajib valid.');
        $pdo->beginTransaction();
        $subtotal = 0;
        $locked = [];
        foreach ($items as $item) {
            $productId = (int)($item['product_id'] ?? 0);
            $quantity = (int)($item['quantity'] ?? 0);
            if ($productId < 1 || $quantity < 1) fail('Detail barang tidak valid.');
            $stmt = $pdo->prepare('SELECT id, name, sell_price, stock FROM products WHERE id = ? AND is_active = 1 FOR UPDATE');
            $stmt->execute([$productId]);
            $product = $stmt->fetch();
            if (!$product) fail('Produk tidak ditemukan.');
            if ((int)$product['stock'] < $quantity) fail("Stok {$product['name']} tidak mencukupi.");
            $line = (float)$product['sell_price'] * $quantity;
            $subtotal += $line;
            $locked[] = ['product' => $product, 'quantity' => $quantity, 'subtotal' => $line];
        }
        $discount = (float)($input['discount'] ?? 0);
        $total = max(0, $subtotal - $discount);
        if ($paid < $total) fail('Pembayaran kurang dari total transaksi.');
        $change = $paid - $total;
        $sale = $pdo->prepare('INSERT INTO sales (transaction_no, user_id, subtotal, discount, total, paid, change_amount) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $sale->execute([transactionNo('TRX-'), $userId, $subtotal, $discount, $total, $paid, $change]);
        $saleId = (int)$pdo->lastInsertId();
        $lineStmt = $pdo->prepare('INSERT INTO sale_items (sale_id, product_id, quantity, price, subtotal) VALUES (?, ?, ?, ?, ?)');
        $stockStmt = $pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
        $movementStmt = $pdo->prepare("INSERT INTO stock_movements (product_id, movement_type, quantity, reference_table, reference_id, note, created_by) VALUES (?, 'OUT', ?, 'sales', ?, ?, ?)");
        foreach ($locked as $row) {
            $product = $row['product'];
            $lineStmt->execute([$saleId, $product['id'], $row['quantity'], $product['sell_price'], $row['subtotal']]);
            $stockStmt->execute([$row['quantity'], $product['id']]);
            $movementStmt->execute([$product['id'], $row['quantity'], $saleId, 'Penjualan kasir', $userId]);
        }
        $pdo->commit();
        respond(['sale_id' => $saleId, 'total' => $total, 'change' => $change], 201);
    }

    if ($resource === 'stock-in' && $method === 'GET') {
        $stmt = $pdo->query("SELECT r.id, r.receipt_no, DATE_FORMAT(r.received_at, '%Y-%m-%d %H:%i') AS received_at,
          s.name AS supplier, u.name AS user_name, r.total_cost, GROUP_CONCAT(CONCAT(p.name, ' x', ri.quantity) SEPARATOR ', ') AS items
          FROM stock_receipts r JOIN suppliers s ON s.id = r.supplier_id JOIN users u ON u.id = r.user_id
          JOIN stock_receipt_items ri ON ri.receipt_id = r.id JOIN products p ON p.id = ri.product_id
          GROUP BY r.id ORDER BY r.received_at DESC LIMIT 100");
        respond($stmt->fetchAll());
    }

    if ($resource === 'stock-in' && $method === 'POST') {
        $supplierId = (int)($input['supplier_id'] ?? 0);
        $userId = (int)($input['user_id'] ?? 0);
        $items = $input['items'] ?? [];
        if ($supplierId < 1 || $userId < 1 || !$items) fail('Pengguna, supplier, dan item stok masuk wajib diisi.');
        $pdo->beginTransaction();
        $totalCost = 0; $rows = [];
        foreach ($items as $item) {
            $productId = (int)($item['product_id'] ?? 0); $quantity = (int)($item['quantity'] ?? 0); $buyPrice = (float)($item['buy_price'] ?? 0);
            if ($productId < 1 || $quantity < 1 || $buyPrice < 0) fail('Detail stok masuk tidak valid.');
            $check = $pdo->prepare('SELECT id FROM products WHERE id = ? AND is_active = 1'); $check->execute([$productId]);
            if (!$check->fetch()) fail('Produk stok masuk tidak ditemukan.');
            $line = $quantity * $buyPrice; $totalCost += $line; $rows[] = [$productId, $quantity, $buyPrice, $line];
        }
        $receipt = $pdo->prepare('INSERT INTO stock_receipts (receipt_no, supplier_id, user_id, total_cost, notes) VALUES (?, ?, ?, ?, ?)');
        $receipt->execute([transactionNo('IN-'), $supplierId, $userId, $totalCost, trim((string)($input['notes'] ?? ''))]);
        $receiptId = (int)$pdo->lastInsertId();
        $lineStmt = $pdo->prepare('INSERT INTO stock_receipt_items (receipt_id, product_id, quantity, buy_price, subtotal) VALUES (?, ?, ?, ?, ?)');
        $stockStmt = $pdo->prepare('UPDATE products SET stock = stock + ?, buy_price = ? WHERE id = ?');
        $movementStmt = $pdo->prepare("INSERT INTO stock_movements (product_id, movement_type, quantity, reference_table, reference_id, note, created_by) VALUES (?, 'IN', ?, 'stock_receipts', ?, ?, ?)");
        foreach ($rows as [$productId, $quantity, $buyPrice, $line]) {
            $lineStmt->execute([$receiptId, $productId, $quantity, $buyPrice, $line]);
            $stockStmt->execute([$quantity, $buyPrice, $productId]);
            $movementStmt->execute([$productId, $quantity, $receiptId, 'Penerimaan barang', $userId]);
        }
        $pdo->commit();
        respond(['receipt_id' => $receiptId, 'total_cost' => $totalCost], 201);
    }

    fail('Resource tidak ditemukan.', 404);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    fail($e->getMessage(), 500);
}
