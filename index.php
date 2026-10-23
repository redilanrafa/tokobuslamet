<?php
?><!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#246bdb">
  <meta name="description" content="Toko Bu Slamet — aplikasi kasir, penjualan, dan stok gudang.">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="assets/icons/icon-192.png">
  <title>Toko Bu Slamet — Kasir</title>
  <link rel="stylesheet" href="assets/style.css">
</head>
<body>
  <div class="app-shell">
    <aside class="drawer" id="drawer">
      <div class="brand"><div class="brand-mark">TB</div><div><strong>Toko Bu Slamet</strong><span>Kasir & Gudang</span></div></div>
      <div class="nav-label">Menu Utama</div>
      <nav class="nav-list">
        <button class="nav-link" data-page="cashier"><span class="nav-icon"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 9h8M8 13h5"/></svg></span>Kasir</button>
        <button class="nav-link" data-page="dashboard"><span class="nav-icon"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/></svg></span>Dashboard</button>
        <button class="nav-link" data-page="products"><span class="nav-icon"><svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>Data Barang</button>
        <button class="nav-link" data-page="inventory"><span class="nav-icon"><svg viewBox="0 0 24 24"><path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>Stok Gudang</button>
        <button class="nav-link" data-page="stock-in"><span class="nav-icon"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>Barang Masuk</button>
        <button class="nav-link" data-page="sales"><span class="nav-icon"><svg viewBox="0 0 24 24"><path d="M5 19 19 5"/><path d="M9 5h10v10"/></svg></span>Penjualan</button>
      </nav>
      <div class="drawer-spacer"></div>
      <div class="drawer-footer"><span class="status-dot"></span><span>Database MySQL aktif</span></div>
    </aside>
    <main class="main-shell">
      <header class="topbar">
        <div class="topbar-left"><button class="menu-button" id="menuButton" aria-label="Buka menu"><span></span><span></span><span></span></button><div class="breadcrumb">Toko Bu Slamet <b>/</b> <strong id="pageLabel">Kasir</strong></div></div>
        <div class="topbar-right"><div class="top-date" id="todayText"></div><div class="connection-pill"><span class="status-dot"></span>MySQL</div><button class="notification" aria-label="Notifikasi"><span class="bell-icon"><svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg></span><i>3</i></button><div class="user"><div class="avatar" id="userAvatar">--</div><div><strong id="userName">Memuat...</strong><span id="userRole">Menghubungkan database</span></div></div></div>
      </header>
      <div class="page-content" id="app"></div>
    </main>
  </div>
  <div id="modalRoot"></div>
  <div id="toastRoot"></div>
  <script src="assets/app.js"></script>
</body>
</html>
