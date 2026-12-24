/* ==========================================================================
   AETHER WEARS — Hardened Storefront Logic
   - Zero XSS: strict HTML escaping, URL sanitization, textContent banners
   - Live Supabase inventory only (no fake sample fallback on customer site)
   - Bag price & availability sync against live products
   - Country-to-delivery-zone validation (Local=Nigeria, Africa, International=WhatsApp)
   - Server-authoritative Paystack NGN checkout (mode shown from server) + server total preview
   - Real Supabase newsletter_subscribers storage with duplicate handling
   ========================================================================== */

const STORE_CONFIG = {
  brandName: 'AETHER WEARS',
  whatsappNumber: '2348139342375',
  whatsappDisplay: '08139342375',
  freeDeliveryThreshold: 250, // 0 = disabled
  deliveryFees: {
    local: 6,
    africa: 18,
    international: 35
  },
  deliveryLabels: {
    local: 'Local Express (Nigeria)',
    africa: 'Pan-African Courier (DHL Africa)',
    international: 'International Express (WhatsApp Only)'
  },
  currencies: {
    USD: { symbol: '$', rate: 1 },
    NGN: { symbol: '₦', rate: 1600 },
    GBP: { symbol: '£', rate: 0.79 }
  },
  promoCodes: {
    AETHER10: { rate: 0.1, label: '10% off first order' }
  }
};

const CLOTHING_SUBS = ['T-shirts', 'Hoodies', 'Sweatshirts', 'Jeans', 'Trousers', 'Shorts', 'Jackets', 'Tracksuits'];
const SNEAKER_SUBS = ['Lifestyle', 'Running', 'Basketball', 'Casual', 'High-top', 'Low-top'];
const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SNEAKER_SIZES = ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'];

const COUNTRY_GROUPS = {
  local: ['Nigeria'],
  africa: [
    'Algeria', 'Angola', 'Benin', 'Botswana', 'Burkina Faso', 'Burundi',
    'Cabo Verde', 'Cameroon', 'Central African Republic', 'Chad', 'Comoros',
    'Congo', 'Democratic Republic of the Congo', "Cote d'Ivoire", 'Djibouti',
    'Egypt', 'Equatorial Guinea', 'Eritrea', 'Eswatini', 'Ethiopia', 'Gabon',
    'Gambia', 'Ghana', 'Guinea', 'Guinea-Bissau', 'Kenya', 'Lesotho', 'Liberia',
    'Libya', 'Madagascar', 'Malawi', 'Mali', 'Mauritania', 'Mauritius',
    'Morocco', 'Mozambique', 'Namibia', 'Niger', 'Rwanda',
    'Sao Tome and Principe', 'Senegal', 'Seychelles', 'Sierra Leone',
    'Somalia', 'South Africa', 'South Sudan', 'Sudan', 'Tanzania', 'Togo',
    'Tunisia', 'Uganda', 'Zambia', 'Zimbabwe'
  ],
  international: [
    'United Kingdom', 'United States', 'Canada', 'France', 'Germany',
    'Italy', 'Netherlands', 'Spain', 'United Arab Emirates', 'Australia',
    'Japan', 'Other International'
  ]
};

const REF_PATTERN = /^AWT-(TEST|LIVE)-\d{10,16}-[A-F0-9]{12}$/;
const CART_STORAGE_KEY = 'aether_wears_cart_v2';
const PROMO_STORAGE_KEY = 'aether_wears_promo_v1';
const CURRENCY_STORAGE_KEY = 'aether_wears_currency_v1';

const LAST_CHECKOUT_SNAPSHOT_KEY = 'aether_last_checkout_snapshot_v1';

// Sanitize errors so raw server, SQL, HTTP, or browser network errors NEVER show to shoppers
function toCustomerMessage(err, context = 'checkout') {
  const raw = String(err?.message || err || '').trim();

  // Offline or browser fetch failure (e.g. iOS Safari "Load failed", Chrome "Failed to fetch")
  if (
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    /^(load failed|failed to fetch|networkerror|network request failed|fetch failed|the internet connection appears to be offline)/i.test(raw)
  ) {
    return context === 'newsletter'
      ? 'Connection interrupted. Please check your internet connection and try again.'
      : 'Connection interrupted. Please check your internet connection and try again, or place your order via WhatsApp.';
  }

  // Whitelisted intentional shopper-facing validation messages
  if (/first order only/i.test(raw)) {
    return 'Promo code AETHER10 is valid on your first order only.';
  }
  if (/invalid promo code/i.test(raw)) {
    return 'That promo code is not valid.';
  }
  if (/too many checkout attempts/i.test(raw)) {
    return raw;
  }
  if (/is currently sold out|is unavailable for/i.test(raw)) {
    return raw;
  }
  if (/missing required customer|valid email address|positive whole number|cart must contain|international orders/i.test(raw)) {
    return raw;
  }
  if (/does not match country/i.test(raw)) {
    return 'Selected delivery region does not match the chosen country.';
  }

  // Everything else (500s, DB errors, permission errors, Paystack init internals) gets friendly retail copy
  if (context === 'verify') {
    return 'We could not confirm your payment status right now. Please check your email or message our WhatsApp Concierge with your order reference.';
  }
  if (context === 'newsletter') {
    return 'Unable to complete your subscription right now. Please try again shortly.';
  }
  return 'Online payment is temporarily unavailable. Please try again shortly or send your order via WhatsApp.';
}

// Security Helpers: Strict HTML Escaping & URL Sanitization
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Returns a RAW (unescaped) URL, or the fallback if the URL is not an allowed
// scheme. Callers must escapeHtml() it exactly once when building HTML strings;
// DOM property assignments (img.src = ...) use it directly.
function sanitizeUrl(url, fallback = './public/brand/studio/aw01-obsidian.jpg') {
  const raw = String(url ?? '').trim();
  if (!raw) return fallback;
  // Allowed: ./relative, /root-relative (not protocol-relative // or /\), https?://
  if (/^\.\//.test(raw) || /^\/(?![\/\\])/.test(raw) || /^https?:\/\//i.test(raw)) {
    return raw;
  }
  return fallback;
}

function expectedZoneForCountry(country) {
  const norm = String(country || '').trim().toLowerCase();
  if (norm === 'nigeria') return 'local';
  if (COUNTRY_GROUPS.africa.some((c) => c.toLowerCase() === norm)) return 'africa';
  return 'international';
}

let PRODUCTS = [];

const state = {
  inventoryStatus: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
  inventoryError: '',
  tab: 'all',
  subCategory: 'all',
  size: 'all',
  priceRange: 'all',
  sort: 'featured',
  search: '',
  currency: loadStorage(CURRENCY_STORAGE_KEY, 'NGN'),
  deliveryZone: 'local',
  cart: loadStorage(CART_STORAGE_KEY, []),
  promoCode: loadStorage(PROMO_STORAGE_KEY, null),
  modalProduct: null,
  modalColor: null,
  modalSize: null,
  lastFocusedEl: null,
  currentOrderRef: null,
  pendingPaystackSession: null
};

function loadStorage(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val ? JSON.parse(val) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

function fmt(usdAmount, forceCurrency = null) {
  const code = forceCurrency || state.currency;
  const cur = STORE_CONFIG.currencies[code] || STORE_CONFIG.currencies.NGN;
  const converted = Math.round(Number(usdAmount) * cur.rate);
  return `${cur.symbol}${converted.toLocaleString()}`;
}

function fmtNgn(ngnAmount) {
  return `₦${Math.round(Number(ngnAmount) || 0).toLocaleString()}`;
}

// DOM Elements
const currencySelect = document.getElementById('currencySelect');
const lookbookStack = document.getElementById('lookbookStack');
const productGrid = document.getElementById('productGrid');
const emptyCatalogue = document.getElementById('emptyCatalogue');
const emptyCatalogueMsg = document.getElementById('emptyCatalogueMsg');
const resultCount = document.getElementById('resultCount');
const searchInput = document.getElementById('searchInput');
const searchRow = document.getElementById('searchRow');
const searchToggleBtn = document.getElementById('searchToggleBtn');
const searchClearBtn = document.getElementById('searchClearBtn');
const sortSelect = document.getElementById('sortSelect');
const subCategorySelect = document.getElementById('subCategorySelect');
const sizeFilterSelect = document.getElementById('sizeFilterSelect');
const priceFilterSelect = document.getElementById('priceFilterSelect');
const clearFiltersBtn = document.getElementById('clearFiltersBtn');
const emptyResetBtn = document.getElementById('emptyResetBtn');
const filterToggleBtn = document.getElementById('filterToggleBtn');
const filterDrawer = document.getElementById('filterDrawer');
const activeFilterCount = document.getElementById('activeFilterCount');

const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const mobileDrawer = document.getElementById('mobileDrawer');
const mobileDrawerClose = document.getElementById('mobileDrawerClose');

const productModal = document.getElementById('productModal');
const modalCloseBtn = document.getElementById('modalCloseBtn');
const modalMainImg = document.getElementById('modalMainImg');
const modalThumbs = document.getElementById('modalThumbs');
const modalBadge = document.getElementById('modalBadge');
const modalCategory = document.getElementById('modalCategory');
const modalStockStatus = document.getElementById('modalStockStatus');
const modalTitle = document.getElementById('modalTitle');
const modalPrice = document.getElementById('modalPrice');
const modalDesc = document.getElementById('modalDesc');
const modalSpecs = document.getElementById('modalSpecs');
const modalColorOptions = document.getElementById('modalColorOptions');
const selectedColorLabel = document.getElementById('selectedColorLabel');
const modalSizeOptions = document.getElementById('modalSizeOptions');
const sizeSystemLabel = document.getElementById('sizeSystemLabel');
const sizeErrorMsg = document.getElementById('sizeErrorMsg');
const modalAddBtn = document.getElementById('modalAddBtn');
const modalRelatedGrid = document.getElementById('modalRelatedGrid');

const bagTriggerBtn = document.getElementById('bagTriggerBtn');
const bagBackdrop = document.getElementById('bagBackdrop');
const bagCloseBtn = document.getElementById('bagCloseBtn');
const bagDrawerTitle = document.getElementById('bagDrawerTitle');
const bagCount = document.getElementById('bagCount');
const bagHeaderCount = document.getElementById('bagHeaderCount');
const bagCartView = document.getElementById('bagCartView');
const bagReviewView = document.getElementById('bagReviewView');
const bagItemsContainer = document.getElementById('bagItemsContainer');
const deliveryNote = document.getElementById('deliveryNote');
const deliveryFill = document.getElementById('deliveryFill');
const promoToggleBtn = document.getElementById('promoToggleBtn');
const promoForm = document.getElementById('promoForm');
const promoInput = document.getElementById('promoInput');
const promoFeedback = document.getElementById('promoFeedback');
const summarySubtotal = document.getElementById('summarySubtotal');
const summaryDiscountRow = document.getElementById('summaryDiscountRow');
const appliedPromoLabel = document.getElementById('appliedPromoLabel');
const summaryDiscount = document.getElementById('summaryDiscount');
const removePromoBtn = document.getElementById('removePromoBtn');
const summaryDelivery = document.getElementById('summaryDelivery');
const summaryTotal = document.getElementById('summaryTotal');
const reviewOrderBtn = document.getElementById('reviewOrderBtn');
const continueShoppingBtn = document.getElementById('continueShoppingBtn');
const clearCartBtn = document.getElementById('clearCartBtn');

const reviewOrderRef = document.getElementById('reviewOrderRef');
const deliveryZoneSelect = document.getElementById('deliveryZoneSelect');
const custName = document.getElementById('custName');
const custPhone = document.getElementById('custPhone');
const custEmail = document.getElementById('custEmail');
const custCountry = document.getElementById('custCountry');
const custCity = document.getElementById('custCity');
const custAddress = document.getElementById('custAddress');
const checkoutFormError = document.getElementById('checkoutFormError');
const checkoutPolicyNote = document.getElementById('checkoutPolicyNote');
const paymentStatusBanner = document.getElementById('paymentStatusBanner');
const serverConfirmBox = document.getElementById('serverConfirmBox');
const serverConfirmText = document.getElementById('serverConfirmText');
const confirmOpenPaystackBtn = document.getElementById('confirmOpenPaystackBtn');
const cancelServerConfirmBtn = document.getElementById('cancelServerConfirmBtn');
const paystackCheckoutBtn = document.getElementById('paystackCheckoutBtn');
const reviewItemsList = document.getElementById('reviewItemsList');
const reviewTotalsBlock = document.getElementById('reviewTotalsBlock');
const whatsappCheckoutBtn = document.getElementById('whatsappCheckoutBtn');
const copyOrderBtn = document.getElementById('copyOrderBtn');
const backToBagBtn = document.getElementById('backToBagBtn');
const closeFromReviewBtn = document.getElementById('closeFromReviewBtn');

const newsletterForm = document.getElementById('newsletterForm');
const newsletterEmail = document.getElementById('newsletterEmail');
const newsletterStatus = document.getElementById('newsletterStatus');
const directWhatsappBtn = document.getElementById('directWhatsappBtn');
const toastEl = document.getElementById('toast');

// Digital Receipt, Size Guide & Shipping Modals
const orderReceiptCard = document.getElementById('orderReceiptCard');
const reviewCheckoutFlow = document.getElementById('reviewCheckoutFlow');
const reviewFooterActions = document.getElementById('reviewFooterActions');
const receiptDateText = document.getElementById('receiptDateText');
const receiptRefText = document.getElementById('receiptRefText');
const receiptItemsSection = document.getElementById('receiptItemsSection');
const receiptItemsList = document.getElementById('receiptItemsList');
const receiptDeliverySection = document.getElementById('receiptDeliverySection');
const receiptAddressText = document.getElementById('receiptAddressText');
const receiptTotalText = document.getElementById('receiptTotalText');
const printReceiptBtn = document.getElementById('printReceiptBtn');
const receiptWhatsappBtn = document.getElementById('receiptWhatsappBtn');
const receiptDoneBtn = document.getElementById('receiptDoneBtn');

const sizeGuideModal = document.getElementById('sizeGuideModal');
const sizeGuideCloseBtn = document.getElementById('sizeGuideCloseBtn');
const sgTabClothing = document.getElementById('sgTabClothing');
const sgTabSneakers = document.getElementById('sgTabSneakers');
const sgPanelClothing = document.getElementById('sgPanelClothing');
const sgPanelSneakers = document.getElementById('sgPanelSneakers');

const shippingModal = document.getElementById('shippingModal');
const shippingModalCloseBtn = document.getElementById('shippingModalCloseBtn');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = String(msg);
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 3200);
}

if (directWhatsappBtn) {
  const helloMsg = encodeURIComponent(`Hello ${STORE_CONFIG.brandName}, I would like sizing or availability assistance.`);
  directWhatsappBtn.href = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${helloMsg}`;
}

// Populate Country Dropdown with Local / Africa / International groups
function populateCountryDropdown() {
  if (!custCountry) return;
  const buildGroup = (label, list) =>
    `<optgroup label="${escapeHtml(label)}">${list
      .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
      .join('')}</optgroup>`;

  custCountry.innerHTML =
    buildGroup('Local (Nigeria)', COUNTRY_GROUPS.local) +
    buildGroup('Africa (DHL Africa)', COUNTRY_GROUPS.africa) +
    buildGroup('International (WhatsApp Only)', COUNTRY_GROUPS.international);

  custCountry.value = 'Nigeria';
  state.deliveryZone = 'local';
  if (deliveryZoneSelect) deliveryZoneSelect.value = 'local';
}

function syncCountryToZone() {
  const expected = expectedZoneForCountry(custCountry.value);
  state.deliveryZone = expected;
  if (deliveryZoneSelect) deliveryZoneSelect.value = expected;
  clearServerConfirm();
  renderCart();
  renderOrderReview();
}

function syncZoneToCountry() {
  const zone = deliveryZoneSelect.value;
  state.deliveryZone = zone;
  const currentExpected = expectedZoneForCountry(custCountry.value);
  if (currentExpected !== zone) {
    if (zone === 'local') custCountry.value = 'Nigeria';
    else if (zone === 'africa') custCountry.value = COUNTRY_GROUPS.africa[0];
    else custCountry.value = COUNTRY_GROUPS.international[0];
  }
  clearServerConfirm();
  renderCart();
  renderOrderReview();
}

custCountry.addEventListener('change', syncCountryToZone);
deliveryZoneSelect.addEventListener('change', syncZoneToCountry);

function getAvailabilityLabel(avail) {
  if (avail === 'limited') return { text: 'Limited', cls: 'limited' };
  if (avail === 'sold-out') return { text: 'Sold Out', cls: 'sold-out' };
  return { text: 'In Stock', cls: 'in-stock' };
}

// Fully Escaped Product Card HTML
function buildProductCardHTML(p) {
  const isSoldOut = p.availability === 'sold-out';
  const safeId = escapeHtml(p.id);
  const safeName = escapeHtml(p.name);
  const safeBadge = escapeHtml(p.badge);
  const safeImg0 = escapeHtml(sanitizeUrl(p.images[0]));
  const safeImg1 = p.images[1] ? escapeHtml(sanitizeUrl(p.images[1])) : '';
  const badgeCls = p.badgeType === 'oxide' ? 'badge-oxide' : p.badgeType === 'stone' ? 'badge-stone' : '';
  const secondImg = safeImg1
    ? `<img src="${safeImg1}" alt="" class="img-secondary" loading="lazy" aria-hidden="true" />`
    : '';

  const sizeButtons = isSoldOut
    ? '<span class="quick-size-label">Archive Run &mdash; Sold Out</span>'
    : `
      <span class="quick-size-label">Quick Add Size</span>
      <div class="quick-size-list">
        ${p.allSizes
          .map((sz) => {
            const ok = p.availableSizes.includes(sz);
            const safeSz = escapeHtml(sz);
            const shortLabel = escapeHtml(sz.replace('EU ', ''));
            return `<button type="button" class="qs-btn" data-quick-add-id="${safeId}" data-quick-add-size="${safeSz}" ${ok ? '' : 'disabled'} aria-label="Add ${safeName} size ${safeSz}">${shortLabel}</button>`;
          })
          .join('')}
      </div>
    `;

  const statusNote = isSoldOut
    ? '<span class="product-status-note sold">Sold Out</span>'
    : p.availability === 'limited'
    ? '<span class="product-status-note">Limited</span>'
    : '';

  return `
    <article class="product-card" data-product-id="${safeId}">
      <div class="product-media" data-open-detail="${safeId}">
        <img src="${safeImg0}" alt="${safeName} — AETHER WEARS" loading="lazy" />
        ${secondImg}
        ${safeBadge ? `<span class="p-badge ${badgeCls}">${safeBadge}</span>` : ''}
        <div class="quick-size-bar">${sizeButtons}</div>
      </div>
      <button type="button" class="product-title-btn" data-open-detail="${safeId}">${safeName}</button>
      <div class="product-bottom-row">
        <span class="product-price">${escapeHtml(fmt(p.price))}</span>
        ${statusNote}
      </div>
    </article>
  `;
}

function renderLookbookStack() {
  if (!lookbookStack) return;
  if (state.inventoryStatus !== 'ready' || !PRODUCTS.length) {
    const msg =
      state.inventoryStatus === 'loading'
        ? 'Loading live collection...'
        : state.inventoryStatus === 'error'
        ? 'Live inventory unavailable right now.'
        : 'New archive pieces dropping soon.';
    lookbookStack.innerHTML = `<p class="muted-xs">${escapeHtml(msg)}</p>`;
    return;
  }
  const featured = PRODUCTS.filter((p) => p.lookbook).slice(0, 3);
  const displayList = featured.length ? featured : PRODUCTS.slice(0, 3);
  lookbookStack.innerHTML = displayList.map(buildProductCardHTML).join('');
}

// Dynamic Filters & Sorting
function syncFilterOptions() {
  const isSneakersTab = state.tab === 'sneakers';
  const isClothingTab = state.tab === 'outerwear' || state.tab === 'essentials';

  const subs = isSneakersTab
    ? SNEAKER_SUBS
    : isClothingTab
    ? CLOTHING_SUBS
    : [...CLOTHING_SUBS, ...SNEAKER_SUBS];

  const prevSub = state.subCategory;
  subCategorySelect.innerHTML =
    '<option value="all">All Styles</option>' +
    subs.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  state.subCategory = subs.includes(prevSub) ? prevSub : 'all';
  subCategorySelect.value = state.subCategory;

  const sizes = isSneakersTab
    ? SNEAKER_SIZES
    : isClothingTab
    ? CLOTHING_SIZES
    : [...CLOTHING_SIZES, ...SNEAKER_SIZES];

  const prevSize = state.size;
  sizeFilterSelect.innerHTML =
    '<option value="all">All Sizes</option>' +
    sizes.map((sz) => `<option value="${escapeHtml(sz)}">${escapeHtml(sz)}</option>`).join('');
  state.size = sizes.includes(prevSize) ? prevSize : 'all';
  sizeFilterSelect.value = state.size;
}

function updateActiveFilterBadge() {
  let count = 0;
  if (state.subCategory !== 'all') count++;
  if (state.size !== 'all') count++;
  if (state.priceRange !== 'all') count++;
  activeFilterCount.textContent = String(count);
  activeFilterCount.hidden = count === 0;
}

function getFilteredProducts() {
  const list = PRODUCTS.filter((p) => {
    if (state.tab === 'sneakers' && p.category !== 'sneakers') return false;
    if (state.tab === 'outerwear' && !p.edits.includes('outerwear')) return false;
    if (state.tab === 'essentials' && !p.edits.includes('essentials')) return false;
    if (state.tab === 'limited' && !p.edits.includes('limited')) return false;

    if (state.subCategory !== 'all' && p.subCategory !== state.subCategory) return false;
    if (state.size !== 'all' && !p.availableSizes.includes(state.size)) return false;

    if (state.priceRange !== 'all') {
      const [min, max] = state.priceRange.split('-').map(Number);
      if (p.price < min || p.price > max) return false;
    }

    if (state.search.trim()) {
      const q = state.search.trim().toLowerCase();
      const hay = `${p.sku} ${p.name} ${p.category} ${p.subCategory} ${p.specs} ${p.desc} ${p.colors.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  if (state.sort === 'price-asc') list.sort((a, b) => a.price - b.price);
  else if (state.sort === 'price-desc') list.sort((a, b) => b.price - a.price);
  else if (state.sort === 'newest') list.sort((a, b) => (b.edits.includes('new') ? 1 : 0) - (a.edits.includes('new') ? 1 : 0) || a.order - b.order);
  else list.sort((a, b) => a.order - b.order);

  return list;
}

function renderCatalogue() {
  updateActiveFilterBadge();

  if (state.inventoryStatus === 'loading') {
    resultCount.textContent = 'Loading...';
    productGrid.innerHTML = '';
    emptyCatalogueMsg.textContent = 'Loading live AETHER WEARS inventory...';
    emptyResetBtn.hidden = true;
    emptyCatalogue.hidden = false;
    return;
  }

  if (state.inventoryStatus === 'error') {
    resultCount.textContent = 'Unavailable';
    productGrid.innerHTML = '';
    emptyCatalogueMsg.textContent = 'Unable to load live products right now. Online checkout is temporarily disabled.';
    emptyResetBtn.textContent = 'Retry Loading';
    emptyResetBtn.hidden = false;
    emptyCatalogue.hidden = false;
    return;
  }

  if (state.inventoryStatus === 'empty' || PRODUCTS.length === 0) {
    resultCount.textContent = '0 pieces';
    productGrid.innerHTML = '';
    emptyCatalogueMsg.textContent = 'No live products are currently published in the AETHER WEARS archive.';
    emptyResetBtn.hidden = true;
    emptyCatalogue.hidden = false;
    return;
  }

  const matches = getFilteredProducts();
  resultCount.textContent = `${matches.length} ${matches.length === 1 ? 'piece' : 'pieces'}`;

  if (!matches.length) {
    productGrid.innerHTML = '';
    emptyCatalogueMsg.textContent = 'No pieces match your selection.';
    emptyResetBtn.textContent = 'Reset Filters';
    emptyResetBtn.hidden = false;
    emptyCatalogue.hidden = false;
    return;
  }

  emptyCatalogue.hidden = true;
  productGrid.innerHTML = matches.map(buildProductCardHTML).join('');
}

function resetAllFilters() {
  state.tab = 'all';
  state.subCategory = 'all';
  state.size = 'all';
  state.priceRange = 'all';
  state.sort = 'featured';
  state.search = '';

  searchInput.value = '';
  sortSelect.value = 'featured';
  if (priceFilterSelect) priceFilterSelect.value = 'all';
  document.querySelectorAll('#deptTabs .dept-tab').forEach((b) => {
    const active = b.dataset.tab === 'all';
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  syncFilterOptions();
  renderCatalogue();
}

function applyTab(tabKey, scrollToShop = false) {
  state.tab = tabKey;
  document.querySelectorAll('#deptTabs .dept-tab').forEach((b) => {
    const active = b.dataset.tab === tabKey;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  syncFilterOptions();
  renderCatalogue();
  if (scrollToShop) document.getElementById('shop').scrollIntoView({ behavior: 'smooth' });
}

// Card Clicks
function handleCardContainerClick(e) {
  const qsBtn = e.target.closest('[data-quick-add-id]');
  if (qsBtn) {
    e.stopPropagation();
    if (qsBtn.disabled) return;
    const product = PRODUCTS.find((p) => p.id === qsBtn.dataset.quickAddId);
    if (!product || product.availability === 'sold-out') return;
    addToCart(product, qsBtn.dataset.quickAddSize, product.colors[0], 1);
    openBag();
    return;
  }

  const detailTrigger = e.target.closest('[data-open-detail]');
  if (detailTrigger) {
    openProductDetail(detailTrigger.dataset.openDetail);
  }
}

productGrid.addEventListener('click', handleCardContainerClick);
if (lookbookStack) lookbookStack.addEventListener('click', handleCardContainerClick);

searchToggleBtn.addEventListener('click', () => {
  const opening = searchRow.hidden;
  searchRow.hidden = !opening;
  searchToggleBtn.setAttribute('aria-expanded', String(opening));
  if (opening) searchInput.focus();
});

searchClearBtn.addEventListener('click', () => {
  searchInput.value = '';
  state.search = '';
  renderCatalogue();
  searchInput.focus();
});

filterToggleBtn.addEventListener('click', () => {
  const opening = filterDrawer.hidden;
  filterDrawer.hidden = !opening;
  filterToggleBtn.setAttribute('aria-expanded', String(opening));
});

document.querySelectorAll('#deptTabs .dept-tab').forEach((btn) => {
  btn.addEventListener('click', () => applyTab(btn.dataset.tab, false));
});

subCategorySelect.addEventListener('change', (e) => { state.subCategory = e.target.value; renderCatalogue(); });
sizeFilterSelect.addEventListener('change', (e) => { state.size = e.target.value; renderCatalogue(); });
if (priceFilterSelect) priceFilterSelect.addEventListener('change', (e) => { state.priceRange = e.target.value; renderCatalogue(); });
sortSelect.addEventListener('change', (e) => { state.sort = e.target.value; renderCatalogue(); });
searchInput.addEventListener('input', (e) => { state.search = e.target.value; renderCatalogue(); });

clearFiltersBtn.addEventListener('click', resetAllFilters);
emptyResetBtn.addEventListener('click', () => {
  if (state.inventoryStatus === 'error') {
    syncLiveProductsFromSupabase();
  } else {
    resetAllFilters();
  }
});

document.querySelectorAll('[data-nav-action]').forEach((el) => {
  el.addEventListener('click', () => {
    const act = el.dataset.navAction;
    if (act === 'all') resetAllFilters();
    else applyTab(act, true);
  });
});

const pillarItems = document.querySelectorAll('.pillar-item');
pillarItems.forEach((item) => {
  item.addEventListener('mouseenter', () => {
    pillarItems.forEach((p) => p.classList.toggle('active', p === item));
  });
  item.addEventListener('click', () => {
    pillarItems.forEach((p) => p.classList.toggle('active', p === item));
    applyTab(item.dataset.pillarAction, true);
  });
});

// Mobile Drawer
function openMobileDrawer() {
  state.lastFocusedEl = document.activeElement;
  mobileDrawer.hidden = false;
  mobileMenuBtn.setAttribute('aria-expanded', 'true');
  document.body.style.overflow = 'hidden';
  mobileDrawerClose.focus();
}

function closeMobileDrawer() {
  mobileDrawer.hidden = true;
  mobileMenuBtn.setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
  if (state.lastFocusedEl) state.lastFocusedEl.focus();
}

mobileMenuBtn.addEventListener('click', openMobileDrawer);
mobileDrawerClose.addEventListener('click', closeMobileDrawer);
mobileDrawer.addEventListener('click', (e) => { if (e.target === mobileDrawer) closeMobileDrawer(); });
document.querySelectorAll('[data-mobile-close]').forEach((el) => el.addEventListener('click', closeMobileDrawer));
document.querySelectorAll('[data-mobile-action]').forEach((el) => {
  el.addEventListener('click', () => {
    const act = el.dataset.mobileAction;
    closeMobileDrawer();
    if (act === 'all') resetAllFilters();
    else applyTab(act, true);
  });
});

// Product Quick-View Modal (All fields strictly escaped)
function openProductDetail(productId) {
  const product = PRODUCTS.find((p) => p.id === productId);
  if (!product) return;

  if (productModal.hidden) state.lastFocusedEl = document.activeElement;
  state.modalProduct = product;
  state.modalColor = product.colors[0];
  state.modalSize = null;

  modalMainImg.src = sanitizeUrl(product.images[0]);
  modalMainImg.alt = `${product.name} — AETHER WEARS`;

  modalThumbs.innerHTML = product.images
    .map((src, i) => {
      const safeSrc = escapeHtml(sanitizeUrl(src));
      return `
        <button type="button" class="modal-thumb ${i === 0 ? 'active' : ''}" data-thumb-src="${safeSrc}" aria-label="View angle ${i + 1}">
          <img src="${safeSrc}" alt="${escapeHtml(product.name)} view ${i + 1}" />
        </button>
      `;
    })
    .join('');

  if (product.badge) {
    modalBadge.textContent = product.badge;
    modalBadge.className = `p-badge ${product.badgeType === 'oxide' ? 'badge-oxide' : product.badgeType === 'stone' ? 'badge-stone' : ''}`;
    modalBadge.hidden = false;
  } else {
    modalBadge.hidden = true;
  }

  const avail = getAvailabilityLabel(product.availability);
  modalCategory.textContent = `${product.sku} · ${product.subCategory}`;
  modalStockStatus.textContent = avail.text;
  modalStockStatus.className = `stock-pill avail-dot ${avail.cls}`;
  modalTitle.textContent = product.name;
  modalPrice.textContent = fmt(product.price);
  modalDesc.textContent = product.desc;
  modalSpecs.textContent = product.specs;

  selectedColorLabel.textContent = state.modalColor;
  modalColorOptions.innerHTML = product.colors
    .map((c) => {
      const safeC = escapeHtml(c);
      return `<button type="button" class="color-pill ${c === state.modalColor ? 'active' : ''}" data-color="${safeC}">${safeC}</button>`;
    })
    .join('');

  sizeSystemLabel.textContent = product.category === 'sneakers' ? 'EU 36–46' : 'XS–XXL';
  sizeErrorMsg.hidden = true;

  modalSizeOptions.innerHTML = product.allSizes
    .map((sz) => {
      const isAvail = product.availableSizes.includes(sz);
      const safeSz = escapeHtml(sz);
      return `<button type="button" class="size-opt" data-size="${safeSz}" ${isAvail ? '' : 'disabled'}>${safeSz}</button>`;
    })
    .join('');

  const isSoldOut = product.availability === 'sold-out';
  modalAddBtn.disabled = isSoldOut;
  modalAddBtn.textContent = isSoldOut ? 'Sold Out' : 'Add to Bag';

  const related = PRODUCTS.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 3);
  modalRelatedGrid.innerHTML = related
    .map(
      (r) => `
      <button type="button" class="related-card" data-related-id="${escapeHtml(r.id)}">
        <img src="${escapeHtml(sanitizeUrl(r.images[0]))}" alt="${escapeHtml(r.name)}" loading="lazy" />
        <span>${escapeHtml(r.name)}</span>
        <strong>${escapeHtml(fmt(r.price))}</strong>
      </button>
    `
    )
    .join('');

  productModal.hidden = false;
  document.body.style.overflow = 'hidden';
  modalCloseBtn.focus();
}

function closeProductDetail() {
  productModal.hidden = true;
  document.body.style.overflow = '';
  if (state.lastFocusedEl) state.lastFocusedEl.focus();
}

modalRelatedGrid.addEventListener('click', (e) => {
  const card = e.target.closest('[data-related-id]');
  if (card) openProductDetail(card.dataset.relatedId);
});

modalThumbs.addEventListener('click', (e) => {
  const btn = e.target.closest('.modal-thumb');
  if (!btn) return;
  modalMainImg.src = sanitizeUrl(btn.dataset.thumbSrc);
  modalThumbs.querySelectorAll('.modal-thumb').forEach((t) => t.classList.toggle('active', t === btn));
});

modalColorOptions.addEventListener('click', (e) => {
  const btn = e.target.closest('.color-pill');
  if (!btn) return;
  state.modalColor = btn.dataset.color;
  selectedColorLabel.textContent = state.modalColor;
  modalColorOptions.querySelectorAll('.color-pill').forEach((c) => c.classList.toggle('active', c === btn));
});

modalSizeOptions.addEventListener('click', (e) => {
  const btn = e.target.closest('.size-opt');
  if (!btn || btn.disabled) return;
  state.modalSize = btn.dataset.size;
  sizeErrorMsg.hidden = true;
  modalSizeOptions.querySelectorAll('.size-opt').forEach((s) => s.classList.toggle('active', s === btn));
});

modalAddBtn.addEventListener('click', () => {
  if (!state.modalProduct || state.modalProduct.availability === 'sold-out') return;
  if (!state.modalSize) {
    sizeErrorMsg.hidden = false;
    return;
  }
  addToCart(state.modalProduct, state.modalSize, state.modalColor, 1);
  closeProductDetail();
  openBag();
});

modalCloseBtn.addEventListener('click', closeProductDetail);
productModal.addEventListener('click', (e) => { if (e.target === productModal) closeProductDetail(); });

// Reconcile Saved Bag Against Live Products (Refresh Prices + Drop Unavailable)
function reconcileCartWithLiveProducts() {
  if (!state.cart.length) return;
  const prodMap = new Map(PRODUCTS.map((p) => [p.id, p]));
  const nextCart = [];
  const removedNames = [];
  let priceUpdated = false;

  for (const item of state.cart) {
    const live = prodMap.get(item.id);
    const qtyOk = Number.isInteger(item.qty) && item.qty > 0;
    const sizeOk = live && Array.isArray(live.availableSizes) && live.availableSizes.includes(item.size);
    const colorOk = live && (!live.colors.length || live.colors.includes(item.color));

    if (!live || live.availability === 'sold-out' || !sizeOk || !colorOk || !qtyOk) {
      removedNames.push(item.name || item.id);
      continue;
    }

    if (Number(item.unitPrice) !== Number(live.price)) {
      priceUpdated = true;
    }

    nextCart.push({
      key: `${live.id}__${item.size}__${item.color}`,
      id: live.id,
      name: live.name,
      size: item.size,
      color: item.color,
      unitPrice: Number(live.price),
      image: live.images[0] || './public/brand/studio/aw01-obsidian.jpg',
      qty: item.qty
    });
  }

  state.cart = nextCart;
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();

  if (removedNames.length > 0 && priceUpdated) {
    showToast(`Bag updated: removed unavailable item(s) (${removedNames.join(', ')}) and refreshed prices.`);
  } else if (removedNames.length > 0) {
    showToast(`Removed unavailable item(s) from bag: ${removedNames.join(', ')}.`);
  } else if (priceUpdated) {
    showToast('Bag prices refreshed to match live store pricing.');
  }
}

// Shopping Bag, Promo Codes & Server-Verified Order Review
function addToCart(product, size, color, qty) {
  const variantKey = `${product.id}__${size}__${color}`;
  const existing = state.cart.find((item) => item.key === variantKey);
  if (existing) existing.qty += qty;
  else {
    state.cart.push({
      key: variantKey,
      id: product.id,
      name: product.name,
      size,
      color,
      unitPrice: Number(product.price),
      image: product.images[0],
      qty
    });
  }
  clearServerConfirm();
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();
  showToast(`Added ${product.name} (${size}) to bag.`);
}

function updateCartQty(key, delta) {
  const item = state.cart.find((i) => i.key === key);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) state.cart = state.cart.filter((i) => i.key !== key);
  clearServerConfirm();
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();
}

function removeCartItem(key) {
  state.cart = state.cart.filter((i) => i.key !== key);
  clearServerConfirm();
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();
}

function calculateTotals() {
  const totalQty = state.cart.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = state.cart.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
  const promoObj = state.promoCode ? STORE_CONFIG.promoCodes[state.promoCode] : null;
  const discount = promoObj ? Math.round(subtotal * promoObj.rate) : 0;
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const threshold = Number(STORE_CONFIG.freeDeliveryThreshold) || 0;
  const freeDelivery = subtotal === 0 || (threshold > 0 && discountedSubtotal >= threshold);
  const zoneFee = Number(STORE_CONFIG.deliveryFees[state.deliveryZone] ?? STORE_CONFIG.deliveryFees.local) || 0;
  const delivery = subtotal === 0 ? 0 : freeDelivery ? 0 : zoneFee;
  const total = discountedSubtotal + delivery;
  return { totalQty, subtotal, discount, freeDelivery, delivery, total };
}

function renderCart() {
  const { totalQty, subtotal, discount, freeDelivery, delivery, total } = calculateTotals();
  const threshold = Number(STORE_CONFIG.freeDeliveryThreshold) || 0;

  bagCount.textContent = String(totalQty);
  bagHeaderCount.textContent = `${totalQty} ${totalQty === 1 ? 'item' : 'items'}`;

  if (threshold <= 0) {
    deliveryFill.style.width = '0%';
    deliveryNote.textContent = 'Standard courier rates apply at checkout.';
  } else {
    const progress = Math.min(100, Math.round(((subtotal - discount) / threshold) * 100));
    deliveryFill.style.width = `${Math.max(0, progress)}%`;
    if (subtotal === 0) {
      deliveryNote.textContent = `Complimentary express delivery over ${fmt(threshold)}.`;
    } else if (freeDelivery) {
      deliveryNote.textContent = 'Complimentary express delivery unlocked.';
    } else {
      deliveryNote.textContent = `Add ${fmt(threshold - (subtotal - discount))} more for complimentary delivery.`;
    }
  }

  if (!state.cart.length) {
    bagItemsContainer.innerHTML = `
      <div class="bag-empty">
        <p>Your AETHER WEARS bag is empty.</p>
        <button type="button" class="btn btn-outline-noir" id="emptyBagShopBtn">Explore Archive</button>
      </div>
    `;
    const btn = document.getElementById('emptyBagShopBtn');
    if (btn) btn.addEventListener('click', closeBag);
  } else {
    bagItemsContainer.innerHTML = state.cart
      .map((item) => {
        const safeKey = escapeHtml(item.key);
        const safeName = escapeHtml(item.name);
        return `
          <div class="bag-item">
            <img src="${escapeHtml(sanitizeUrl(item.image))}" alt="${safeName}" />
            <div>
              <div class="bag-item-top">
                <span>${safeName}</span>
                <strong class="mono-val">${escapeHtml(fmt(item.unitPrice * item.qty))}</strong>
              </div>
              <p class="bag-item-variant">${escapeHtml(item.size)} &middot; ${escapeHtml(item.color)}</p>
              <div class="bag-item-controls">
                <div class="mini-qty">
                  <button type="button" data-dec="${safeKey}" aria-label="Decrease quantity">&minus;</button>
                  <span>${escapeHtml(item.qty)}</span>
                  <button type="button" data-inc="${safeKey}" aria-label="Increase quantity">+</button>
                </div>
                <button type="button" class="remove-item-btn" data-rem="${safeKey}">Remove</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  summarySubtotal.textContent = fmt(subtotal);
  if (discount > 0 && state.promoCode) {
    summaryDiscountRow.hidden = false;
    appliedPromoLabel.textContent = state.promoCode;
    summaryDiscount.textContent = `-${fmt(discount)}`;
  } else {
    summaryDiscountRow.hidden = true;
  }
  summaryDelivery.textContent = subtotal === 0 ? fmt(0) : freeDelivery ? 'Complimentary' : fmt(delivery);
  summaryTotal.textContent = fmt(total);
  reviewOrderBtn.disabled = state.cart.length === 0;
}

function showBagView(mode) {
  const isReview = mode === 'review';
  bagCartView.hidden = isReview;
  bagReviewView.hidden = !isReview;
  bagDrawerTitle.textContent = isReview ? 'Order Review' : 'Shopping Bag';
  if (isReview) renderOrderReview();
}

function syncDeliveryZoneOptionLabels() {
  if (!deliveryZoneSelect) return;
  Array.from(deliveryZoneSelect.options).forEach((opt) => {
    const key = opt.value;
    const fee = STORE_CONFIG.deliveryFees[key] ?? 0;
    opt.textContent = `${STORE_CONFIG.deliveryLabels[key]} — ${fmt(fee)}`;
  });
}

function clearServerConfirm() {
  state.pendingPaystackSession = null;
  if (serverConfirmBox) serverConfirmBox.hidden = true;
}

function hideOrderReceipt() {
  if (orderReceiptCard) orderReceiptCard.hidden = true;
  if (reviewCheckoutFlow) reviewCheckoutFlow.hidden = false;
  if (reviewFooterActions) reviewFooterActions.hidden = false;
}

function showOrderReceipt(data, snapshot) {
  if (!orderReceiptCard) return;
  if (reviewCheckoutFlow) reviewCheckoutFlow.hidden = true;
  if (reviewFooterActions) reviewFooterActions.hidden = true;

  const ref = String(data.reference || '—');
  const totalFormatted = fmtNgn(data.total_ngn);
  if (receiptRefText) receiptRefText.textContent = ref;
  if (receiptTotalText) receiptTotalText.textContent = totalFormatted;
  if (receiptDateText) {
    receiptDateText.textContent = new Date().toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
  if (receiptItemsSection && receiptItemsList) {
    if (items.length) {
      receiptItemsList.innerHTML = items
        .map(
          (it) => `
          <div class="review-line">
            <div>
              <strong>${escapeHtml(it.qty)}&times; ${escapeHtml(it.name)}</strong>
              <p class="review-line-meta">${escapeHtml(it.size)} &middot; ${escapeHtml(it.color)}</p>
            </div>
            ${it.lineTotalNgn ? `<span class="mono-val">${escapeHtml(fmtNgn(it.lineTotalNgn))}</span>` : ''}
          </div>
        `
        )
        .join('');
      receiptItemsSection.hidden = false;
    } else {
      receiptItemsSection.hidden = true;
    }
  }

  if (receiptDeliverySection && receiptAddressText) {
    const addrParts = [snapshot?.customerName, snapshot?.address, snapshot?.city, snapshot?.country].filter(Boolean);
    if (addrParts.length) {
      receiptAddressText.textContent = addrParts.join(' · ');
      receiptDeliverySection.hidden = false;
    } else {
      receiptDeliverySection.hidden = true;
    }
  }

  if (receiptWhatsappBtn) {
    const waMsg = encodeURIComponent(
      `Hello ${STORE_CONFIG.brandName}, my payment is confirmed for Order Reference ${ref} (${totalFormatted}).`
    );
    receiptWhatsappBtn.href = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${waMsg}`;
  }

  orderReceiptCard.hidden = false;
}

function renderOrderReview() {
  syncDeliveryZoneOptionLabels();
  const { totalQty, subtotal, discount, freeDelivery, delivery, total } = calculateTotals();
  reviewOrderRef.textContent = state.currentOrderRef || 'Pending';

  reviewItemsList.innerHTML = state.cart
    .map(
      (item) => `
      <div class="review-line">
        <div>
          <strong>${escapeHtml(item.qty)}&times; ${escapeHtml(item.name)}</strong>
          <p class="review-line-meta">${escapeHtml(item.size)} &middot; ${escapeHtml(item.color)}</p>
        </div>
        <span class="mono-val">${escapeHtml(fmt(item.unitPrice * item.qty, 'NGN'))}</span>
      </div>
    `
    )
    .join('');

  reviewTotalsBlock.innerHTML = `
    <div class="summary-line"><span>Items (${escapeHtml(totalQty)})</span><span class="mono-val">${escapeHtml(fmt(subtotal, 'NGN'))}</span></div>
    ${discount > 0 ? `<div class="summary-line"><span>Promo (${escapeHtml(state.promoCode)})</span><span class="mono-val discount-val">-${escapeHtml(fmt(discount, 'NGN'))}</span></div>` : ''}
    <div class="summary-line"><span>${escapeHtml(STORE_CONFIG.deliveryLabels[state.deliveryZone])}</span><span class="mono-val">${freeDelivery ? 'Complimentary' : escapeHtml(fmt(delivery, 'NGN'))}</span></div>
    <div class="summary-line summary-total"><span>Order Total (NGN)</span><span class="mono-val">${escapeHtml(fmt(total, 'NGN'))}</span></div>
  `;

  const liveReady = state.inventoryStatus === 'ready' && PRODUCTS.length > 0;
  const isIntl = state.deliveryZone === 'international';

  if (checkoutPolicyNote) {
    checkoutPolicyNote.textContent = '';
    if (!liveReady) {
      const strong = document.createElement('strong');
      strong.textContent = 'Online Checkout Paused: ';
      checkoutPolicyNote.append(
        strong,
        `You can still send your order directly via WhatsApp Concierge (${STORE_CONFIG.whatsappDisplay}).`
      );
      checkoutPolicyNote.hidden = false;
    } else if (isIntl) {
      const strong = document.createElement('strong');
      strong.textContent = 'International Delivery: ';
      checkoutPolicyNote.append(
        strong,
        `International orders are completed via our WhatsApp Concierge (${STORE_CONFIG.whatsappDisplay}) for DHL Worldwide dispatch.`
      );
      checkoutPolicyNote.hidden = false;
    } else {
      checkoutPolicyNote.hidden = true;
    }
  }

  if (paystackCheckoutBtn) {
    paystackCheckoutBtn.hidden = isIntl;
    paystackCheckoutBtn.disabled = !liveReady || state.cart.length === 0 || isIntl;
  }
}

if (currencySelect) {
  currencySelect.value = state.currency;
  currencySelect.addEventListener('change', (e) => {
    state.currency = e.target.value;
    saveStorage(CURRENCY_STORAGE_KEY, state.currency);
    renderLookbookStack();
    renderCatalogue();
    renderCart();
    if (!bagReviewView.hidden) renderOrderReview();
    if (!productModal.hidden && state.modalProduct) openProductDetail(state.modalProduct.id);
  });
}

function openBag() {
  state.lastFocusedEl = document.activeElement;
  showBagView('cart');
  bagBackdrop.hidden = false;
  document.body.style.overflow = 'hidden';
  bagCloseBtn.focus();
}

function closeBag() {
  bagBackdrop.hidden = true;
  document.body.style.overflow = '';
  if (state.lastFocusedEl) state.lastFocusedEl.focus();
}

bagTriggerBtn.addEventListener('click', openBag);
bagCloseBtn.addEventListener('click', closeBag);
continueShoppingBtn.addEventListener('click', closeBag);
closeFromReviewBtn.addEventListener('click', closeBag);
bagBackdrop.addEventListener('click', (e) => { if (e.target === bagBackdrop) closeBag(); });

bagItemsContainer.addEventListener('click', (e) => {
  const inc = e.target.closest('[data-inc]');
  const dec = e.target.closest('[data-dec]');
  const rem = e.target.closest('[data-rem]');
  if (inc) updateCartQty(inc.dataset.inc, 1);
  if (dec) updateCartQty(dec.dataset.dec, -1);
  if (rem) removeCartItem(rem.dataset.rem);
});

clearCartBtn.addEventListener('click', () => {
  if (!state.cart.length) return;
  state.cart = [];
  clearServerConfirm();
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();
  showToast('Bag cleared.');
});

promoToggleBtn.addEventListener('click', () => {
  const opening = promoForm.hidden;
  promoForm.hidden = !opening;
  promoToggleBtn.setAttribute('aria-expanded', String(opening));
  if (opening) promoInput.focus();
});

promoForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const code = promoInput.value.trim().toUpperCase();
  if (!code) {
    promoFeedback.textContent = 'Enter a promo code.';
    promoFeedback.className = 'promo-feedback is-error';
    return;
  }
  const match = STORE_CONFIG.promoCodes[code];
  if (!match) {
    promoFeedback.textContent = `Code "${code}" is invalid. Try AETHER10.`;
    promoFeedback.className = 'promo-feedback is-error';
    return;
  }
  state.promoCode = code;
  clearServerConfirm();
  saveStorage(PROMO_STORAGE_KEY, code);
  promoInput.value = '';
  promoFeedback.textContent = `Applied ${code} — ${match.label}.`;
  promoFeedback.className = 'promo-feedback is-success';
  renderCart();
});

removePromoBtn.addEventListener('click', () => {
  state.promoCode = null;
  clearServerConfirm();
  saveStorage(PROMO_STORAGE_KEY, null);
  promoFeedback.textContent = '';
  renderCart();
});

reviewOrderBtn.addEventListener('click', () => {
  if (state.cart.length) {
    hideOrderReceipt();
    showBagView('review');
  }
});
backToBagBtn.addEventListener('click', () => {
  hideOrderReceipt();
  clearServerConfirm();
  showBagView('cart');
});

function validateCheckoutDetails(requireEmail = false) {
  const emailVal = custEmail ? custEmail.value.trim() : '';
  const emailOk = !requireEmail || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal);
  const expected = expectedZoneForCountry(custCountry.value);
  const zoneOk = expected === state.deliveryZone;

  const ok =
    custName.value.trim() &&
    custPhone.value.trim() &&
    custCountry.value.trim() &&
    custCity.value.trim() &&
    custAddress.value.trim() &&
    emailOk &&
    zoneOk;

  if (!ok) {
    if (!zoneOk) {
      checkoutFormError.textContent = `Selected country (${custCountry.value}) does not match the delivery region.`;
    } else if (!emailOk) {
      checkoutFormError.textContent = 'Please enter a valid email address for Paystack receipt and verification.';
    } else {
      checkoutFormError.textContent = 'Please complete all required delivery details.';
    }
  }
  checkoutFormError.hidden = Boolean(ok);
  return Boolean(ok);
}

// XSS-Safe Plain-Text Payment Status Banner (ZERO innerHTML)
function setPaymentBanner(status, titleText, detailText = '') {
  if (!paymentStatusBanner) return;
  paymentStatusBanner.textContent = '';
  if (!status) {
    paymentStatusBanner.hidden = true;
    paymentStatusBanner.className = 'payment-status-banner';
    return;
  }
  paymentStatusBanner.className = `payment-status-banner state-${status}`;
  const strong = document.createElement('strong');
  strong.textContent = String(titleText);
  paymentStatusBanner.appendChild(strong);
  if (detailText) {
    paymentStatusBanner.appendChild(document.createElement('br'));
    paymentStatusBanner.appendChild(document.createTextNode(String(detailText)));
  }
  paymentStatusBanner.hidden = false;
}

async function verifyPaystackTransaction(reference, clientAbandoned = false) {
  const cfg = window.AETHER_SUPABASE;
  if (!cfg || !cfg.functionsUrl) return;

  if (!REF_PATTERN.test(reference)) {
    setPaymentBanner('failed', 'Invalid Order Reference', 'We could not recognize that order reference.');
    return;
  }

  setPaymentBanner('pending', 'Confirming Payment...', 'Checking your payment status.');

  try {
    const res = await fetch(`${cfg.functionsUrl}/paystack-verify`, {
      method: 'POST',
      headers: {
        apikey: cfg.publishableKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ reference, client_abandoned: clientAbandoned })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Verification unavailable');

    if (data.payment_status === 'paid') {
      let snapshot = null;
      try {
        const savedSnap = JSON.parse(sessionStorage.getItem(LAST_CHECKOUT_SNAPSHOT_KEY));
        if (savedSnap && savedSnap.reference === data.reference) snapshot = savedSnap;
      } catch {
        // ignore
      }
      if (!snapshot && state.cart.length) {
        snapshot = {
          reference: data.reference,
          customerName: custName.value.trim(),
          address: custAddress.value.trim(),
          city: custCity.value.trim(),
          country: custCountry.value,
          items: state.cart.map((c) => ({
            name: c.name,
            size: c.size,
            color: c.color,
            qty: c.qty,
            lineTotalNgn: Math.round(c.unitPrice * STORE_CONFIG.currencies.NGN.rate) * c.qty
          }))
        };
      }

      setPaymentBanner(null);
      state.cart = [];
      state.promoCode = null;
      state.currentOrderRef = null;
      clearServerConfirm();
      saveStorage(CART_STORAGE_KEY, []);
      saveStorage(PROMO_STORAGE_KEY, null);
      try { sessionStorage.removeItem(LAST_CHECKOUT_SNAPSHOT_KEY); } catch { /* ignore */ }
      renderCart();
      if (paystackCheckoutBtn) paystackCheckoutBtn.disabled = true;
      showOrderReceipt(data, snapshot);
      showToast('Order confirmed. Thank you for shopping AETHER WEARS.');
    } else if (data.payment_status === 'failed') {
      setPaymentBanner(
        'failed',
        'Payment Not Completed',
        'Your card or bank declined the transaction. You can try again below or order via WhatsApp.'
      );
    } else if (data.payment_status === 'abandoned') {
      setPaymentBanner(
        'abandoned',
        'Checkout Closed',
        'Payment was closed before completion. Your items are still saved in your bag whenever you are ready.'
      );
    } else {
      setPaymentBanner(
        'pending',
        'Payment Processing',
        `Order ${reference} is still being confirmed. Please check back shortly.`
      );
    }
  } catch (err) {
    setPaymentBanner('failed', 'Could Not Confirm Payment Yet', toCustomerMessage(err, 'verify'));
  }
}

// Step 1: Initialize Server-Authoritative Paystack Order & Show Server Total BEFORE Opening Popup
if (paystackCheckoutBtn) {
  paystackCheckoutBtn.addEventListener('click', async () => {
    if (state.inventoryStatus !== 'ready' || !PRODUCTS.length || !state.cart.length) return;
    if (state.deliveryZone === 'international') {
      setPaymentBanner('failed', 'WhatsApp Only for International', `International orders are valid via WhatsApp (${STORE_CONFIG.whatsappDisplay}) only.`);
      return;
    }
    if (!validateCheckoutDetails(true)) return;

    const cfg = window.AETHER_SUPABASE;
    if (!cfg || !cfg.functionsUrl) {
      setPaymentBanner('failed', 'Unable to Start Checkout', 'Online payment is temporarily unavailable. Please place your order via WhatsApp.');
      return;
    }

    // Send ONLY product id, size, color, qty, delivery zone, promo code & customer details (NO prices/totals!)
    const payload = {
      customer_name: custName.value.trim(),
      customer_email: custEmail.value.trim(),
      customer_phone: custPhone.value.trim(),
      delivery_zone: state.deliveryZone,
      country: custCountry.value,
      city: custCity.value.trim(),
      address: custAddress.value.trim(),
      items: state.cart.map((i) => ({
        id: i.id,
        size: i.size,
        color: i.color,
        qty: i.qty
      })),
      promo_code: state.promoCode || null,
      callback_url: window.location.origin + window.location.pathname
    };

    paystackCheckoutBtn.disabled = true;
    paystackCheckoutBtn.textContent = 'Preparing Checkout...';
    clearServerConfirm();
    setPaymentBanner('pending', 'Preparing Checkout...', 'Confirming availability and order total.');

    try {
      const res = await fetch(`${cfg.functionsUrl}/paystack-initialize`, {
        method: 'POST',
        headers: {
          apikey: cfg.publishableKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_code) {
        throw new Error(data.error || 'Checkout unavailable');
      }

      state.currentOrderRef = data.reference;
      state.pendingPaystackSession = data;
      reviewOrderRef.textContent = data.reference;

      try {
        sessionStorage.setItem(
          LAST_CHECKOUT_SNAPSHOT_KEY,
          JSON.stringify({
            reference: data.reference,
            customerName: payload.customer_name,
            address: payload.address,
            city: payload.city,
            country: payload.country,
            items: Array.isArray(data.items)
              ? data.items.map((it) => ({
                  name: it.name,
                  size: it.size,
                  color: it.color,
                  qty: it.qty,
                  lineTotalNgn: it.line_total_ngn
                }))
              : state.cart.map((c) => ({
                  name: c.name,
                  size: c.size,
                  color: c.color,
                  qty: c.qty,
                  lineTotalNgn: null
                }))
          })
        );
      } catch {
        // ignore storage quota errors
      }

      // Display authoritative NGN totals in clean retail language before opening Paystack
      reviewTotalsBlock.innerHTML = `
        <div class="summary-line"><span>Subtotal</span><span class="mono-val">${escapeHtml(fmtNgn(data.subtotal_ngn))}</span></div>
        ${data.discount_ngn > 0 ? `<div class="summary-line"><span>Promo Discount</span><span class="mono-val discount-val">-${escapeHtml(fmtNgn(data.discount_ngn))}</span></div>` : ''}
        <div class="summary-line"><span>${escapeHtml(STORE_CONFIG.deliveryLabels[data.delivery_zone] || 'Delivery')}</span><span class="mono-val">${data.delivery_ngn === 0 ? 'Complimentary' : escapeHtml(fmtNgn(data.delivery_ngn))}</span></div>
        <div class="summary-line summary-total"><span>Order Total (NGN)</span><span class="mono-val">${escapeHtml(fmtNgn(data.total_ngn))}</span></div>
      `;

      setPaymentBanner(null);
      serverConfirmText.textContent = `Order Ref: ${data.reference} · Total due: ${fmtNgn(data.total_ngn)}`;
      confirmOpenPaystackBtn.textContent = `Continue to Paystack — ${fmtNgn(data.total_ngn)}`;
      serverConfirmBox.hidden = false;
      confirmOpenPaystackBtn.focus();
    } catch (err) {
      setPaymentBanner('failed', 'Unable to Start Checkout', toCustomerMessage(err, 'checkout'));
    } finally {
      paystackCheckoutBtn.disabled = state.inventoryStatus !== 'ready' || state.cart.length === 0 || state.deliveryZone === 'international';
      paystackCheckoutBtn.textContent = 'Pay in NGN — Paystack';
    }
  });
}

// Step 2: Buyer confirms the server-calculated total, THEN Paystack opens
if (confirmOpenPaystackBtn) {
  confirmOpenPaystackBtn.addEventListener('click', () => {
    const data = state.pendingPaystackSession;
    if (!data || !data.access_code) return;
    serverConfirmBox.hidden = true;

    if (typeof window.PaystackPop === 'function') {
      const popup = new window.PaystackPop();
      popup.resumeTransaction(data.access_code, {
        onSuccess: () => verifyPaystackTransaction(data.reference, false),
        onCancel: () => verifyPaystackTransaction(data.reference, true),
        onError: (err) => setPaymentBanner('failed', 'Checkout Interrupted', toCustomerMessage(err, 'checkout'))
      });
    } else if (data.authorization_url && /^https:\/\//i.test(data.authorization_url)) {
      window.location.href = data.authorization_url;
    }
  });
}

if (cancelServerConfirmBtn) {
  cancelServerConfirmBtn.addEventListener('click', () => {
    const ref = state.pendingPaystackSession?.reference;
    clearServerConfirm();
    if (ref) verifyPaystackTransaction(ref, true);
  });
}

// Handle Paystack Redirect Callback (?reference= / ?trxref=) Safely
(function handlePaystackReturnUrl() {
  const params = new URLSearchParams(window.location.search);
  const rawRef = params.get('reference') || params.get('trxref');
  if (!rawRef) return;
  const cleanUrl = window.location.origin + window.location.pathname;
  window.history.replaceState({}, document.title, cleanUrl);
  openBag();
  showBagView('review');
  verifyPaystackTransaction(rawRef, false);
})();

// WhatsApp Order Formatter
function buildOrderSummaryText() {
  const { totalQty, subtotal, discount, freeDelivery, delivery, total } = calculateTotals();
  const isIntl = state.deliveryZone === 'international';
  const lines = [
    `Hello ${STORE_CONFIG.brandName}, I would like to place an order.`,
    `Reference: ${state.currentOrderRef || 'WHATSAPP-ORDER'}`,
    `Checkout Currency: NGN (₦)${isIntl ? ' — International WhatsApp Order' : ''}`,
    '',
    'CUSTOMER & DELIVERY DETAILS',
    `Name: ${custName.value.trim() || 'Not provided'}`,
    `Phone: ${custPhone.value.trim() || 'Not provided'}`,
    `Email: ${custEmail.value.trim() || 'Not provided'}`,
    `Region: ${STORE_CONFIG.deliveryLabels[state.deliveryZone]}`,
    `Address: ${custAddress.value.trim() || ''}, ${custCity.value.trim() || ''}, ${custCountry.value || ''}`,
    '',
    'ORDER SUMMARY',
    ''
  ];

  state.cart.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.name}`);
    lines.push(`   Size: ${item.size} | Colour: ${item.color}`);
    lines.push(`   Qty: ${item.qty} x ${fmt(item.unitPrice, 'NGN')} = ${fmt(item.unitPrice * item.qty, 'NGN')}`);
    lines.push('');
  });

  lines.push(`Total Items: ${totalQty}`);
  lines.push(`Subtotal: ${fmt(subtotal, 'NGN')}`);
  if (discount > 0 && state.promoCode) lines.push(`Promo (${state.promoCode}): -${fmt(discount, 'NGN')}`);
  lines.push(`Delivery (${STORE_CONFIG.deliveryLabels[state.deliveryZone]}): ${freeDelivery ? 'Complimentary' : fmt(delivery, 'NGN')}`);
  lines.push(`CHECKOUT TOTAL (NGN): ${fmt(total, 'NGN')}`);
  if (isIntl) {
    lines.push('');
    lines.push('International order — please share international payment & DHL dispatch details.');
  }
  return lines.join('\n');
}

whatsappCheckoutBtn.addEventListener('click', () => {
  if (!state.cart.length) return;
  if (!validateCheckoutDetails(false)) return;
  const waUrl = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(buildOrderSummaryText())}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
  showToast('Opening WhatsApp with your formatted order summary.');
});

if (copyOrderBtn) {
  copyOrderBtn.addEventListener('click', async () => {
    if (!state.cart.length) return;
    if (!validateCheckoutDetails(false)) return;
    try {
      await navigator.clipboard.writeText(buildOrderSummaryText());
      showToast('Order summary copied to clipboard.');
    } catch {
      showToast('Unable to access clipboard.');
    }
  });
}

// Real Newsletter Storage in Supabase (`newsletter_subscribers`, duplicate-safe)
newsletterForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = newsletterEmail.value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    newsletterStatus.textContent = 'Enter a valid email address.';
    newsletterStatus.className = 'newsletter-status is-error';
    newsletterEmail.focus();
    return;
  }

  const cfg = window.AETHER_SUPABASE;
  if (!cfg || !cfg.url || !cfg.publishableKey) {
    newsletterStatus.textContent = 'Newsletter service is currently unavailable.';
    newsletterStatus.className = 'newsletter-status is-error';
    return;
  }

  newsletterStatus.textContent = 'Saving...';
  newsletterStatus.className = 'newsletter-status';

  try {
    const res = await fetch(`${cfg.url}/rest/v1/newsletter_subscribers`, {
      method: 'POST',
      headers: {
        apikey: cfg.publishableKey,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ email })
    });

    if (res.status === 201 || res.status === 200 || res.status === 204) {
      newsletterStatus.textContent = `Subscribed — ${email} has been added to the AETHER WEARS private drop list.`;
      newsletterStatus.className = 'newsletter-status is-success';
      newsletterEmail.value = '';
    } else if (res.status === 409) {
      newsletterStatus.textContent = `${email} is already subscribed to the AETHER WEARS private drop list.`;
      newsletterStatus.className = 'newsletter-status is-success';
      newsletterEmail.value = '';
    } else {
      const errData = await res.json().catch(() => ({}));
      if (errData.code === '23505') {
        newsletterStatus.textContent = `${email} is already subscribed to the AETHER WEARS private drop list.`;
        newsletterStatus.className = 'newsletter-status is-success';
        newsletterEmail.value = '';
      } else {
        throw new Error(errData.message || 'Could not save subscription right now.');
      }
    }
  } catch (err) {
    newsletterStatus.textContent = toCustomerMessage(err, 'newsletter');
    newsletterStatus.className = 'newsletter-status is-error';
  }
});

// Digital Receipt Actions, Size Guide & Shipping Policy Modals
if (printReceiptBtn) {
  printReceiptBtn.addEventListener('click', () => window.print());
}
if (receiptDoneBtn) {
  receiptDoneBtn.addEventListener('click', () => {
    hideOrderReceipt();
    closeBag();
  });
}

function setSizeGuideTab(tab) {
  const isSneakers = tab === 'sneakers';
  if (sgTabClothing) {
    sgTabClothing.classList.toggle('active', !isSneakers);
    sgTabClothing.setAttribute('aria-selected', String(!isSneakers));
  }
  if (sgTabSneakers) {
    sgTabSneakers.classList.toggle('active', isSneakers);
    sgTabSneakers.setAttribute('aria-selected', String(isSneakers));
  }
  if (sgPanelClothing) sgPanelClothing.hidden = isSneakers;
  if (sgPanelSneakers) sgPanelSneakers.hidden = !isSneakers;
}

function openSizeGuide() {
  if (!sizeGuideModal) return;
  const preferredTab =
    !productModal.hidden && state.modalProduct?.category === 'sneakers'
      ? 'sneakers'
      : state.tab === 'sneakers'
        ? 'sneakers'
        : 'clothing';
  setSizeGuideTab(preferredTab);
  sizeGuideModal.hidden = false;
  document.body.style.overflow = 'hidden';
  if (sizeGuideCloseBtn) sizeGuideCloseBtn.focus();
}

function closeSizeGuide() {
  if (!sizeGuideModal) return;
  sizeGuideModal.hidden = true;
  if (productModal.hidden && bagBackdrop.hidden) document.body.style.overflow = '';
}

function openShippingModal() {
  if (!shippingModal) return;
  shippingModal.hidden = false;
  document.body.style.overflow = 'hidden';
  if (shippingModalCloseBtn) shippingModalCloseBtn.focus();
}

function closeShippingModal() {
  if (!shippingModal) return;
  shippingModal.hidden = true;
  if (productModal.hidden && bagBackdrop.hidden) document.body.style.overflow = '';
}

document.querySelectorAll('[data-open-size-guide]').forEach((btn) => {
  btn.addEventListener('click', openSizeGuide);
});
document.querySelectorAll('[data-open-shipping-policy]').forEach((btn) => {
  btn.addEventListener('click', openShippingModal);
});
if (sgTabClothing) sgTabClothing.addEventListener('click', () => setSizeGuideTab('clothing'));
if (sgTabSneakers) sgTabSneakers.addEventListener('click', () => setSizeGuideTab('sneakers'));
if (sizeGuideCloseBtn) sizeGuideCloseBtn.addEventListener('click', closeSizeGuide);
if (sizeGuideModal) {
  sizeGuideModal.addEventListener('click', (e) => {
    if (e.target === sizeGuideModal) closeSizeGuide();
  });
}
if (shippingModalCloseBtn) shippingModalCloseBtn.addEventListener('click', closeShippingModal);
if (shippingModal) {
  shippingModal.addEventListener('click', (e) => {
    if (e.target === shippingModal) closeShippingModal();
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (sizeGuideModal && !sizeGuideModal.hidden) closeSizeGuide();
    else if (shippingModal && !shippingModal.hidden) closeShippingModal();
    else if (!productModal.hidden) closeProductDetail();
    else if (!bagBackdrop.hidden) closeBag();
    else if (!mobileDrawer.hidden) closeMobileDrawer();
  }
});

// Live Supabase Product & Store Settings Loader (NO Fake Sample Fallback!)
function mapSupabaseProduct(row, idx) {
  return {
    id: String(row.id),
    sku: String(row.sku || `AW—${String(idx + 1).padStart(3, '0')}`),
    name: String(row.name || 'Untitled Piece'),
    category: row.category === 'sneakers' ? 'sneakers' : 'clothing',
    subCategory: String(row.sub_category || (row.category === 'sneakers' ? 'Low-top' : 'T-shirts')),
    edits: Array.isArray(row.edits) ? row.edits.map(String) : [],
    lookbook: Boolean(row.lookbook),
    price: Number(row.price) || 0,
    badge: String(row.badge || ''),
    badgeType: String(row.badge_type || ''),
    availability: String(row.availability || 'in-stock'),
    colors: Array.isArray(row.colors) && row.colors.length ? row.colors.map(String) : ['Noir'],
    allSizes: Array.isArray(row.all_sizes) && row.all_sizes.length
      ? row.all_sizes.map(String)
      : (row.category === 'sneakers' ? SNEAKER_SIZES.slice(2, 10) : CLOTHING_SIZES),
    availableSizes: Array.isArray(row.available_sizes) ? row.available_sizes.map(String) : [],
    specs: String(row.specs || ''),
    images: Array.isArray(row.images) && row.images.length
      ? row.images.map(String)
      : ['./public/brand/studio/aw01-obsidian.jpg'],
    desc: String(row.description || ''),
    order: typeof row.sort_order === 'number' ? row.sort_order : idx + 1
  };
}

async function syncLiveProductsFromSupabase() {
  const cfg = window.AETHER_SUPABASE;
  state.inventoryStatus = 'loading';
  renderLookbookStack();
  renderCatalogue();

  if (!cfg || !cfg.url || !cfg.publishableKey) {
    state.inventoryStatus = 'error';
    PRODUCTS = [];
    renderLookbookStack();
    renderCatalogue();
    renderCart();
    return;
  }

  try {
    const endpoint = `${cfg.url}/rest/v1/${cfg.table}?select=*&order=sort_order.asc,created_at.desc`;
    const res = await fetch(endpoint, {
      headers: {
        apikey: cfg.publishableKey,
        Accept: 'application/json'
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      PRODUCTS = [];
      state.inventoryStatus = 'empty';
      reconcileCartWithLiveProducts();
    } else {
      PRODUCTS = rows.map(mapSupabaseProduct);
      state.inventoryStatus = 'ready';
      reconcileCartWithLiveProducts();
    }
  } catch (err) {
    PRODUCTS = [];
    state.inventoryStatus = 'error';
    state.inventoryError = err.message || 'Network error';
  }

  renderLookbookStack();
  syncFilterOptions();
  renderCatalogue();
  renderCart();
  if (!bagReviewView.hidden) renderOrderReview();
}

async function syncStoreSettingsFromSupabase() {
  const cfg = window.AETHER_SUPABASE;
  if (!cfg || !cfg.url || !cfg.publishableKey) return;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/store_settings?id=eq.default&select=*`, {
      headers: { apikey: cfg.publishableKey, Accept: 'application/json' }
    });
    if (!res.ok) return;
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return;
    const s = rows[0];
    if (s.whatsapp_number) {
      const cleanWa = String(s.whatsapp_number).replace(/[^0-9]/g, '');
      if (cleanWa) {
        STORE_CONFIG.whatsappNumber = cleanWa;
        if (directWhatsappBtn) {
          const msg = encodeURIComponent(`Hello ${STORE_CONFIG.brandName}, I would like sizing or availability assistance.`);
          directWhatsappBtn.href = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${msg}`;
        }
      }
    }
    if (s.delivery_local_usd != null) STORE_CONFIG.deliveryFees.local = Number(s.delivery_local_usd);
    if (s.delivery_africa_usd != null) STORE_CONFIG.deliveryFees.africa = Number(s.delivery_africa_usd);
    if (s.delivery_intl_usd != null) STORE_CONFIG.deliveryFees.international = Number(s.delivery_intl_usd);
    if (s.free_delivery_threshold_usd != null) STORE_CONFIG.freeDeliveryThreshold = Number(s.free_delivery_threshold_usd);
    if (s.rate_ngn != null) STORE_CONFIG.currencies.NGN.rate = Number(s.rate_ngn);
    if (s.rate_gbp != null) STORE_CONFIG.currencies.GBP.rate = Number(s.rate_gbp);
    renderLookbookStack();
    renderCatalogue();
    renderCart();
    if (!bagReviewView.hidden) renderOrderReview();
  } catch {
    // Keep defaults silently
  }
}

// Transparent-to-Solid Header Scroll Transition
const siteHeaderEl = document.getElementById('siteHeader');
function updateHeaderScroll() {
  if (!siteHeaderEl) return;
  siteHeaderEl.classList.toggle('scrolled', window.scrollY > 40);
}
window.addEventListener('scroll', updateHeaderScroll, { passive: true });
updateHeaderScroll();

// Initialise Storefront
populateCountryDropdown();
syncFilterOptions();
renderCart();
syncStoreSettingsFromSupabase();
syncLiveProductsFromSupabase();
