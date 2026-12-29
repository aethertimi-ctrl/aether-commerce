/* ==========================================================================
   AETHER WEARS — Studio Admin (Supabase Auth, Storage, Product CRUD & Orders)
   - Strict HTML escaping & HTTPS-only external image URLs
   - Live vs. Test revenue/order KPI separation + pre-live test-pricing alerts
   - Server-side session revocation (/auth/v1/logout) + 30-min idle auto-logout
   - MIME (JPEG/PNG/WebP) & 5 MB photo upload guards + storage orphan cleanup
   - Safe Restock (never creates 0-size in-stock items) + Order pagination
   - Accessible keyboard focus trapping in drawers
   ========================================================================== */

const CFG = window.AETHER_SUPABASE;
const SESSION_KEY = 'aether_admin_session_v1';
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const ORDERS_PAGE_SIZE = 100;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const CLOTHING_SUBS = ['T-shirts', 'Hoodies', 'Sweatshirts', 'Jeans', 'Trousers', 'Shorts', 'Jackets', 'Tracksuits'];
const SNEAKER_SUBS = ['Lifestyle', 'Running', 'Basketball', 'Casual', 'High-top', 'Low-top'];
const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SNEAKER_SIZES = ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'];
const FALLBACK_IMG = './public/brand/studio/aw01-obsidian.jpg';

// XSS & HTTPS-Only URL Sanitization Helpers
function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeUrl(url, fallback = FALLBACK_IMG) {
  const raw = String(url == null ? '' : url).trim();
  if (!raw) return fallback;
  if (/^\.\/[a-zA-Z0-9._/\-]+$/.test(raw)) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    // invalid URL
  }
  return fallback;
}

function formatNgn(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return '₦0';
  return `₦${Math.round(n).toLocaleString('en-NG')}`;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function setEmptyMessage(container, text, isError = false, colspan = 8) {
  container.textContent = '';
  if (container.tagName === 'TBODY') {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = colspan;
    td.className = isError ? 'table-empty is-err' : 'table-empty';
    td.textContent = text;
    tr.appendChild(td);
    container.appendChild(tr);
    return;
  }
  const p = document.createElement('p');
  p.className = isError ? 'form-msg err' : 'muted-xs';
  p.textContent = text;
  container.appendChild(p);
}

let session = loadSession();
let liveProducts = [];
let liveOrders = [];
let allPaidOrdersSummary = null; // Accurate aggregate across all paid orders even past 100 rows
let ordersOffset = 0;
let hasMoreOrders = false;
let currentStoreSettings = null;
let currentImages = [];
let selectedSizes = new Set(['S', 'M', 'L', 'XL']);
let lastActivityAt = Date.now();

function markAdminActivity() {
  lastActivityAt = Date.now();
}
['pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
  window.addEventListener(evt, markAdminActivity, { passive: true });
});

// DOM
const loginSection = document.getElementById('loginSection');
const dashboardSection = document.getElementById('dashboardSection');
const adminRoleWarning = document.getElementById('adminRoleWarning');
const pricingSanityWarning = document.getElementById('pricingSanityWarning');
const signOutBtn = document.getElementById('signOutBtn');
const loginForm = document.getElementById('loginForm');
const loginEmail = document.getElementById('loginEmail');
const loginPassword = document.getElementById('loginPassword');
const loginMsg = document.getElementById('loginMsg');
const loginSubmitBtn = document.getElementById('loginSubmitBtn');

const formTitle = document.getElementById('formTitle');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const productForm = document.getElementById('productForm');
const prodId = document.getElementById('prodId');
const photoInput = document.getElementById('photoInput');
const uploadStatus = document.getElementById('uploadStatus');
const uploadedThumbs = document.getElementById('uploadedThumbs');
const prodName = document.getElementById('prodName');
const prodSku = document.getElementById('prodSku');
const prodPrice = document.getElementById('prodPrice');
const prodCategory = document.getElementById('prodCategory');
const prodSubCategory = document.getElementById('prodSubCategory');
const prodAvailability = document.getElementById('prodAvailability');
const prodBadge = document.getElementById('prodBadge');
const prodBadgeType = document.getElementById('prodBadgeType');
const adminSizeMatrix = document.getElementById('adminSizeMatrix');
const selectAllSizesBtn = document.getElementById('selectAllSizesBtn');
const adminEditTags = document.getElementById('adminEditTags');
const prodColors = document.getElementById('prodColors');
const prodSpecs = document.getElementById('prodSpecs');
const prodDesc = document.getElementById('prodDesc');
const prodLookbook = document.getElementById('prodLookbook');
const saveProductBtn = document.getElementById('saveProductBtn');
const productFormMsg = document.getElementById('productFormMsg');

const liveCount = document.getElementById('liveCount');
const adminSearch = document.getElementById('adminSearch');
const inventoryList = document.getElementById('inventoryList');
const bulkUploadCsvBtn = document.getElementById('bulkUploadCsvBtn');
const csvUploadInput = document.getElementById('csvUploadInput');
const csvImportStatus = document.getElementById('csvImportStatus');
const importSamplesBtn = document.getElementById('importSamplesBtn');
const refreshBtn = document.getElementById('refreshBtn');
const newProductScrollBtn = document.getElementById('newProductScrollBtn');

const settingsForm = document.getElementById('settingsForm');
const feeLocalUsd = document.getElementById('feeLocalUsd');
const feeAfricaUsd = document.getElementById('feeAfricaUsd');
const feeIntlUsd = document.getElementById('feeIntlUsd');
const freeThresholdUsd = document.getElementById('freeThresholdUsd');
const rateNgn = document.getElementById('rateNgn');
const rateGbp = document.getElementById('rateGbp');
const adminWhatsappNumber = document.getElementById('adminWhatsappNumber');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const settingsMsg = document.getElementById('settingsMsg');

const ordersCount = document.getElementById('ordersCount');
const orderEnvFilter = document.getElementById('orderEnvFilter');
const orderStatusFilter = document.getElementById('orderStatusFilter');
const orderSearch = document.getElementById('orderSearch');
const refreshOrdersBtn = document.getElementById('refreshOrdersBtn');
const ordersList = document.getElementById('ordersList');
const ordersPaginationWrap = document.getElementById('ordersPaginationWrap');
const loadMoreOrdersBtn = document.getElementById('loadMoreOrdersBtn');

const toastEl = document.getElementById('toast');

// Ledger Shell, Views, KPIs & Drawers
const adminSidebar = document.getElementById('adminSidebar');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');
const sidebarToggleBtn = document.getElementById('sidebarToggleBtn');
const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
const topViewTitle = document.getElementById('topViewTitle');
const topStatusText = document.getElementById('topStatusText');
const navButtons = Array.from(document.querySelectorAll('.nav-item[data-view]'));
const navOrdersCount = document.getElementById('navOrdersCount');
const navCatalogCount = document.getElementById('navCatalogCount');

const viewSections = {
  orders: document.getElementById('viewOrders'),
  catalog: document.getElementById('viewCatalog'),
  settings: document.getElementById('viewSettings'),
  csv: document.getElementById('viewCsv')
};
const viewTitles = {
  orders: 'Orders',
  catalog: 'Catalog',
  settings: 'Delivery & Rates',
  csv: 'Bulk CSV'
};

const kpiRevenueLabel = document.getElementById('kpiRevenueLabel');
const kpiRevenue = document.getElementById('kpiRevenue');
const kpiRevenueSub = document.getElementById('kpiRevenueSub');
const kpiPaidLabel = document.getElementById('kpiPaidLabel');
const kpiPaidCount = document.getElementById('kpiPaidCount');
const kpiPaidSub = document.getElementById('kpiPaidSub');
const kpiPendingCount = document.getElementById('kpiPendingCount');
const kpiPendingCell = document.getElementById('kpiPendingCell');
const kpiPendingSub = document.getElementById('kpiPendingSub');
const kpiCatalogCount = document.getElementById('kpiCatalogCount');
const kpiSoldOutMeta = document.getElementById('kpiSoldOutMeta');

const orderDrawerBackdrop = document.getElementById('orderDrawerBackdrop');
const orderDrawerRef = document.getElementById('orderDrawerRef');
const orderDrawerBody = document.getElementById('orderDrawerBody');
const orderDrawerCloseBtn = document.getElementById('orderDrawerCloseBtn');

const editorDrawerBackdrop = document.getElementById('editorDrawerBackdrop');
const editorDrawerCloseBtn = document.getElementById('editorDrawerCloseBtn');

let lastOrderTrigger = null;
let lastEditorTrigger = null;

function openSidebar() {
  if (!adminSidebar || !sidebarBackdrop) return;
  adminSidebar.classList.add('open');
  sidebarBackdrop.hidden = false;
  if (sidebarToggleBtn) sidebarToggleBtn.setAttribute('aria-expanded', 'true');
}

function closeSidebar() {
  if (!adminSidebar || !sidebarBackdrop) return;
  adminSidebar.classList.remove('open');
  sidebarBackdrop.hidden = true;
  if (sidebarToggleBtn) sidebarToggleBtn.setAttribute('aria-expanded', 'false');
}

function switchView(viewKey) {
  if (!viewSections[viewKey]) return;
  Object.entries(viewSections).forEach(([k, el]) => {
    if (el) el.hidden = k !== viewKey;
  });
  navButtons.forEach((btn) => {
    const active = btn.dataset.view === viewKey;
    btn.classList.toggle('active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  if (topViewTitle) topViewTitle.textContent = viewTitles[viewKey] || 'Ledger';
  closeSidebar();
}

function openEditorDrawer() {
  if (!editorDrawerBackdrop) return;
  lastEditorTrigger = document.activeElement;
  editorDrawerBackdrop.hidden = false;
  document.body.style.overflow = 'hidden';
  prodName.focus();
}

function closeEditorDrawer() {
  if (!editorDrawerBackdrop) return;
  editorDrawerBackdrop.hidden = true;
  if (!orderDrawerBackdrop || orderDrawerBackdrop.hidden) document.body.style.overflow = '';
  if (lastEditorTrigger && typeof lastEditorTrigger.focus === 'function') lastEditorTrigger.focus();
}

function closeOrderDrawer() {
  if (!orderDrawerBackdrop) return;
  orderDrawerBackdrop.hidden = true;
  if (!editorDrawerBackdrop || editorDrawerBackdrop.hidden) document.body.style.overflow = '';
  if (lastOrderTrigger && typeof lastOrderTrigger.focus === 'function') lastOrderTrigger.focus();
}

function updatePricingSanityWarning() {
  if (!pricingSanityWarning) return;
  const warnings = [];
  const lowPriceItems = liveProducts.filter((p) => p.availability !== 'sold-out' && Number(p.price) > 0 && Number(p.price) < 10);
  if (lowPriceItems.length > 0) {
    const names = lowPriceItems.slice(0, 2).map((p) => `${p.name} ($${p.price})`).join(', ');
    warnings.push(`${lowPriceItems.length} active product(s) priced under $10 (${names})`);
  }
  const zeroSizeActive = liveProducts.filter(
    (p) => p.availability !== 'sold-out' && (!Array.isArray(p.available_sizes) || p.available_sizes.length === 0)
  );
  if (zeroSizeActive.length > 0) {
    warnings.push(`${zeroSizeActive.length} in-stock product(s) have 0 selectable sizes`);
  }
  if (currentStoreSettings) {
    const rNgn = Number(currentStoreSettings.rate_ngn);
    const localFee = Number(currentStoreSettings.delivery_local_usd);
    if (Number.isFinite(rNgn) && rNgn <= 1050) {
      warnings.push(`test exchange rate (${rNgn} NGN/USD)`);
    }
    if (Number.isFinite(localFee) && localFee > 0 && localFee < 1) {
      warnings.push(`test local delivery fee ($${localFee})`);
    }
  }

  if (warnings.length > 0) {
    pricingSanityWarning.textContent =
      `Pre-Live Readiness Alert: Detected ${warnings.join('; ')}. Update Catalog pricing and Delivery & Rates before switching Paystack to Live Mode.`;
    pricingSanityWarning.hidden = false;
  } else {
    pricingSanityWarning.hidden = true;
    pricingSanityWarning.textContent = '';
  }
}

function updateKpis() {
  const envMode = orderEnvFilter ? orderEnvFilter.value : 'all';
  const paidSource = Array.isArray(allPaidOrdersSummary) ? allPaidOrdersSummary : liveOrders.filter((o) => String(o.payment_status || '').toLowerCase() === 'paid');

  const livePaid = paidSource.filter((o) => String(o.environment || 'test').toLowerCase() === 'live');
  const testPaid = paidSource.filter((o) => String(o.environment || 'test').toLowerCase() !== 'live');

  const liveRevenue = livePaid.reduce((sum, o) => sum + (Number(o.total_ngn) || 0), 0);
  const testRevenue = testPaid.reduce((sum, o) => sum + (Number(o.total_ngn) || 0), 0);

  const scopedLoaded = envMode === 'all'
    ? liveOrders
    : liveOrders.filter((o) => String(o.environment || 'test').toLowerCase() === envMode);

  const pendingOrders = scopedLoaded.filter((o) => String(o.payment_status || 'pending').toLowerCase() === 'pending');
  const failedOrAband = scopedLoaded.filter((o) => ['failed', 'abandoned'].includes(String(o.payment_status || '').toLowerCase()));
  const unpaidTotal = pendingOrders.length + failedOrAband.length;
  const soldOutCount = liveProducts.filter((p) => p.availability === 'sold-out').length;

  if (envMode === 'test') {
    if (kpiRevenueLabel) kpiRevenueLabel.textContent = 'TEST PAID REVENUE (NGN)';
    if (kpiRevenue) kpiRevenue.textContent = formatNgn(testRevenue);
    if (kpiRevenueSub) kpiRevenueSub.textContent = testPaid.length ? `${testPaid.length} test order${testPaid.length === 1 ? '' : 's'} (non-cash)` : 'No test paid orders';
    if (kpiPaidLabel) kpiPaidLabel.textContent = 'TEST PAID ORDERS';
    if (kpiPaidCount) kpiPaidCount.textContent = String(testPaid.length);
    if (kpiPaidSub) kpiPaidSub.textContent = 'Paystack Test Mode only';
  } else {
    // Both 'live' and 'all' keep primary KPI strictly LIVE so test transactions never inflate real revenue
    if (kpiRevenueLabel) kpiRevenueLabel.textContent = 'LIVE PAID REVENUE (NGN)';
    if (kpiRevenue) kpiRevenue.textContent = formatNgn(liveRevenue);
    if (kpiRevenueSub) {
      kpiRevenueSub.textContent = testPaid.length > 0
        ? `Test paid excluded: ${formatNgn(testRevenue)} (${testPaid.length} test)`
        : (livePaid.length ? `${livePaid.length} verified live order${livePaid.length === 1 ? '' : 's'}` : 'No live paid orders yet');
    }
    if (kpiPaidLabel) kpiPaidLabel.textContent = 'LIVE PAID ORDERS';
    if (kpiPaidCount) kpiPaidCount.textContent = String(livePaid.length);
    if (kpiPaidSub) {
      kpiPaidSub.textContent = testPaid.length > 0 ? `+ ${testPaid.length} in Test Mode` : 'Completed live settlements';
    }
  }

  if (kpiPendingCount) kpiPendingCount.textContent = String(unpaidTotal);
  if (kpiPendingSub) kpiPendingSub.textContent = `${pendingOrders.length} pending · ${failedOrAband.length} failed/abandoned`;
  if (kpiPendingCell) kpiPendingCell.classList.toggle('has-attention', pendingOrders.length > 0);
  if (kpiCatalogCount) kpiCatalogCount.textContent = String(liveProducts.length);
  if (kpiSoldOutMeta) kpiSoldOutMeta.textContent = `${soldOutCount} sold out`;
  if (navOrdersCount) navOrdersCount.textContent = String(liveOrders.length);
  if (navCatalogCount) navCatalogCount.textContent = String(liveProducts.length);
  updatePricingSanityWarning();
}

if (sidebarToggleBtn) sidebarToggleBtn.addEventListener('click', openSidebar);
if (sidebarCloseBtn) sidebarCloseBtn.addEventListener('click', closeSidebar);
if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', closeSidebar);
navButtons.forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));

if (editorDrawerCloseBtn) editorDrawerCloseBtn.addEventListener('click', closeEditorDrawer);
if (editorDrawerBackdrop) {
  editorDrawerBackdrop.addEventListener('click', (e) => {
    if (e.target === editorDrawerBackdrop) closeEditorDrawer();
  });
}
if (orderDrawerCloseBtn) orderDrawerCloseBtn.addEventListener('click', closeOrderDrawer);
if (orderDrawerBackdrop) {
  orderDrawerBackdrop.addEventListener('click', (e) => {
    if (e.target === orderDrawerBackdrop) closeOrderDrawer();
  });
}

function trapDrawerTab(e, container) {
  const focusables = Array.from(
    container.querySelectorAll(
      'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => !el.closest('[hidden]') && el.offsetParent !== null);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey) {
    if (document.activeElement === first || !container.contains(document.activeElement)) {
      e.preventDefault();
      last.focus();
    }
  } else if (document.activeElement === last || !container.contains(document.activeElement)) {
    e.preventDefault();
    first.focus();
  }
}

document.addEventListener('keydown', (e) => {
  const activeDrawer =
    orderDrawerBackdrop && !orderDrawerBackdrop.hidden
      ? orderDrawerBackdrop
      : editorDrawerBackdrop && !editorDrawerBackdrop.hidden
        ? editorDrawerBackdrop
        : null;

  if (e.key === 'Escape') {
    if (activeDrawer === orderDrawerBackdrop) closeOrderDrawer();
    else if (activeDrawer === editorDrawerBackdrop) closeEditorDrawer();
    else if (adminSidebar && adminSidebar.classList.contains('open')) closeSidebar();
    return;
  }

  if (e.key === 'Tab' && activeDrawer) {
    trapDrawerTab(e, activeDrawer);
  }
});

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = String(msg);
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3200);
}

function loadSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

function saveSession(data) {
  session = data;
  try {
    if (data) sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

function authHeaders(extra = {}) {
  const h = { apikey: CFG.publishableKey, ...extra };
  if (session && session.access_token) {
    h.Authorization = `Bearer ${session.access_token}`;
  }
  return h;
}

let refreshInFlight = null;
let refreshIntervalId = null;

async function revokeSupabaseSession(tokenToRevoke) {
  if (!tokenToRevoke || !CFG?.url) return;
  try {
    await fetch(`${CFG.url}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: CFG.publishableKey,
        Authorization: `Bearer ${tokenToRevoke}`
      }
    });
  } catch {
    // Best-effort revocation; local session is always wiped regardless
  }
}

function forceRelogin(message = 'Your admin session expired. Please sign in again.') {
  const oldToken = session?.access_token;
  clearInterval(refreshIntervalId);
  refreshIntervalId = null;
  saveSession(null);
  revokeSupabaseSession(oldToken);
  dashboardSection.hidden = true;
  signOutBtn.hidden = true;
  loginSection.hidden = false;
  if (loginMsg) {
    loginMsg.textContent = message;
    loginMsg.className = 'form-msg err';
  }
}

async function refreshSessionToken() {
  if (refreshInFlight) return refreshInFlight;
  if (!session || !session.refresh_token) {
    forceRelogin();
    return false;
  }

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${CFG.url}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: CFG.publishableKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token) {
        forceRelogin();
        return false;
      }
      const expiresAt = data.expires_at
        ? Number(data.expires_at) * 1000
        : Date.now() + Number(data.expires_in || 3600) * 1000;
      saveSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token || session.refresh_token,
        expires_at: expiresAt,
        user: data.user || session.user
      });
      updateRoleWarning();
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function ensureFreshSession() {
  if (!session || !session.access_token) return false;
  if (Date.now() - lastActivityAt > IDLE_TIMEOUT_MS) {
    forceRelogin('Signed out after 30 minutes of inactivity.');
    return false;
  }
  const bufferMs = 2 * 60 * 1000; // refresh 2 minutes before expiry
  if (session.expires_at && Date.now() >= session.expires_at - bufferMs) {
    return refreshSessionToken();
  }
  return true;
}

async function authFetch(url, options = {}) {
  const fresh = await ensureFreshSession();
  if (!fresh && !session) throw new Error('Session expired. Please sign in again.');
  const baseHeaders = options.headers || {};
  let res = await fetch(url, { ...options, headers: authHeaders(baseHeaders) });
  if (res.status === 401 && session && session.refresh_token) {
    const refreshed = await refreshSessionToken();
    if (refreshed) {
      res = await fetch(url, { ...options, headers: authHeaders(baseHeaders) });
    }
  }
  return res;
}

function isAdminUser() {
  return session?.user?.app_metadata?.role === 'admin';
}

function updateRoleWarning() {
  if (!adminRoleWarning) return;
  if (!isAdminUser()) {
    adminRoleWarning.textContent =
      'Notice: This signed-in account does not have the Supabase admin role (app_metadata.role = "admin"). Under hardened RLS, reading orders and modifying products, images, or store settings will be blocked until your owner account is granted the admin role in Supabase.';
    adminRoleWarning.hidden = false;
  } else {
    adminRoleWarning.hidden = true;
    adminRoleWarning.textContent = '';
  }
}

// Auth
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginMsg.textContent = '';
  loginSubmitBtn.disabled = true;
  loginSubmitBtn.textContent = 'Signing in...';

  try {
    const res = await fetch(`${CFG.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: CFG.publishableKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: loginEmail.value.trim(),
        password: loginPassword.value
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error_description || data.msg || 'Invalid email or password.');
    }
    const expiresAt = data.expires_at
      ? Number(data.expires_at) * 1000
      : Date.now() + Number(data.expires_in || 3600) * 1000;
    lastActivityAt = Date.now();
    saveSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token || null,
      expires_at: expiresAt,
      user: data.user
    });
    loginPassword.value = '';
    enterDashboard();
  } catch (err) {
    loginMsg.textContent = err.message || 'Sign-in failed.';
    loginMsg.className = 'form-msg err';
  } finally {
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.textContent = 'Sign In';
  }
});

signOutBtn.addEventListener('click', async () => {
  const tokenToRevoke = session?.access_token;
  clearInterval(refreshIntervalId);
  refreshIntervalId = null;
  saveSession(null);
  dashboardSection.hidden = true;
  signOutBtn.hidden = true;
  loginSection.hidden = false;
  if (loginMsg) loginMsg.textContent = '';
  await revokeSupabaseSession(tokenToRevoke);
  showToast('Signed out securely.');
});

// Category -> Subcategory & Size Matrix Sync
function syncCategoryControls(defaultSelectAll = true) {
  const isSneaker = prodCategory.value === 'sneakers';
  const subs = isSneaker ? SNEAKER_SUBS : CLOTHING_SUBS;
  const sizes = isSneaker ? SNEAKER_SIZES : CLOTHING_SIZES;

  prodSubCategory.innerHTML = subs
    .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
    .join('');

  if (defaultSelectAll) {
    selectedSizes = new Set(isSneaker ? ['EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'] : ['S', 'M', 'L', 'XL']);
  }
  renderSizeMatrix(sizes);
}

function renderSizeMatrix(sizes) {
  adminSizeMatrix.innerHTML = sizes
    .map((sz) => {
      const safe = escapeHtml(sz);
      const isSelected = selectedSizes.has(sz);
      return `<button type="button" class="sz-toggle ${isSelected ? 'active' : ''}" data-sz="${safe}" aria-pressed="${isSelected}">${safe}</button>`;
    })
    .join('');
}

prodCategory.addEventListener('change', () => syncCategoryControls(true));

adminSizeMatrix.addEventListener('click', (e) => {
  const btn = e.target.closest('.sz-toggle');
  if (!btn) return;
  const sz = btn.dataset.sz;
  if (selectedSizes.has(sz)) selectedSizes.delete(sz);
  else selectedSizes.add(sz);
  const isSelected = selectedSizes.has(sz);
  btn.classList.toggle('active', isSelected);
  btn.setAttribute('aria-pressed', String(isSelected));
});

selectAllSizesBtn.addEventListener('click', () => {
  const sizes = prodCategory.value === 'sneakers' ? SNEAKER_SIZES : CLOTHING_SIZES;
  selectedSizes = new Set(sizes);
  renderSizeMatrix(sizes);
});

// Photo Upload to Supabase Storage (`product-images`) with MIME & 5 MB Guard
function renderThumbnails() {
  uploadedThumbs.innerHTML = currentImages
    .map((url, i) => {
      const safeUrl = escapeHtml(sanitizeUrl(url));
      return `
      <div class="thumb-item">
        <img src="${safeUrl}" alt="Product photo ${i + 1}" />
        <button type="button" class="thumb-remove" data-rm-img="${i}" aria-label="Remove photo ${i + 1}">&times;</button>
      </div>
    `;
    })
    .join('');
}

uploadedThumbs.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-rm-img]');
  if (!btn) return;
  currentImages.splice(Number(btn.dataset.rmImg), 1);
  renderThumbnails();
});

function extractOwnedBucketObjectPath(publicUrl) {
  const prefix = `${CFG.url}/storage/v1/object/public/${CFG.bucket}/`;
  if (typeof publicUrl === 'string' && publicUrl.startsWith(prefix)) {
    return publicUrl.slice(prefix.length);
  }
  return null;
}

async function cleanupOrphanedProductImages(deletedProductId, imagesToCheck) {
  if (!Array.isArray(imagesToCheck) || !imagesToCheck.length) return;
  const stillUsed = new Set();
  for (const p of liveProducts) {
    if (p.id === deletedProductId) continue;
    for (const img of p.images || []) stillUsed.add(img);
  }
  for (const imgUrl of imagesToCheck) {
    if (stillUsed.has(imgUrl)) continue;
    const objPath = extractOwnedBucketObjectPath(imgUrl);
    if (!objPath) continue;
    try {
      await authFetch(`${CFG.url}/storage/v1/object/${CFG.bucket}/${objPath}`, { method: 'DELETE' });
    } catch {
      // Best-effort storage cleanup
    }
  }
}

photoInput.addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []).slice(0, 3);
  if (!files.length) return;

  for (const file of files) {
    if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
      uploadStatus.textContent = `Rejected "${file.name}": only JPEG, PNG, and WebP images are permitted.`;
      photoInput.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      uploadStatus.textContent = `Rejected "${file.name}": file exceeds the 5 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
      photoInput.value = '';
      return;
    }
  }

  uploadStatus.textContent = `Uploading ${files.length} photo(s)...`;

  for (const file of files) {
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${Date.now()}-${cleanName}`;
    try {
      const res = await authFetch(`${CFG.url}/storage/v1/object/${CFG.bucket}/${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': file.type,
          'x-upsert': 'true'
        },
        body: file
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(res.status === 403 ? 'Admin permission required to upload images.' : (errText || 'Upload failed'));
      }
      const publicUrl = `${CFG.url}/storage/v1/object/public/${CFG.bucket}/${path}`;
      currentImages.push(publicUrl);
      renderThumbnails();
    } catch (err) {
      uploadStatus.textContent = `Upload error: ${err.message}`;
      return;
    }
  }
  photoInput.value = '';
  uploadStatus.textContent = 'Photos uploaded to Supabase Storage.';
  showToast('Photo(s) uploaded.');
});

// Load & Render Live Inventory
async function fetchInventory() {
  setEmptyMessage(inventoryList, 'Loading live products...');
  try {
    const res = await authFetch(`${CFG.url}/rest/v1/${CFG.table}?select=*&order=sort_order.asc,created_at.desc`, {
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${res.status}`);
    }
    liveProducts = await res.json();
    renderInventory();
  } catch (err) {
    setEmptyMessage(inventoryList, `Could not load products: ${err.message}.`, true);
  }
}

function populateEditorFromProduct(p, overrideAvail = null) {
  prodId.value = p.id;
  prodName.value = p.name;
  prodSku.value = p.sku;
  prodPrice.value = p.price;
  prodCategory.value = p.category;
  syncCategoryControls(false);
  prodSubCategory.value = p.sub_category;
  prodAvailability.value = overrideAvail || p.availability;
  prodBadge.value = overrideAvail === 'in-stock' && p.badge === 'SOLD OUT' ? '' : (p.badge || '');
  prodBadgeType.value = p.badge_type || '';
  prodColors.value = (p.colors || []).join(', ');
  prodSpecs.value = p.specs || '';
  prodDesc.value = p.description || '';
  prodLookbook.checked = Boolean(p.lookbook);

  const existingSizes = Array.isArray(p.available_sizes) ? p.available_sizes : [];
  if (overrideAvail === 'in-stock' && existingSizes.length === 0) {
    selectedSizes = new Set(p.category === 'sneakers' ? ['EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'] : ['S', 'M', 'L', 'XL']);
  } else {
    selectedSizes = new Set(existingSizes);
  }
  renderSizeMatrix(p.category === 'sneakers' ? SNEAKER_SIZES : CLOTHING_SIZES);

  adminEditTags.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.checked = (p.edits || []).includes(cb.value);
  });

  currentImages = [...(p.images || [])].map((u) => sanitizeUrl(u));
  renderThumbnails();

  formTitle.textContent = `Edit: ${p.name}`;
  saveProductBtn.textContent = 'Update Live Product';
  cancelEditBtn.hidden = false;
  productFormMsg.textContent = '';
  openEditorDrawer();
}

function renderInventory() {
  const q = adminSearch.value.trim().toLowerCase();
  const list = q
    ? liveProducts.filter((p) => `${p.name} ${p.sku} ${p.category} ${p.sub_category}`.toLowerCase().includes(q))
    : liveProducts;

  liveCount.textContent = String(liveProducts.length);
  updateKpis();

  if (!list.length) {
    setEmptyMessage(
      inventoryList,
      liveProducts.length
        ? 'No products match your filter.'
        : 'No products in Supabase yet. Click "+ Add Product" or import from Bulk CSV.'
    );
    return;
  }

  inventoryList.innerHTML = list
    .map((p) => {
      const imgUrl = escapeHtml(sanitizeUrl(p.images && p.images[0]));
      const name = escapeHtml(p.name);
      const sku = escapeHtml(p.sku);
      const cat = escapeHtml(p.category);
      const sub = escapeHtml(p.sub_category);
      const availRaw = String(p.availability || 'in-stock').toLowerCase();
      const chipCls = availRaw === 'sold-out' ? 'chip-alert' : availRaw === 'limited' ? 'chip-warn' : 'chip-ok';
      const availLabel = availRaw === 'sold-out' ? 'SOLD OUT' : availRaw === 'limited' ? 'LIMITED' : 'IN STOCK';
      const id = escapeHtml(p.id);
      const sizeCount = Array.isArray(p.available_sizes) ? p.available_sizes.length : 0;
      const priceStr = `$${Number(p.price || 0).toLocaleString()}`;
      return `
      <tr>
        <td class="thumb-col"><img src="${imgUrl}" alt="${name}" class="table-thumb" loading="lazy" /></td>
        <td>
          <div class="table-primary">${name}</div>
          <div class="table-secondary mono-meta">${p.badge ? escapeHtml(p.badge) : `${sub}`}</div>
        </td>
        <td class="hide-sm mono-meta">${sku}</td>
        <td class="hide-md">${cat} / ${sub}</td>
        <td class="hide-md mono-meta tabular">${sizeCount} active</td>
        <td><span class="chip ${chipCls}">${escapeHtml(availLabel)}</span></td>
        <td class="num-col mono-val tabular">${escapeHtml(priceStr)}</td>
        <td class="action-col">
          <div class="row-actions">
            <button type="button" class="inv-btn" data-edit-id="${id}">Edit</button>
            <button type="button" class="inv-btn" data-toggle-stock="${id}">${availRaw === 'sold-out' ? 'Restock' : 'Sold Out'}</button>
            <button type="button" class="inv-btn danger" data-delete-id="${id}">Delete</button>
          </div>
        </td>
      </tr>
    `;
    })
    .join('');
}

adminSearch.addEventListener('input', renderInventory);
refreshBtn.addEventListener('click', () => {
  fetchStoreSettings();
  fetchInventory();
  fetchOrders(true);
  if (topStatusText) topStatusText.textContent = `Synced ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
});

newProductScrollBtn.addEventListener('click', () => {
  resetForm();
  openEditorDrawer();
});

// CSV Bulk Upload (validation & merge logic lives in csv-import.js -> window.AetherCsv)
function setCsvStatus(msg, tone = '') {
  if (!csvImportStatus) return;
  if (!msg) {
    csvImportStatus.hidden = true;
    csvImportStatus.textContent = '';
    csvImportStatus.className = 'csv-status';
    return;
  }
  csvImportStatus.textContent = String(msg);
  csvImportStatus.className = tone ? `csv-status ${tone}` : 'csv-status';
  csvImportStatus.hidden = false;
}

async function fetchAllProductsForMerge() {
  const res = await authFetch(`${CFG.url}/rest/v1/${CFG.table}?select=*`, {
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) {
    throw new Error(`Could not load current products to compare against (HTTP ${res.status}). Nothing was uploaded.`);
  }
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

if (bulkUploadCsvBtn && csvUploadInput) {
  bulkUploadCsvBtn.addEventListener('click', () => {
    csvUploadInput.value = '';
    csvUploadInput.click();
  });

  csvUploadInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!window.AetherCsv) {
      setCsvStatus('CSV import engine failed to load. Refresh the page and try again.', 'err');
      return;
    }

    bulkUploadCsvBtn.disabled = true;
    bulkUploadCsvBtn.textContent = 'Checking CSV...';
    setCsvStatus(`Checking "${file.name}"...`);

    try {
      const text = await file.text();
      const existing = await fetchAllProductsForMerge();
      const result = window.AetherCsv.buildImport(text, existing);

      if (result.fileErrors.length) {
        setCsvStatus(`Nothing was uploaded. Fix the file and try again:\n${window.AetherCsv.formatReport(result)}`, 'err');
        return;
      }
      if (result.duplicates.length) {
        setCsvStatus(
          `Nothing was uploaded. Each product may appear only once per file:\n${window.AetherCsv.formatReport(result)}`,
          'err'
        );
        return;
      }

      const rejectedReport = result.rowErrors.length ? window.AetherCsv.formatReport({ ...result, fileErrors: [], duplicates: [] }) : '';

      if (!result.products.length) {
        setCsvStatus(`Nothing was uploaded. Every row has a problem:\n${rejectedReport}`, 'err');
        return;
      }

      const creates = result.products.filter((p) => p.action === 'create').length;
      const updates = result.products.length - creates;

      if (rejectedReport) {
        setCsvStatus(
          `${result.rowErrors.length} row(s) will be skipped:\n${rejectedReport}`,
          'err'
        );
      } else {
        setCsvStatus(`Ready: ${creates} new, ${updates} update(s).`);
      }

      const confirmMsg =
        `Upload from "${file.name}"?\n\n` +
        `• ${creates} new product(s)\n` +
        `• ${updates} existing product(s) updated (blank cells keep current values)\n` +
        (result.rowErrors.length ? `• ${result.rowErrors.length} row(s) with errors will be SKIPPED (see the list on the page)\n` : '') +
        (result.skippedBlank ? `• ${result.skippedBlank} empty row(s) ignored\n` : '');

      if (!window.confirm(confirmMsg)) {
        setCsvStatus(rejectedReport ? `Upload cancelled.\n${result.rowErrors.length} row(s) had problems:\n${rejectedReport}` : 'Upload cancelled.');
        return;
      }

      bulkUploadCsvBtn.textContent = 'Uploading CSV...';
      const payloads = result.products.map((p) => p.payload);

      const res = await authFetch(`${CFG.url}/rest/v1/${CFG.table}?on_conflict=id`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=representation'
        },
        body: JSON.stringify(payloads)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          res.status === 401 || res.status === 403
            ? 'Admin role required to bulk-upload products.'
            : (err.message || `HTTP ${res.status}`)
        );
      }

      const summary =
        `Uploaded from "${file.name}": ${creates} new, ${updates} updated.` +
        (result.rowErrors.length ? `\n${result.rowErrors.length} row(s) were skipped:\n${rejectedReport}` : '');
      setCsvStatus(summary, result.rowErrors.length ? 'err' : 'ok');
      showToast(`Bulk upload complete: ${payloads.length} product(s).`);
      fetchInventory();
    } catch (err) {
      setCsvStatus(`CSV upload failed: ${err.message}`, 'err');
      showToast('CSV upload failed.');
    } finally {
      bulkUploadCsvBtn.disabled = false;
      bulkUploadCsvBtn.textContent = 'Bulk Upload CSV';
      csvUploadInput.value = '';
    }
  });
}

// Admin-Only Sample Product Importer (inserts only missing IDs; never overwrites existing products)
importSamplesBtn.addEventListener('click', async () => {
  const samples = Array.isArray(window.AETHER_SAMPLE_PRODUCTS) ? window.AETHER_SAMPLE_PRODUCTS : [];
  if (!samples.length) {
    showToast('Sample catalogue file not loaded.');
    return;
  }
  if (!window.confirm(`Import up to ${samples.length} sample product(s) into your live Supabase catalogue? Existing products with matching IDs will be kept unchanged.`)) {
    return;
  }

  importSamplesBtn.disabled = true;
  importSamplesBtn.textContent = 'Importing...';
  try {
    const res = await authFetch(`${CFG.url}/rest/v1/${CFG.table}?on_conflict=id`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=representation'
      },
      body: JSON.stringify(samples)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(res.status === 403 ? 'Admin role required to import products.' : (err.message || `HTTP ${res.status}`));
    }
    const inserted = await res.json().catch(() => []);
    const added = Array.isArray(inserted) ? inserted.length : 0;
    const skipped = Math.max(0, samples.length - added);
    const summary =
      added === 0
        ? `No sample products added — all ${skipped} sample ID(s) already exist and were left unchanged.`
        : skipped === 0
          ? `Imported ${added} sample product(s).`
          : `Imported ${added} new sample product(s); skipped ${skipped} existing product(s) without overwriting.`;
    setCsvStatus(summary, 'ok');
    showToast(summary);
    fetchInventory();
  } catch (err) {
    setCsvStatus(`Sample import failed: ${err.message}`, 'err');
    showToast(`Import failed: ${err.message}`);
  } finally {
    importSamplesBtn.disabled = false;
    importSamplesBtn.textContent = 'Import Sample Products';
  }
});

// Save (Create or Update) Product — blocks 0-size in-stock products
productForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  productFormMsg.textContent = '';

  const isSoldOut = prodAvailability.value === 'sold-out';
  if (!isSoldOut && selectedSizes.size === 0) {
    productFormMsg.textContent = 'Select at least one available size, or set Stock Status to Sold Out.';
    productFormMsg.className = 'form-msg err';
    return;
  }

  const priceNum = Number(prodPrice.value);
  if (!Number.isFinite(priceNum) || priceNum <= 0) {
    productFormMsg.textContent = 'Enter a valid product price greater than $0.';
    productFormMsg.className = 'form-msg err';
    return;
  }

  const isEdit = Boolean(prodId.value);
  const id = prodId.value || `aw-${Date.now()}`;
  const isSneaker = prodCategory.value === 'sneakers';
  const allSizes = isSneaker ? SNEAKER_SIZES : CLOTHING_SIZES;
  const editsSet = new Set(Array.from(adminEditTags.querySelectorAll('input:checked')).map((i) => i.value));
  if (isSneaker) editsSet.add('sneakers');
  if (prodSubCategory.value === 'Jackets') editsSet.add('outerwear');
  if (prodAvailability.value === 'limited') editsSet.add('limited');

  const colors = prodColors.value
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  const cleanImages = currentImages.map((u) => sanitizeUrl(u)).filter(Boolean);

  const payload = {
    id,
    sku: prodSku.value.trim(),
    name: prodName.value.trim(),
    category: prodCategory.value,
    sub_category: prodSubCategory.value,
    edits: Array.from(editsSet),
    price: priceNum,
    badge: prodBadge.value.trim(),
    badge_type: prodBadgeType.value,
    availability: prodAvailability.value,
    colors: colors.length ? colors : ['Noir'],
    all_sizes: allSizes,
    available_sizes: isSoldOut ? [] : Array.from(selectedSizes),
    specs: prodSpecs.value.trim(),
    images: cleanImages.length ? cleanImages : [FALLBACK_IMG],
    description: prodDesc.value.trim(),
    lookbook: prodLookbook.checked
  };

  saveProductBtn.disabled = true;
  saveProductBtn.textContent = isEdit ? 'Updating...' : 'Publishing...';

  try {
    const url = isEdit
      ? `${CFG.url}/rest/v1/${CFG.table}?id=eq.${encodeURIComponent(id)}`
      : `${CFG.url}/rest/v1/${CFG.table}`;
    const res = await authFetch(url, {
      method: isEdit ? 'PATCH' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(res.status === 403 ? 'Admin role required to modify products.' : (err.message || `HTTP ${res.status}`));
    }
    showToast(isEdit ? 'Product updated live.' : 'Product published live.');
    resetForm();
    closeEditorDrawer();
    fetchInventory();
  } catch (err) {
    productFormMsg.textContent = `Save failed: ${err.message}`;
    productFormMsg.className = 'form-msg err';
  } finally {
    saveProductBtn.disabled = false;
    saveProductBtn.textContent = prodId.value ? 'Update Live Product' : 'Publish Product to Live Store';
  }
});

function resetForm() {
  productForm.reset();
  prodId.value = '';
  currentImages = [];
  renderThumbnails();
  formTitle.textContent = 'Add New Product';
  saveProductBtn.textContent = 'Publish Product to Live Store';
  cancelEditBtn.hidden = true;
  uploadStatus.textContent = 'Select JPEG, PNG, or WebP photos (up to 5 MB each) to upload to Supabase Storage.';
  productFormMsg.textContent = '';
  syncCategoryControls(true);
}

cancelEditBtn.addEventListener('click', resetForm);

// Inventory Row Actions (Edit / Safe Restock & Sold Out / Delete + Storage Cleanup)
inventoryList.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('[data-edit-id]');
  const stockBtn = e.target.closest('[data-toggle-stock]');
  const delBtn = e.target.closest('[data-delete-id]');

  if (editBtn) {
    const p = liveProducts.find((item) => item.id === editBtn.dataset.editId);
    if (!p) return;
    populateEditorFromProduct(p);
  }

  if (stockBtn) {
    const p = liveProducts.find((item) => item.id === stockBtn.dataset.toggleStock);
    if (!p) return;

    // If restocking a sold-out item that has 0 saved available_sizes, open editor to confirm restocked sizes!
    if (p.availability === 'sold-out' && (!Array.isArray(p.available_sizes) || p.available_sizes.length === 0)) {
      populateEditorFromProduct(p, 'in-stock');
      productFormMsg.textContent = 'Confirm the restocked sizes above and click "Update Live Product".';
      productFormMsg.className = 'form-msg ok';
      showToast('Confirm restocked sizes and save.');
      return;
    }

    const nextAvail = p.availability === 'sold-out' ? 'in-stock' : 'sold-out';
    const nextBadge = nextAvail === 'sold-out' ? 'SOLD OUT' : (p.badge === 'SOLD OUT' ? '' : (p.badge || ''));
    try {
      const res = await authFetch(`${CFG.url}/rest/v1/${CFG.table}?id=eq.${encodeURIComponent(p.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ availability: nextAvail, badge: nextBadge })
      });
      if (!res.ok) throw new Error(res.status === 403 ? 'Admin role required.' : 'Update failed');
      showToast(`${p.name} marked ${nextAvail.toUpperCase()}.`);
      fetchInventory();
    } catch (err) {
      showToast(err.message);
    }
  }

  if (delBtn) {
    const id = delBtn.dataset.deleteId;
    const prodToDelete = liveProducts.find((item) => item.id === id);
    if (!window.confirm('Delete this product permanently from the live storefront?')) return;
    try {
      const res = await authFetch(`${CFG.url}/rest/v1/${CFG.table}?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error(res.status === 403 ? 'Admin role required.' : 'Delete failed');
      if (prodToDelete?.images) {
        cleanupOrphanedProductImages(id, prodToDelete.images);
      }
      showToast('Product deleted.');
      fetchInventory();
    } catch (err) {
      showToast(err.message);
    }
  }
});

// Live Delivery Fees, Exchange Rates & WhatsApp Settings
async function fetchStoreSettings() {
  try {
    const res = await authFetch(`${CFG.url}/rest/v1/store_settings?id=eq.default&select=*`, {
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return;
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return;
    const s = rows[0];
    currentStoreSettings = s;
    if (s.delivery_local_usd != null) feeLocalUsd.value = s.delivery_local_usd;
    if (s.delivery_africa_usd != null) feeAfricaUsd.value = s.delivery_africa_usd;
    if (s.delivery_intl_usd != null) feeIntlUsd.value = s.delivery_intl_usd;
    if (s.free_delivery_threshold_usd != null) freeThresholdUsd.value = s.free_delivery_threshold_usd;
    if (s.rate_ngn != null) rateNgn.value = s.rate_ngn;
    if (s.rate_gbp != null) rateGbp.value = s.rate_gbp;
    if (s.whatsapp_number) adminWhatsappNumber.value = s.whatsapp_number;
    updatePricingSanityWarning();
  } catch {
    // defaults remain shown
  }
}

settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  settingsMsg.textContent = '';
  saveSettingsBtn.disabled = true;
  saveSettingsBtn.textContent = 'Saving...';

  const payload = {
    id: 'default',
    delivery_local_usd: Number(feeLocalUsd.value),
    delivery_africa_usd: Number(feeAfricaUsd.value),
    delivery_intl_usd: Number(feeIntlUsd.value),
    free_delivery_threshold_usd: Number(freeThresholdUsd.value),
    rate_ngn: Number(rateNgn.value),
    rate_gbp: Number(rateGbp.value),
    whatsapp_number: adminWhatsappNumber.value.replace(/[^0-9]/g, '')
  };

  try {
    const res = await authFetch(`${CFG.url}/rest/v1/store_settings?on_conflict=id`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation'
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(res.status === 403 ? 'Admin role required to save settings.' : (err.message || `HTTP ${res.status}`));
    }
    currentStoreSettings = payload;
    updatePricingSanityWarning();
    settingsMsg.textContent = 'Live delivery fees, exchange rates, and WhatsApp number updated.';
    settingsMsg.className = 'form-msg ok';
    showToast('Delivery fees & rates saved live.');
  } catch (err) {
    settingsMsg.textContent = `Save failed: ${err.message}`;
    settingsMsg.className = 'form-msg err';
  } finally {
    saveSettingsBtn.disabled = false;
    saveSettingsBtn.textContent = 'Save Live Delivery & Rates';
  }
});

// Read-Only Orders List (Paginated + Full Paid KPI Summary)
async function fetchPaidKpiSummary() {
  try {
    const res = await authFetch(
      `${CFG.url}/rest/v1/orders?select=environment,payment_status,total_ngn&payment_status=eq.paid`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return;
    const rows = await res.json();
    if (Array.isArray(rows)) {
      allPaidOrdersSummary = rows;
      updateKpis();
    }
  } catch {
    // Fallback to loaded orders
  }
}

async function fetchOrders(reset = true) {
  if (reset) {
    ordersOffset = 0;
    setEmptyMessage(ordersList, 'Loading orders from Supabase...');
    fetchPaidKpiSummary();
  } else if (loadMoreOrdersBtn) {
    loadMoreOrdersBtn.disabled = true;
    loadMoreOrdersBtn.textContent = 'Loading...';
  }

  try {
    const res = await authFetch(
      `${CFG.url}/rest/v1/orders?select=*&order=created_at.desc&limit=${ORDERS_PAGE_SIZE}&offset=${ordersOffset}`,
      { headers: { Accept: 'application/json' } }
    );
    if (res.status === 401 || res.status === 403) {
      throw new Error('Access denied. Admin role (app_metadata.role = "admin") is required to view orders.');
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${res.status}`);
    }
    const rows = await res.json();
    const pageRows = Array.isArray(rows) ? rows : [];
    hasMoreOrders = pageRows.length === ORDERS_PAGE_SIZE;
    liveOrders = reset ? pageRows : [...liveOrders, ...pageRows];
    ordersOffset = liveOrders.length;
    if (ordersPaginationWrap) ordersPaginationWrap.hidden = !hasMoreOrders;
    renderOrders();
  } catch (err) {
    if (reset) {
      ordersCount.textContent = '0';
      setEmptyMessage(ordersList, `Could not load orders: ${err.message}`, true);
    } else {
      showToast(`Could not load older orders: ${err.message}`);
    }
  } finally {
    if (loadMoreOrdersBtn) {
      loadMoreOrdersBtn.disabled = false;
      loadMoreOrdersBtn.textContent = 'Load Older Orders';
    }
  }
}

if (loadMoreOrdersBtn) {
  loadMoreOrdersBtn.addEventListener('click', () => fetchOrders(false));
}

function orderStatusChipClass(statusRaw) {
  if (statusRaw === 'paid') return 'chip-ok';
  if (statusRaw === 'pending') return 'chip-warn';
  if (statusRaw === 'failed') return 'chip-alert';
  return 'chip-muted';
}

function zoneLabelFor(zone) {
  if (zone === 'local') return 'Nigeria Local';
  if (zone === 'africa') return 'Pan-African DHL';
  if (zone === 'international') return 'International';
  return zone || '—';
}

function openOrderDetail(ref) {
  const o = liveOrders.find((row) => String(row.reference) === String(ref));
  if (!o || !orderDrawerBackdrop || !orderDrawerBody) return;
  lastOrderTrigger = document.activeElement;

  const statusRaw = String(o.payment_status || 'pending').toLowerCase();
  const env = String(o.environment || 'test').toUpperCase();
  const items = Array.isArray(o.items) ? o.items : [];
  const itemsHtml = items.length
    ? items
        .map((it) => {
          const qty = Number(it.qty || 1);
          const name = escapeHtml(it.name || it.id || 'Item');
          const sku = it.sku ? ` · ${escapeHtml(it.sku)}` : '';
          const meta = [it.size, it.color].filter(Boolean).map(escapeHtml).join(' · ');
          const line = it.line_total_ngn != null
            ? escapeHtml(formatNgn(it.line_total_ngn))
            : it.price != null
              ? `$${Number(it.price).toLocaleString()}`
              : '—';
          return `<li class="detail-item-row"><div><strong>${qty}&times; ${name}</strong><div class="table-secondary mono-meta">${meta || '—'}${sku}</div></div><span class="mono-val tabular">${line}</span></li>`;
        })
        .join('')
    : '<li class="muted-xs">No item breakdown stored.</li>';

  const discountRow =
    Number(o.discount_ngn) > 0
      ? `<div class="detail-total-row"><span>Discount${o.promo_code ? ` (${escapeHtml(o.promo_code)})` : ''}</span><span class="tabular">-${escapeHtml(formatNgn(o.discount_ngn))}</span></div>`
      : '';

  if (orderDrawerRef) orderDrawerRef.textContent = o.reference || '—';
  orderDrawerBody.innerHTML = `
    <div class="detail-section">
      <div class="detail-badges">
        <span class="chip ${orderStatusChipClass(statusRaw)}">${escapeHtml(statusRaw)}</span>
        <span class="chip chip-noir">${escapeHtml(env)}</span>
        ${o.paystack_channel ? `<span class="chip">${escapeHtml(String(o.paystack_channel).toUpperCase())}</span>` : ''}
      </div>
      <p class="table-secondary mono-meta">Created: ${escapeHtml(formatDate(o.created_at))}</p>
      ${o.paid_at ? `<p class="table-secondary mono-meta">Paid: ${escapeHtml(formatDate(o.paid_at))}</p>` : ''}
      ${o.paystack_transaction_id ? `<p class="table-secondary mono-meta">Paystack ID: ${escapeHtml(o.paystack_transaction_id)}</p>` : ''}
    </div>
    <div class="detail-section">
      <p class="detail-label">Customer</p>
      <p class="table-primary">${escapeHtml(o.customer_name || '—')}</p>
      <p class="muted-xs">${escapeHtml(o.customer_email || '—')}</p>
      <p class="muted-xs mono-meta">${escapeHtml(o.customer_phone || '—')}</p>
    </div>
    <div class="detail-section">
      <p class="detail-label">Delivery (${escapeHtml(zoneLabelFor(o.delivery_zone))})</p>
      <p>${escapeHtml(o.address || '—')}</p>
      <p class="muted-xs">${escapeHtml([o.city, o.country].filter(Boolean).join(', ') || '—')}</p>
    </div>
    <div class="detail-section">
      <p class="detail-label">Items (${items.length})</p>
      <ul class="detail-items">${itemsHtml}</ul>
    </div>
    <div class="detail-section">
      <p class="detail-label">Totals (${escapeHtml(o.currency || 'NGN')})</p>
      <div class="detail-totals">
        <div class="detail-total-row"><span>Subtotal</span><span class="tabular">${escapeHtml(formatNgn(o.subtotal_ngn))}</span></div>
        ${discountRow}
        <div class="detail-total-row"><span>Delivery</span><span class="tabular">${Number(o.delivery_ngn) === 0 ? 'Complimentary' : escapeHtml(formatNgn(o.delivery_ngn))}</span></div>
        <div class="detail-total-row detail-total-main"><span>Total</span><span class="tabular">${escapeHtml(formatNgn(o.total_ngn))}</span></div>
      </div>
    </div>
  `;

  orderDrawerBackdrop.hidden = false;
  document.body.style.overflow = 'hidden';
  if (orderDrawerCloseBtn) orderDrawerCloseBtn.focus();
}

function renderOrders() {
  const envFilter = orderEnvFilter ? orderEnvFilter.value : 'all';
  const statusFilter = orderStatusFilter.value;
  const q = orderSearch.value.trim().toLowerCase();

  const filtered = liveOrders.filter((o) => {
    const rowEnv = String(o.environment || 'test').toLowerCase();
    if (envFilter !== 'all' && rowEnv !== envFilter) return false;
    if (statusFilter !== 'all' && (o.payment_status || 'pending') !== statusFilter) return false;
    if (q) {
      const hay = `${o.reference || ''} ${o.customer_name || ''} ${o.customer_email || ''} ${o.city || ''} ${o.country || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  ordersCount.textContent = String(filtered.length);
  updateKpis();

  if (!filtered.length) {
    setEmptyMessage(
      ordersList,
      liveOrders.length ? 'No orders match the current filter.' : 'No orders recorded yet.'
    );
    return;
  }

  ordersList.innerHTML = filtered
    .map((o) => {
      const statusRaw = String(o.payment_status || 'pending').toLowerCase();
      const env = escapeHtml((o.environment || 'test').toUpperCase());
      const ref = escapeHtml(o.reference || '—');
      const itemsCount = Array.isArray(o.items) ? o.items.length : 0;
      return `
      <tr class="order-row" data-order-ref="${ref}" tabindex="0" aria-label="Inspect order ${ref}">
        <td class="mono-meta">${ref}</td>
        <td class="hide-sm mono-meta">${escapeHtml(formatDate(o.created_at))}</td>
        <td>
          <div class="table-primary">${escapeHtml(o.customer_name || '—')}</div>
          <div class="table-secondary">${itemsCount} item${itemsCount === 1 ? '' : 's'} &middot; ${escapeHtml(o.customer_email || '—')}</div>
        </td>
        <td class="hide-md">${escapeHtml(zoneLabelFor(o.delivery_zone))}</td>
        <td class="hide-sm"><span class="chip chip-noir">${env}</span></td>
        <td><span class="chip ${orderStatusChipClass(statusRaw)}">${escapeHtml(statusRaw)}</span></td>
        <td class="num-col mono-val tabular"><strong>${escapeHtml(formatNgn(o.total_ngn))}</strong></td>
        <td class="action-col"><button type="button" class="inv-btn" data-order-ref="${ref}">View</button></td>
      </tr>
    `;
    })
    .join('');
}

ordersList.addEventListener('click', (e) => {
  const row = e.target.closest('[data-order-ref]');
  if (row) openOrderDetail(row.dataset.orderRef);
});
ordersList.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const row = e.target.closest('tr[data-order-ref]');
  if (!row) return;
  e.preventDefault();
  openOrderDetail(row.dataset.orderRef);
});

if (orderEnvFilter) orderEnvFilter.addEventListener('change', renderOrders);
orderStatusFilter.addEventListener('change', renderOrders);
orderSearch.addEventListener('input', renderOrders);
refreshOrdersBtn.addEventListener('click', () => fetchOrders(true));

function enterDashboard() {
  loginSection.hidden = true;
  dashboardSection.hidden = false;
  signOutBtn.hidden = false;
  lastActivityAt = Date.now();
  updateRoleWarning();
  switchView('orders');
  clearInterval(refreshIntervalId);
  refreshIntervalId = setInterval(() => {
    ensureFreshSession();
  }, 5 * 60 * 1000);
  syncCategoryControls(true);
  fetchStoreSettings();
  fetchInventory();
  fetchOrders(true);
  if (topStatusText) topStatusText.textContent = session?.user?.email ? `Signed in as ${session.user.email}` : 'Authenticated session active';
}

// Init
if (session && session.access_token) {
  enterDashboard();
}
