<?php
declare(strict_types=1);

require __DIR__ . '/src/bootstrap.php';

$user = currentUser();
if ($user !== null) {
    header('Location: index.php');
    exit;
}

$csrf = csrfToken();
$csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
header('Content-Security-Policy: ' . $csp);
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: geolocation=(), microphone=(), camera=()');
?><!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#246bdb">
  <meta name="description" content="Masuk ke aplikasi kasir, penjualan, dan stok Toko Bu Slamet.">
  <meta name="csrf-token" content="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="assets/icons/icon-192.png">
  <link rel="apple-touch-icon" href="assets/icons/icon-192.png">
  <title>Masuk — Toko Bu Slamet</title>
  <link rel="stylesheet" href="assets/style.css?v=5">
  <link rel="stylesheet" href="assets/extra.css?v=5">
</head>
<body class="login-body">
  <main class="login-shell">
    <section class="login-intro" aria-label="Informasi aplikasi">
      <div class="login-intro-brand">
        <div class="login-mark">TB</div>
        <div>
          <strong>Toko Bu Slamet</strong>
          <span>Sistem Kasir &amp; Gudang</span>
        </div>
      </div>
      <h1>Kelola penjualan dan stok dalam satu tempat.</h1>
      <p>Kasir cepat, stok akurat, laporan penjualan, dan akses sesuai peran pengguna.</p>
      <ul class="login-features">
        <li>Transaksi kasir dengan stok real-time</li>
        <li>Pencatatan barang masuk dan riwayat stok</li>
        <li>Laporan penjualan berdasarkan periode</li>
      </ul>
    </section>

    <section class="login-card" aria-labelledby="loginTitle">
      <div class="login-card-head">
        <div class="login-brand">
          <div class="login-mark">TB</div>
          <div>
            <h2 id="loginTitle">Masuk ke akun Anda</h2>
            <p>Gunakan akun yang diberikan administrator.</p>
          </div>
        </div>
      </div>

      <form id="loginForm" novalidate>
        <div class="login-error" id="loginError" role="alert" hidden></div>

        <label for="username">Username</label>
        <input id="username" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="50" autofocus required>

        <label for="password">Password</label>
        <div class="password-field">
          <input id="password" name="password" type="password" autocomplete="current-password" maxlength="200" required>
          <button type="button" class="password-toggle" id="togglePassword" aria-label="Tampilkan password" aria-pressed="false">Lihat</button>
        </div>

        <button type="submit" id="loginButton">
          <span class="button-label">Masuk</span>
          <span class="button-spinner" aria-hidden="true"></span>
        </button>
      </form>

      <p class="login-hint">Akun demo tersedia di dokumentasi <code>README.md</code>. Ganti password sebelum digunakan di produksi.</p>
    </section>
  </main>

  <noscript>
    <div class="noscript-warning">JavaScript diperlukan untuk menggunakan aplikasi ini. Aktifkan JavaScript di browser Anda.</div>
  </noscript>

  <script src="assets/login.js?v=5" defer></script>
</body>
</html>
