/* ==========================================================================
   AETHER WEARS — Hardened Storefront Logic
   - Zero XSS: strict HTML escaping, HTTPS URL sanitization, textContent banners
   - Live Supabase inventory only (no fake sample fallback on customer site)
   - Bag price & availability sync against live products
   - Exact NGN integer math parity with paystack-initialize Edge Function
   - Lazy-loaded Paystack inline script + signed verify_token abandonment guard
   - Accessible focus trapping, focus restoration & WAI-ARIA keyboard tabs
   ========================================================================== */

const STORE_CONFIG = {
  brandName: 'AETHER WEARS',
  supportEmail: 'aethertimi@gmail.com',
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
    AETHER10: { rate: 0.1, label: '10% off first order (verified by email at checkout)' }
  }
};

const CLOTHING_SUBS = ['Jackets', 'Shirts', 'T-shirts', 'Hoodies', 'Sweatshirts', 'Jeans', 'Trousers', 'Shorts', 'Tracksuits'];
const SNEAKER_SUBS = ['Sneakers', 'Lifestyle', 'Running', 'Basketball', 'Casual', 'High-top', 'Low-top', 'Skate', 'Slides', 'Boots'];
const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const WAIST_SIZES = ['28', '29', '30', '31', '32', '33', '34', '36', '38', '40', '42'];
const UK_SIZES = ['UK 6', 'UK 6.5', 'UK 7', 'UK 7.5', 'UK 8', 'UK 8.5', 'UK 9', 'UK 9.5', 'UK 10', 'UK 10.5', 'UK 11', 'UK 12'];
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
const VERIFY_TOKEN_STORAGE_KEY = 'aether_verify_token_v1';
const MAX_QTY_REGULAR = 50;
const MAX_QTY_LIMITED = 5;

// Lazy-load Paystack v2 script only when bag/checkout is opened
let paystackScriptPromise = null;
function ensurePaystackScriptLoaded() {
  if (typeof window.PaystackPop === 'function') return Promise.resolve(true);
  if (paystackScriptPromise) return paystackScriptPromise;

  paystackScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[data-paystack-inline]');
    if (existing) {
      existing.addEventListener('load', () => resolve(typeof window.PaystackPop === 'function'), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v2/inline.js';
    script.async = true;
    script.dataset.paystackInline = '1';
    const timer = setTimeout(() => resolve(false), 6000);
    script.onload = () => {
      clearTimeout(timer);
      resolve(typeof window.PaystackPop === 'function');
    };
    script.onerror = () => {
      clearTimeout(timer);
      paystackScriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return paystackScriptPromise;
}

// Sanitize errors so raw server, SQL, HTTP, or browser network errors NEVER show to shoppers
function toCustomerMessage(err, context = 'checkout') {
  const raw = String(err?.message || err || '').trim();

  if (
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    /^(load failed|failed to fetch|networkerror|network request failed|fetch failed|the internet connection appears to be offline)/i.test(raw)
  ) {
    return context === 'newsletter'
      ? 'Connection interrupted. Please check your internet connection and try again.'
      : 'Connection interrupted. Please check your internet connection and try again, or place your order via WhatsApp.';
  }

  if (/first order only/i.test(raw)) {
    return 'Promo code AETHER10 is valid on your first order only. It has been removed — please click Pay again to continue.';
  }
  if (/invalid promo code/i.test(raw)) {
    return 'That promo code is not valid.';
  }
  if (/too many checkout attempts/i.test(raw)) {
    return raw;
  }
  if (/is currently sold out|is unavailable for|limited drop \(maximum|maximum 50 units|currently in stock/i.test(raw)) {
    return raw;
  }
  if (/missing required customer|valid email address|positive whole number|cart must contain|international orders/i.test(raw)) {
    return raw;
  }
  if (/does not match country/i.test(raw)) {
    return 'Selected delivery region does not match the chosen country.';
  }

  if (context === 'verify') {
    return 'We could not confirm your payment status right now. Please check your email or message our WhatsApp Concierge with your order reference.';
  }
  if (context === 'newsletter') {
    return 'Unable to complete your subscription right now. Please try again shortly.';
  }
  return 'Online payment is temporarily unavailable. Please try again shortly or send your order via WhatsApp.';
}

// Security Helpers: Strict HTML Escaping & HTTPS/Relative URL Sanitization
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Returns a RAW (unescaped) URL, or the fallback if the URL is not an allowed scheme.
// Only ./relative, /root-relative (not //), and https:// are permitted to prevent mixed content & javascript: URIs.
function sanitizeUrl(url, fallback = './public/brand/studio/aw01-obsidian.jpg') {
  const raw = String(url ?? '').trim();
  if (!raw) return fallback;
  if (/^\.\//.test(raw) || /^\/(?![\/\\])/.test(raw) || /^https:\/\//i.test(raw)) {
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
  sizeGuideTriggerEl: null,
  shippingTriggerEl: null,
  legalTriggerEl: null,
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

function getProductPriceNgn(product) {
  if (product && product.priceNgn != null && Number(product.priceNgn) > 0) {
    return Math.round(Number(product.priceNgn));
  }
  const rateNgn = Number(STORE_CONFIG.currencies.NGN.rate) || 1600;
  return Math.round((Number(product?.price) || 0) * rateNgn);
}

function getItemUnitPriceNgn(item) {
  if (item && item.unitPriceNgn != null && Number(item.unitPriceNgn) > 0) {
    return Math.round(Number(item.unitPriceNgn));
  }
  const rateNgn = Number(STORE_CONFIG.currencies.NGN.rate) || 1600;
  return Math.round((Number(item?.unitPrice) || 0) * rateNgn);
}

function fmtFromNgn(ngnAmount, forceCurrency = null) {
  const code = forceCurrency || state.currency;
  if (code === 'NGN') return fmtNgn(ngnAmount);
  const rateNgn = Number(STORE_CONFIG.currencies.NGN.rate) || 1600;
  const usdAmount = Number(ngnAmount || 0) / rateNgn;
  return fmt(usdAmount, code);
}

// DOM Elements
const currencySelect = document.getElementById('currencySelect');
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
const clearFiltersBtn = document.getElementById('clearFiltersBtn');
const emptyResetBtn = document.getElementById('emptyResetBtn');
const filterToggleBtn = document.getElementById('filterToggleBtn');
const filterDrawer = document.getElementById('filterDrawer');
const activeFilterCount = document.getElementById('activeFilterCount');
const deptTabsEl = document.getElementById('deptTabs');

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
const backToBagBtn = document.getElementById('backToBagBtn');
const closeFromReviewBtn = document.getElementById('closeFromReviewBtn');

const newsletterForm = document.getElementById('newsletterForm');
const newsletterEmail = document.getElementById('newsletterEmail');
const newsletterStatus = document.getElementById('newsletterStatus');
const directWhatsappBtn = document.getElementById('directWhatsappBtn');
const toastEl = document.getElementById('toast');

// Digital Receipt, Size Guide, Shipping & Legal Modals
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

const legalModal = document.getElementById('legalModal');
const legalModalCloseBtn = document.getElementById('legalModalCloseBtn');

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

// Fully Escaped Product Card HTML (with intrinsic width/height to prevent layout shift)
function buildProductCardHTML(p) {
  const isSoldOut = p.availability === 'sold-out';
  const safeId = escapeHtml(p.id);
  const safeName = escapeHtml(p.name);
  const safeBadge = escapeHtml(p.badge);
  const safeImg0 = escapeHtml(sanitizeUrl(p.images[0]));
  const safeImg1 = p.images[1] ? escapeHtml(sanitizeUrl(p.images[1])) : '';
  const badgeCls = p.badgeType === 'oxide' ? 'badge-oxide' : p.badgeType === 'stone' ? 'badge-stone' : '';
  const secondImg = safeImg1
    ? `<img src="${safeImg1}" alt="" class="img-secondary" width="864" height="1152" loading="lazy" decoding="async" aria-hidden="true" />`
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
            const shortLabel = escapeHtml(sz.replace(/^(EU|UK)\s+/, '$1 '));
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

  const priceNgn = getProductPriceNgn(p);
  const cmpHtml = p.compareAtPriceNgn && p.compareAtPriceNgn > priceNgn
    ? `<span class="price-compare">${escapeHtml(fmtFromNgn(p.compareAtPriceNgn))}</span> `
    : '';

  return `
    <article class="product-card" data-product-id="${safeId}">
      <div class="product-media" data-open-detail="${safeId}">
        <img src="${safeImg0}" alt="${safeName} — AETHER WEARS" width="864" height="1152" loading="lazy" decoding="async" />
        ${secondImg}
        ${safeBadge ? `<span class="p-badge ${badgeCls}">${safeBadge}</span>` : ''}
        <div class="quick-size-bar">${sizeButtons}</div>
      </div>
      <button type="button" class="product-title-btn" data-open-detail="${safeId}">${safeName}</button>
      <div class="product-bottom-row">
        <span class="product-price">${cmpHtml}${escapeHtml(fmtFromNgn(priceNgn))}</span>
        ${statusNote}
      </div>
    </article>
  `;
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

  const baseSizes = isSneakersTab
    ? [...UK_SIZES, ...SNEAKER_SIZES]
    : isClothingTab
    ? [...CLOTHING_SIZES, ...WAIST_SIZES]
    : [...CLOTHING_SIZES, ...WAIST_SIZES, ...UK_SIZES, ...SNEAKER_SIZES];

  // If live products are loaded, narrow filter dropdown to sizes actually offered across matching department
  const scopedProds = PRODUCTS.filter((p) =>
    isSneakersTab ? p.category === 'sneakers' : isClothingTab ? p.category === 'clothing' : true
  );
  const liveSizesSet = new Set();
  scopedProds.forEach((p) => (p.availableSizes || []).forEach((s) => liveSizesSet.add(s)));
  const sizes = liveSizesSet.size > 0
    ? baseSizes.filter((s) => liveSizesSet.has(s)).concat(Array.from(liveSizesSet).filter((s) => !baseSizes.includes(s)))
    : (isSneakersTab ? [...UK_SIZES.filter((s) => !s.includes('.5')), ...SNEAKER_SIZES] : CLOTHING_SIZES);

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
  activeFilterCount.textContent = String(count);
  activeFilterCount.hidden = count === 0;
}

function getFilteredProducts() {
  const list = PRODUCTS.filter((p) => {
    if (state.tab === 'sneakers' && p.category !== 'sneakers') return false;
    if (state.tab === 'outerwear' && !p.edits.includes('outerwear') && p.subCategory !== 'Jackets') return false;
    if (state.tab === 'essentials' && !p.edits.includes('essentials')) return false;
    if (state.tab === 'limited' && !p.edits.includes('limited') && p.availability !== 'limited') return false;

    if (state.subCategory !== 'all' && p.subCategory !== state.subCategory) return false;
    if (state.size !== 'all' && !p.availableSizes.includes(state.size)) return false;

    if (state.search.trim()) {
      const q = state.search.trim().toLowerCase();
      const hay = `${p.sku} ${p.name} ${p.category} ${p.subCategory} ${p.material || ''} ${p.countryOfOrigin || ''} ${p.specs} ${p.desc} ${p.colors.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  if (state.sort === 'price-asc') list.sort((a, b) => getProductPriceNgn(a) - getProductPriceNgn(b));
  else if (state.sort === 'price-desc') list.sort((a, b) => getProductPriceNgn(b) - getProductPriceNgn(a));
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

function syncDeptTabsAria(activeTabKey) {
  document.querySelectorAll('#deptTabs .dept-tab').forEach((b) => {
    const active = b.dataset.tab === activeTabKey;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
    b.setAttribute('tabindex', active ? '0' : '-1');
  });
}

function resetAllFilters() {
  state.tab = 'all';
  state.subCategory = 'all';
  state.size = 'all';
  state.sort = 'featured';
  state.search = '';

  searchInput.value = '';
  sortSelect.value = 'featured';
  syncDeptTabsAria('all');
  syncFilterOptions();
  renderCatalogue();
}

function applyTab(tabKey, scrollToShop = false) {
  state.tab = tabKey;
  syncDeptTabsAria(tabKey);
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

// WAI-ARIA Arrow-Key Navigation for Tablists
function bindTablistKeyboard(tablistEl, onActivateTab) {
  if (!tablistEl) return;
  tablistEl.addEventListener('keydown', (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const tabs = Array.from(tablistEl.querySelectorAll('[role="tab"]'));
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;
    e.preventDefault();
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    tabs[nextIdx].focus();
    onActivateTab(tabs[nextIdx]);
  });
}

bindTablistKeyboard(deptTabsEl, (tabBtn) => applyTab(tabBtn.dataset.tab, false));

subCategorySelect.addEventListener('change', (e) => { state.subCategory = e.target.value; renderCatalogue(); });
sizeFilterSelect.addEventListener('change', (e) => { state.size = e.target.value; renderCatalogue(); });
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
  const lowStockHint = product.availability !== 'sold-out' && product.stockQty != null && product.stockQty > 0 && product.stockQty <= 5
    ? ` · ${product.stockQty} left`
    : '';
  modalStockStatus.textContent = `${avail.text}${lowStockHint}`;
  modalStockStatus.className = `stock-pill avail-dot ${avail.cls}`;

  const priceNgn = getProductPriceNgn(product);
  modalTitle.textContent = product.name;
  modalPrice.textContent = '';
  if (product.compareAtPriceNgn && product.compareAtPriceNgn > priceNgn) {
    const cmpSpan = document.createElement('span');
    cmpSpan.className = 'price-compare';
    cmpSpan.textContent = fmtFromNgn(product.compareAtPriceNgn);
    modalPrice.appendChild(cmpSpan);
    modalPrice.appendChild(document.createTextNode(' '));
  }
  modalPrice.appendChild(document.createTextNode(fmtFromNgn(priceNgn)));
  if (product.vatIncluded) {
    const vatSpan = document.createElement('span');
    vatSpan.className = 'vat-note';
    vatSpan.textContent = ' · VAT included';
    modalPrice.appendChild(vatSpan);
  }

  modalDesc.textContent = product.desc;

  // Build structured garment & footwear specification block safely via DOM nodes
  modalSpecs.textContent = '';
  const specRows = [];
  if (product.material) specRows.push(['Material', product.material]);
  if (product.specs) specRows.push(['Details', product.specs]);
  if (product.careInstructions) specRows.push(['Care', product.careInstructions]);
  if (product.countryOfOrigin) specRows.push(['Origin', product.countryOfOrigin]);
  if (product.returnPolicy) specRows.push(['Returns', product.returnPolicy]);

  if (!specRows.length) {
    modalSpecs.hidden = true;
  } else if (specRows.length === 1 && specRows[0][0] === 'Details') {
    modalSpecs.textContent = specRows[0][1];
    modalSpecs.hidden = false;
  } else {
    specRows.forEach(([label, val]) => {
      const line = document.createElement('div');
      line.className = 'modal-spec-line';
      const strong = document.createElement('strong');
      strong.textContent = `${label}: `;
      line.appendChild(strong);
      line.appendChild(document.createTextNode(val));
      modalSpecs.appendChild(line);
    });
    modalSpecs.hidden = false;
  }

  selectedColorLabel.textContent = state.modalColor;
  modalColorOptions.innerHTML = product.colors
    .map((c) => {
      const safeC = escapeHtml(c);
      return `<button type="button" class="color-pill ${c === state.modalColor ? 'active' : ''}" data-color="${safeC}">${safeC}</button>`;
    })
    .join('');

  const sysLabels = {
    Alpha: 'Alpha (XS–XXL)',
    'Waist (inches)': 'Waist (inches)',
    UK: 'UK Footwear',
    EU: 'EU 36–46',
    'One Size': 'One Size'
  };
  sizeSystemLabel.textContent = sysLabels[product.sizeSystem] || (product.category === 'sneakers' ? 'UK / EU Footwear' : 'XS–XXL');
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
        <strong>${escapeHtml(fmtFromNgn(getProductPriceNgn(r)))}</strong>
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
  if (bagBackdrop.hidden && (!sizeGuideModal || sizeGuideModal.hidden) && (!shippingModal || shippingModal.hidden) && (!legalModal || legalModal.hidden)) {
    document.body.style.overflow = '';
  }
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

function maxAllowedQtyForProduct(product) {
  const baseCap = product && product.availability === 'limited' ? MAX_QTY_LIMITED : MAX_QTY_REGULAR;
  if (product && product.stockQty != null && Number.isFinite(Number(product.stockQty)) && Number(product.stockQty) > 0) {
    return Math.min(baseCap, Math.floor(Number(product.stockQty)));
  }
  return baseCap;
}

// Reconcile Saved Bag Against Live Products (Refresh NGN Prices + Drop Unavailable + Sanitize Image URLs)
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

    const liveUnitNgn = getProductPriceNgn(live);
    if (getItemUnitPriceNgn(item) !== liveUnitNgn) {
      priceUpdated = true;
    }

    const cappedQty = Math.min(item.qty, maxAllowedQtyForProduct(live));

    nextCart.push({
      key: `${live.id}__${item.size}__${item.color}`,
      id: live.id,
      name: live.name,
      size: item.size,
      color: item.color,
      unitPrice: Number(live.price),
      unitPriceNgn: liveUnitNgn,
      stockQty: live.stockQty,
      availability: live.availability,
      image: sanitizeUrl(live.images[0]),
      qty: cappedQty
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

// Shopping Bag, Promo Codes & Server-Parity Totals
function addToCart(product, size, color, qty) {
  const variantKey = `${product.id}__${size}__${color}`;
  const maxQty = maxAllowedQtyForProduct(product);
  const unitPriceNgn = getProductPriceNgn(product);
  const existing = state.cart.find((item) => item.key === variantKey);
  if (existing) {
    if (existing.qty + qty > maxQty) {
      existing.qty = maxQty;
      showToast(`Maximum ${maxQty} unit(s) available for ${product.name}.`);
    } else {
      existing.qty += qty;
      showToast(`Added ${product.name} (${size}) to bag.`);
    }
    existing.unitPriceNgn = unitPriceNgn;
  } else {
    state.cart.push({
      key: variantKey,
      id: product.id,
      name: product.name,
      size,
      color,
      unitPrice: Number(product.price),
      unitPriceNgn,
      stockQty: product.stockQty,
      availability: product.availability,
      image: sanitizeUrl(product.images[0]),
      qty: Math.min(qty, maxQty)
    });
    showToast(`Added ${product.name} (${size}) to bag.`);
  }
  clearServerConfirm();
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();
}

function updateCartQty(key, delta) {
  const item = state.cart.find((i) => i.key === key);
  if (!item) return;
  const liveProd = PRODUCTS.find((p) => p.id === item.id);
  const maxQty = maxAllowedQtyForProduct(liveProd || item);
  if (delta > 0 && item.qty + delta > maxQty) {
    showToast(`Maximum ${maxQty} units allowed per order for this piece.`);
    return;
  }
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

// Exact Server-Parity NGN Integer Math (matches supabase/functions/paystack-initialize/index.ts 1:1)
function calculateNgnTotals() {
  const rateNgn = Number(STORE_CONFIG.currencies.NGN.rate) || 1600;
  let totalQty = 0;
  let subtotalNgn = 0;
  for (const item of state.cart) {
    const unitPriceNgn = getItemUnitPriceNgn(item);
    subtotalNgn += unitPriceNgn * item.qty;
    totalQty += item.qty;
  }
  const promoObj = state.promoCode ? STORE_CONFIG.promoCodes[state.promoCode] : null;
  const discountNgn = promoObj ? Math.round(subtotalNgn * promoObj.rate) : 0;
  const discountedSubtotalNgn = Math.max(0, subtotalNgn - discountNgn);

  const thresholdUsd = Number(STORE_CONFIG.freeDeliveryThreshold) || 0;
  const freeThresholdNgn = thresholdUsd > 0 ? Math.round(thresholdUsd * rateNgn) : 0;
  const freeDelivery = subtotalNgn === 0 || (freeThresholdNgn > 0 && discountedSubtotalNgn >= freeThresholdNgn);
  const zoneFeeUsd = Number(STORE_CONFIG.deliveryFees[state.deliveryZone] ?? STORE_CONFIG.deliveryFees.local) || 0;
  const deliveryNgn = subtotalNgn === 0 || freeDelivery ? 0 : Math.round(zoneFeeUsd * rateNgn);
  const totalNgn = discountedSubtotalNgn + deliveryNgn;

  return {
    totalQty,
    rateNgn,
    subtotalNgn,
    discountNgn,
    discountedSubtotalNgn,
    freeThresholdNgn,
    freeDelivery,
    deliveryNgn,
    totalNgn
  };
}

// Display-currency totals (uses exact NGN integer math when NGN is selected; converted display for USD/GBP browsing)
function calculateDisplayTotals() {
  if (state.currency === 'NGN') {
    const ngn = calculateNgnTotals();
    return {
      isNgn: true,
      totalQty: ngn.totalQty,
      subtotalStr: fmtNgn(ngn.subtotalNgn),
      discountAmount: ngn.discountNgn,
      discountStr: fmtNgn(ngn.discountNgn),
      freeDelivery: ngn.freeDelivery,
      deliveryStr: ngn.subtotalNgn === 0 ? fmtNgn(0) : ngn.freeDelivery ? 'Complimentary' : fmtNgn(ngn.deliveryNgn),
      totalStr: fmtNgn(ngn.totalNgn),
      thresholdVal: ngn.freeThresholdNgn,
      thresholdStr: fmtNgn(ngn.freeThresholdNgn),
      remainingStr: fmtNgn(Math.max(0, ngn.freeThresholdNgn - ngn.discountedSubtotalNgn)),
      progressPct: ngn.freeThresholdNgn > 0 ? Math.min(100, Math.round((ngn.discountedSubtotalNgn / ngn.freeThresholdNgn) * 100)) : 0,
      lineTotalStr: (item) => fmtNgn(getItemUnitPriceNgn(item) * item.qty)
    };
  }

  const cur = STORE_CONFIG.currencies[state.currency] || STORE_CONFIG.currencies.USD;
  const rateNgn = Number(STORE_CONFIG.currencies.NGN.rate) || 1600;
  let totalQty = 0;
  let subtotalConv = 0;
  for (const item of state.cart) {
    const itemUsd = getItemUnitPriceNgn(item) / rateNgn;
    const unitConv = Math.round(itemUsd * cur.rate);
    subtotalConv += unitConv * item.qty;
    totalQty += item.qty;
  }
  const promoObj = state.promoCode ? STORE_CONFIG.promoCodes[state.promoCode] : null;
  const discountConv = promoObj ? Math.round(subtotalConv * promoObj.rate) : 0;
  const discountedConv = Math.max(0, subtotalConv - discountConv);
  const thresholdUsd = Number(STORE_CONFIG.freeDeliveryThreshold) || 0;
  const thresholdConv = thresholdUsd > 0 ? Math.round(thresholdUsd * cur.rate) : 0;
  const freeDelivery = subtotalConv === 0 || (thresholdConv > 0 && discountedConv >= thresholdConv);
  const zoneFeeUsd = Number(STORE_CONFIG.deliveryFees[state.deliveryZone] ?? STORE_CONFIG.deliveryFees.local) || 0;
  const deliveryConv = subtotalConv === 0 || freeDelivery ? 0 : Math.round(zoneFeeUsd * cur.rate);
  const totalConv = discountedConv + deliveryConv;
  const f = (n) => `${cur.symbol}${Math.round(n).toLocaleString()}`;

  return {
    isNgn: false,
    totalQty,
    subtotalStr: f(subtotalConv),
    discountAmount: discountConv,
    discountStr: f(discountConv),
    freeDelivery,
    deliveryStr: subtotalConv === 0 ? f(0) : freeDelivery ? 'Complimentary' : f(deliveryConv),
    totalStr: f(totalConv),
    thresholdVal: thresholdConv,
    thresholdStr: f(thresholdConv),
    remainingStr: f(Math.max(0, thresholdConv - discountedConv)),
    progressPct: thresholdConv > 0 ? Math.min(100, Math.round((discountedConv / thresholdConv) * 100)) : 0,
    lineTotalStr: (item) => f(Math.round((getItemUnitPriceNgn(item) / rateNgn) * cur.rate) * item.qty)
  };
}

function renderCart() {
  const disp = calculateDisplayTotals();

  bagCount.textContent = String(disp.totalQty);
  bagHeaderCount.textContent = `${disp.totalQty} ${disp.totalQty === 1 ? 'item' : 'items'}`;

  if (disp.thresholdVal <= 0) {
    deliveryFill.style.width = '0%';
    deliveryNote.textContent = 'Standard courier rates apply at checkout.';
  } else {
    deliveryFill.style.width = `${Math.max(0, disp.progressPct)}%`;
    if (disp.totalQty === 0) {
      deliveryNote.textContent = `Complimentary express delivery over ${disp.thresholdStr}.`;
    } else if (disp.freeDelivery) {
      deliveryNote.textContent = 'Complimentary express delivery unlocked.';
    } else {
      deliveryNote.textContent = `Add ${disp.remainingStr} more for complimentary delivery.`;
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
            <img src="${escapeHtml(sanitizeUrl(item.image))}" alt="${safeName}" width="80" height="100" />
            <div>
              <div class="bag-item-top">
                <span>${safeName}</span>
                <strong class="mono-val">${escapeHtml(disp.lineTotalStr(item))}</strong>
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

  summarySubtotal.textContent = disp.subtotalStr;
  if (disp.discountAmount > 0 && state.promoCode) {
    summaryDiscountRow.hidden = false;
    appliedPromoLabel.textContent = `${state.promoCode} · 1st order`;
    summaryDiscount.textContent = `-${disp.discountStr}`;
  } else {
    summaryDiscountRow.hidden = true;
  }
  summaryDelivery.textContent = disp.deliveryStr;
  summaryTotal.textContent = disp.totalStr;
  reviewOrderBtn.disabled = state.cart.length === 0;
}

function showBagView(mode) {
  const isReview = mode === 'review';
  bagCartView.hidden = isReview;
  bagReviewView.hidden = !isReview;
  bagDrawerTitle.textContent = isReview ? 'Order Review' : 'Shopping Bag';
  if (isReview) {
    ensurePaystackScriptLoaded();
    renderOrderReview();
  }
}

function syncDeliveryZoneOptionLabels() {
  if (!deliveryZoneSelect) return;
  const rateNgn = Number(STORE_CONFIG.currencies.NGN.rate) || 1600;
  Array.from(deliveryZoneSelect.options).forEach((opt) => {
    const key = opt.value;
    const feeUsd = Number(STORE_CONFIG.deliveryFees[key] ?? 0);
    const feeNgn = Math.round(feeUsd * rateNgn);
    opt.textContent = `${STORE_CONFIG.deliveryLabels[key]} — ${fmtNgn(feeNgn)}`;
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
  const ngn = calculateNgnTotals();
  reviewOrderRef.textContent = state.currentOrderRef || 'Pending';

  reviewItemsList.innerHTML = state.cart
    .map((item) => {
      const unitNgn = getItemUnitPriceNgn(item);
      const lineNgn = unitNgn * item.qty;
      return `
      <div class="review-line">
        <div>
          <strong>${escapeHtml(item.qty)}&times; ${escapeHtml(item.name)}</strong>
          <p class="review-line-meta">${escapeHtml(item.size)} &middot; ${escapeHtml(item.color)}</p>
        </div>
        <span class="mono-val">${escapeHtml(fmtNgn(lineNgn))}</span>
      </div>
    `;
    })
    .join('');

  reviewTotalsBlock.innerHTML = `
    <div class="summary-line"><span>Items (${escapeHtml(ngn.totalQty)})</span><span class="mono-val">${escapeHtml(fmtNgn(ngn.subtotalNgn))}</span></div>
    ${ngn.discountNgn > 0 ? `<div class="summary-line"><span>Promo (${escapeHtml(state.promoCode)} &middot; 1st order)</span><span class="mono-val discount-val">-${escapeHtml(fmtNgn(ngn.discountNgn))}</span></div>` : ''}
    <div class="summary-line"><span>${escapeHtml(STORE_CONFIG.deliveryLabels[state.deliveryZone])}</span><span class="mono-val">${ngn.freeDelivery ? 'Complimentary' : escapeHtml(fmtNgn(ngn.deliveryNgn))}</span></div>
    <div class="summary-line summary-total"><span>Order Total (NGN)</span><span class="mono-val">${escapeHtml(fmtNgn(ngn.totalNgn))}</span></div>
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
    renderCatalogue();
    renderCart();
    if (!bagReviewView.hidden) renderOrderReview();
    if (!productModal.hidden && state.modalProduct) openProductDetail(state.modalProduct.id);
  });
}

function openBag() {
  if (bagBackdrop.hidden) state.lastFocusedEl = document.activeElement;
  ensurePaystackScriptLoaded();
  showBagView('cart');
  bagBackdrop.hidden = false;
  document.body.style.overflow = 'hidden';
  bagCloseBtn.focus();
}

function closeBag() {
  bagBackdrop.hidden = true;
  if (productModal.hidden && (!sizeGuideModal || sizeGuideModal.hidden) && (!shippingModal || shippingModal.hidden) && (!legalModal || legalModal.hidden)) {
    document.body.style.overflow = '';
  }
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

function getSavedVerifyToken(reference) {
  if (state.pendingPaystackSession?.reference === reference && state.pendingPaystackSession?.verify_token) {
    return state.pendingPaystackSession.verify_token;
  }
  try {
    const saved = JSON.parse(sessionStorage.getItem(VERIFY_TOKEN_STORAGE_KEY));
    if (saved && saved.reference === reference && saved.verifyToken) return saved.verifyToken;
  } catch {
    // ignore
  }
  return undefined;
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
    const verifyToken = clientAbandoned ? getSavedVerifyToken(reference) : undefined;
    const res = await fetch(`${cfg.functionsUrl}/paystack-verify`, {
      method: 'POST',
      headers: {
        apikey: cfg.publishableKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        reference,
        client_abandoned: clientAbandoned,
        verify_token: verifyToken
      })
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
        const rateNgn = Number(STORE_CONFIG.currencies.NGN.rate) || 1600;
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
            lineTotalNgn: getItemUnitPriceNgn(c) * c.qty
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
      try {
        sessionStorage.removeItem(LAST_CHECKOUT_SNAPSHOT_KEY);
        sessionStorage.removeItem(VERIFY_TOKEN_STORAGE_KEY);
      } catch {
        // ignore
      }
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

    ensurePaystackScriptLoaded();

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
        // Automatically clear ineligible first-order promo so returning buyers can continue immediately
        if (state.promoCode && /first order only/i.test(String(data.error || ''))) {
          state.promoCode = null;
          saveStorage(PROMO_STORAGE_KEY, null);
          promoFeedback.textContent = '';
          renderCart();
          renderOrderReview();
        }
        throw new Error(data.error || 'Checkout unavailable');
      }

      state.currentOrderRef = data.reference;
      state.pendingPaystackSession = data;
      reviewOrderRef.textContent = data.reference;

      try {
        if (data.verify_token) {
          sessionStorage.setItem(
            VERIFY_TOKEN_STORAGE_KEY,
            JSON.stringify({ reference: data.reference, verifyToken: data.verify_token })
          );
        }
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

      // Display authoritative NGN totals before opening Paystack
      reviewTotalsBlock.innerHTML = `
        <div class="summary-line"><span>Subtotal</span><span class="mono-val">${escapeHtml(fmtNgn(data.subtotal_ngn))}</span></div>
        ${data.discount_ngn > 0 ? `<div class="summary-line"><span>Promo Discount</span><span class="mono-val discount-val">-${escapeHtml(fmtNgn(data.discount_ngn))}</span></div>` : ''}
        <div class="summary-line"><span>${escapeHtml(STORE_CONFIG.deliveryLabels[data.delivery_zone] || 'Delivery')}</span><span class="mono-val">${data.delivery_ngn === 0 ? 'Complimentary' : escapeHtml(fmtNgn(data.delivery_ngn))}</span></div>
        <div class="summary-line summary-total"><span>Order Total (NGN)</span><span class="mono-val">${escapeHtml(fmtNgn(data.total_ngn))}</span></div>
      `;

      setPaymentBanner(null);
      const modeSuffix = data.mode === 'test' ? ' · Test Mode' : '';
      serverConfirmText.textContent = `Order Ref: ${data.reference} · Total due: ${fmtNgn(data.total_ngn)}${modeSuffix}`;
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
  confirmOpenPaystackBtn.addEventListener('click', async () => {
    const data = state.pendingPaystackSession;
    if (!data || !data.access_code) return;
    serverConfirmBox.hidden = true;

    await ensurePaystackScriptLoaded();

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

// WhatsApp Order Formatter (uses exact NGN integer parity formula)
function buildOrderSummaryText() {
  const ngn = calculateNgnTotals();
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
    const unitNgn = getItemUnitPriceNgn(item);
    const lineNgn = unitNgn * item.qty;
    lines.push(`${index + 1}. ${item.name}`);
    lines.push(`   Size: ${item.size} | Colour: ${item.color}`);
    lines.push(`   Qty: ${item.qty} x ${fmtNgn(unitNgn)} = ${fmtNgn(lineNgn)}`);
    lines.push('');
  });

  lines.push(`Total Items: ${ngn.totalQty}`);
  lines.push(`Subtotal: ${fmtNgn(ngn.subtotalNgn)}`);
  if (ngn.discountNgn > 0 && state.promoCode) {
    lines.push(`Promo (${state.promoCode} — subject to first-order verification): -${fmtNgn(ngn.discountNgn)}`);
  }
  lines.push(`Delivery (${STORE_CONFIG.deliveryLabels[state.deliveryZone]}): ${ngn.freeDelivery ? 'Complimentary' : fmtNgn(ngn.deliveryNgn)}`);
  lines.push(`CHECKOUT TOTAL (NGN): ${fmtNgn(ngn.totalNgn)}`);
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

// Digital Receipt Actions, Size Guide, Shipping & Legal Policy Modals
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
    sgTabClothing.setAttribute('tabindex', !isSneakers ? '0' : '-1');
  }
  if (sgTabSneakers) {
    sgTabSneakers.classList.toggle('active', isSneakers);
    sgTabSneakers.setAttribute('aria-selected', String(isSneakers));
    sgTabSneakers.setAttribute('tabindex', isSneakers ? '0' : '-1');
  }
  if (sgPanelClothing) sgPanelClothing.hidden = isSneakers;
  if (sgPanelSneakers) sgPanelSneakers.hidden = !isSneakers;
}

if (sizeGuideModal) {
  bindTablistKeyboard(sizeGuideModal.querySelector('[role="tablist"]'), (tabBtn) => {
    setSizeGuideTab(tabBtn.dataset.sgTab);
  });
}

function syncBodyScrollLock() {
  const anyOpen =
    !productModal.hidden ||
    !bagBackdrop.hidden ||
    !mobileDrawer.hidden ||
    Boolean(sizeGuideModal && !sizeGuideModal.hidden) ||
    Boolean(shippingModal && !shippingModal.hidden) ||
    Boolean(legalModal && !legalModal.hidden);
  document.body.style.overflow = anyOpen ? 'hidden' : '';
}

function openSizeGuide() {
  if (!sizeGuideModal) return;
  if (sizeGuideModal.hidden) state.sizeGuideTriggerEl = document.activeElement;
  const preferredTab =
    !productModal.hidden && state.modalProduct?.category === 'sneakers'
      ? 'sneakers'
      : state.tab === 'sneakers'
        ? 'sneakers'
        : 'clothing';
  setSizeGuideTab(preferredTab);
  sizeGuideModal.hidden = false;
  syncBodyScrollLock();
  if (sizeGuideCloseBtn) sizeGuideCloseBtn.focus();
}

function closeSizeGuide() {
  if (!sizeGuideModal) return;
  sizeGuideModal.hidden = true;
  syncBodyScrollLock();
  if (state.sizeGuideTriggerEl) state.sizeGuideTriggerEl.focus();
}

function openShippingModal() {
  if (!shippingModal) return;
  if (shippingModal.hidden) state.shippingTriggerEl = document.activeElement;
  shippingModal.hidden = false;
  syncBodyScrollLock();
  if (shippingModalCloseBtn) shippingModalCloseBtn.focus();
}

function closeShippingModal() {
  if (!shippingModal) return;
  shippingModal.hidden = true;
  syncBodyScrollLock();
  if (state.shippingTriggerEl) state.shippingTriggerEl.focus();
}

function openLegalModal() {
  if (!legalModal) return;
  if (legalModal.hidden) state.legalTriggerEl = document.activeElement;
  legalModal.hidden = false;
  syncBodyScrollLock();
  if (legalModalCloseBtn) legalModalCloseBtn.focus();
}

function closeLegalModal() {
  if (!legalModal) return;
  legalModal.hidden = true;
  syncBodyScrollLock();
  if (state.legalTriggerEl) state.legalTriggerEl.focus();
}

document.querySelectorAll('[data-open-size-guide]').forEach((btn) => {
  btn.addEventListener('click', openSizeGuide);
});
document.querySelectorAll('[data-open-shipping-policy]').forEach((btn) => {
  btn.addEventListener('click', openShippingModal);
});
document.querySelectorAll('[data-open-legal-policy]').forEach((btn) => {
  btn.addEventListener('click', openLegalModal);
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
if (legalModalCloseBtn) legalModalCloseBtn.addEventListener('click', closeLegalModal);
if (legalModal) {
  legalModal.addEventListener('click', (e) => {
    if (e.target === legalModal) closeLegalModal();
  });
}

// Accessible Focus Trap & Escape Handling for All Active Dialogs/Drawers
function getTopmostOpenDialog() {
  if (legalModal && !legalModal.hidden) return legalModal;
  if (shippingModal && !shippingModal.hidden) return shippingModal;
  if (sizeGuideModal && !sizeGuideModal.hidden) return sizeGuideModal;
  if (!productModal.hidden) return productModal;
  if (!bagBackdrop.hidden) return bagBackdrop;
  if (!mobileDrawer.hidden) return mobileDrawer;
  return null;
}

function trapTabFocus(e, container) {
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
  const activeDialog = getTopmostOpenDialog();
  if (!activeDialog) return;

  if (e.key === 'Escape') {
    if (activeDialog === legalModal) closeLegalModal();
    else if (activeDialog === shippingModal) closeShippingModal();
    else if (activeDialog === sizeGuideModal) closeSizeGuide();
    else if (activeDialog === productModal) closeProductDetail();
    else if (activeDialog === bagBackdrop) closeBag();
    else if (activeDialog === mobileDrawer) closeMobileDrawer();
    return;
  }

  if (e.key === 'Tab') {
    trapTabFocus(e, activeDialog);
  }
});

// Live Supabase Product & Store Settings Loader (NO Fake Sample Fallback!)
function mapSupabaseProduct(row, idx) {
  const rawImages = Array.isArray(row.images) && row.images.length
    ? row.images.map((u) => sanitizeUrl(String(u)))
    : ['./public/brand/studio/aw01-obsidian.jpg'];

  const catLower = String(row.category || '').toLowerCase();
  const isSneakerOrFootwear = catLower === 'sneakers' || catLower === 'footwear';

  let normAvail = String(row.availability || 'in-stock').toLowerCase().replace(/_/g, '-');
  if (normAvail === 'low-stock') normAvail = 'limited';
  const stockQty = row.stock_qty != null && row.stock_qty !== '' ? Number(row.stock_qty) : null;
  if (stockQty != null && Number.isFinite(stockQty) && stockQty <= 0) {
    normAvail = 'sold-out';
  }

  const availSizes = Array.isArray(row.available_sizes) ? row.available_sizes.map(String) : [];
  let sizeSystem = row.size_system ? String(row.size_system) : '';
  if (!sizeSystem) {
    const firstSz = String(availSizes[0] || (row.all_sizes && row.all_sizes[0]) || '').toUpperCase();
    if (isSneakerOrFootwear) sizeSystem = /^UK\b/.test(firstSz) ? 'UK' : 'EU';
    else if (/^\d{2}$/.test(firstSz)) sizeSystem = 'Waist (inches)';
    else sizeSystem = 'Alpha';
  }

  const defaultAllSizes =
    sizeSystem === 'Waist (inches)'
      ? ['28', '30', '32', '34', '36', '38', '40']
      : sizeSystem === 'UK'
        ? ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11', 'UK 12']
        : sizeSystem === 'One Size'
          ? ['ONE SIZE']
          : isSneakerOrFootwear
            ? SNEAKER_SIZES.slice(2, 10)
            : CLOTHING_SIZES;

  return {
    id: String(row.id),
    sku: String(row.sku || `AW—${String(idx + 1).padStart(3, '0')}`),
    name: String(row.name || 'Untitled Piece'),
    category: isSneakerOrFootwear ? 'sneakers' : 'clothing',
    subCategory: String(row.sub_category || (isSneakerOrFootwear ? 'Sneakers' : 'T-shirts')),
    edits: Array.isArray(row.edits) ? row.edits.map(String) : [],
    lookbook: Boolean(row.lookbook),
    price: Number(row.price) || 0,
    priceNgn: row.price_ngn != null && Number(row.price_ngn) > 0 ? Math.round(Number(row.price_ngn)) : null,
    compareAtPriceNgn: row.compare_at_price_ngn != null && Number(row.compare_at_price_ngn) > 0 ? Math.round(Number(row.compare_at_price_ngn)) : null,
    vatIncluded: row.vat_included == null ? true : Boolean(row.vat_included),
    stockQty: stockQty != null && Number.isFinite(stockQty) ? stockQty : null,
    sizeSystem,
    material: String(row.material || ''),
    careInstructions: String(row.care_instructions || ''),
    countryOfOrigin: String(row.country_of_origin || ''),
    returnPolicy: String(row.return_policy || ''),
    badge: String(row.badge || ''),
    badgeType: String(row.badge_type || ''),
    availability: normAvail,
    colors: Array.isArray(row.colors) && row.colors.length ? row.colors.map(String) : ['Black'],
    allSizes: Array.isArray(row.all_sizes) && row.all_sizes.length
      ? row.all_sizes.map(String)
      : defaultAllSizes,
    availableSizes: normAvail === 'sold-out' ? [] : availSizes,
    specs: String(row.specs || ''),
    images: rawImages,
    desc: String(row.description || ''),
    order: typeof row.sort_order === 'number' ? row.sort_order : idx + 1
  };
}

async function syncLiveProductsFromSupabase() {
  const cfg = window.AETHER_SUPABASE;
  state.inventoryStatus = 'loading';
  renderCatalogue();

  if (!cfg || !cfg.url || !cfg.publishableKey) {
    state.inventoryStatus = 'error';
    PRODUCTS = [];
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
