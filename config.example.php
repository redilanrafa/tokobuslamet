<?php
/**
 * Contoh konfigurasi database Toko Bu Slamet.
 *
 * Cara pakai:
 *   1. Salin file ini menjadi config.php.
 *   2. Sesuaikan host, port, database, username, dan password.
 *   3. Jangan commit config.php ke repository.
 *
 * Nilai juga dapat diisi lewat environment variable:
 * TBS_DB_HOST, TBS_DB_PORT, TBS_DB_DATABASE, TBS_DB_USERNAME,
 * TBS_DB_PASSWORD, TBS_TIMEZONE.
 */

$env = static function (string $key, string $default): string {
    $value = getenv($key);
    return $value === false || $value === '' ? $default : $value;
};

return [
    'host' => $env('TBS_DB_HOST', '127.0.0.1'),
    'port' => $env('TBS_DB_PORT', '3306'),
    'database' => $env('TBS_DB_DATABASE', 'toko_bu_slamet'),
    'username' => $env('TBS_DB_USERNAME', 'root'),
    'password' => $env('TBS_DB_PASSWORD', ''),
    'charset' => 'utf8mb4',
    'timezone' => $env('TBS_TIMEZONE', 'Asia/Jakarta'),
];
