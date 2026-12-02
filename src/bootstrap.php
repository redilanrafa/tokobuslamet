<?php
declare(strict_types=1);

/**
 * Bootstrap bersama: konfigurasi, koneksi database, session, autentikasi,
 * hak akses per peran (role), proteksi CSRF, dan helper respons JSON.
 * Dipakai oleh api.php, login.php, dan index.php.
 */

date_default_timezone_set((string)(getenv('TBS_TIMEZONE') ?: 'Asia/Jakarta'));

const SESSION_IDLE_SECONDS = 7200;   // sesi berakhir setelah 2 jam tidak aktif
const SESSION_MAX_SECONDS = 43200;   // batas absolut 12 jam sejak login
const LOGIN_MAX_ATTEMPTS = 5;        // per sesi
const LOGIN_WINDOW_SECONDS = 300;
const LOGIN_IP_MAX_ATTEMPTS = 12;    // per alamat IP
const LOGIN_IP_WINDOW_SECONDS = 600;
// Hash palsu agar waktu proses tetap mirip saat username tidak ditemukan.
const DUMMY_HASH = '$2y$10$Yfgt5v7nAa4WlgrM9z2TpuP2nIykYpOUw8pBIKzkTmf4PryhXsp7e';

const ROLE_LABELS = [
    'admin' => 'Administrator',
    'cashier' => 'Kasir',
    'warehouse' => 'Petugas Gudang',
];

/**
 * Daftar hak akses: resource => method => peran yang diizinkan.
 * Semua endpoint selain login/logout/current-user wajib melewati authorize().
 */
const PERMISSIONS = [
    'dashboard'       => ['GET' => ['admin', 'cashier', 'warehouse']],
    'categories'      => [
        'GET'    => ['admin', 'cashier', 'warehouse'],
        'POST'   => ['admin'],
        'PUT'    => ['admin'],
        'DELETE' => ['admin'],
    ],
    'suppliers'       => [
        'GET'    => ['admin', 'cashier', 'warehouse'],
        'POST'   => ['admin'],
        'PUT'    => ['admin'],
        'DELETE' => ['admin'],
    ],
    'products'        => [
        'GET'    => ['admin', 'cashier', 'warehouse'],
        'POST'   => ['admin', 'warehouse'],
        'PUT'    => ['admin', 'warehouse'],
        'DELETE' => ['admin', 'warehouse'],
    ],
    'sales'           => [
        'GET'  => ['admin', 'cashier'],
        'POST' => ['admin', 'cashier'],
    ],
    'sale-detail'     => ['GET' => ['admin', 'cashier']],
    'stock-in'        => [
        'GET'  => ['admin', 'warehouse'],
        'POST' => ['admin', 'warehouse'],
    ],
    'stock-in-detail' => ['GET' => ['admin', 'warehouse']],
    'stock-movements' => ['GET' => ['admin', 'warehouse']],
    'reports'         => ['GET' => ['admin']],
    'change-password' => ['POST' => ['admin', 'cashier', 'warehouse']],
];

/** Exception yang membawa kode status HTTP dan pesan aman untuk pengguna. */
final class ApiException extends RuntimeException
{
    private int $status;

    public function __construct(string $message, int $status = 400)
    {
        parent::__construct($message);
        $this->status = $status;
    }

    public function status(): int
    {
        return $this->status;
    }
}

/* ----------------------------- Database ----------------------------- */

function config(): array
{
    static $config = null;
    if (is_array($config)) {
        return $config;
    }

    $path = __DIR__ . '/../config.php';
    if (!is_file($path)) {
        throw new ApiException('File config.php belum ada. Salin config.example.php menjadi config.php lalu sesuaikan kredensial MySQL.', 500);
    }

    $loaded = require $path;
    if (!is_array($loaded)) {
        throw new ApiException('Format config.php tidak valid. File harus mengembalikan array konfigurasi.', 500);
    }

    $required = ['host', 'port', 'database', 'username'];
    foreach ($required as $key) {
        if (!array_key_exists($key, $loaded) || $loaded[$key] === '') {
            throw new ApiException("Konfigurasi database '{$key}' belum diisi di config.php.", 500);
        }
    }

    $config = $loaded + [
        'charset' => 'utf8mb4',
        'timezone' => 'Asia/Jakarta',
    ];
    return $config;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $c = config();
    $charset = (string)($c['charset'] ?? 'utf8mb4');
    $dsn = "mysql:host={$c['host']};port={$c['port']};dbname={$c['database']};charset={$charset}";

    try {
        $pdo = new PDO($dsn, (string)$c['username'], (string)($c['password'] ?? ''), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        // Samakan zona waktu koneksi dengan Asia/Jakarta agar laporan harian konsisten.
        $pdo->exec("SET time_zone = '+07:00'");
    } catch (PDOException $e) {
        error_log('[tokobuslamet] Koneksi database gagal: ' . $e->getMessage());
        throw new ApiException('Database belum dapat dihubungi. Pastikan MySQL aktif, database sudah di-import, dan config.php benar.', 500);
    }

    return $pdo;
}

/* ------------------------------ Session ------------------------------ */

function isHttps(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (int)($_SERVER['SERVER_PORT'] ?? 0) === 443;
}

function startSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');

    session_name('TBS_SESSID');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => isHttps(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function currentUser(): ?array
{
    startSession();
    $user = $_SESSION['user'] ?? null;
    if (!is_array($user)) {
        return null;
    }

    $now = time();
    $created = (int)($_SESSION['created_at'] ?? 0);
    $lastSeen = (int)($_SESSION['last_seen'] ?? 0);

    if (($created > 0 && $now - $created > SESSION_MAX_SECONDS)
        || ($lastSeen > 0 && $now - $lastSeen > SESSION_IDLE_SECONDS)) {
        logoutUser();
        return null;
    }

    // Validasi ulang ke database agar akun yang dinonaktifkan langsung kehilangan akses.
    try {
        $stmt = db()->prepare('SELECT id, name, username, role, is_active FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([(int)($user['id'] ?? 0)]);
        $fresh = $stmt->fetch();
        if (!$fresh || (int)$fresh['is_active'] !== 1) {
            logoutUser();
            return null;
        }
        $user = [
            'id' => (int)$fresh['id'],
            'name' => $fresh['name'],
            'username' => $fresh['username'],
            'role' => $fresh['role'],
        ];
        $_SESSION['user'] = $user;
    } catch (Throwable $e) {
        // Jika database sedang bermasalah, sesi tetap dipertahankan agar halaman
        // bisa menampilkan pesan error yang ramah; endpoint API tetap akan gagal.
        error_log('[tokobuslamet] Validasi sesi gagal: ' . $e->getMessage());
    }

    $_SESSION['last_seen'] = $now;
    return $user;
}

function logoutUser(): void
{
    startSession();
    $_SESSION = [];

    if (session_status() === PHP_SESSION_ACTIVE) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => $params['path'] ?: '/',
            'domain' => $params['domain'] ?? '',
            'secure' => (bool)($params['secure'] ?? false),
            'httponly' => (bool)($params['httponly'] ?? true),
            'samesite' => $params['samesite'] ?? 'Lax',
        ]);
        session_destroy();
    }
}

function csrfToken(): string
{
    startSession();
    if (empty($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return (string)$_SESSION['csrf'];
}

function rotateCsrf(): string
{
    startSession();
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return (string)$_SESSION['csrf'];
}

function verifyCsrf(): void
{
    $sent = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['_csrf'] ?? '');
    if ($sent === '' || !hash_equals(csrfToken(), $sent)) {
        throw new ApiException('Token keamanan tidak valid atau kedaluwarsa. Muat ulang halaman lalu coba lagi.', 403);
    }
}

/** Data pengguna yang aman dikirim ke browser (tanpa hash password). */
function publicUser(array $user): array
{
    return [
        'id' => (int)$user['id'],
        'name' => $user['name'],
        'username' => $user['username'],
        'role' => $user['role'],
        'role_label' => ROLE_LABELS[$user['role']] ?? $user['role'],
        'csrf' => csrfToken(),
    ];
}

/** Pastikan pengguna sudah login dan perannya boleh mengakses resource ini. */
function authorize(string $resource, string $method): array
{
    $user = currentUser();
    if ($user === null) {
        throw new ApiException('Silakan masuk terlebih dahulu.', 401);
    }

    if (!isset(PERMISSIONS[$resource])) {
        throw new ApiException('Resource tidak ditemukan.', 404);
    }

    $allowed = PERMISSIONS[$resource][$method] ?? null;
    if ($allowed === null) {
        throw new ApiException('Metode tidak diizinkan untuk resource ini.', 405);
    }

    if (!in_array($user['role'], $allowed, true)) {
        throw new ApiException('Anda tidak memiliki akses ke fitur ini.', 403);
    }

    if ($method !== 'GET') {
        verifyCsrf();
    }

    return $user;
}

/* ----------------------- Pembatasan percobaan login ----------------------- */

function clientIp(): string
{
    return (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
}

function loginThrottleFile(): string
{
    return rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR)
        . DIRECTORY_SEPARATOR . 'tbs_login_' . hash('sha256', clientIp()) . '.json';
}

function readIpThrottle(): array
{
    $file = loginThrottleFile();
    if (!is_file($file)) {
        return [];
    }
    $raw = @file_get_contents($file);
    if ($raw === false) {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function writeIpThrottle(array $data): void
{
    $file = loginThrottleFile();
    @file_put_contents($file, json_encode($data), LOCK_EX);
}

function loginThrottleCheck(): void
{
    $now = time();

    $fail = $_SESSION['login_fail'] ?? null;
    if (is_array($fail) && $now - (int)($fail['since'] ?? 0) <= LOGIN_WINDOW_SECONDS
        && (int)($fail['count'] ?? 0) >= LOGIN_MAX_ATTEMPTS) {
        throw new ApiException('Terlalu banyak percobaan login. Coba lagi dalam beberapa menit.', 429);
    }

    $ip = readIpThrottle();
    if ($ip && $now - (int)($ip['since'] ?? 0) <= LOGIN_IP_WINDOW_SECONDS
        && (int)($ip['count'] ?? 0) >= LOGIN_IP_MAX_ATTEMPTS) {
        throw new ApiException('Terlalu banyak percobaan login dari perangkat ini. Coba lagi nanti.', 429);
    }
}

function loginThrottleFail(): void
{
    $now = time();

    $fail = $_SESSION['login_fail'] ?? null;
    if (!is_array($fail) || $now - (int)($fail['since'] ?? 0) > LOGIN_WINDOW_SECONDS) {
        $fail = ['count' => 0, 'since' => $now];
    }
    $fail['count'] = (int)$fail['count'] + 1;
    $_SESSION['login_fail'] = $fail;

    $ip = readIpThrottle();
    if (!$ip || $now - (int)($ip['since'] ?? 0) > LOGIN_IP_WINDOW_SECONDS) {
        $ip = ['count' => 0, 'since' => $now];
    }
    $ip['count'] = (int)$ip['count'] + 1;
    writeIpThrottle($ip);
}

function loginThrottleClear(): void
{
    unset($_SESSION['login_fail']);
    $file = loginThrottleFile();
    if (is_file($file)) {
        @unlink($file);
    }
}

/* --------------------------- Helper request/respons --------------------------- */

function requestBody(): array
{
    $json = json_decode((string)file_get_contents('php://input'), true);
    return is_array($json) ? $json : [];
}

function respond(mixed $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode(
        ['success' => $status < 400, 'data' => $data],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );
    exit;
}

function requestId(array $input): int
{
    $id = (int)($input['id'] ?? $_GET['id'] ?? 0);
    if ($id < 1) {
        throw new ApiException('ID tidak valid.', 422);
    }
    return $id;
}

/** Ambil angka >= 0 dari input; lempar error validasi jika tidak valid. */
function numberField(array $input, string $key, string $label, float $max = 999999999.0): float
{
    $value = $input[$key] ?? null;
    if (!is_numeric($value) || (float)$value < 0 || (float)$value > $max) {
        throw new ApiException("{$label} harus berupa angka 0 atau lebih.", 422);
    }
    return round((float)$value, 2);
}

function intField(array $input, string $key, string $label, int $max = 1000000): int
{
    $value = $input[$key] ?? null;
    if (!is_numeric($value) || (int)$value < 0 || (int)$value > $max || (float)$value != (int)$value) {
        throw new ApiException("{$label} harus berupa bilangan bulat 0 atau lebih.", 422);
    }
    return (int)$value;
}

/** Baca parameter tanggal YYYY-MM-DD dari query string, atau null jika kosong. */
function dateParam(string $key): ?string
{
    $value = trim((string)($_GET[$key] ?? ''));
    if ($value === '') {
        return null;
    }
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m) || !checkdate((int)$m[2], (int)$m[3], (int)$m[1])) {
        throw new ApiException('Format tanggal harus YYYY-MM-DD.', 422);
    }
    return $value;
}

/** Batasi panjang teks pencarian agar query LIKE tidak berlebihan. */
function searchParam(string $key, int $max = 100): string
{
    $value = trim((string)($_GET[$key] ?? ''));
    if (mb_strlen($value) > $max) {
        $value = mb_substr($value, 0, $max);
    }
    return $value;
}

/** Teks bebas untuk nama/catatan; menolak karakter kontrol. */
function textField(array $input, string $key, string $label, int $min, int $max, bool $required = true): string
{
    $value = trim((string)($input[$key] ?? ''));
    if ($value === '') {
        if ($required) {
            throw new ApiException("{$label} wajib diisi.", 422);
        }
        return '';
    }
    if (mb_strlen($value) < $min || mb_strlen($value) > $max) {
        throw new ApiException("{$label} harus {$min} sampai {$max} karakter.", 422);
    }
    if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $value)) {
        throw new ApiException("{$label} mengandung karakter yang tidak valid.", 422);
    }
    return $value;
}

function transactionNo(string $prefix): string
{
    return $prefix . date('ymdHis') . random_int(1000, 9999);
}

/** True jika koneksi sudah dibuat dan sedang berada dalam transaksi. */
function db_in_transaction(): bool
{
    try {
        return db()->inTransaction();
    } catch (Throwable) {
        return false;
    }
}
