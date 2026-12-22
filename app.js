/* ==========================================================================
   AETHER WEARS — Flagship Storefront Logic, 1-Click Size Matrix & Order Review
   ========================================================================== */

const STORE_CONFIG = {
  brandName: 'AETHER WEARS',
  whatsappNumber: '2348000000000',
  currencySymbol: '$',
  freeDeliveryThreshold: 250,
  deliveryFee: 18,
  promoCodes: {
    AETHER10: { rate: 0.1, label: '10% off first order' }
  }
};

const CLOTHING_SUBS = ['T-shirts', 'Hoodies', 'Sweatshirts', 'Jeans', 'Trousers', 'Shorts', 'Jackets', 'Tracksuits'];
const SNEAKER_SUBS = ['Lifestyle', 'Running', 'Basketball', 'Casual', 'High-top', 'Low-top'];
const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SNEAKER_SIZES = ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'];

let PRODUCTS = [
  {
    id: 'aw-low-01',
    sku: 'AW—001',
    name: 'AW-01 Obsidian Low-Top',
    category: 'sneakers',
    subCategory: 'Low-top',
    edits: ['new', 'sneakers', 'limited', 'bestsellers'],
    lookbook: true,
    price: 320,
    badge: 'LOT 04',
    badgeType: 'oxide',
    availability: 'in-stock',
    colors: ['Noir / Bone', 'Triple Bone', 'Stone Grey'],
    allSizes: ['EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45'],
    availableSizes: ['EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'],
    specs: 'ITALIAN MATTE CALFSKIN · BONE CUPSOLE · WAXED LACES',
    images: [
      './public/brand/studio/aw01-obsidian.jpg',
      './public/brand/studio/lookbook-01.jpg',
      './public/brand/studio/runner-bone.jpg'
    ],
    desc: 'Architectural low-top crafted with matte obsidian calfskin, sculpted bone cupsole, and tonal waxed laces.',
    order: 1
  },
  {
    id: 'aw-hoodie-02',
    sku: 'AW—002',
    name: 'Heavyweight Boxy Hoodie',
    category: 'clothing',
    subCategory: 'Hoodies',
    edits: ['new', 'essentials', 'bestsellers'],
    lookbook: true,
    price: 185,
    badge: '520 GSM',
    badgeType: 'noir',
    availability: 'in-stock',
    colors: ['Washed Noir', 'Bone', 'Oxide Wash'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['S', 'M', 'L', 'XL'],
    specs: '520 GSM ORGANIC FLEECE · DROPPED SHOULDER · DOUBLE HOOD',
    images: [
      './public/brand/studio/hoodie-noir.jpg',
      './public/brand/aether-hero-campaign.jpg',
      './public/brand/studio/lookbook-01.jpg'
    ],
    desc: 'Structured 520 GSM brushed organic fleece hoodie cut in a cropped boxy silhouette with double-lined hood.',
    order: 2
  },
  {
    id: 'aw-runner-03',
    sku: 'AW—003',
    name: 'Aether Bone Runner',
    category: 'sneakers',
    subCategory: 'Running',
    edits: ['new', 'sneakers', 'limited'],
    lookbook: true,
    price: 295,
    badge: 'LIMITED',
    badgeType: 'oxide',
    availability: 'limited',
    colors: ['Bone / Stone / Oxide', 'Noir Carbon'],
    allSizes: ['EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'],
    availableSizes: ['EU 40', 'EU 41', 'EU 43'],
    specs: 'BALLISTIC MESH · STONE SUEDE · OXIDE HEEL TAB',
    images: [
      './public/brand/studio/runner-bone.jpg',
      './public/brand/studio/aw01-obsidian.jpg',
      './public/brand/studio/lookbook-01.jpg'
    ],
    desc: 'Contemporary technical runner pairing warm bone mesh, stone suede overlays, and a signature oxide heel tab.',
    order: 3
  },
  {
    id: 'aw-jacket-04',
    sku: 'AW—004',
    name: 'Cropped Technical Bomber Jacket',
    category: 'clothing',
    subCategory: 'Jackets',
    edits: ['new', 'outerwear', 'limited'],
    price: 360,
    badge: 'NEW',
    badgeType: 'oxide',
    availability: 'in-stock',
    colors: ['Noir', 'Stone'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['S', 'M', 'L', 'XL', 'XXL'],
    specs: 'JAPANESE NYLON TWILL · MATTE TWO-WAY ZIP · WATER REPELLENT',
    images: [
      './public/brand/studio/bomber-noir.jpg',
      './public/brand/studio/lookbook-01.jpg',
      './public/brand/studio/tracksuit-noir.jpg'
    ],
    desc: 'Water-repellent Japanese nylon twill jacket with articulated sleeves, matte two-way zip, and concealed welt pockets.',
    order: 4
  },
  {
    id: 'aw-tee-05',
    sku: 'AW—005',
    name: 'AW Monogram Heavyweight T-Shirt',
    category: 'clothing',
    subCategory: 'T-shirts',
    edits: ['essentials', 'bestsellers'],
    price: 85,
    badge: '310 GSM',
    badgeType: 'noir',
    availability: 'in-stock',
    colors: ['Bone', 'Noir', 'Oxide'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    specs: '310 GSM COMBED COTTON · MOCK COLLAR · WOVEN AW LABEL',
    images: [
      './public/brand/studio/tee-bone.jpg',
      './public/brand/studio/crewneck-bone.jpg',
      './public/brand/studio/hoodie-noir.jpg'
    ],
    desc: '310 GSM combed cotton jersey T-shirt with structured mock rib collar and tonal AW monogram woven detail.',
    order: 5
  },
  {
    id: 'aw-court-06',
    sku: 'AW—006',
    name: 'Aether Court High-Top',
    category: 'sneakers',
    subCategory: 'High-top',
    edits: ['sneakers', 'bestsellers'],
    price: 345,
    badge: 'CORE',
    badgeType: 'noir',
    availability: 'in-stock',
    colors: ['Noir / White', 'Bone / Oxide'],
    allSizes: ['EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'],
    availableSizes: ['EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45'],
    specs: 'FULL-GRAIN LEATHER · PADDED COLLAR · STITCHED CUPSOLE',
    images: [
      './public/brand/studio/court-high.jpg',
      './public/brand/studio/aw01-obsidian.jpg',
      './public/brand/studio/bball-oxide.jpg'
    ],
    desc: 'Heritage basketball proportions refined through full-grain leather panels and a padded architectural ankle collar.',
    order: 6
  },
  {
    id: 'aw-trouser-07',
    sku: 'AW—007',
    name: 'Tailored Wide-Leg Cargo Trousers',
    category: 'clothing',
    subCategory: 'Trousers',
    edits: ['new', 'outerwear'],
    price: 215,
    badge: 'NEW',
    badgeType: 'oxide',
    availability: 'in-stock',
    colors: ['Slate', 'Noir'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
    specs: 'COTTON-NYLON RIPSTOP · CONCEALED POCKETS · CINCH HEMS',
    images: [
      './public/brand/studio/cargo-slate.jpg',
      './public/brand/studio/lookbook-01.jpg',
      './public/brand/studio/jeans-charcoal.jpg'
    ],
    desc: 'Relaxed wide-leg ripstop utility trousers with concealed bellow pockets and adjustable drawcord hems.',
    order: 7
  },
  {
    id: 'aw-lifestyle-08',
    sku: 'AW—008',
    name: 'Studio Monochrome Lifestyle Sneaker',
    category: 'sneakers',
    subCategory: 'Lifestyle',
    edits: ['sneakers'],
    price: 260,
    badge: '',
    badgeType: '',
    availability: 'in-stock',
    colors: ['Pure Bone', 'Warm Stone'],
    allSizes: ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43'],
    availableSizes: ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41'],
    specs: 'ITALIAN NUBUCK · TONAL STITCHING · CALFSKIN FOOTBED',
    images: [
      './public/brand/studio/lifestyle-bone.jpg',
      './public/brand/studio/runner-bone.jpg',
      './public/brand/studio/aw01-obsidian.jpg'
    ],
    desc: 'Minimalist everyday lifestyle sneaker built with supple nubuck leather and a cushioned leather footbed.',
    order: 8
  },
  {
    id: 'aw-sweatshirt-09',
    sku: 'AW—009',
    name: 'Architectural Crewneck Sweatshirt',
    category: 'clothing',
    subCategory: 'Sweatshirts',
    edits: ['essentials'],
    price: 155,
    badge: '',
    badgeType: '',
    availability: 'in-stock',
    colors: ['Bone', 'Noir'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
    specs: '480 GSM LOOPBACK COTTON · REINFORCED RIBS · FLATLOCK SEAMS',
    images: [
      './public/brand/studio/crewneck-bone.jpg',
      './public/brand/studio/hoodie-noir.jpg',
      './public/brand/studio/tee-bone.jpg'
    ],
    desc: 'Heavyweight loopback cotton crewneck finished with reinforced rib cuffs and clean minimal seaming.',
    order: 9
  },
  {
    id: 'aw-bball-10',
    sku: 'AW—010',
    name: 'AW-09 Oxide Basketball Sneaker',
    category: 'sneakers',
    subCategory: 'Basketball',
    edits: ['new', 'sneakers', 'limited'],
    price: 390,
    badge: 'LIMITED',
    badgeType: 'oxide',
    availability: 'limited',
    colors: ['Oxide / Noir', 'Bone / Noir'],
    allSizes: ['EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'],
    availableSizes: ['EU 42', 'EU 43', 'EU 44'],
    specs: 'SCULPTED MIDSOLE · COURT TRACTION · OXIDE ACCENT',
    images: [
      './public/brand/studio/bball-oxide.jpg',
      './public/brand/studio/court-high.jpg',
      './public/brand/studio/aw01-obsidian.jpg'
    ],
    desc: 'Court-ready silhouette featuring sculpted midsole sidewalls, multi-directional traction, and signature Oxide accents.',
    order: 10
  },
  {
    id: 'aw-jeans-11',
    sku: 'AW—011',
    name: 'Washed Selvedge Straight Jeans',
    category: 'clothing',
    subCategory: 'Jeans',
    edits: ['essentials', 'bestsellers'],
    price: 230,
    badge: '',
    badgeType: '',
    availability: 'in-stock',
    colors: ['Charcoal Wash', 'Vintage Indigo'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['S', 'M', 'L', 'XL'],
    specs: '14OZ JAPANESE SELVEDGE · STRAIGHT LEG · MATTE HARDWARE',
    images: [
      './public/brand/studio/jeans-charcoal.jpg',
      './public/brand/studio/cargo-slate.jpg',
      './public/brand/studio/lookbook-01.jpg'
    ],
    desc: '14oz Japanese selvedge denim cut with a relaxed straight leg, matte hardware, and subtle enzyme stone wash.',
    order: 11
  },
  {
    id: 'aw-tracksuit-12',
    sku: 'AW—012',
    name: 'Nylon Studio Tracksuit Set',
    category: 'clothing',
    subCategory: 'Tracksuits',
    edits: ['new', 'outerwear', 'limited'],
    price: 310,
    badge: 'LIMITED',
    badgeType: 'oxide',
    availability: 'limited',
    colors: ['Noir / Stone Piping', 'Bone'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['S', 'M', 'L'],
    specs: 'CRINKLED TECHNICAL NYLON · MESH LINING · ZIPPED ANKLES',
    images: [
      './public/brand/studio/tracksuit-noir.jpg',
      './public/brand/studio/bomber-noir.jpg',
      './public/brand/studio/lookbook-01.jpg'
    ],
    desc: 'Two-piece crinkled technical nylon tracksuit with mesh ventilation and zipped ankle cuffs.',
    order: 12
  },
  {
    id: 'aw-shorts-13',
    sku: 'AW—013',
    name: 'Heavy French Terry Studio Shorts',
    category: 'clothing',
    subCategory: 'Shorts',
    edits: ['essentials'],
    price: 110,
    badge: '',
    badgeType: '',
    availability: 'in-stock',
    colors: ['Noir', 'Bone', 'Stone'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
    specs: '460 GSM COTTON TERRY · DEEP WELT POCKETS · MATTE TIPS',
    images: [
      './public/brand/studio/shorts-noir.jpg',
      './public/brand/studio/hoodie-noir.jpg',
      './public/brand/studio/tee-bone.jpg'
    ],
    desc: 'Above-the-knee 460 GSM cotton terry shorts featuring deep welt pockets and elongated matte-tipped drawstrings.',
    order: 13
  },
  {
    id: 'aw-casual-14',
    sku: 'AW—014',
    name: 'Archive Suede Casual Sneaker',
    category: 'sneakers',
    subCategory: 'Casual',
    edits: ['sneakers'],
    price: 275,
    badge: 'SOLD OUT',
    badgeType: 'stone',
    availability: 'sold-out',
    colors: ['Warm Stone'],
    allSizes: ['EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42'],
    availableSizes: [],
    specs: 'ITALIAN SUEDE · VULCANIZED SOLE · ARCHIVE RUN',
    images: [
      './public/brand/studio/lifestyle-bone.jpg',
      './public/brand/studio/aw01-obsidian.jpg',
      './public/brand/studio/runner-bone.jpg'
    ],
    desc: 'Low-profile Italian suede casual footwear with gum-toned outsole. Archive run currently sold out.',
    order: 14
  }
];

const CART_STORAGE_KEY = 'aether_wears_cart_v2';
const PROMO_STORAGE_KEY = 'aether_wears_promo_v1';

const state = {
  category: 'all',
  subCategory: 'all',
  size: 'all',
  priceRange: 'all',
  availability: 'all',
  sort: 'featured',
  newOnly: false,
  limitedOnly: false,
  bestsellerOnly: false,
  activeEdit: null,
  search: '',
  cart: loadStorage(CART_STORAGE_KEY, []),
  promoCode: loadStorage(PROMO_STORAGE_KEY, null),
  modalProduct: null,
  modalColor: null,
  modalSize: null,
  modalQty: 1,
  lastFocusedEl: null,
  currentOrderRef: null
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
    // ignore
  }
}

function fmt(amount) {
  return `${STORE_CONFIG.currencySymbol}${Number(amount).toLocaleString()}`;
}

// DOM Elements
const lookbookStack = document.getElementById('lookbookStack');
const productGrid = document.getElementById('productGrid');
const emptyCatalogue = document.getElementById('emptyCatalogue');
const resultCount = document.getElementById('resultCount');
const searchInput = document.getElementById('searchInput');
const sortSelect = document.getElementById('sortSelect');
const subCategorySelect = document.getElementById('subCategorySelect');
const sizeFilterSelect = document.getElementById('sizeFilterSelect');
const priceFilterSelect = document.getElementById('priceFilterSelect');
const availabilitySelect = document.getElementById('availabilitySelect');
const clearFiltersBtn = document.getElementById('clearFiltersBtn');
const emptyResetBtn = document.getElementById('emptyResetBtn');
const mobileFilterToggle = document.getElementById('mobileFilterToggle');
const filterPanel = document.getElementById('filterPanel');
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
const modalQtyDec = document.getElementById('modalQtyDec');
const modalQtyInc = document.getElementById('modalQtyInc');
const modalQtyVal = document.getElementById('modalQtyVal');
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
const promoForm = document.getElementById('promoForm');
const promoInput = document.getElementById('promoInput');
const promoFeedback = document.getElementById('promoFeedback');
const summaryQty = document.getElementById('summaryQty');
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

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

if (directWhatsappBtn) {
  const helloMsg = encodeURIComponent(`Hello ${STORE_CONFIG.brandName}, I would like sizing or availability assistance.`);
  directWhatsappBtn.href = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${helloMsg}`;
}

function getAvailabilityLabel(avail) {
  if (avail === 'limited') return { text: 'Limited', cls: 'limited' };
  if (avail === 'sold-out') return { text: 'Sold Out', cls: 'sold-out' };
  return { text: 'In Stock', cls: 'in-stock' };
}

// Reusable Product Card with 1-Click Hover Size Matrix
function buildProductCardHTML(p) {
  const avail = getAvailabilityLabel(p.availability);
  const isSoldOut = p.availability === 'sold-out';
  const badgeCls = p.badgeType === 'oxide' ? 'badge-oxide' : p.badgeType === 'stone' ? 'badge-stone' : '';
  const secondImg = p.images[1]
    ? `<img src="${p.images[1]}" alt="" class="img-secondary" loading="lazy" aria-hidden="true" />`
    : '';

  const sizeButtons = isSoldOut
    ? `<span class="quick-size-label">Archive Run — Sold Out</span>`
    : `
      <span class="quick-size-label">Quick Add Size</span>
      <div class="quick-size-list">
        ${p.allSizes
          .map((sz) => {
            const ok = p.availableSizes.includes(sz);
            const shortLabel = sz.replace('EU ', '');
            return `<button type="button" class="qs-btn" data-quick-add-id="${p.id}" data-quick-add-size="${sz}" ${ok ? '' : 'disabled'} aria-label="Add ${p.name} size ${sz}">${shortLabel}</button>`;
          })
          .join('')}
      </div>
    `;

  return `
    <article class="product-card" data-product-id="${p.id}">
      <div class="product-media" data-open-detail="${p.id}">
        <img src="${p.images[0]}" alt="${p.name} — AETHER WEARS" loading="lazy" />
        ${secondImg}
        ${p.badge ? `<span class="p-badge ${badgeCls}">${p.badge}</span>` : ''}
        <div class="quick-size-bar">${sizeButtons}</div>
      </div>
      <div class="product-meta-line">
        <span>${p.subCategory}</span>
        <span class="avail-dot ${avail.cls}">${avail.text}</span>
      </div>
      <button type="button" class="product-title-btn" data-open-detail="${p.id}">${p.name}</button>
      <div class="product-bottom-row">
        <span class="product-price">${fmt(p.price)}</span>
        <span class="product-sku">${p.sku}</span>
      </div>
    </article>
  `;
}

// Render Sticky Shop-the-Look Editorial Stack
function renderLookbookStack() {
  const featured = PRODUCTS.filter((p) => p.lookbook);
  lookbookStack.innerHTML = featured.map(buildProductCardHTML).join('');
}

// Dynamic Filters & Sorting
function syncFilterOptions() {
  const subs =
    state.category === 'clothing'
      ? CLOTHING_SUBS
      : state.category === 'sneakers'
      ? SNEAKER_SUBS
      : [...CLOTHING_SUBS, ...SNEAKER_SUBS];

  const prevSub = state.subCategory;
  subCategorySelect.innerHTML =
    `<option value="all">All Styles</option>` + subs.map((s) => `<option value="${s}">${s}</option>`).join('');
  state.subCategory = subs.includes(prevSub) ? prevSub : 'all';
  subCategorySelect.value = state.subCategory;

  const sizes =
    state.category === 'clothing'
      ? CLOTHING_SIZES
      : state.category === 'sneakers'
      ? SNEAKER_SIZES
      : [...CLOTHING_SIZES, ...SNEAKER_SIZES];

  const prevSize = state.size;
  sizeFilterSelect.innerHTML =
    `<option value="all">All Sizes</option>` + sizes.map((sz) => `<option value="${sz}">${sz}</option>`).join('');
  state.size = sizes.includes(prevSize) ? prevSize : 'all';
  sizeFilterSelect.value = state.size;
}

function updateActiveFilterBadge() {
  let count = 0;
  if (state.category !== 'all') count++;
  if (state.subCategory !== 'all') count++;
  if (state.size !== 'all') count++;
  if (state.priceRange !== 'all') count++;
  if (state.availability !== 'all') count++;
  if (state.newOnly) count++;
  if (state.limitedOnly) count++;
  if (state.bestsellerOnly) count++;
  if (state.activeEdit) count++;
  activeFilterCount.textContent = String(count);
  activeFilterCount.hidden = count === 0;
}

function getFilteredProducts() {
  const list = PRODUCTS.filter((p) => {
    if (state.category !== 'all' && p.category !== state.category) return false;
    if (state.subCategory !== 'all' && p.subCategory !== state.subCategory) return false;
    if (state.size !== 'all' && !p.availableSizes.includes(state.size)) return false;

    if (state.priceRange !== 'all') {
      const [min, max] = state.priceRange.split('-').map(Number);
      if (p.price < min || p.price > max) return false;
    }

    if (state.availability === 'in-stock' && p.availability === 'sold-out') return false;
    if (state.availability === 'limited' && p.availability !== 'limited') return false;

    if (state.newOnly && !p.edits.includes('new')) return false;
    if (state.limitedOnly && !p.edits.includes('limited')) return false;
    if (state.bestsellerOnly && !p.edits.includes('bestsellers')) return false;
    if (state.activeEdit && !p.edits.includes(state.activeEdit)) return false;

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
  const matches = getFilteredProducts();
  resultCount.textContent = `${matches.length} ${matches.length === 1 ? 'piece' : 'pieces'}`;

  if (!matches.length) {
    productGrid.innerHTML = '';
    emptyCatalogue.hidden = false;
    return;
  }

  emptyCatalogue.hidden = true;
  productGrid.innerHTML = matches.map(buildProductCardHTML).join('');
}

function resetAllFilters() {
  state.category = 'all';
  state.subCategory = 'all';
  state.size = 'all';
  state.priceRange = 'all';
  state.availability = 'all';
  state.sort = 'featured';
  state.newOnly = false;
  state.limitedOnly = false;
  state.bestsellerOnly = false;
  state.activeEdit = null;
  state.search = '';

  searchInput.value = '';
  sortSelect.value = 'featured';
  priceFilterSelect.value = 'all';
  availabilitySelect.value = 'all';
  document.querySelectorAll('#primaryCategoryBar .tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.cat === 'all');
  });
  document.querySelectorAll('.chip-toggle').forEach((c) => c.classList.remove('active'));
  syncFilterOptions();
  renderCatalogue();
}

function applyCategoryTab(cat) {
  state.category = cat;
  document.querySelectorAll('#primaryCategoryBar .tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.cat === cat);
  });
  syncFilterOptions();
  renderCatalogue();
}

function applyDepartmentOrEdit(key) {
  resetAllFilters();
  if (key === 'sneakers' || key === 'clothing') {
    applyCategoryTab(key);
  } else if (key === 'limited') {
    state.limitedOnly = true;
    document.getElementById('toggleLimited').classList.add('active');
    renderCatalogue();
  } else if (key === 'new') {
    state.newOnly = true;
    document.getElementById('toggleNew').classList.add('active');
    renderCatalogue();
  } else if (key === 'outerwear' || key === 'essentials') {
    state.activeEdit = key;
    const chip = document.querySelector(`.chip-toggle[data-edit="${key}"]`);
    if (chip) chip.classList.add('active');
    renderCatalogue();
  }
  document.getElementById('shop').scrollIntoView({ behavior: 'smooth' });
}

// Delegated Card Clicks (1-Click Quick Size Add + Open Detail Modal)
function handleCardContainerClick(e) {
  const qsBtn = e.target.closest('[data-quick-add-id]');
  if (qsBtn) {
    e.stopPropagation();
    if (qsBtn.disabled) return;
    const product = PRODUCTS.find((p) => p.id === qsBtn.dataset.quickAddId);
    if (!product) return;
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
lookbookStack.addEventListener('click', handleCardContainerClick);

// Mobile Filter Accordion
mobileFilterToggle.addEventListener('click', () => {
  const isOpen = filterPanel.classList.toggle('is-open');
  mobileFilterToggle.setAttribute('aria-expanded', String(isOpen));
});

// Filter & Sort Events
document.querySelectorAll('#primaryCategoryBar .tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyCategoryTab(btn.dataset.cat));
});

subCategorySelect.addEventListener('change', (e) => { state.subCategory = e.target.value; renderCatalogue(); });
sizeFilterSelect.addEventListener('change', (e) => { state.size = e.target.value; renderCatalogue(); });
priceFilterSelect.addEventListener('change', (e) => { state.priceRange = e.target.value; renderCatalogue(); });
availabilitySelect.addEventListener('change', (e) => { state.availability = e.target.value; renderCatalogue(); });
sortSelect.addEventListener('change', (e) => { state.sort = e.target.value; renderCatalogue(); });
searchInput.addEventListener('input', (e) => { state.search = e.target.value; renderCatalogue(); });

document.querySelectorAll('.chip-toggle[data-flag]').forEach((chip) => {
  chip.addEventListener('click', () => {
    const flag = chip.dataset.flag;
    state[flag] = !state[flag];
    chip.classList.toggle('active', state[flag]);
    renderCatalogue();
  });
});

document.querySelectorAll('.chip-toggle[data-edit]').forEach((chip) => {
  chip.addEventListener('click', () => {
    const edit = chip.dataset.edit;
    const next = state.activeEdit === edit ? null : edit;
    state.activeEdit = next;
    document.querySelectorAll('.chip-toggle[data-edit]').forEach((c) => {
      c.classList.toggle('active', c.dataset.edit === next);
    });
    renderCatalogue();
  });
});

clearFiltersBtn.addEventListener('click', resetAllFilters);
emptyResetBtn.addEventListener('click', resetAllFilters);

document.querySelectorAll('[data-nav-action]').forEach((el) => {
  el.addEventListener('click', () => {
    const act = el.dataset.navAction;
    if (act === 'all') resetAllFilters();
    else applyDepartmentOrEdit(act);
  });
});

document.querySelectorAll('[data-collection]').forEach((el) => {
  el.addEventListener('click', () => applyDepartmentOrEdit(el.dataset.collection));
});

const pillarItems = document.querySelectorAll('.pillar-item');
pillarItems.forEach((item) => {
  item.addEventListener('mouseenter', () => {
    pillarItems.forEach((p) => p.classList.toggle('active', p === item));
  });
  item.addEventListener('click', () => {
    pillarItems.forEach((p) => p.classList.toggle('active', p === item));
    applyDepartmentOrEdit(item.dataset.pillarAction);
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
    else applyDepartmentOrEdit(act);
  });
});

// Product Quick-View Modal
function openProductDetail(productId) {
  const product = PRODUCTS.find((p) => p.id === productId);
  if (!product) return;

  if (productModal.hidden) state.lastFocusedEl = document.activeElement;
  state.modalProduct = product;
  state.modalColor = product.colors[0];
  state.modalSize = null;
  state.modalQty = 1;

  modalMainImg.src = product.images[0];
  modalMainImg.alt = `${product.name} — AETHER WEARS`;

  modalThumbs.innerHTML = product.images
    .map(
      (src, i) => `
      <button type="button" class="modal-thumb ${i === 0 ? 'active' : ''}" data-thumb-src="${src}" aria-label="View angle ${i + 1}">
        <img src="${src}" alt="${product.name} view ${i + 1}" />
      </button>
    `
    )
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
    .map((c) => `<button type="button" class="color-pill ${c === state.modalColor ? 'active' : ''}" data-color="${c}">${c}</button>`)
    .join('');

  sizeSystemLabel.textContent = product.category === 'sneakers' ? 'EU 36–46' : 'XS–XXL';
  sizeErrorMsg.hidden = true;

  modalSizeOptions.innerHTML = product.allSizes
    .map((sz) => {
      const isAvail = product.availableSizes.includes(sz);
      return `<button type="button" class="size-opt" data-size="${sz}" ${isAvail ? '' : 'disabled'}>${sz}</button>`;
    })
    .join('');

  modalQtyVal.textContent = '1';
  const isSoldOut = product.availability === 'sold-out';
  modalAddBtn.disabled = isSoldOut;
  modalAddBtn.textContent = isSoldOut ? 'Sold Out' : 'Add to Bag';

  const related = PRODUCTS.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 3);
  modalRelatedGrid.innerHTML = related
    .map(
      (r) => `
      <button type="button" class="related-card" data-related-id="${r.id}">
        <img src="${r.images[0]}" alt="${r.name}" loading="lazy" />
        <span>${r.name}</span>
        <strong>${fmt(r.price)}</strong>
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
  modalMainImg.src = btn.dataset.thumbSrc;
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

modalQtyDec.addEventListener('click', () => {
  if (state.modalQty > 1) {
    state.modalQty -= 1;
    modalQtyVal.textContent = String(state.modalQty);
  }
});

modalQtyInc.addEventListener('click', () => {
  state.modalQty += 1;
  modalQtyVal.textContent = String(state.modalQty);
});

modalAddBtn.addEventListener('click', () => {
  if (!state.modalProduct || state.modalProduct.availability === 'sold-out') return;
  if (!state.modalSize) {
    sizeErrorMsg.hidden = false;
    return;
  }
  addToCart(state.modalProduct, state.modalSize, state.modalColor, state.modalQty);
  closeProductDetail();
  openBag();
});

modalCloseBtn.addEventListener('click', closeProductDetail);
productModal.addEventListener('click', (e) => { if (e.target === productModal) closeProductDetail(); });

// Shopping Bag, Promo Codes & Order Review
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
      unitPrice: product.price,
      image: product.images[0],
      qty
    });
  }
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();
  showToast(`Added ${product.name} (${size}) to bag.`);
}

function updateCartQty(key, delta) {
  const item = state.cart.find((i) => i.key === key);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) state.cart = state.cart.filter((i) => i.key !== key);
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();
}

function removeCartItem(key) {
  state.cart = state.cart.filter((i) => i.key !== key);
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();
}

function calculateTotals() {
  const totalQty = state.cart.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = state.cart.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
  const promoObj = state.promoCode ? STORE_CONFIG.promoCodes[state.promoCode] : null;
  const discount = promoObj ? Math.round(subtotal * promoObj.rate) : 0;
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const freeDelivery = subtotal === 0 || discountedSubtotal >= STORE_CONFIG.freeDeliveryThreshold;
  const delivery = subtotal === 0 ? 0 : freeDelivery ? 0 : STORE_CONFIG.deliveryFee;
  const total = discountedSubtotal + delivery;
  return { totalQty, subtotal, discount, freeDelivery, delivery, total };
}

function renderCart() {
  const { totalQty, subtotal, discount, freeDelivery, delivery, total } = calculateTotals();

  bagCount.textContent = String(totalQty);
  bagHeaderCount.textContent = `${totalQty} ${totalQty === 1 ? 'item' : 'items'}`;

  const progress = Math.min(100, Math.round(((subtotal - discount) / STORE_CONFIG.freeDeliveryThreshold) * 100));
  deliveryFill.style.width = `${Math.max(0, progress)}%`;
  if (subtotal === 0) {
    deliveryNote.textContent = `Complimentary express delivery over ${fmt(STORE_CONFIG.freeDeliveryThreshold)}.`;
  } else if (freeDelivery) {
    deliveryNote.textContent = 'Complimentary express delivery unlocked.';
  } else {
    deliveryNote.textContent = `Add ${fmt(STORE_CONFIG.freeDeliveryThreshold - (subtotal - discount))} more for complimentary delivery.`;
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
      .map(
        (item) => `
        <div class="bag-item">
          <img src="${item.image}" alt="${item.name}" />
          <div>
            <div class="bag-item-top">
              <span>${item.name}</span>
              <strong class="mono-val">${fmt(item.unitPrice * item.qty)}</strong>
            </div>
            <p class="bag-item-variant">${item.size} &middot; ${item.color}</p>
            <p class="bag-item-unit">${fmt(item.unitPrice)} each</p>
            <div class="bag-item-controls">
              <div class="mini-qty">
                <button type="button" data-dec="${item.key}" aria-label="Decrease quantity">&minus;</button>
                <span>${item.qty}</span>
                <button type="button" data-inc="${item.key}" aria-label="Increase quantity">+</button>
              </div>
              <button type="button" class="remove-item-btn" data-rem="${item.key}">Remove</button>
            </div>
          </div>
        </div>
      `
      )
      .join('');
  }

  summaryQty.textContent = String(totalQty);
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

function renderOrderReview() {
  const { totalQty, subtotal, discount, freeDelivery, delivery, total } = calculateTotals();
  state.currentOrderRef = `AW-DEMO-${Math.floor(1000 + Math.random() * 9000)}`;
  reviewOrderRef.textContent = state.currentOrderRef;

  reviewItemsList.innerHTML = state.cart
    .map(
      (item) => `
      <div class="review-line">
        <div>
          <strong>${item.qty}&times; ${item.name}</strong>
          <p class="review-line-meta">${item.size} &middot; ${item.color}</p>
        </div>
        <span class="mono-val">${fmt(item.unitPrice * item.qty)}</span>
      </div>
    `
    )
    .join('');

  reviewTotalsBlock.innerHTML = `
    <div class="summary-line"><span>Items (${totalQty})</span><span class="mono-val">${fmt(subtotal)}</span></div>
    ${discount > 0 ? `<div class="summary-line"><span>Promo (${state.promoCode})</span><span class="mono-val discount-val">-${fmt(discount)}</span></div>` : ''}
    <div class="summary-line"><span>Delivery</span><span class="mono-val">${freeDelivery ? 'Complimentary' : fmt(delivery)}</span></div>
    <div class="summary-line summary-total"><span>Total</span><span class="mono-val">${fmt(total)}</span></div>
  `;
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
  saveStorage(CART_STORAGE_KEY, state.cart);
  renderCart();
  showToast('Bag cleared.');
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
  saveStorage(PROMO_STORAGE_KEY, code);
  promoInput.value = '';
  promoFeedback.textContent = `Applied ${code} — ${match.label}.`;
  promoFeedback.className = 'promo-feedback is-success';
  renderCart();
});

removePromoBtn.addEventListener('click', () => {
  state.promoCode = null;
  saveStorage(PROMO_STORAGE_KEY, null);
  promoFeedback.textContent = '';
  renderCart();
});

reviewOrderBtn.addEventListener('click', () => { if (state.cart.length) showBagView('review'); });
backToBagBtn.addEventListener('click', () => showBagView('cart'));

function buildOrderSummaryText() {
  const { totalQty, subtotal, discount, freeDelivery, delivery, total } = calculateTotals();
  const lines = [
    `Hello ${STORE_CONFIG.brandName}, I would like to place an order.`,
    `Reference: ${state.currentOrderRef || 'AW-DEMO'}`,
    '',
    'ORDER SUMMARY',
    ''
  ];

  state.cart.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.name}`);
    lines.push(`   Size: ${item.size} | Colour: ${item.color}`);
    lines.push(`   Qty: ${item.qty} x ${fmt(item.unitPrice)} = ${fmt(item.unitPrice * item.qty)}`);
    lines.push('');
  });

  lines.push(`Total Items: ${totalQty}`);
  lines.push(`Subtotal: ${fmt(subtotal)}`);
  if (discount > 0 && state.promoCode) lines.push(`Promo (${state.promoCode}): -${fmt(discount)}`);
  lines.push(`Delivery: ${freeDelivery ? 'Complimentary' : fmt(delivery)}`);
  lines.push(`ORDER TOTAL: ${fmt(total)}`);
  return lines.join('\n');
}

whatsappCheckoutBtn.addEventListener('click', () => {
  if (!state.cart.length) return;
  const waUrl = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(buildOrderSummaryText())}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
  showToast('Opening WhatsApp with your formatted order summary.');
});

copyOrderBtn.addEventListener('click', async () => {
  if (!state.cart.length) return;
  try {
    await navigator.clipboard.writeText(buildOrderSummaryText());
    showToast('Order summary copied to clipboard.');
  } catch {
    showToast('Unable to access clipboard.');
  }
});

newsletterForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const email = newsletterEmail.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    newsletterStatus.textContent = 'Enter a valid email address.';
    newsletterStatus.className = 'newsletter-status is-error';
    newsletterEmail.focus();
    return;
  }
  newsletterStatus.textContent = `Registered — ${email} added to private drop list (demo).`;
  newsletterStatus.className = 'newsletter-status is-success';
  newsletterEmail.value = '';
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!productModal.hidden) closeProductDetail();
    if (!bagBackdrop.hidden) closeBag();
    if (!mobileDrawer.hidden) closeMobileDrawer();
  }
});

// Load Live Products from Supabase (falls back gracefully to built-in studio archive)
function mapSupabaseProduct(row, idx) {
  return {
    id: row.id,
    sku: row.sku || `AW—${String(idx + 1).padStart(3, '0')}`,
    name: row.name,
    category: row.category,
    subCategory: row.sub_category || (row.category === 'sneakers' ? 'Low-top' : 'T-shirts'),
    edits: Array.isArray(row.edits) ? row.edits : [],
    lookbook: Boolean(row.lookbook),
    price: Number(row.price) || 0,
    badge: row.badge || '',
    badgeType: row.badge_type || '',
    availability: row.availability || 'in-stock',
    colors: Array.isArray(row.colors) && row.colors.length ? row.colors : ['Noir'],
    allSizes: Array.isArray(row.all_sizes) && row.all_sizes.length
      ? row.all_sizes
      : (row.category === 'sneakers' ? SNEAKER_SIZES.slice(2, 10) : CLOTHING_SIZES),
    availableSizes: Array.isArray(row.available_sizes) ? row.available_sizes : [],
    specs: row.specs || '',
    images: Array.isArray(row.images) && row.images.length ? row.images : ['./public/brand/studio/aw01-obsidian.jpg'],
    desc: row.description || '',
    order: typeof row.sort_order === 'number' ? row.sort_order : idx + 1
  };
}

async function syncLiveProductsFromSupabase() {
  const cfg = window.AETHER_SUPABASE;
  if (!cfg || !cfg.url || !cfg.publishableKey) return;
  try {
    const endpoint = `${cfg.url}/rest/v1/${cfg.table}?select=*&order=sort_order.asc,created_at.desc`;
    const res = await fetch(endpoint, {
      headers: {
        apikey: cfg.publishableKey,
        Accept: 'application/json'
      }
    });
    if (!res.ok) return;
    const rows = await res.json();
    if (Array.isArray(rows) && rows.length > 0) {
      PRODUCTS = rows.map(mapSupabaseProduct);
      renderLookbookStack();
      syncFilterOptions();
      renderCatalogue();
    }
  } catch {
    // Fallback to built-in studio archive silently
  }
}

// Expose built-in starter catalogue for optional 1-click seeding in admin.html
window.AETHER_DEFAULT_PRODUCTS = PRODUCTS;

// Initialise Flagship
renderLookbookStack();
syncFilterOptions();
renderCatalogue();
renderCart();
syncLiveProductsFromSupabase();
