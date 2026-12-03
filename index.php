<?php
declare(strict_types=1);

require __DIR__ . '/src/bootstrap.php';

$user = currentUser();
if ($user === null) {
    header('Location: login.php');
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
  <meta name="description" content="Toko Bu Slamet — aplikasi kasir, penjualan, dan stok gudang.">
  <meta name="csrf-token" content="<?= htmlspecialchars($csrf, ENT_QUOTES, 'UTF-8') ?>">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="assets/icons/icon-192.png">
  <link rel="apple-touch-icon" href="assets/icons/icon-192.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="apple-mobile-web-app-title" content="Toko Bu Slamet">
  <title>Toko Bu Slamet — Kasir</title>
  <link rel="stylesheet" href="assets/style.css?v=5">
  <link rel="stylesheet" href="assets/extra.css?v=5">
</head>
<body>
  <a class="skip-link" href="#app">Lewati ke konten utama</a>

  <div class="app-shell">
    <div class="drawer-backdrop" id="drawerBackdrop" hidden></div>

    <aside class="drawer" id="drawer" aria-label="Menu utama">
      <div class="brand">
        <div class="brand-mark">TB</div>
        <div><strong>Toko Bu Slamet</strong><span>Kasir &amp; Gudang</span></div>
      </div>

      <div class="nav-label">Menu Utama</div>
      <nav class="nav-list" id="navList"></nav>

      <div class="drawer-spacer"></div>

      <div class="drawer-footer">
        <div class="drawer-status">
          <span class="status-dot" id="dbStatusDot"></span>
          <span id="dbStatusText">Memeriksa koneksi...</span>
        </div>
        <button class="drawer-action" id="accountButton" type="button">
          <span class="drawer-action-icon" aria-hidden="true">&#128100;</span>
          Akun &amp; Password
        </button>
        <button class="drawer-action" id="installButton" type="button" hidden>
          <span class="drawer-action-icon" aria-hidden="true">&#11015;</span>
          Instal Aplikasi
        </button>
        <div class="drawer-version">Toko Bu Slamet v3.0.0</div>
      </div>
    </aside>

    <div class="main-shell" id="mainContent">
      <header class="topbar">
        <div class="topbar-left">
          <button class="menu-button" id="menuButton" aria-label="Buka menu" aria-controls="drawer" aria-expanded="false">
            <span></span><span></span><span></span>
          </button>
          <div class="breadcrumb">Toko Bu Slamet <b>/</b> <strong id="pageLabel">Kasir</strong></div>
        </div>
        <div class="topbar-right">
          <div class="top-date" id="todayText"></div>
          <div class="connection-pill" id="connectionPill" title="Status koneksi">
            <span class="status-dot"></span><span id="connectionText">MySQL</span>
          </div>
          <button class="notification" id="notifyButton" type="button" aria-label="Lihat barang dengan stok menipis">
            <span class="bell-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>
            </span>
            <i id="notifyCount" hidden>0</i>
          </button>
          <div class="user" id="userBlock" title="Akun pengguna">
            <div class="avatar" id="userAvatar">--</div>
            <div class="user-text">
              <strong id="userName">Memuat...</strong>
              <span id="userRole">Menghubungkan database</span>
            </div>
          </div>
          <button class="btn btn-logout" id="logoutButton" type="button">Keluar</button>
        </div>
      </header>

      <div class="offline-banner" id="offlineBanner" hidden>
        Anda sedang offline. Data transaksi tidak dapat disimpan sampai koneksi kembali.
      </div>

      <div class="page-content" id="app" role="main" aria-live="polite">
        <div class="card pad loading-card">
          <span class="spinner" aria-hidden="true"></span>
          <div><strong>Memuat aplikasi...</strong><p>Menyiapkan data toko dari database.</p></div>
        </div>
      </div>
    </div>
  </div>

  <div id="modalRoot"></div>
  <div id="toastRoot" class="toast-root" aria-live="polite" aria-atomic="true"></div>

  <noscript>
    <div class="noscript-warning">JavaScript diperlukan untuk menggunakan aplikasi ini. Aktifkan JavaScript di browser Anda.</div>
  </noscript>

  <script src="assets/app.js?v=6" defer></script>
</body>
</html>
