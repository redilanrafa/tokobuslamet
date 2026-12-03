/* Toko Bu Slamet — logika frontend (kasir, gudang, laporan, PWA).
   Semua data berasal dari api.php. Akses menu mengikuti peran pengguna. */

'use strict';

const APP_VERSION = '3.0.0';
const HELD_KEY = 'tbs_held_orders_v1';
const PRODUCT_IMAGES = [
  'assets/products/beras.svg',
  'assets/products/mi.svg',
  'assets/products/gula.svg',
  'assets/products/minyak.svg',
  'assets/products/kopi.svg',
  'assets/products/teh.svg',
  'assets/products/telur.svg',
  'assets/products/sabun.svg',
  'assets/products/air.svg',
  'assets/products/box.svg'
];

const ROLE_PAGES = {
  admin: ['cashier', 'dashboard', 'products', 'inventory', 'stock-in', 'sales', 'reports'],
  cashier: ['cashier', 'dashboard', 'sales'],
  warehouse: ['dashboard', 'products', 'inventory', 'stock-in']
};

const NAV = [
  { page: 'cashier', label: 'Kasir', svg: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 9h8M8 13h5"/></svg>' },
  { page: 'dashboard', label: 'Dashboard', svg: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/></svg>' },
  { page: 'products', label: 'Data Barang', svg: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>' },
  { page: 'inventory', label: 'Stok Gudang', svg: '<svg viewBox="0 0 24 24"><path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>' },
  { page: 'stock-in', label: 'Barang Masuk', svg: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>' },
  { page: 'sales', label: 'Penjualan', svg: '<svg viewBox="0 0 24 24"><path d="M5 19 19 5"/><path d="M9 5h10v10"/></svg>' },
  { page: 'reports', label: 'Laporan', svg: '<svg viewBox="0 0 24 24"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>' }
];

const pad2 = n => String(n).padStart(2, '0');
const toDateStr = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayStr = () => toDateStr(new Date());
const daysAgoStr = n => { const d = new Date(); d.setDate(d.getDate() - n); return toDateStr(d); };

const state = {
  page: 'cashier',
  user: null,
  csrf: '',
  products: [],
  categories: [],
  suppliers: [],
  cart: [],
  search: '',
  categoryId: 0,
  stockFilter: 'all',
  dashboard: null,
  report: null,
  sales: [],
  stockReceipts: [],
  salesFilter: { from: '', to: '', q: '', preset: 'all' },
  reportFilter: { from: daysAgoStr(29), to: todayStr(), preset: '30' },
  stockInFilter: { q: '' },
  paid: '',
  discount: '',
  currentPageError: null
};

const app = document.getElementById('app');
let deferredInstallPrompt = null;
let searchTimer = null;

/* ------------------------------- Helper UI ------------------------------- */

const esc = value => String(value ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
// Pastikan satu spasi setelah "Rp" (ICU berbeda-beda memakai spasi biasa/NBSP).
const money = value => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0)).replace(/Rp\s*/, 'Rp ');
const number = value => new Intl.NumberFormat('id-ID').format(Number(value || 0));
const dateText = value => {
  if (!value) return '-';
  const raw = String(value);
  const d = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T') + (raw.length === 10 ? 'T00:00:00' : ''));
  return Number.isNaN(d.getTime()) ? raw : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
};
const dateShort = value => {
  if (!value) return '-';
  const raw = String(value);
  const d = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T') + (raw.length === 10 ? 'T00:00:00' : ''));
  return Number.isNaN(d.getTime()) ? raw : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
};
const dateTimeText = value => {
  if (!value) return '-';
  const raw = String(value);
  const d = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? raw : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const compactMoney = value => {
  const n = Number(value || 0);
  if (n >= 1000000000) return `${(n / 1000000000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
  if (n >= 1000000) return `${(n / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  if (n >= 1000) return `${(n / 1000).toLocaleString('id-ID', { maximumFractionDigits: 0 })} rb`;
  return number(n);
};
const image = product => `<img src="${esc(product.image_path || 'assets/products/box.svg')}" alt="${esc(product.name)}" loading="lazy">`;

const icon = name => ({
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="m16 16 5 5"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  trend: '<svg viewBox="0 0 24 24"><path d="M5 19 19 5"/><path d="M9 5h10v10"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="m4 8 8-4 8 4-8 4-8-4Z"/><path d="M4 8v8l8 4 8-4V8"/><path d="M12 12v8"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><path d="M12 4 21 20H3L12 4Z"/><path d="M12 9v5M12 17h.01"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 19 19 5"/><path d="M9 5h10v10"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/><path d="M3 4h2l2.2 10.2a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 2-1.6L21 7H6"/></svg>',
  money: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 12h10M12 9v6"/></svg>',
  history: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  users: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="18" cy="9" r="2"/><path d="M16 20c0-2.2 1.3-4 3-4s3 1.8 3 4"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="m4 16-1 5 5-1L19 9l-4-4L4 16Z"/><path d="m13 7 4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 21h16"/></svg>',
  print: '<svg viewBox="0 0 24 24"><path d="M7 8V3h10v5"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 14h10v7H7z"/></svg>',
  filter: '<svg viewBox="0 0 24 24"><path d="M4 5h16l-6 7v6l-4 2v-8L4 5Z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7L20 8"/><path d="M20 3v5h-5"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
}[name] || '');

function metricCard(label, value, iconName, foot = '', className = '') {
  return `<div class="card metric ${esc(className)}"><div class="metric-top"><span>${esc(label)}</span><span class="metric-icon">${icon(iconName)}</span></div><div class="metric-value">${esc(value)}</div><div class="metric-foot">${foot}</div></div>`;
}

function emptyState(iconName, title, description, action = '') {
  return `<div class="empty-state"><div class="empty-icon">${icon(iconName)}</div><h3>${esc(title)}</h3><p>${esc(description)}</p>${action}</div>`;
}

function commonHead(eyebrow, title, description, actions = '') {
  return `<div class="section-head"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="head-actions">${actions}</div></div>`;
}

function loadingCard(text = 'Memuat data...') {
  return `<div class="card pad loading-card"><span class="spinner" aria-hidden="true"></span><div><strong>${esc(text)}</strong><p>Mengambil data terbaru dari database.</p></div></div>`;
}

function errorPage(error, page = state.page) {
  return `<div class="card pad error-state"><div class="error-icon">${icon('alert')}</div><h2>Data belum dapat dimuat</h2><p>${esc(error?.message || 'Terjadi kesalahan yang tidak diketahui.')}</p><p class="muted">Pastikan Apache dan MySQL aktif, database sudah di-import, dan <code>config.php</code> benar.</p><button class="btn btn-primary" data-retry="${esc(page)}">${icon('refresh')} Coba lagi</button></div>`;
}

function setButtonBusy(button, busy, text = 'Menyimpan...') {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.classList.add('is-loading');
    button.innerHTML = `<span class="spinner spinner-sm" aria-hidden="true"></span> ${esc(text)}`;
  } else {
    button.disabled = false;
    button.classList.remove('is-loading');
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

/* ------------------------------- Toast/modal ------------------------------- */

function toast(message, type = 'info') {
  const root = document.getElementById('toastRoot');
  if (!root) return;
  const el = document.createElement('div');
  const iconName = type === 'success' ? 'check' : type === 'error' ? 'alert' : 'info';
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span class="toast-icon">${icon(iconName)}</span><span class="toast-message">${esc(message)}</span><button type="button" class="toast-close" data-dismiss-toast aria-label="Tutup notifikasi">${icon('close')}</button>`;
  root.appendChild(el);
  while (root.children.length > 4) root.firstElementChild.remove();
  setTimeout(() => { if (el.isConnected) el.remove(); }, type === 'error' ? 6000 : 3800);
}

function showError(error) {
  toast(error?.message || 'Terjadi kesalahan.', 'error');
}

function openModal({ title, body, size = '', footer = '' }) {
  const root = document.getElementById('modalRoot');
  if (!root) return;
  root.innerHTML = `<div class="modal-backdrop" data-modal-backdrop><div class="modal ${size}" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-head"><h2 id="modalTitle">${esc(title)}</h2><button type="button" class="modal-close" data-close-modal aria-label="Tutup">${icon('close')}</button></div><div class="modal-body">${body}</div>${footer ? `<div class="modal-footer">${footer}</div>` : ''}</div></div>`;
  document.body.classList.add('modal-open');
  const first = root.querySelector('input, select, textarea, button:not(.modal-close)');
  if (first) setTimeout(() => { try { first.focus(); } catch (e) { /* noop */ } }, 40);
}

function closeModal() {
  const root = document.getElementById('modalRoot');
  if (root) root.innerHTML = '';
  document.body.classList.remove('modal-open');
}

function modalError(message) {
  const box = document.getElementById('modalError');
  if (!box) { toast(message, 'error'); return; }
  box.textContent = message;
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearModalError() {
  const box = document.getElementById('modalError');
  if (box) { box.hidden = true; box.textContent = ''; }
}

function confirmAction({ title, message, confirmLabel = 'Hapus', danger = true, onConfirm }) {
  openModal({
    title,
    size: 'modal-sm',
    body: `<div class="confirm-body"><div class="confirm-icon ${danger ? 'is-danger' : ''}">${icon(danger ? 'alert' : 'info')}</div><p>${esc(message)}</p></div><div class="modal-error" id="modalError" hidden></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirmButton">${esc(confirmLabel)}</button></div>`
  });
  const button = document.getElementById('confirmButton');
  button.addEventListener('click', async () => {
    clearModalError();
    setButtonBusy(button, true, 'Memproses...');
    try {
      // Tutup konfirmasi lebih dulu agar callback bisa membuka modal baru
      // (mis. Kelola Kategori/Supplier, Pesanan Ditahan) tanpa tertutup.
      closeModal();
      await onConfirm();
    } catch (error) {
      // modalError beralih ke toast bila modal konfirmasi sudah tertutup.
      modalError(error.message || 'Gagal memproses permintaan.');
    }
  });
}

/* -------------------------------- API client -------------------------------- */

function queryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `&${text}` : '';
}

async function api(resource, { method = 'GET', body = null, params = {} } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && state.csrf) headers['X-CSRF-Token'] = state.csrf;

  let response;
  try {
    response = await fetch(`api.php?resource=${encodeURIComponent(resource)}${queryString(params)}`, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      body: body !== null ? JSON.stringify(body) : undefined
    });
  } catch (error) {
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi dan pastikan Apache serta MySQL aktif.');
  }

  let json = null;
  try { json = await response.json(); } catch (error) { /* respons bukan JSON */ }

  if (response.status === 401) {
    if (!window.location.pathname.endsWith('login.php')) window.location.href = 'login.php';
    throw new Error('Sesi berakhir. Silakan masuk kembali.');
  }

  if (!response.ok || !json || !json.success) {
    const err = new Error(json?.data?.message || `Permintaan gagal (${response.status}).`);
    err.status = response.status;
    err.data = json?.data;
    throw err;
  }

  return json.data;
}

/* ------------------------------- Data loader ------------------------------- */

async function loadCategoriesAndSuppliers() {
  const [categories, suppliers] = await Promise.all([api('categories'), api('suppliers')]);
  state.categories = categories;
  state.suppliers = suppliers;
}

async function loadBase() {
  const user = await api('current-user');
  state.user = user;
  state.csrf = user.csrf || '';
  await Promise.all([loadCategoriesAndSuppliers(), loadDashboard()]);
  updateUserUi();
  updateNotify();
  setDbStatus(true);
}

function setDbStatus(online) {
  const text = document.getElementById('dbStatusText');
  const dot = document.getElementById('dbStatusDot');
  if (text) text.textContent = online ? 'MySQL terhubung' : 'MySQL terputus';
  if (dot) dot.classList.toggle('is-online', online);
}

async function loadProducts() {
  state.products = await api('products', {
    params: {
      search: state.search,
      category_id: state.categoryId || '',
      stock_status: state.stockFilter === 'all' ? '' : state.stockFilter
    }
  });
}

async function loadDashboard() {
  state.dashboard = await api('dashboard');
  updateNotify();
}

async function loadSales() {
  const { from, to, q } = state.salesFilter;
  state.sales = await api('sales', { params: { from, to, q, limit: 200 } });
}

async function loadStockReceipts() {
  state.stockReceipts = await api('stock-in', { params: { q: state.stockInFilter.q, limit: 200 } });
}

async function loadReport() {
  const { from, to } = state.reportFilter;
  state.report = await api('reports', { params: { from, to } });
}

async function refreshProductData() {
  await Promise.all([loadProducts(), loadDashboard(), loadCategoriesAndSuppliers()]);
}

/* ------------------------------- Navigasi/UI ------------------------------- */

const allowed = page => (ROLE_PAGES[state.user?.role] || []).includes(page);
const canManageProducts = () => ['admin', 'warehouse'].includes(state.user?.role);
const isAdmin = () => state.user?.role === 'admin';
const firstAllowedPage = () => (ROLE_PAGES[state.user?.role] || [])[0] || 'dashboard';
const pageName = (page = state.page) => NAV.find(item => item.page === page)?.label || 'Kasir';

function buildNav() {
  const list = document.getElementById('navList');
  if (!list) return;
  const pages = ROLE_PAGES[state.user?.role] || [];
  list.innerHTML = NAV.filter(item => pages.includes(item.page))
    .map(item => `<button type="button" class="nav-link" data-page="${item.page}"><span class="nav-icon">${item.svg}</span>${esc(item.label)}</button>`)
    .join('');
}

function updateUserUi() {
  if (!state.user) return;
  const name = document.getElementById('userName');
  const role = document.getElementById('userRole');
  const avatar = document.getElementById('userAvatar');
  if (name) name.textContent = state.user.name;
  if (role) role.textContent = state.user.role_label || state.user.role;
  if (avatar) avatar.textContent = state.user.name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
}

function updateNotify() {
  const count = Number(state.dashboard?.metrics?.low_stock_count || 0);
  const badge = document.getElementById('notifyCount');
  const button = document.getElementById('notifyButton');
  if (badge) {
    badge.textContent = count;
    badge.hidden = count <= 0;
  }
  if (button) button.title = `${count} barang stok menipis`;
}

function updateConnectionUi() {
  const online = navigator.onLine !== false;
  const banner = document.getElementById('offlineBanner');
  const text = document.getElementById('connectionText');
  const pill = document.getElementById('connectionPill');
  if (banner) banner.hidden = online;
  if (text) text.textContent = online ? 'MySQL' : 'Offline';
  if (pill) pill.classList.toggle('is-offline', !online);
}

function setDrawer(open) {
  const drawer = document.getElementById('drawer');
  const backdrop = document.getElementById('drawerBackdrop');
  const button = document.getElementById('menuButton');
  if (drawer) drawer.classList.toggle('open', open);
  if (backdrop) backdrop.hidden = !open;
  if (button) button.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('drawer-open', open);
}

function updateNavActive() {
  document.querySelectorAll('.nav-link').forEach(button => button.classList.toggle('active', button.dataset.page === state.page));
}

function showLoadingPage(label) {
  if (!app) return;
  app.innerHTML = `<div class="section-head"><div><div class="eyebrow">Memuat</div><h1>${esc(label)}</h1><p>Menyiapkan data terbaru dari database.</p></div></div>${loadingCard(`Memuat ${label.toLowerCase()}...`)}`;
}

function render() {
  if (!state.user || !app) return;
  document.getElementById('pageLabel').textContent = pageName();
  updateUserUi();
  updateNotify();
  updateNavActive();
  updateConnectionUi();

  const pages = {
    cashier: cashierPage,
    dashboard: dashboardPage,
    products: productsPage,
    inventory: inventoryPage,
    'stock-in': stockInPage,
    sales: salesPage,
    reports: reportsPage
  };
  const page = pages[state.page] || dashboardPage;
  app.innerHTML = page();
}

async function setPage(page, { push = true } = {}) {
  if (!allowed(page)) {
    toast('Anda tidak memiliki akses ke halaman ini.', 'error');
    return;
  }

  closeModal();
  setDrawer(false);
  state.page = page;
  state.currentPageError = null;
  state.search = '';
  state.categoryId = 0;
  state.stockFilter = 'all';
  state.paid = '';
  state.discount = '';

  if (push && window.location.hash !== `#${page}`) history.pushState(null, '', `#${page}`);
  document.getElementById('pageLabel').textContent = pageName(page);
  showLoadingPage(pageName(page));

  try {
    if (page === 'dashboard') {
      await loadDashboard();
    } else if (page === 'products' || page === 'inventory' || page === 'cashier') {
      await loadProducts();
    } else if (page === 'sales') {
      await loadSales();
    } else if (page === 'stock-in') {
      await Promise.all([loadStockReceipts(), loadProducts()]);
    } else if (page === 'reports') {
      await loadReport();
    }
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    state.currentPageError = error;
    if (app) app.innerHTML = errorPage(error, page);
  }
}

/* -------------------------------- Dashboard -------------------------------- */

function dashboardPage() {
  const data = state.dashboard || { metrics: {}, low_stock: [], recent_sales: [], chart: [] };
  const m = data.metrics || {};
  const chart = data.chart || [];
  const max = Math.max(1, ...chart.map(row => Number(row.total) || 0));
  const openCashier = allowed('cashier') ? '<button type="button" class="btn btn-primary" data-page="cashier">Buka Kasir</button>' : '';
  const seeAll = allowed('sales') ? '<button type="button" class="btn" data-page="sales">Lihat semua</button>' : '';

  const bars = chart.map(row => {
    const height = Math.max(3, (Number(row.total) || 0) / max * 100);
    return `<div class="bar-chart-col" title="${esc(dateShort(row.date))}: ${money(row.total)}"><span class="bar-chart-value">${compactMoney(row.total)}</span><div class="bar-chart-bar" style="height:${height}%"></div><small>${esc(dateShort(row.date))}</small></div>`;
  }).join('');

  const lowStock = data.low_stock?.length
    ? data.low_stock.map(p => `<div class="stock-item"><div class="product-mini"><div class="thumb">${image(p)}</div><div><strong>${esc(p.name)}</strong><div class="product-meta">${esc(p.category)} · minimum ${number(p.minimum_stock)}</div></div></div><div class="danger-number">${number(p.stock)}<small>tersisa</small></div></div>`).join('')
    : emptyState('check', 'Semua stok aman', 'Tidak ada barang yang berada di bawah batas minimum.');

  const lowStockAction = canManageProducts() ? '<button type="button" class="btn btn-sm" data-page="inventory">Kelola stok</button>' : '';

  return `${commonHead('Ringkasan toko', `Selamat datang, ${state.user?.name || ''}`, 'Pantau kasir, penjualan, dan stok Toko Bu Slamet dari satu halaman.', openCashier)}
  <div class="metrics">
    ${metricCard('Penjualan hari ini', money(m.today_sales), 'trend', '<span class="trend">Transaksi tersimpan</span>')}
    ${metricCard('Transaksi hari ini', number(m.today_transactions), 'cart', 'Penjualan berhasil')}
    ${metricCard('Penjualan bulan ini', money(m.month_sales), 'money', 'Akumulasi bulan berjalan')}
    ${metricCard('Stok menipis', number(m.low_stock_count), 'alert', '<span class="text-danger">Perlu restock</span>')}
  </div>
  <div class="metric-strip">
    <div><span>Jenis barang aktif</span><strong>${number(m.product_count)}</strong></div>
    <div><span>Total unit stok</span><strong>${number(m.total_stock)}</strong></div>
    <div><span>Nilai persediaan</span><strong>${money(m.inventory_value)}</strong></div>
  </div>
  <div class="grid-two">
    <div class="card pad">
      <div class="card-head"><div><h2>Penjualan 7 hari terakhir</h2><p>Omzet harian dari database MySQL</p></div></div>
      <div class="bar-chart">${chart.length ? bars : emptyState('trend', 'Belum ada penjualan', 'Grafik akan muncul setelah transaksi pertama tersimpan.')}</div>
    </div>
    <div class="card pad">
      <div class="card-head"><div><h2>Perlu perhatian</h2><p>Stok di bawah atau sama dengan minimum</p></div>${lowStockAction}</div>
      <div class="stock-list">${lowStock}</div>
    </div>
  </div>
  <div class="card pad table-card">
    <div class="card-head"><div><h2>Transaksi terbaru</h2><p>Data penjualan terbaru dari database</p></div>${seeAll}</div>
    ${salesTable(data.recent_sales || [], { actions: false })}
  </div>`;
}

/* ------------------------------- Tabel penjualan ------------------------------- */

function salesTable(rows, { actions = true } = {}) {
  const columnCount = actions ? 7 : 6;
  return `<div class="table-wrap"><table>
    <thead><tr><th>Transaksi</th><th>Waktu</th><th>Kasir</th><th>Item</th><th>Diskon</th><th class="text-right">Total</th>${actions ? '<th class="text-right">Aksi</th>' : ''}</tr></thead>
    <tbody>${rows.length ? rows.map(row => `<tr>
      <td><strong>${esc(row.transaction_no)}</strong></td>
      <td>${esc(dateTimeText(row.sold_at))}</td>
      <td>${esc(row.cashier)}</td>
      <td>${number(row.item_count)}</td>
      <td>${Number(row.discount) > 0 ? money(row.discount) : '-'}</td>
      <td class="text-right"><strong>${money(row.total)}</strong></td>
      ${actions ? `<td class="text-right"><button type="button" class="btn btn-sm" data-view-sale="${Number(row.id)}">Detail</button></td>` : ''}
    </tr>`).join('') : `<tr><td colspan="${columnCount}">${emptyState('cart', 'Belum ada transaksi', 'Transaksi yang disimpan melalui kasir akan muncul di sini.')}</td></tr>`}</tbody>
  </table></div>`;
}

/* ---------------------------------- Kasir ---------------------------------- */

function categoryTabs() {
  return `<div class="category-tabs">
    <button type="button" class="category-tab ${state.categoryId === 0 ? 'active' : ''}" data-category="0">Semua</button>
    ${state.categories.map(c => `<button type="button" class="category-tab ${state.categoryId === Number(c.id) ? 'active' : ''}" data-category="${Number(c.id)}">${esc(c.name)}</button>`).join('')}
  </div>`;
}

function productCard(product) {
  const stock = Number(product.stock);
  const selected = state.cart.find(item => item.product_id === Number(product.id));
  return `<button type="button" class="product-card" data-add-product="${Number(product.id)}" ${stock < 1 ? 'disabled' : ''} aria-label="Tambah ${esc(product.name)} ke keranjang">
    <div class="product-image">${image(product)}</div>
    ${selected ? `<span class="selected-check">${icon('check')}<b>${number(selected.quantity)}</b></span>` : ''}
    <div class="product-info"><div class="product-name">${esc(product.name)}</div><div class="product-price">${money(product.sell_price)}</div><div class="product-stock">Stok: ${number(stock)}</div></div>
  </button>`;
}

function cartTotals() {
  const subtotal = state.cart.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
  const discountRaw = Math.max(0, Number(state.discount) || 0);
  const total = subtotal - discountRaw;
  const paid = Math.max(0, Number(state.paid) || 0);
  return { subtotal, discountRaw, total, paid, change: paid - total };
}

function orderPanel() {
  const totals = cartTotals();
  const items = state.cart.length
    ? state.cart.map(item => `<div class="cart-line">
        <div class="cart-line-main"><strong>${esc(item.name)}</strong><small>${money(item.price)} / item</small></div>
        <div class="qty-control"><button type="button" data-dec="${item.product_id}" aria-label="Kurangi jumlah">−</button><span>${number(item.quantity)}</span><button type="button" data-inc="${item.product_id}" aria-label="Tambah jumlah">+</button></div>
        <div class="cart-line-total">${money(Number(item.price) * Number(item.quantity))}</div>
        <button type="button" class="remove-button" data-remove-product="${item.product_id}" aria-label="Hapus ${esc(item.name)}">${icon('close')}</button>
      </div>`).join('')
    : emptyState('cart', 'Keranjang kosong', 'Pilih barang di katalog untuk memulai transaksi.');

  const changeText = totals.paid < totals.total && state.cart.length
    ? `<span class="text-danger">Kurang ${money(totals.total - totals.paid)}</span>`
    : `<span class="text-success">${money(Math.max(0, totals.change))}</span>`;

  return `<div class="order-head"><div><h2>Daftar Pesanan</h2><small data-total-items>${number(state.cart.reduce((s, i) => s + Number(i.quantity), 0))} item</small></div><button type="button" class="clear-button" data-clear-cart>Hapus</button></div>
  <div class="order-list">${items}</div>
  <div class="order-summary">
    <div class="summary-row"><span>Subtotal</span><strong data-subtotal>${money(totals.subtotal)}</strong></div>
    <div class="summary-row discount-row"><label for="discountInput">Diskon</label><input id="discountInput" data-discount type="number" min="0" step="500" value="${esc(state.discount)}" placeholder="0"></div>
    <div class="discount-quick"><button type="button" class="mini-button" data-discount-quick="5">5%</button><button type="button" class="mini-button" data-discount-quick="10">10%</button><span>${totals.discountRaw > totals.subtotal ? '<span class="text-danger">Diskon melebihi subtotal</span>' : ''}</span></div>
    <div class="summary-row total-row"><span>Total</span><strong data-total>${money(Math.max(0, totals.total))}</strong></div>
    <label class="payment-label" for="paymentInput">Nominal pembayaran</label>
    <input class="payment-input" id="paymentInput" data-paid type="number" min="0" step="500" value="${esc(state.paid)}" placeholder="Masukkan nominal">
    <div class="quick-cash"><button type="button" class="mini-button" data-pay-quick="exact">Uang pas</button><button type="button" class="mini-button" data-pay-quick="50000">50 rb</button><button type="button" class="mini-button" data-pay-quick="100000">100 rb</button><button type="button" class="mini-button" data-pay-quick="200000">200 rb</button></div>
    <div class="summary-row change-row"><span>Kembalian</span><strong data-change>${changeText}</strong></div>
  </div>
  <div class="action-row"><button type="button" class="quick-button" data-open-holds title="Pesanan ditahan">${icon('clock')}</button><button type="button" class="save-button" data-hold ${!state.cart.length ? 'disabled' : ''}>Simpan</button><button type="button" class="pay-button" data-pay ${!state.cart.length ? 'disabled' : ''}>Bayar</button></div>
  <p class="order-hint">${state.cart.length ? 'Periksa jumlah dan pembayaran sebelum menyimpan.' : 'Tambahkan barang untuk mengaktifkan pembayaran.'}</p>`;
}

function cashierPage() {
  const actions = `<button type="button" class="btn" data-open-holds>${icon('clock')} Pesanan ditahan</button>`;
  const grid = state.products.length
    ? state.products.map(productCard).join('')
    : emptyState('search', 'Barang tidak ditemukan', 'Coba kata kunci lain atau ubah filter kategori.', '');

  return `${commonHead('Kasir', 'Transaksi Baru', 'Pilih barang, atur jumlah, lalu simpan pembayaran.', actions)}
  <div class="pos-toolbar">
    <div class="pos-search"><span>${icon('search')}</span><input id="productSearch" data-product-search value="${esc(state.search)}" placeholder="Cari produk atau kode barang..." autocomplete="off"></div>
    <select class="select" data-filter-stock aria-label="Filter stok">
      <option value="all" ${state.stockFilter === 'all' ? 'selected' : ''}>Semua stok</option>
      <option value="safe" ${state.stockFilter === 'safe' ? 'selected' : ''}>Stok aman</option>
      <option value="low" ${state.stockFilter === 'low' ? 'selected' : ''}>Stok menipis</option>
      <option value="out" ${state.stockFilter === 'out' ? 'selected' : ''}>Stok habis</option>
    </select>
  </div>
  <div class="pos-layout">
    <section class="catalog">
      ${categoryTabs()}
      <div class="product-grid">${grid}</div>
    </section>
    <aside class="order-panel">${orderPanel()}</aside>
  </div>`;
}

function updateTotalsUi() {
  if (state.page !== 'cashier') return;
  const totals = cartTotals();
  const subtotal = document.querySelector('[data-subtotal]');
  const total = document.querySelector('[data-total]');
  const change = document.querySelector('[data-change]');
  const totalItems = document.querySelector('[data-total-items]');
  if (subtotal) subtotal.textContent = money(totals.subtotal);
  if (total) total.textContent = money(Math.max(0, totals.total));
  if (totalItems) totalItems.textContent = `${number(state.cart.reduce((s, i) => s + Number(i.quantity), 0))} item`;
  if (change) {
    change.innerHTML = state.cart.length && totals.paid < totals.total
      ? `<span class="text-danger">Kurang ${money(totals.total - totals.paid)}</span>`
      : `<span class="text-success">${money(Math.max(0, totals.change))}</span>`;
  }
  const payButton = document.querySelector('[data-pay]');
  if (payButton) payButton.disabled = !state.cart.length;
  const holdButton = document.querySelector('[data-hold]');
  if (holdButton) holdButton.disabled = !state.cart.length;
}

function focusProductSearch() {
  const input = document.getElementById('productSearch');
  if (!input) return;
  input.focus();
  try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* noop */ }
}

function addToCart(productId) {
  const product = state.products.find(p => Number(p.id) === Number(productId));
  if (!product) { toast('Barang tidak ditemukan.', 'error'); return; }
  const stock = Number(product.stock);
  if (stock < 1) { toast('Stok barang ini habis.', 'error'); return; }

  const existing = state.cart.find(item => item.product_id === Number(product.id));
  if (existing) {
    if (existing.quantity >= stock) { toast(`Stok ${product.name} hanya ${number(stock)}.`, 'error'); return; }
    existing.quantity += 1;
    existing.stock = stock;
  } else {
    state.cart.push({
      product_id: Number(product.id),
      name: product.name,
      price: Number(product.sell_price),
      quantity: 1,
      stock
    });
  }
  render();
  focusProductSearch();
}

function changeQty(productId, delta) {
  const item = state.cart.find(row => row.product_id === Number(productId));
  if (!item) return;
  const next = Number(item.quantity) + delta;
  if (next < 1) {
    state.cart = state.cart.filter(row => row.product_id !== Number(productId));
  } else if (next > Number(item.stock)) {
    toast(`Stok ${item.name} hanya ${number(item.stock)}.`, 'error');
    return;
  } else {
    item.quantity = next;
  }
  render();
}

function removeFromCart(productId) {
  state.cart = state.cart.filter(item => item.product_id !== Number(productId));
  render();
}

async function clearCart() {
  if (!state.cart.length) return;
  const totals = cartTotals();
  confirmAction({
    title: 'Kosongkan keranjang?',
    message: `Semua ${state.cart.length} barang senilai ${money(totals.subtotal)} akan dihapus dari transaksi ini.`,
    confirmLabel: 'Kosongkan',
    onConfirm: async () => {
      state.cart = [];
      state.discount = '';
      state.paid = '';
      render();
      toast('Keranjang dikosongkan.', 'success');
    }
  });
}

function applyQuickPay(value) {
  const totals = cartTotals();
  if (value === 'exact') {
    state.paid = String(Math.max(0, totals.total));
  } else {
    state.paid = String(Number(value) || 0);
  }
  const input = document.querySelector('[data-paid]');
  if (input) {
    input.value = state.paid;
    input.focus();
  }
  updateTotalsUi();
}

function applyQuickDiscount(percent) {
  const totals = cartTotals();
  state.discount = String(Math.round(totals.subtotal * Number(percent) / 100));
  const input = document.querySelector('[data-discount]');
  if (input) input.value = state.discount;
  updateTotalsUi();
}

async function checkout() {
  if (!state.cart.length) { toast('Keranjang masih kosong.', 'error'); return; }
  const totals = cartTotals();

  if (totals.discountRaw > totals.subtotal) {
    toast('Diskon tidak boleh melebihi subtotal.', 'error');
    return;
  }
  if (!state.paid || totals.paid < totals.total) {
    toast(`Pembayaran kurang ${money(Math.max(0, totals.total - totals.paid))}.`, 'error');
    const input = document.querySelector('[data-paid]');
    if (input) input.focus();
    return;
  }

  const invalid = state.cart.find(item => Number(item.quantity) > Number(item.stock));
  if (invalid) {
    toast(`Stok ${invalid.name} tidak mencukupi. Perbarui jumlah terlebih dahulu.`, 'error');
    return;
  }

  const snapshot = state.cart.map(item => ({
    product_id: item.product_id,
    name: item.name,
    price: Number(item.price),
    quantity: Number(item.quantity),
    subtotal: Number(item.price) * Number(item.quantity)
  }));
  const payload = {
    paid: totals.paid,
    discount: totals.discountRaw,
    items: state.cart.map(item => ({ product_id: item.product_id, quantity: item.quantity }))
  };

  const button = document.querySelector('[data-pay]');
  setButtonBusy(button, true, 'Menyimpan...');
  try {
    const result = await api('sales', { method: 'POST', body: payload });
    state.cart = [];
    state.discount = '';
    state.paid = '';
    await Promise.all([loadProducts(), loadDashboard()]);
    render();
    openReceiptModal({ ...result, cashier: state.user.name }, snapshot);
    toast(`Transaksi ${result.transaction_no} berhasil disimpan.`, 'success');
  } catch (error) {
    showError(error);
    setButtonBusy(button, false);
  }
}

/* ------------------------------- Data barang ------------------------------- */

function stockStatusTag(stock, minimum) {
  const value = Number(stock);
  const min = Number(minimum);
  if (value <= 0) return '<span class="tag tag-red">Habis</span>';
  if (value <= min) return '<span class="tag tag-red">Menipis</span>';
  return '<span class="tag tag-green">Aman</span>';
}

function productsPage() {
  const canManage = canManageProducts();
  const actions = `${canManage ? '<button type="button" class="btn btn-primary" data-open-product>${icon("plus")} Tambah Barang</button>' : ''}${isAdmin() ? '<button type="button" class="btn" data-open-category>Kelola Kategori</button>' : ''}`;
  const columns = canManage ? 8 : 7;

  return `${commonHead('Master data', 'Data Barang', 'Kelola katalog barang, harga, kategori, dan batas minimum stok.', actions)}
  <div class="card pad">
    <div class="filters">
      <div class="search"><span>${icon('search')}</span><input data-product-search value="${esc(state.search)}" placeholder="Cari nama atau kode barang..." autocomplete="off"></div>
      <select class="select" data-filter-category aria-label="Filter kategori">
        <option value="0">Semua kategori</option>
        ${state.categories.map(c => `<option value="${Number(c.id)}" ${state.categoryId === Number(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
      <select class="select" data-filter-stock aria-label="Filter stok">
        <option value="all" ${state.stockFilter === 'all' ? 'selected' : ''}>Semua stok</option>
        <option value="safe" ${state.stockFilter === 'safe' ? 'selected' : ''}>Stok aman</option>
        <option value="low" ${state.stockFilter === 'low' ? 'selected' : ''}>Stok menipis</option>
        <option value="out" ${state.stockFilter === 'out' ? 'selected' : ''}>Stok habis</option>
      </select>
      <span class="result-count">${number(state.products.length)} barang</span>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Barang</th><th>Kategori</th><th>Harga Beli</th><th>Harga Jual</th><th>Stok</th><th>Minimum</th><th>Status</th>${canManage ? '<th class="text-right">Aksi</th>' : ''}</tr></thead>
      <tbody>${state.products.length ? state.products.map(p => `<tr>
        <td><div class="product-mini"><div class="thumb">${image(p)}</div><div><strong>${esc(p.name)}</strong><div class="product-meta">${esc(p.code)}</div></div></div></td>
        <td>${esc(p.category)}</td>
        <td>${money(p.buy_price)}</td>
        <td><strong>${money(p.sell_price)}</strong></td>
        <td>${number(p.stock)} unit</td>
        <td>${number(p.minimum_stock)} unit</td>
        <td>${stockStatusTag(p.stock, p.minimum_stock)}</td>
        ${canManage ? `<td class="text-right"><div class="row-actions"><button type="button" class="btn btn-sm" data-edit-product="${Number(p.id)}">Ubah</button><button type="button" class="btn btn-sm btn-danger" data-delete-product="${Number(p.id)}">Hapus</button></div></td>` : ''}
      </tr>`).join('') : `<tr><td colspan="${columns}">${emptyState('box', 'Belum ada barang', 'Tambahkan barang pertama untuk mulai berjualan.', canManage ? '<button type="button" class="btn btn-primary" data-open-product>Tambah Barang</button>' : '')}</td></tr>`}</tbody>
    </table></div>
  </div>`;
}

async function applyProductFilters() {
  const search = document.querySelector('[data-product-search]');
  const category = document.querySelector('[data-filter-category]');
  const stock = document.querySelector('[data-filter-stock]');
  if (search) state.search = search.value;
  if (category) state.categoryId = Number(category.value);
  if (stock) state.stockFilter = stock.value;
  try {
    await loadProducts();
    render();
    const input = document.querySelector('[data-product-search]');
    if (input) {
      input.focus();
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* noop */ }
    }
  } catch (error) {
    showError(error);
  }
}

/* ------------------------------- Stok gudang ------------------------------- */

function inventoryPage() {
  const canManage = canManageProducts();
  const totalUnits = state.products.reduce((sum, p) => sum + Number(p.stock), 0);
  const lowCount = state.products.filter(p => Number(p.stock) <= Number(p.minimum_stock)).length;
  const inventoryValue = state.products.reduce((sum, p) => sum + Number(p.stock) * Number(p.buy_price), 0);
  const actions = canManage ? `<button type="button" class="btn btn-primary" data-open-stock>${icon('plus')} Catat Barang Masuk</button>` : '';
  const columns = canManage ? 7 : 6;

  return `${commonHead('Gudang', 'Stok Gudang', 'Pantau stok, nilai persediaan, dan riwayat pergerakan barang.', actions)}
  <div class="metrics">
    ${metricCard('Total unit', number(totalUnits), 'box', 'Seluruh barang aktif')}
    ${metricCard('Jenis barang', number(state.products.length), 'grid', 'Katalog aktif')}
    ${metricCard('Perlu restock', number(lowCount), 'alert', '<span class="text-danger">Di bawah minimum</span>')}
    ${metricCard('Nilai persediaan', money(inventoryValue), 'money', 'Harga beli × stok')}
  </div>
  <div class="card pad">
    <div class="filters">
      <div class="search"><span>${icon('search')}</span><input data-product-search value="${esc(state.search)}" placeholder="Cari barang..." autocomplete="off"></div>
      <select class="select" data-filter-category aria-label="Filter kategori"><option value="0">Semua kategori</option>${state.categories.map(c => `<option value="${Number(c.id)}" ${state.categoryId === Number(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <select class="select" data-filter-stock aria-label="Filter stok"><option value="all" ${state.stockFilter === 'all' ? 'selected' : ''}>Semua stok</option><option value="low" ${state.stockFilter === 'low' ? 'selected' : ''}>Stok menipis</option><option value="out" ${state.stockFilter === 'out' ? 'selected' : ''}>Stok habis</option><option value="safe" ${state.stockFilter === 'safe' ? 'selected' : ''}>Stok aman</option></select>
      <span class="result-count">${number(state.products.length)} barang</span>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Barang</th><th>Kategori</th><th>Stok</th><th>Minimum</th><th>Status</th><th>Nilai Stok</th>${canManage ? '<th class="text-right">Aksi</th>' : ''}</tr></thead>
      <tbody>${state.products.length ? state.products.map(p => {
        const pct = Math.min(100, Number(p.stock) / Math.max(Number(p.minimum_stock) * 2, 1) * 100);
        return `<tr>
          <td><div class="product-mini"><div class="thumb">${image(p)}</div><div><strong>${esc(p.name)}</strong><div class="product-meta">${esc(p.code)}</div></div></div></td>
          <td>${esc(p.category)}</td>
          <td><strong>${number(p.stock)}</strong> unit<div class="progress progress-sm"><span style="width:${pct}%;background:${Number(p.stock) <= Number(p.minimum_stock) ? 'var(--red)' : 'var(--blue)'}"></span></div></td>
          <td>${number(p.minimum_stock)} unit</td>
          <td>${stockStatusTag(p.stock, p.minimum_stock)}</td>
          <td>${money(Number(p.stock) * Number(p.buy_price))}</td>
          ${canManage ? `<td class="text-right"><button type="button" class="btn btn-sm" data-view-movements="${Number(p.id)}">Riwayat</button></td>` : ''}
        </tr>`;
      }).join('') : `<tr><td colspan="${columns}">${emptyState('box', 'Tidak ada barang', 'Ubah filter atau tambahkan barang baru.')}</td></tr>`}</tbody>
    </table></div>
  </div>`;
}

/* ------------------------------- Barang masuk ------------------------------- */

function stockInPage() {
  const canManage = canManageProducts();
  const actions = `${canManage ? '<button type="button" class="btn btn-primary" data-open-stock>${icon("plus")} Catat Barang Masuk</button>' : ''}${isAdmin() ? '<button type="button" class="btn" data-open-supplier>Kelola Supplier</button>' : ''}`;
  const rows = state.stockReceipts;

  return `${commonHead('Operasional', 'Barang Masuk', 'Catat penerimaan barang dan tambah stok secara atomic.', actions)}
  <div class="card pad">
    <div class="filters">
      <div class="search"><span>${icon('search')}</span><input data-stock-search value="${esc(state.stockInFilter.q)}" placeholder="Cari nomor penerimaan atau supplier..." autocomplete="off"></div>
      <span class="result-count">${number(rows.length)} penerimaan</span>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>No. Penerimaan</th><th>Waktu</th><th>Supplier</th><th>Baris</th><th>Item</th><th class="text-right">Total Modal</th><th class="text-right">Aksi</th></tr></thead>
      <tbody>${rows.length ? rows.map(row => `<tr>
        <td><strong>${esc(row.receipt_no)}</strong></td>
        <td>${esc(dateTimeText(row.received_at))}</td>
        <td>${esc(row.supplier)}</td>
        <td>${number(row.line_count)}</td>
        <td class="item-cell">${esc(row.items)}</td>
        <td class="text-right">${money(row.total_cost)}</td>
        <td class="text-right"><button type="button" class="btn btn-sm" data-view-receipt="${Number(row.id)}">Detail</button></td>
      </tr>`).join('') : `<tr><td colspan="7">${emptyState('box', 'Belum ada penerimaan', 'Catat barang masuk untuk menambah stok gudang.', canManage ? '<button type="button" class="btn btn-primary" data-open-stock>Catat Barang Masuk</button>' : '')}</td></tr>`}</tbody>
    </table></div>
  </div>`;
}

/* --------------------------------- Penjualan --------------------------------- */

function salesSummary(rows = state.sales) {
  return rows.reduce((summary, row) => {
    summary.transactions += 1;
    summary.revenue += Number(row.total) || 0;
    summary.discount += Number(row.discount) || 0;
    summary.items += Number(row.item_count) || 0;
    return summary;
  }, { transactions: 0, revenue: 0, discount: 0, items: 0 });
}

function salesPage() {
  const s = salesSummary();
  const actions = `<button type="button" class="btn" data-export-sales>${icon('download')} Export CSV</button>`;

  return `${commonHead('Insight', 'Riwayat Penjualan', 'Telusuri transaksi, cetak ulang struk, dan ekspor data penjualan.', actions)}
  <div class="card pad">
    <div class="filters">
      <div><label class="filter-label">Dari tanggal</label><input type="date" data-sales-from value="${esc(state.salesFilter.from)}"></div>
      <div><label class="filter-label">Sampai tanggal</label><input type="date" data-sales-to value="${esc(state.salesFilter.to)}"></div>
      <div class="search"><span>${icon('search')}</span><input data-sales-q value="${esc(state.salesFilter.q)}" placeholder="Cari nomor transaksi atau kasir..." autocomplete="off"></div>
      <button type="button" class="btn btn-primary" data-apply-sales>Terapkan</button>
      <div class="preset-group">
        <button type="button" class="mini-button ${state.salesFilter.preset === 'all' ? 'active' : ''}" data-sales-preset="all">Semua</button>
        <button type="button" class="mini-button ${state.salesFilter.preset === 'today' ? 'active' : ''}" data-sales-preset="today">Hari ini</button>
        <button type="button" class="mini-button ${state.salesFilter.preset === '7' ? 'active' : ''}" data-sales-preset="7">7 hari</button>
        <button type="button" class="mini-button ${state.salesFilter.preset === '30' ? 'active' : ''}" data-sales-preset="30">30 hari</button>
      </div>
    </div>
    <div class="summary-chips">
      <div><span>Transaksi</span><strong>${number(s.transactions)}</strong></div>
      <div><span>Omzet</span><strong>${money(s.revenue)}</strong></div>
      <div><span>Item terjual</span><strong>${number(s.items)}</strong></div>
      <div><span>Diskon</span><strong>${money(s.discount)}</strong></div>
    </div>
    ${salesTable(state.sales, { actions: true })}
  </div>`;
}

async function applySalesFilter() {
  const from = document.querySelector('[data-sales-from]')?.value || '';
  const to = document.querySelector('[data-sales-to]')?.value || '';
  const q = document.querySelector('[data-sales-q]')?.value.trim() || '';
  if (from && to && from > to) { toast('Tanggal awal tidak boleh melebihi tanggal akhir.', 'error'); return; }
  state.salesFilter = { from, to, q, preset: '' };
  try {
    await loadSales();
    render();
  } catch (error) {
    showError(error);
  }
}

async function applySalesPreset(preset) {
  const today = todayStr();
  let from = '';
  let to = '';
  if (preset === 'today') { from = today; to = today; }
  else if (preset === '7') { from = daysAgoStr(6); to = today; }
  else if (preset === '30') { from = daysAgoStr(29); to = today; }
  state.salesFilter = { from, to, q: '', preset };
  try {
    await loadSales();
    render();
  } catch (error) {
    showError(error);
  }
}

function exportSales() {
  if (!state.sales.length) { toast('Tidak ada transaksi untuk diekspor.', 'error'); return; }
  const rows = [
    ['Transaksi', 'Waktu', 'Kasir', 'Item', 'Subtotal', 'Diskon', 'Total', 'Bayar', 'Kembalian'],
    ...state.sales.map(row => [
      row.transaction_no, row.sold_at, row.cashier, row.item_count,
      row.subtotal, row.discount, row.total, row.paid, row.change_amount
    ])
  ];
  downloadCsv(`penjualan-toko-bu-slamet-${todayStr()}.csv`, rows);
  toast('Data penjualan berhasil diekspor.', 'success');
}

/* ---------------------------------- Laporan ---------------------------------- */

function reportChart(daily) {
  if (!daily.length) return emptyState('trend', 'Belum ada data', 'Tidak ada penjualan pada periode yang dipilih.');
  const max = Math.max(1, ...daily.map(row => Number(row.total) || 0));
  return `<div class="bar-chart">${daily.map(row => {
    const height = Math.max(3, (Number(row.total) || 0) / max * 100);
    return `<div class="bar-chart-col" title="${esc(row.date)}: ${money(row.total)} (${number(row.transactions)} transaksi)"><span class="bar-chart-value">${compactMoney(row.total)}</span><div class="bar-chart-bar" style="height:${height}%"></div><small>${esc(dateShort(row.date))}</small></div>`;
  }).join('')}</div>`;
}

function reportsPage() {
  const report = state.report;
  if (!report) {
    return `${commonHead('Insight', 'Laporan Penjualan', 'Analisis omzet, item terjual, dan performa produk.', '')}<div class="card pad">${loadingCard('Memuat laporan...')}</div>`;
  }

  const summary = report.summary || {};
  const top = report.top_products || [];
  const categories = report.by_category || [];
  const cashiers = report.by_cashier || [];
  const maxTop = Math.max(1, ...top.map(row => Number(row.quantity) || 0));

  const actions = `<button type="button" class="btn" data-export-report>${icon('download')} Export CSV</button>`;

  return `${commonHead('Insight', 'Laporan Penjualan', 'Analisis omzet, item terjual, dan performa produk berdasarkan periode.', actions)}
  <div class="card pad">
    <div class="filters">
      <div><label class="filter-label">Dari tanggal</label><input type="date" data-report-from value="${esc(report.from)}"></div>
      <div><label class="filter-label">Sampai tanggal</label><input type="date" data-report-to value="${esc(report.to)}"></div>
      <button type="button" class="btn btn-primary" data-apply-report>Terapkan</button>
      <div class="preset-group">
        <button type="button" class="mini-button ${state.reportFilter.preset === 'today' ? 'active' : ''}" data-report-preset="today">Hari ini</button>
        <button type="button" class="mini-button ${state.reportFilter.preset === '7' ? 'active' : ''}" data-report-preset="7">7 hari</button>
        <button type="button" class="mini-button ${state.reportFilter.preset === '30' ? 'active' : ''}" data-report-preset="30">30 hari</button>
        <button type="button" class="mini-button ${state.reportFilter.preset === 'month' ? 'active' : ''}" data-report-preset="month">Bulan ini</button>
      </div>
    </div>
    <p class="report-note">Periode: <strong>${esc(dateText(report.from))}</strong> sampai <strong>${esc(dateText(report.to))}</strong>. Estimasi laba memakai harga beli terbaru.</p>
  </div>
  <div class="metrics">
    ${metricCard('Omzet', money(summary.revenue), 'money', 'Total penjualan bersih')}
    ${metricCard('Transaksi', number(summary.transactions), 'cart', 'Jumlah struk tersimpan')}
    ${metricCard('Item terjual', number(summary.items_sold), 'box', 'Total kuantitas barang')}
    ${metricCard('Rata-rata belanja', money(summary.average_basket), 'trend', 'Omzet / transaksi')}
  </div>
  <div class="metrics metrics-secondary">
    ${metricCard('Diskon diberikan', money(summary.discounts), 'alert', 'Akumulasi diskon')}
    ${metricCard('Estimasi laba', money(summary.estimated_profit), 'trend', 'Margin kotor setelah diskon')}
  </div>
  <div class="card pad table-card">
    <div class="card-head"><div><h2>Penjualan harian</h2><p>Omzet per hari pada periode terpilih</p></div></div>
    ${reportChart(report.daily || [])}
  </div>
  <div class="grid-two table-card">
    <div class="card pad">
      <div class="card-head"><div><h2>Produk terlaris</h2><p>Berdasarkan kuantitas terjual</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Produk</th><th>Qty</th><th class="text-right">Omzet</th><th>Kontribusi</th></tr></thead><tbody>${top.length ? top.map(row => `<tr><td><strong>${esc(row.name)}</strong><div class="product-meta">${esc(row.code)}</div></td><td>${number(row.quantity)}</td><td class="text-right">${money(row.revenue)}</td><td><div class="progress progress-sm"><span style="width:${Math.max(2, Number(row.quantity) / maxTop * 100)}%"></span></div></td></tr>`).join('') : `<tr><td colspan="4">${emptyState('box', 'Belum ada produk terjual', 'Data akan muncul setelah ada transaksi pada periode ini.')}</td></tr>`}</tbody></table></div>
    </div>
    <div class="card pad">
      <div class="card-head"><div><h2>Per kategori</h2><p>Kontribusi omzet per kategori</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Kategori</th><th>Qty</th><th class="text-right">Omzet</th></tr></thead><tbody>${categories.length ? categories.map(row => `<tr><td><strong>${esc(row.category)}</strong></td><td>${number(row.quantity)}</td><td class="text-right">${money(row.revenue)}</td></tr>`).join('') : `<tr><td colspan="3">${emptyState('grid', 'Belum ada data kategori', 'Belum ada penjualan pada periode ini.')}</td></tr>`}</tbody></table></div>
    </div>
  </div>
  <div class="card pad table-card">
    <div class="card-head"><div><h2>Performa kasir</h2><p>Transaksi dan omzet per pengguna</p></div></div>
    <div class="table-wrap"><table><thead><tr><th>Kasir</th><th>Transaksi</th><th class="text-right">Omzet</th></tr></thead><tbody>${cashiers.length ? cashiers.map(row => `<tr><td><strong>${esc(row.cashier)}</strong></td><td>${number(row.transactions)}</td><td class="text-right">${money(row.revenue)}</td></tr>`).join('') : `<tr><td colspan="3">${emptyState('users', 'Belum ada transaksi', 'Belum ada transaksi pada periode ini.')}</td></tr>`}</tbody></table></div>
  </div>`;
}

async function applyReport() {
  const from = document.querySelector('[data-report-from]')?.value || '';
  const to = document.querySelector('[data-report-to]')?.value || '';
  if (!from || !to) { toast('Tanggal awal dan akhir wajib diisi.', 'error'); return; }
  if (from > to) { toast('Tanggal awal tidak boleh melebihi tanggal akhir.', 'error'); return; }
  state.reportFilter = { from, to, preset: '' };
  try {
    await loadReport();
    render();
  } catch (error) {
    showError(error);
  }
}

async function applyReportPreset(preset) {
  const today = todayStr();
  let from = today;
  if (preset === '7') from = daysAgoStr(6);
  else if (preset === '30') from = daysAgoStr(29);
  else if (preset === 'month') {
    const d = new Date();
    from = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
  }
  state.reportFilter = { from, to: today, preset };
  try {
    await loadReport();
    render();
  } catch (error) {
    showError(error);
  }
}

function exportReport() {
  const report = state.report;
  if (!report) return;
  const summary = report.summary || {};
  const rows = [
    ['Laporan Penjualan Toko Bu Slamet'],
    ['Periode', `${report.from} sampai ${report.to}`],
    ['Omzet', summary.revenue],
    ['Transaksi', summary.transactions],
    ['Item terjual', summary.items_sold],
    ['Rata-rata belanja', summary.average_basket],
    ['Diskon', summary.discounts],
    ['Estimasi laba', summary.estimated_profit],
    [],
    ['Produk', 'Kode', 'Qty', 'Omzet'],
    ...(report.top_products || []).map(row => [row.name, row.code, row.quantity, row.revenue])
  ];
  downloadCsv(`laporan-toko-bu-slamet-${report.from}-${report.to}.csv`, rows);
  toast('Laporan berhasil diekspor.', 'success');
}

/* ------------------------------- CSV & pesanan ------------------------------- */

function csvCell(value) {
  let text = String(value ?? '');
  // Cegah CSV/formula injection saat file dibuka di Excel/Sheets.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(filename, rows) {
  const content = '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function readHeldOrders() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HELD_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter(item => item && Array.isArray(item.items)) : [];
  } catch (error) {
    return [];
  }
}

function writeHeldOrders(orders) {
  try { localStorage.setItem(HELD_KEY, JSON.stringify(orders)); } catch (error) { /* storage penuh/diblokir */ }
}

function heldTotal(order) {
  const subtotal = order.items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
  return Math.max(0, subtotal - Number(order.discount || 0));
}

function openHoldModal() {
  if (!state.cart.length) { toast('Keranjang masih kosong.', 'error'); return; }
  const totals = cartTotals();
  openModal({
    title: 'Simpan Pesanan',
    size: 'modal-sm',
    body: `<form id="holdForm"><p class="muted">Pesanan akan disimpan di perangkat ini dan dapat dibuka kembali nanti.</p><div class="field"><label for="holdName">Nama / catatan pesanan</label><input id="holdName" name="name" maxlength="60" placeholder="Contoh: Pelanggan Bu Ani" value="Pesanan ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}" required></div><div class="summary-row"><span>${number(state.cart.length)} jenis barang</span><strong>${money(totals.total)}</strong></div><div class="modal-error" id="modalError" hidden></div><div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button type="submit" class="btn btn-primary" id="holdSubmit">Simpan Pesanan</button></div></form>`
  });
  const form = document.getElementById('holdForm');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearModalError();
    const name = form.name.value.trim();
    if (!name) { modalError('Nama pesanan wajib diisi.'); return; }
    const orders = readHeldOrders();
    orders.unshift({
      id: Date.now(),
      name,
      createdAt: new Date().toISOString(),
      discount: Number(state.discount) || 0,
      items: state.cart.map(item => ({ product_id: item.product_id, name: item.name, price: item.price, quantity: item.quantity, stock: item.stock }))
    });
    writeHeldOrders(orders);
    state.cart = [];
    state.discount = '';
    state.paid = '';
    closeModal();
    render();
    toast('Pesanan disimpan. Buka melalui tombol Pesanan ditahan.', 'success');
  });
}

function openHeldList() {
  const orders = readHeldOrders();
  const body = orders.length
    ? `<div class="held-list">${orders.map(order => `<div class="held-item"><div><strong>${esc(order.name)}</strong><small>${esc(dateTimeText(order.createdAt))} · ${number(order.items.reduce((s, i) => s + Number(i.quantity), 0))} item</small></div><div class="held-total">${money(heldTotal(order))}</div><div class="row-actions"><button type="button" class="btn btn-sm btn-primary" data-resume-hold="${order.id}">Buka</button><button type="button" class="btn btn-sm btn-danger" data-delete-hold="${order.id}">Hapus</button></div></div>`).join('')}</div>`
    : emptyState('clock', 'Belum ada pesanan ditahan', 'Gunakan tombol Simpan pada kasir untuk menahan pesanan.');
  openModal({ title: 'Pesanan Ditahan', body, size: 'modal-lg' });
}

function resumeHeldOrder(id) {
  const orders = readHeldOrders();
  const order = orders.find(item => Number(item.id) === Number(id));
  if (!order) { toast('Pesanan tidak ditemukan.', 'error'); return; }
  const restored = [];
  let adjusted = false;
  order.items.forEach(item => {
    const product = state.products.find(p => Number(p.id) === Number(item.product_id));
    if (!product) { adjusted = true; return; }
    const quantity = Math.min(Number(item.quantity) || 1, Number(product.stock) || 0);
    if (quantity < Number(item.quantity)) adjusted = true;
    if (quantity > 0) {
      restored.push({
        product_id: Number(product.id),
        name: product.name,
        price: Number(product.sell_price),
        quantity,
        stock: Number(product.stock)
      });
    }
  });
  if (!restored.length) { toast('Semua barang pada pesanan ini sudah tidak tersedia.', 'error'); return; }
  state.cart = restored;
  state.discount = String(order.discount || '');
  state.paid = '';
  closeModal();
  render();
  toast(adjusted ? 'Pesanan dibuka dengan penyesuaian stok terbaru.' : 'Pesanan berhasil dibuka.', adjusted ? 'info' : 'success');
}

function deleteHeldOrder(id) {
  confirmAction({
    title: 'Hapus pesanan ditahan?',
    message: 'Pesanan ini akan dihapus dari perangkat dan tidak dapat dibuka kembali.',
    confirmLabel: 'Hapus',
    onConfirm: async () => {
      writeHeldOrders(readHeldOrders().filter(order => Number(order.id) !== Number(id)));
      openHeldList();
      toast('Pesanan ditahan dihapus.', 'success');
    }
  });
}

/* ---------------------------------- Struk ---------------------------------- */

function receiptHtml(sale, items) {
  const change = sale.change ?? sale.change_amount ?? 0;
  const discount = Number(sale.discount) || 0;
  return `<div class="receipt-print" id="receiptPrint">
    <div class="receipt-header"><h3>Toko Bu Slamet</h3><p>Kasir &amp; Gudang</p><small>${esc(sale.transaction_no || '-')}</small></div>
    <div class="receipt-meta"><div><span>Waktu</span><strong>${esc(dateTimeText(sale.sold_at))}</strong></div><div><span>Kasir</span><strong>${esc(sale.cashier || state.user?.name || '-')}</strong></div></div>
    <hr>
    <div class="receipt-lines">${items.map(item => `<div class="receipt-line"><div><strong>${esc(item.name)}</strong><small>${number(item.quantity)} × ${money(item.price)}</small></div><span>${money(item.subtotal ?? Number(item.price) * Number(item.quantity))}</span></div>`).join('')}</div>
    <hr>
    <div class="receipt-totals">
      <div><span>Subtotal</span><strong>${money(sale.subtotal)}</strong></div>
      ${discount > 0 ? `<div><span>Diskon</span><strong>-${money(discount)}</strong></div>` : ''}
      <div class="grand"><span>Total</span><strong>${money(sale.total)}</strong></div>
      <div><span>Dibayar</span><strong>${money(sale.paid)}</strong></div>
      <div><span>Kembalian</span><strong>${money(change)}</strong></div>
    </div>
    <hr>
    <p class="receipt-thanks">Terima kasih telah berbelanja.<br>Barang yang sudah dibeli tidak dapat ditukar.</p>
  </div>`;
}

function openReceiptModal(sale, items) {
  openModal({
    title: 'Struk Transaksi',
    body: receiptHtml(sale, items),
    footer: `<button type="button" class="btn" data-close-modal>Tutup</button><button type="button" class="btn btn-primary" data-print-receipt>${icon('print')} Cetak</button>`
  });
}

async function openSaleDetail(id) {
  try {
    const sale = await api('sale-detail', { params: { id } });
    openReceiptModal(sale, sale.items || []);
  } catch (error) {
    showError(error);
  }
}

async function openReceiptDetail(id) {
  try {
    const receipt = await api('stock-in-detail', { params: { id } });
    const items = receipt.items || [];
    const body = `<div class="detail-grid"><div><span>No. Penerimaan</span><strong>${esc(receipt.receipt_no)}</strong></div><div><span>Waktu</span><strong>${esc(dateTimeText(receipt.received_at))}</strong></div><div><span>Supplier</span><strong>${esc(receipt.supplier)}</strong></div><div><span>Petugas</span><strong>${esc(receipt.user_name)}</strong></div></div>
    ${receipt.notes ? `<p class="muted">Catatan: ${esc(receipt.notes)}</p>` : ''}
    <div class="table-wrap"><table><thead><tr><th>Barang</th><th>Qty</th><th class="text-right">Harga Beli</th><th class="text-right">Subtotal</th></tr></thead><tbody>${items.map(item => `<tr><td><strong>${esc(item.name)}</strong><div class="product-meta">${esc(item.code)}</div></td><td>${number(item.quantity)}</td><td class="text-right">${money(item.buy_price)}</td><td class="text-right">${money(item.subtotal)}</td></tr>`).join('')}</tbody></table></div>
    <div class="summary-row total-row"><span>Total modal</span><strong>${money(receipt.total_cost)}</strong></div>`;
    openModal({ title: 'Detail Barang Masuk', body, size: 'modal-lg' });
  } catch (error) {
    showError(error);
  }
}

async function openMovements(productId) {
  try {
    const product = state.products.find(p => Number(p.id) === Number(productId));
    const rows = await api('stock-movements', { params: { product_id: productId, limit: 100 } });
    const typeLabel = type => type === 'IN' ? '<span class="tag tag-green">Masuk</span>' : type === 'OUT' ? '<span class="tag tag-blue">Keluar</span>' : '<span class="tag tag-blue">Penyesuaian</span>';
    const body = `<p class="muted">Riwayat pergerakan stok untuk <strong>${esc(product?.name || 'barang ini')}</strong>.</p><div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Tipe</th><th>Qty</th><th>Catatan</th><th>Petugas</th></tr></thead><tbody>${rows.length ? rows.map(row => `<tr><td>${esc(dateTimeText(row.created_at))}</td><td>${typeLabel(row.movement_type)}</td><td>${row.movement_type === 'OUT' ? '-' : '+'}${number(row.quantity)}</td><td>${esc(row.note || '-')}</td><td>${esc(row.user_name)}</td></tr>`).join('') : `<tr><td colspan="5">${emptyState('history', 'Belum ada pergerakan stok', 'Riwayat akan muncul setelah ada barang masuk atau penjualan.')}</td></tr>`}</tbody></table></div>`;
    openModal({ title: 'Riwayat Stok', body, size: 'modal-lg' });
  } catch (error) {
    showError(error);
  }
}

async function openLowStockModal() {
  try {
    if (!state.dashboard) await loadDashboard();
    const low = state.dashboard?.low_stock || [];
    const body = low.length
      ? `<div class="stock-list">${low.map(p => `<div class="stock-item"><div class="product-mini"><div class="thumb">${image(p)}</div><div><strong>${esc(p.name)}</strong><div class="product-meta">${esc(p.category)} · minimum ${number(p.minimum_stock)}</div></div></div><div class="danger-number">${number(p.stock)}<small>tersisa</small></div></div>`).join('')}</div>${canManageProducts() ? '<button type="button" class="btn btn-primary btn-block" data-page="inventory">Buka Stok Gudang</button>' : ''}`
      : emptyState('check', 'Semua stok aman', 'Tidak ada barang yang perlu segera di-restock.');
    openModal({ title: 'Notifikasi Stok Menipis', body, size: 'modal-sm' });
  } catch (error) {
    showError(error);
  }
}

/* ------------------------------ Modal barang ------------------------------ */

function openProductModal(product = null) {
  if (!state.categories.length) {
    toast('Tambahkan kategori terlebih dahulu sebelum membuat barang.', 'error');
    if (isAdmin()) openCategoryManager();
    return;
  }

  const editing = Boolean(product);
  const selectedCategory = Number(product?.category_id || state.categories[0].id);
  const options = state.categories.map(c => `<option value="${Number(c.id)}" ${selectedCategory === Number(c.id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const imageOptions = PRODUCT_IMAGES.map(path => `<option value="${esc(path)}"></option>`).join('');
  const body = `<form id="productForm">
    ${editing ? `<input type="hidden" name="id" value="${Number(product.id)}">` : ''}
    <div class="form-grid">
      <div class="field full"><label for="productName">Nama barang</label><input id="productName" name="name" maxlength="150" required value="${esc(product?.name || '')}" placeholder="Contoh: Beras Premium 5 kg"></div>
      <div class="field"><label for="productCode">Kode barang</label><input id="productCode" name="code" maxlength="30" required pattern="[A-Za-z0-9_-]{2,30}" value="${esc(product?.code || '')}" placeholder="BRG-001"></div>
      <div class="field"><label for="productCategory">Kategori</label><select id="productCategory" name="category_id" required>${options}</select></div>
      <div class="field"><label for="productBuy">Harga beli</label><input id="productBuy" name="buy_price" type="number" min="0" step="100" required value="${esc(product?.buy_price ?? 0)}"></div>
      <div class="field"><label for="productSell">Harga jual</label><input id="productSell" name="sell_price" type="number" min="0" step="100" required value="${esc(product?.sell_price ?? 0)}"></div>
      ${editing ? '' : '<div class="field"><label for="productStock">Stok awal</label><input id="productStock" name="stock" type="number" min="0" step="1" required value="0"></div>'}
      <div class="field"><label for="productMinimum">Stok minimum</label><input id="productMinimum" name="minimum_stock" type="number" min="0" step="1" required value="${esc(product?.minimum_stock ?? 0)}"></div>
      <div class="field full"><label for="productImage">Foto barang</label><input id="productImage" name="image_path" list="productImageList" value="${esc(product?.image_path || 'assets/products/box.svg')}" placeholder="assets/products/box.svg"><datalist id="productImageList">${imageOptions}</datalist><small>Pilih gambar bawaan atau isi path di <code>assets/products/</code>.</small></div>
    </div>
    ${editing ? '<p class="muted">Stok tidak diubah dari form ini. Gunakan menu Barang Masuk agar riwayat stok tercatat.</p>' : ''}
    <div class="modal-error" id="modalError" hidden></div>
    <div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button type="submit" class="btn btn-primary" id="productSubmit">${editing ? 'Simpan Perubahan' : 'Simpan Barang'}</button></div>
  </form>`;

  openModal({ title: editing ? 'Ubah Barang' : 'Tambah Barang', body, size: 'modal-lg' });
  const form = document.getElementById('productForm');
  const button = document.getElementById('productSubmit');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearModalError();
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const code = String(data.get('code') || '').trim().toUpperCase();
    const buy = Number(data.get('buy_price'));
    const sell = Number(data.get('sell_price'));
    const minimum = Number(data.get('minimum_stock'));
    const stock = Number(data.get('stock') || 0);

    if (name.length < 2) { modalError('Nama barang minimal 2 karakter.'); return; }
    if (!/^[A-Z0-9_-]{2,30}$/.test(code)) { modalError('Kode barang hanya boleh huruf, angka, strip, atau garis bawah (2-30 karakter).'); return; }
    if (!Number.isFinite(buy) || buy < 0 || !Number.isFinite(sell) || sell < 0) { modalError('Harga tidak valid.'); return; }
    if (!Number.isInteger(minimum) || minimum < 0) { modalError('Stok minimum harus bilangan bulat 0 atau lebih.'); return; }
    if (!editing && (!Number.isInteger(stock) || stock < 0)) { modalError('Stok awal harus bilangan bulat 0 atau lebih.'); return; }

    const payload = {
      name,
      code,
      category_id: Number(data.get('category_id')),
      buy_price: buy,
      sell_price: sell,
      minimum_stock: minimum,
      image_path: String(data.get('image_path') || '').trim()
    };
    if (editing) payload.id = Number(data.get('id')); else payload.stock = stock;

    setButtonBusy(button, true);
    try {
      await api('products', { method: editing ? 'PUT' : 'POST', body: payload });
      closeModal();
      await refreshProductData();
      render();
      toast(editing ? 'Perubahan barang berhasil disimpan.' : 'Barang berhasil ditambahkan.', 'success');
    } catch (error) {
      setButtonBusy(button, false);
      modalError(error.message || 'Gagal menyimpan barang.');
    }
  });
}

function deleteProduct(id) {
  const product = state.products.find(p => Number(p.id) === Number(id));
  if (!product) { toast('Barang tidak ditemukan.', 'error'); return; }
  confirmAction({
    title: 'Hapus barang?',
    message: `${product.name} akan dinonaktifkan. Riwayat transaksi dan stok lama tetap tersimpan.`,
    confirmLabel: 'Hapus Barang',
    onConfirm: async () => {
      await api('products', { method: 'DELETE', body: { id } });
      await refreshProductData();
      render();
      toast('Barang dinonaktifkan.', 'success');
    }
  });
}

/* ------------------------------ Modal kategori ------------------------------ */

function openCategoryManager(editId = null) {
  if (!isAdmin()) { toast('Hanya administrator yang dapat mengelola kategori.', 'error'); return; }
  const editing = editId ? state.categories.find(c => Number(c.id) === Number(editId)) : null;
  const list = state.categories.length
    ? `<ul class="simple-list">${state.categories.map(c => `<li><div><strong>${esc(c.name)}</strong><small>${number(c.product_count)} barang</small></div><div class="row-actions"><button type="button" class="btn btn-sm" data-edit-category="${Number(c.id)}">Ubah</button><button type="button" class="btn btn-sm btn-danger" data-delete-category="${Number(c.id)}" ${Number(c.product_count) > 0 ? 'disabled title="Masih dipakai barang"' : ''}>Hapus</button></div></li>`).join('')}</ul>`
    : emptyState('grid', 'Belum ada kategori', 'Tambahkan kategori pertama melalui form di samping.');

  const body = `<div class="manager-grid">
    <form id="categoryForm">
      ${editing ? `<input type="hidden" name="id" value="${Number(editing.id)}">` : ''}
      <div class="field"><label for="categoryName">Nama kategori</label><input id="categoryName" name="name" maxlength="80" required value="${esc(editing?.name || '')}" placeholder="Contoh: Sembako"></div>
      <div class="modal-error" id="modalError" hidden></div>
      <div class="modal-actions"><button type="button" class="btn" data-close-modal>Tutup</button><button type="submit" class="btn btn-primary" id="categorySubmit">${editing ? 'Simpan Perubahan' : 'Tambah Kategori'}</button></div>
    </form>
    <div class="manager-list"><h3>Daftar kategori</h3>${list}</div>
  </div>`;

  openModal({ title: 'Kelola Kategori', body, size: 'modal-lg' });
  const form = document.getElementById('categoryForm');
  const button = document.getElementById('categorySubmit');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearModalError();
    const name = form.name.value.trim();
    if (name.length < 2) { modalError('Nama kategori minimal 2 karakter.'); return; }
    const payload = { name };
    if (editing) payload.id = Number(editing.id);
    setButtonBusy(button, true);
    try {
      await api('categories', { method: editing ? 'PUT' : 'POST', body: payload });
      await loadCategoriesAndSuppliers();
      await loadProducts();
      render();
      toast(editing ? 'Kategori diperbarui.' : 'Kategori ditambahkan.', 'success');
      openCategoryManager();
    } catch (error) {
      setButtonBusy(button, false);
      modalError(error.message || 'Gagal menyimpan kategori.');
    }
  });
}

function deleteCategory(id) {
  const category = state.categories.find(c => Number(c.id) === Number(id));
  if (!category) return;
  confirmAction({
    title: 'Hapus kategori?',
    message: `Kategori ${category.name} hanya dapat dihapus jika tidak dipakai oleh barang.`,
    confirmLabel: 'Hapus Kategori',
    onConfirm: async () => {
      await api('categories', { method: 'DELETE', body: { id } });
      await Promise.all([loadCategoriesAndSuppliers(), loadProducts()]);
      render();
      toast('Kategori dihapus.', 'success');
      openCategoryManager();
    }
  });
}

/* ------------------------------ Modal supplier ------------------------------ */

function openSupplierManager(editId = null) {
  if (!isAdmin()) { toast('Hanya administrator yang dapat mengelola supplier.', 'error'); return; }
  const editing = editId ? state.suppliers.find(s => Number(s.id) === Number(editId)) : null;
  const list = state.suppliers.length
    ? `<ul class="simple-list">${state.suppliers.map(s => `<li><div><strong>${esc(s.name)}</strong><small>${esc(s.phone || 'Tanpa telepon')} · ${number(s.receipt_count)} penerimaan</small></div><div class="row-actions"><button type="button" class="btn btn-sm" data-edit-supplier="${Number(s.id)}">Ubah</button><button type="button" class="btn btn-sm btn-danger" data-delete-supplier="${Number(s.id)}" ${Number(s.receipt_count) > 0 ? 'disabled title="Masih memiliki riwayat penerimaan"' : ''}>Hapus</button></div></li>`).join('')}</ul>`
    : emptyState('users', 'Belum ada supplier', 'Tambahkan supplier untuk mencatat barang masuk.');

  const body = `<div class="manager-grid">
    <form id="supplierForm">
      ${editing ? `<input type="hidden" name="id" value="${Number(editing.id)}">` : ''}
      <div class="field"><label for="supplierName">Nama supplier</label><input id="supplierName" name="name" maxlength="150" required value="${esc(editing?.name || '')}" placeholder="Contoh: UD Sumber Pangan"></div>
      <div class="field"><label for="supplierPhone">Telepon (opsional)</label><input id="supplierPhone" name="phone" maxlength="30" value="${esc(editing?.phone || '')}" placeholder="0812..."></div>
      <div class="field"><label for="supplierAddress">Alamat (opsional)</label><input id="supplierAddress" name="address" maxlength="255" value="${esc(editing?.address || '')}" placeholder="Alamat supplier"></div>
      <div class="modal-error" id="modalError" hidden></div>
      <div class="modal-actions"><button type="button" class="btn" data-close-modal>Tutup</button><button type="submit" class="btn btn-primary" id="supplierSubmit">${editing ? 'Simpan Perubahan' : 'Tambah Supplier'}</button></div>
    </form>
    <div class="manager-list"><h3>Daftar supplier</h3>${list}</div>
  </div>`;

  openModal({ title: 'Kelola Supplier', body, size: 'modal-lg' });
  const form = document.getElementById('supplierForm');
  const button = document.getElementById('supplierSubmit');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearModalError();
    const name = form.name.value.trim();
    if (name.length < 2) { modalError('Nama supplier minimal 2 karakter.'); return; }
    const payload = {
      name,
      phone: form.phone.value.trim(),
      address: form.address.value.trim()
    };
    if (editing) payload.id = Number(editing.id);
    setButtonBusy(button, true);
    try {
      await api('suppliers', { method: editing ? 'PUT' : 'POST', body: payload });
      await loadCategoriesAndSuppliers();
      render();
      toast(editing ? 'Supplier diperbarui.' : 'Supplier ditambahkan.', 'success');
      openSupplierManager();
    } catch (error) {
      setButtonBusy(button, false);
      modalError(error.message || 'Gagal menyimpan supplier.');
    }
  });
}

function deleteSupplier(id) {
  const supplier = state.suppliers.find(s => Number(s.id) === Number(id));
  if (!supplier) return;
  confirmAction({
    title: 'Hapus supplier?',
    message: `Supplier ${supplier.name} hanya dapat dihapus jika belum memiliki riwayat penerimaan barang.`,
    confirmLabel: 'Hapus Supplier',
    onConfirm: async () => {
      await api('suppliers', { method: 'DELETE', body: { id } });
      await loadCategoriesAndSuppliers();
      render();
      toast('Supplier dihapus.', 'success');
      openSupplierManager();
    }
  });
}

/* ------------------------------ Modal stok masuk ------------------------------ */

function stockRowHtml() {
  const product = state.products[0];
  const options = state.products.map(p => `<option value="${Number(p.id)}" data-buy="${Number(p.buy_price)}">${esc(p.name)} (stok ${number(p.stock)})</option>`).join('');
  return `<div class="stock-row" data-stock-row>
    <select data-stock-product aria-label="Barang">${options}</select>
    <input data-stock-qty type="number" min="1" step="1" value="1" aria-label="Jumlah">
    <input data-stock-buy type="number" min="0" step="100" value="${esc(product?.buy_price ?? 0)}" aria-label="Harga beli per unit">
    <button type="button" class="remove-button" data-remove-stock-row aria-label="Hapus baris">${icon('close')}</button>
  </div>`;
}

function updateStockTotal() {
  const form = document.getElementById('stockInForm');
  if (!form) return;
  let total = 0;
  form.querySelectorAll('.stock-row').forEach(row => {
    const qty = Number(row.querySelector('[data-stock-qty]')?.value) || 0;
    const buy = Number(row.querySelector('[data-stock-buy]')?.value) || 0;
    total += qty * buy;
  });
  const target = form.querySelector('[data-stock-total]');
  if (target) target.textContent = money(total);
}

function addStockRow() {
  const rows = document.getElementById('stockRows');
  if (!rows) return;
  rows.insertAdjacentHTML('beforeend', stockRowHtml());
  updateStockTotal();
  const last = rows.lastElementChild;
  if (last) last.querySelector('select')?.focus();
}

function openStockInModal() {
  if (!state.products.length) { toast('Belum ada barang aktif untuk dicatat.', 'error'); return; }
  if (!state.suppliers.length) {
    toast('Tambahkan supplier terlebih dahulu.', 'error');
    if (isAdmin()) openSupplierManager();
    return;
  }

  const supplierOptions = state.suppliers.map(s => `<option value="${Number(s.id)}">${esc(s.name)}</option>`).join('');
  const body = `<form id="stockInForm">
    <div class="form-grid"><div class="field"><label for="stockSupplier">Supplier</label><select id="stockSupplier" name="supplier_id" required>${supplierOptions}</select></div><div class="field"><label for="stockNotes">Catatan (opsional)</label><input id="stockNotes" name="notes" maxlength="255" placeholder="Contoh: Kiriman pagi"></div></div>
    <div class="stock-rows-head"><strong>Barang diterima</strong><button type="button" class="btn btn-sm" data-add-stock-row>${icon('plus')} Tambah baris</button></div>
    <div id="stockRows">${stockRowHtml()}</div>
    <div class="summary-row total-row"><span>Estimasi total modal</span><strong data-stock-total>Rp 0</strong></div>
    <div class="modal-error" id="modalError" hidden></div>
    <div class="modal-actions"><button type="button" class="btn" data-close-modal>Batal</button><button type="submit" class="btn btn-primary" id="stockSubmit">Simpan Barang Masuk</button></div>
  </form>`;

  openModal({ title: 'Catat Barang Masuk', body, size: 'modal-lg' });
  const form = document.getElementById('stockInForm');
  const button = document.getElementById('stockSubmit');
  updateStockTotal();

  form.addEventListener('change', (event) => {
    if (event.target.matches('[data-stock-product]')) {
      const row = event.target.closest('.stock-row');
      const buy = row?.querySelector('[data-stock-buy]');
      const option = event.target.selectedOptions[0];
      if (buy && option) buy.value = option.dataset.buy || 0;
    }
    updateStockTotal();
  });
  form.addEventListener('input', (event) => {
    if (event.target.matches('[data-stock-qty], [data-stock-buy]')) updateStockTotal();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearModalError();
    const items = [...form.querySelectorAll('.stock-row')].map(row => ({
      product_id: Number(row.querySelector('[data-stock-product]')?.value || 0),
      quantity: Number(row.querySelector('[data-stock-qty]')?.value || 0),
      buy_price: Number(row.querySelector('[data-stock-buy]')?.value || 0)
    })).filter(item => item.product_id > 0 && item.quantity > 0);
    if (!items.length) { modalError('Tambahkan minimal satu barang dengan jumlah lebih dari 0.'); return; }
    if (items.some(item => !Number.isFinite(item.quantity) || !Number.isInteger(item.quantity) || !Number.isFinite(item.buy_price) || item.buy_price < 0)) {
      modalError('Jumlah dan harga beli harus berupa angka yang valid.');
      return;
    }
    const payload = {
      supplier_id: Number(form.supplier_id.value),
      notes: form.notes.value.trim(),
      items
    };
    setButtonBusy(button, true);
    try {
      const result = await api('stock-in', { method: 'POST', body: payload });
      closeModal();
      await Promise.all([loadProducts(), loadDashboard(), loadStockReceipts(), loadCategoriesAndSuppliers()]);
      render();
      toast('Barang masuk tersimpan dan stok bertambah.', 'success');
      if (result.receipt_id) await openReceiptDetail(result.receipt_id);
    } catch (error) {
      setButtonBusy(button, false);
      modalError(error.message || 'Gagal menyimpan barang masuk.');
    }
  });
}

/* ------------------------------- Modal akun ------------------------------- */

function openAccountModal() {
  if (!state.user) return;
  const body = `<div class="account-summary"><div class="avatar avatar-lg">${esc(state.user.name.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase())}</div><div><strong>${esc(state.user.name)}</strong><span>${esc(state.user.username)} · ${esc(state.user.role_label || state.user.role)}</span></div></div>
  <form id="passwordForm">
    <div class="field"><label for="currentPassword">Password lama</label><input id="currentPassword" name="current_password" type="password" autocomplete="current-password" required></div>
    <div class="field"><label for="newPassword">Password baru</label><input id="newPassword" name="new_password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required><small>Minimal 8 karakter.</small></div>
    <div class="field"><label for="confirmPassword">Ulangi password baru</label><input id="confirmPassword" name="confirm_password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></div>
    <div class="modal-error" id="modalError" hidden></div>
    <div class="modal-actions"><button type="button" class="btn" data-close-modal>Tutup</button><button type="submit" class="btn btn-primary" id="passwordSubmit">${icon('lock')} Simpan Password</button></div>
  </form>`;
  openModal({ title: 'Akun & Keamanan', body, size: 'modal-sm' });
  const form = document.getElementById('passwordForm');
  const button = document.getElementById('passwordSubmit');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearModalError();
    const current = form.current_password.value;
    const next = form.new_password.value;
    const confirm = form.confirm_password.value;
    if (next.length < 8) { modalError('Password baru minimal 8 karakter.'); return; }
    if (next !== confirm) { modalError('Konfirmasi password baru tidak sama.'); return; }
    setButtonBusy(button, true);
    try {
      const user = await api('change-password', {
        method: 'POST',
        body: { current_password: current, new_password: next, confirm_password: confirm }
      });
      state.user = { ...state.user, ...user };
      state.csrf = user.csrf || state.csrf;
      closeModal();
      updateUserUi();
      toast('Password berhasil diperbarui.', 'success');
    } catch (error) {
      setButtonBusy(button, false);
      modalError(error.message || 'Gagal memperbarui password.');
    }
  });
}

/* ------------------------------ Event handler ------------------------------ */

function closeDrawerIfOpen() {
  const drawer = document.getElementById('drawer');
  if (drawer && drawer.classList.contains('open')) setDrawer(false);
}

async function openPageFromElement(element) {
  const page = element?.dataset?.page;
  if (!page) return;
  closeModal();
  await setPage(page);
}

document.addEventListener('click', async (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  // Tutup modal bila klik backdrop (bukan isi modal).
  if (target.matches('[data-modal-backdrop]')) { closeModal(); return; }
  if (target.closest('[data-close-modal]')) { closeModal(); return; }
  if (target.closest('[data-dismiss-toast]')) { target.closest('.toast')?.remove(); return; }

  const pageButton = target.closest('[data-page]');
  if (pageButton) { await openPageFromElement(pageButton); return; }

  const retry = target.closest('[data-retry]');
  if (retry) { await setPage(retry.dataset.retry || state.page); return; }

  if (target.closest('[data-reload]')) { window.location.reload(); return; }

  if (target.closest('#menuButton')) { setDrawer(!document.getElementById('drawer')?.classList.contains('open')); return; }
  if (target.closest('#drawerBackdrop')) { setDrawer(false); return; }

  // Navigasi kategori & filter
  const category = target.closest('[data-category]');
  if (category) {
    state.categoryId = Number(category.dataset.category) || 0;
    try { await loadProducts(); render(); } catch (error) { showError(error); }
    return;
  }

  // Keranjang
  const add = target.closest('[data-add-product]');
  if (add) { addToCart(add.dataset.addProduct); return; }
  const inc = target.closest('[data-inc]');
  if (inc) { changeQty(inc.dataset.inc, 1); return; }
  const dec = target.closest('[data-dec]');
  if (dec) { changeQty(dec.dataset.dec, -1); return; }
  const remove = target.closest('[data-remove-product]');
  if (remove) { removeFromCart(remove.dataset.removeProduct); return; }
  if (target.closest('[data-clear-cart]')) { await clearCart(); return; }

  const quickDiscount = target.closest('[data-discount-quick]');
  if (quickDiscount) { applyQuickDiscount(Number(quickDiscount.dataset.discountQuick)); return; }
  const quickPay = target.closest('[data-pay-quick]');
  if (quickPay) { applyQuickPay(quickPay.dataset.payQuick); return; }

  if (target.closest('[data-pay]')) { await checkout(); return; }
  if (target.closest('[data-hold]')) { openHoldModal(); return; }
  if (target.closest('[data-open-holds]')) { openHeldList(); return; }

  const resume = target.closest('[data-resume-hold]');
  if (resume) { resumeHeldOrder(resume.dataset.resumeHold); return; }
  const dropHold = target.closest('[data-delete-hold]');
  if (dropHold) { deleteHeldOrder(dropHold.dataset.deleteHold); return; }

  // Produk
  if (target.closest('[data-open-product]')) { openProductModal(); return; }
  const editProduct = target.closest('[data-edit-product]');
  if (editProduct) {
    const product = state.products.find(p => Number(p.id) === Number(editProduct.dataset.editProduct));
    if (product) openProductModal(product);
    return;
  }
  const deleteProd = target.closest('[data-delete-product]');
  if (deleteProd) { deleteProduct(deleteProd.dataset.deleteProduct); return; }

  // Kategori
  if (target.closest('[data-open-category]')) { openCategoryManager(); return; }
  const editCat = target.closest('[data-edit-category]');
  if (editCat) { openCategoryManager(editCat.dataset.editCategory); return; }
  const deleteCat = target.closest('[data-delete-category]');
  if (deleteCat) { deleteCategory(deleteCat.dataset.deleteCategory); return; }

  // Supplier
  if (target.closest('[data-open-supplier]')) { openSupplierManager(); return; }
  const editSup = target.closest('[data-edit-supplier]');
  if (editSup) { openSupplierManager(editSup.dataset.editSupplier); return; }
  const deleteSup = target.closest('[data-delete-supplier]');
  if (deleteSup) { deleteSupplier(deleteSup.dataset.deleteSupplier); return; }

  // Stok
  if (target.closest('[data-open-stock]')) { openStockInModal(); return; }
  if (target.closest('[data-add-stock-row]')) { addStockRow(); return; }
  const removeStock = target.closest('[data-remove-stock-row]');
  if (removeStock) {
    const row = removeStock.closest('.stock-row');
    const rows = document.querySelectorAll('#stockRows .stock-row');
    if (rows.length <= 1) { toast('Minimal satu baris barang.', 'error'); return; }
    row?.remove();
    updateStockTotal();
    return;
  }
  const viewMovements = target.closest('[data-view-movements]');
  if (viewMovements) { await openMovements(viewMovements.dataset.viewMovements); return; }
  const viewReceipt = target.closest('[data-view-receipt]');
  if (viewReceipt) { await openReceiptDetail(viewReceipt.dataset.viewReceipt); return; }
  const viewSale = target.closest('[data-view-sale]');
  if (viewSale) { await openSaleDetail(viewSale.dataset.viewSale); return; }

  // Penjualan
  if (target.closest('[data-apply-sales]')) { await applySalesFilter(); return; }
  const salesPreset = target.closest('[data-sales-preset]');
  if (salesPreset) { await applySalesPreset(salesPreset.dataset.salesPreset); return; }
  if (target.closest('[data-export-sales]')) { exportSales(); return; }

  // Laporan
  if (target.closest('[data-apply-report]')) { await applyReport(); return; }
  const reportPreset = target.closest('[data-report-preset]');
  if (reportPreset) { await applyReportPreset(reportPreset.dataset.reportPreset); return; }
  if (target.closest('[data-export-report]')) { exportReport(); return; }

  // Struk
  if (target.closest('[data-print-receipt]')) { window.print(); return; }

  // Akun
  if (target.closest('#accountButton')) { openAccountModal(); return; }
  if (target.closest('#notifyButton')) { await openLowStockModal(); return; }

  // Install PWA
  if (target.closest('#installButton')) {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      try { await deferredInstallPrompt.userChoice; } catch (error) { /* noop */ }
      deferredInstallPrompt = null;
      const button = document.getElementById('installButton');
      if (button) button.hidden = true;
    } else {
      toast('Gunakan menu browser "Install aplikasi" untuk memasang di perangkat ini.', 'info');
    }
    return;
  }

  // Logout
  if (target.closest('#logoutButton')) {
    confirmAction({
      title: 'Keluar dari aplikasi?',
      message: 'Sesi Anda akan diakhiri. Pastikan tidak ada transaksi yang sedang diproses.',
      confirmLabel: 'Keluar',
      danger: false,
      onConfirm: async () => {
        try { await api('logout', { method: 'POST' }); } catch (error) { /* tetap keluar */ }
        window.location.href = 'login.php';
      }
    });
    return;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (document.querySelector('.modal-backdrop')) closeModal();
    closeDrawerIfOpen();
  }
  if (event.key === 'F2' && state.page === 'cashier') {
    event.preventDefault();
    focusProductSearch();
  }
});

function debounce(fn, delay = 300) {
  return (...args) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => fn(...args), delay);
  };
}

const refreshBySearch = debounce(async () => {
  try { await loadProducts(); render(); focusProductSearch(); } catch (error) { showError(error); }
});

document.addEventListener('input', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return;

  if (target.matches('[data-product-search]')) {
    state.search = target.value;
    refreshBySearch();
    return;
  }
  if (target.matches('[data-discount]')) {
    state.discount = target.value;
    updateTotalsUi();
    return;
  }
  if (target.matches('[data-paid]')) {
    state.paid = target.value;
    updateTotalsUi();
    return;
  }
});

document.addEventListener('change', async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement) && !(target instanceof HTMLInputElement)) return;

  if (target.matches('[data-filter-category], [data-filter-stock]')) {
    await applyProductFilters();
    return;
  }
  if (target.matches('[data-stock-search]')) {
    state.stockInFilter.q = target.value.trim();
    try { await loadStockReceipts(); render(); } catch (error) { showError(error); }
  }
});

// Pencarian barang masuk memakai input dengan debounce terpisah.
document.addEventListener('input', (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.matches('[data-stock-search]')) {
    state.stockInFilter.q = target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      try {
        await loadStockReceipts();
        render();
        const input = document.querySelector('[data-stock-search]');
        if (input) {
          input.focus();
          try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* noop */ }
        }
      } catch (error) { showError(error); }
    }, 300);
  }
});

/* -------------------------------- PWA / koneksi -------------------------------- */

function showInstallButton() {
  const button = document.getElementById('installButton');
  if (button) button.hidden = false;
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  showInstallButton();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  const button = document.getElementById('installButton');
  if (button) button.hidden = true;
  toast('Aplikasi berhasil dipasang di perangkat.', 'success');
});

window.addEventListener('online', () => { updateConnectionUi(); toast('Koneksi kembali. Data siap disimpan.', 'success'); });
window.addEventListener('offline', () => { updateConnectionUi(); toast('Anda sedang offline. Transaksi belum dapat disimpan.', 'error'); });

/* -------------------------------- Inisialisasi -------------------------------- */

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').catch(() => { /* PWA opsional */ });
}

// Daftarkan segera (tidak menunggu data login) agar tidak terlewat bila event
// 'load' sudah terjadi lebih dulu.
if (document.readyState === 'complete') {
  registerServiceWorker();
} else {
  window.addEventListener('load', registerServiceWorker, { once: true });
}

function setTodayText() {
  const el = document.getElementById('todayText');
  if (el) el.textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

async function boot() {
  setTodayText();
  updateConnectionUi();

  try {
    await loadBase();
    buildNav();
    updateUserUi();
    updateNotify();

    const hashPage = window.location.hash.replace('#', '');
    const initial = allowed(hashPage) ? hashPage : firstAllowedPage();
    await setPage(initial, { push: false });
  } catch (error) {
    setDbStatus(false);
    if (app) {
      app.innerHTML = `<div class="card pad error-state"><div class="error-icon">${icon('alert')}</div><h2>Aplikasi belum dapat dimuat</h2><p>${esc(error.message || 'Terjadi kesalahan.')}</p><p class="muted">Pastikan Apache dan MySQL aktif, database sudah di-import, dan <code>config.php</code> benar. Jika sesi berakhir, muat ulang lalu masuk kembali.</p><button type="button" class="btn btn-primary" data-reload>Muat ulang</button></div>`;
    }
    return;
  }

  window.addEventListener('popstate', () => {
    const page = window.location.hash.replace('#', '');
    if (allowed(page) && page !== state.page) setPage(page, { push: false });
  });

  window.addEventListener('hashchange', () => {
    const page = window.location.hash.replace('#', '');
    if (allowed(page) && page !== state.page) setPage(page, { push: false });
  });
}

boot();
