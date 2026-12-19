/* ==========================================================================
   AETHER WEARS — Storefront Logic, Cumulative Filters, Cart & WhatsApp Checkout
   ========================================================================== */

const STORE_CONFIG = {
  brandName: 'AETHER WEARS',
  // Replace with your live WhatsApp Business number (international format, digits only, e.g. '2348012345678')
  whatsappNumber: '2348000000000',
  currencySymbol: '$',
  freeDeliveryThreshold: 250,
  deliveryFee: 18
};

const CLOTHING_SUBS = ['T-shirts', 'Hoodies', 'Sweatshirts', 'Jeans', 'Trousers', 'Shorts', 'Jackets', 'Tracksuits'];
const SNEAKER_SUBS = ['Lifestyle', 'Running', 'Basketball', 'Casual', 'High-top', 'Low-top'];
const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SNEAKER_SIZES = ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'];

const PRODUCTS = [
  {
    id: 'aw-low-01',
    name: 'AW-01 Obsidian Low-Top',
    category: 'sneakers',
    subCategory: 'Low-top',
    edits: ['new', 'trending-sneakers', 'mens', 'womens', 'streetwear', 'bestsellers'],
    price: 320,
    badge: 'NEW',
    badgeType: 'oxide',
    availability: 'in-stock',
    colors: ['Noir / Bone', 'Triple Bone', 'Stone Grey'],
    allSizes: ['EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45'],
    availableSizes: ['EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'],
    featured: true,
    images: [
      'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=1100&q=85',
      'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=1100&q=85',
      'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=1100&q=85'
    ],
    desc: 'Architectural low-top sneaker crafted with matte tonal paneling, sculpted cupsole, and subtle AW monogram heel detailing.'
  },
  {
    id: 'aw-hoodie-02',
    name: 'Heavyweight Boxy Hoodie',
    category: 'clothing',
    subCategory: 'Hoodies',
    edits: ['new', 'mens', 'womens', 'streetwear', 'bestsellers'],
    price: 185,
    badge: 'BESTSELLER',
    badgeType: 'noir',
    availability: 'in-stock',
    colors: ['Noir', 'Bone', 'Oxide Wash'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['S', 'M', 'L', 'XL'],
    images: [
      'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1578768079052-aa76e52ff62e?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=85'
    ],
    desc: '520 GSM brushed organic fleece hoodie cut in a structured dropped-shoulder silhouette with double-lined hood.'
  },
  {
    id: 'aw-runner-03',
    name: 'Aether Bone Runner',
    category: 'sneakers',
    subCategory: 'Running',
    edits: ['new', 'trending-sneakers', 'mens', 'womens', 'streetwear'],
    price: 295,
    badge: 'LIMITED STOCK',
    badgeType: 'oxide',
    availability: 'limited',
    colors: ['Bone / Stone', 'Noir Carbon'],
    allSizes: ['EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'],
    availableSizes: ['EU 40', 'EU 41', 'EU 43'],
    images: [
      'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Lightweight technical runner pairing breathable mesh, brushed suede overlays, and dual-density street cushioning.'
  },
  {
    id: 'aw-jacket-04',
    name: 'Cropped Technical Bomber Jacket',
    category: 'clothing',
    subCategory: 'Jackets',
    edits: ['new', 'mens', 'streetwear'],
    price: 360,
    badge: 'NEW',
    badgeType: 'oxide',
    availability: 'in-stock',
    colors: ['Noir', 'Stone'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['S', 'M', 'L', 'XL', 'XXL'],
    images: [
      'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Water-repellent Japanese nylon twill jacket with articulated sleeves, matte two-way zip, and concealed welt pockets.'
  },
  {
    id: 'aw-tee-05',
    name: 'AW Monogram Heavyweight T-Shirt',
    category: 'clothing',
    subCategory: 'T-shirts',
    edits: ['mens', 'womens', 'streetwear', 'bestsellers'],
    price: 85,
    badge: 'BESTSELLER',
    badgeType: 'noir',
    availability: 'in-stock',
    colors: ['Bone', 'Noir', 'Oxide'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    images: [
      'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=900&q=85'
    ],
    desc: '310 GSM combed cotton jersey T-shirt with structured mock rib collar and tonal AW monogram woven detail.'
  },
  {
    id: 'aw-court-06',
    name: 'Aether Court High-Top',
    category: 'sneakers',
    subCategory: 'High-top',
    edits: ['trending-sneakers', 'mens', 'streetwear', 'bestsellers'],
    price: 345,
    badge: 'BESTSELLER',
    badgeType: 'noir',
    availability: 'in-stock',
    colors: ['Noir / White', 'Bone / Oxide'],
    allSizes: ['EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'],
    availableSizes: ['EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45'],
    images: [
      'https://images.unsplash.com/photo-1560769629-975ec94e6a86?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Heritage basketball proportions refined through full-grain leather panels and a padded architectural ankle collar.'
  },
  {
    id: 'aw-trouser-07',
    name: 'Tailored Wide-Leg Cargo Trousers',
    category: 'clothing',
    subCategory: 'Trousers',
    edits: ['new', 'mens', 'womens', 'streetwear'],
    price: 215,
    badge: 'NEW',
    badgeType: 'oxide',
    availability: 'in-stock',
    colors: ['Noir', 'Stone'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
    images: [
      'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Relaxed wide-leg ripstop utility trousers with concealed bellow pockets and adjustable drawcord hems for clean sneaker stacking.'
  },
  {
    id: 'aw-lifestyle-08',
    name: 'Studio Monochrome Lifestyle Sneaker',
    category: 'sneakers',
    subCategory: 'Lifestyle',
    edits: ['trending-sneakers', 'womens', 'mens'],
    price: 260,
    badge: '',
    badgeType: '',
    availability: 'in-stock',
    colors: ['Pure Bone', 'Warm Stone'],
    allSizes: ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43'],
    availableSizes: ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41'],
    images: [
      'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Minimalist everyday lifestyle sneaker built with supple nubuck leather, tonal stitching, and cushioned leather footbed.'
  },
  {
    id: 'aw-sweatshirt-09',
    name: 'Architectural Crewneck Sweatshirt',
    category: 'clothing',
    subCategory: 'Sweatshirts',
    edits: ['womens', 'mens', 'streetwear'],
    price: 155,
    badge: '',
    badgeType: '',
    availability: 'in-stock',
    colors: ['Bone', 'Noir'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
    images: [
      'https://images.unsplash.com/photo-1578768079052-aa76e52ff62e?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Heavyweight loopback cotton crewneck finished with reinforced rib cuffs and clean minimal seaming.'
  },
  {
    id: 'aw-bball-10',
    name: 'AW-09 Oxide Basketball Sneaker',
    category: 'sneakers',
    subCategory: 'Basketball',
    edits: ['new', 'trending-sneakers', 'mens', 'streetwear'],
    price: 390,
    badge: 'LIMITED STOCK',
    badgeType: 'oxide',
    availability: 'limited',
    colors: ['Oxide / Noir', 'Bone / Noir'],
    allSizes: ['EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'],
    availableSizes: ['EU 42', 'EU 43', 'EU 44'],
    images: [
      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1560769629-975ec94e6a86?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Court-ready silhouette featuring sculpted midsole sidewalls, multi-directional traction, and signature Oxide accents.'
  },
  {
    id: 'aw-jeans-11',
    name: 'Washed Selvedge Straight Jeans',
    category: 'clothing',
    subCategory: 'Jeans',
    edits: ['mens', 'womens', 'bestsellers'],
    price: 230,
    badge: '',
    badgeType: '',
    availability: 'in-stock',
    colors: ['Charcoal Wash', 'Vintage Indigo'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['S', 'M', 'L', 'XL'],
    images: [
      'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1552374196-1ab2a1c593e8?auto=format&fit=crop&w=900&q=85'
    ],
    desc: '14oz Japanese selvedge denim cut with a relaxed straight leg, matte hardware, and subtle enzyme stone wash.'
  },
  {
    id: 'aw-tracksuit-12',
    name: 'Nylon Studio Tracksuit Set',
    category: 'clothing',
    subCategory: 'Tracksuits',
    edits: ['new', 'mens', 'womens', 'streetwear'],
    price: 310,
    badge: 'LIMITED STOCK',
    badgeType: 'oxide',
    availability: 'limited',
    colors: ['Noir / Stone Piping', 'Bone'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['S', 'M', 'L'],
    images: [
      'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1523398002811-999ca8dec234?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Two-piece crinkled technical nylon tracksuit with mesh ventilation, tonal AW chest embroidery, and zipped ankle cuffs.'
  },
  {
    id: 'aw-shorts-13',
    name: 'Heavy French Terry Studio Shorts',
    category: 'clothing',
    subCategory: 'Shorts',
    edits: ['mens', 'womens', 'streetwear'],
    price: 110,
    badge: '',
    badgeType: '',
    availability: 'in-stock',
    colors: ['Noir', 'Bone', 'Stone'],
    allSizes: CLOTHING_SIZES,
    availableSizes: ['XS', 'S', 'M', 'L', 'XL'],
    images: [
      'https://images.unsplash.com/photo-1591195853828-11db59a44f6b?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Above-the-knee 460 GSM cotton terry shorts featuring deep welt pockets and elongated matte-tipped drawstrings.'
  },
  {
    id: 'aw-casual-14',
    name: 'Archive Suede Casual Sneaker',
    category: 'sneakers',
    subCategory: 'Casual',
    edits: ['womens', 'mens'],
    price: 275,
    badge: 'SOLD OUT',
    badgeType: 'stone',
    availability: 'sold-out',
    colors: ['Warm Stone'],
    allSizes: ['EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42'],
    availableSizes: [],
    images: [
      'https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=900&q=85',
      'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=900&q=85'
    ],
    desc: 'Low-profile Italian suede casual footwear with gum-toned outsole. Archive run currently sold out.'
  }
];

const CART_STORAGE_KEY = 'aether_wears_cart_v2';

const state = {
  category: 'all',
  subCategory: 'all',
  size: 'all',
  priceRange: 'all',
  availability: 'all',
  newOnly: false,
  bestsellerOnly: false,
  activeEdit: null,
  search: '',
  cart: loadCart(),
  modalProduct: null,
  modalColor: null,
  modalSize: null,
  modalQty: 1
};

function loadCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
  } catch {
    // ignore storage errors
  }
}

function fmt(amount) {
  return `${STORE_CONFIG.currencySymbol}${Number(amount).toLocaleString()}`;
}

// DOM Elements
const productGrid = document.getElementById('productGrid');
const emptyCatalogue = document.getElementById('emptyCatalogue');
const resultCount = document.getElementById('resultCount');
const searchInput = document.getElementById('searchInput');
const subCategorySelect = document.getElementById('subCategorySelect');
const sizeFilterSelect = document.getElementById('sizeFilterSelect');
const priceFilterSelect = document.getElementById('priceFilterSelect');
const availabilitySelect = document.getElementById('availabilitySelect');
const clearFiltersBtn = document.getElementById('clearFiltersBtn');
const emptyResetBtn = document.getElementById('emptyResetBtn');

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
const modalColorOptions = document.getElementById('modalColorOptions');
const selectedColorLabel = document.getElementById('selectedColorLabel');
const modalSizeOptions = document.getElementById('modalSizeOptions');
const sizeSystemLabel = document.getElementById('sizeSystemLabel');
const sizeErrorMsg = document.getElementById('sizeErrorMsg');
const modalQtyDec = document.getElementById('modalQtyDec');
const modalQtyInc = document.getElementById('modalQtyInc');
const modalQtyVal = document.getElementById('modalQtyVal');
const modalAddBtn = document.getElementById('modalAddBtn');

const bagTriggerBtn = document.getElementById('bagTriggerBtn');
const bagBackdrop = document.getElementById('bagBackdrop');
const bagCloseBtn = document.getElementById('bagCloseBtn');
const bagCount = document.getElementById('bagCount');
const bagHeaderCount = document.getElementById('bagHeaderCount');
const bagItemsContainer = document.getElementById('bagItemsContainer');
const deliveryNote = document.getElementById('deliveryNote');
const deliveryFill = document.getElementById('deliveryFill');
const summaryQty = document.getElementById('summaryQty');
const summarySubtotal = document.getElementById('summarySubtotal');
const summaryDelivery = document.getElementById('summaryDelivery');
const summaryTotal = document.getElementById('summaryTotal');
const whatsappCheckoutBtn = document.getElementById('whatsappCheckoutBtn');
const continueShoppingBtn = document.getElementById('continueShoppingBtn');
const clearCartBtn = document.getElementById('clearCartBtn');
const directWhatsappBtn = document.getElementById('directWhatsappBtn');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2800);
}

// Configure Direct WhatsApp Concierge Link
if (directWhatsappBtn) {
  const helloMsg = encodeURIComponent(`Hello ${STORE_CONFIG.brandName}, I would like assistance with sizing and product availability.`);
  directWhatsappBtn.href = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${helloMsg}`;
}

// Populate Dynamic Sub-Category & Size Selectors based on Principal Category
function syncFilterOptions() {
  let subs = [];
  if (state.category === 'clothing') subs = CLOTHING_SUBS;
  else if (state.category === 'sneakers') subs = SNEAKER_SUBS;
  else subs = [...CLOTHING_SUBS, ...SNEAKER_SUBS];

  const prevSub = state.subCategory;
  subCategorySelect.innerHTML =
    `<option value="all">All Styles</option>` +
    subs.map((s) => `<option value="${s}">${s}</option>`).join('');
  if (subs.includes(prevSub)) {
    subCategorySelect.value = prevSub;
  } else {
    state.subCategory = 'all';
    subCategorySelect.value = 'all';
  }

  let sizes = [];
  if (state.category === 'clothing') sizes = CLOTHING_SIZES;
  else if (state.category === 'sneakers') sizes = SNEAKER_SIZES;
  else sizes = [...CLOTHING_SIZES, ...SNEAKER_SIZES];

  const prevSize = state.size;
  sizeFilterSelect.innerHTML =
    `<option value="all">All Sizes</option>` +
    sizes.map((sz) => `<option value="${sz}">${sz}</option>`).join('');
  if (sizes.includes(prevSize)) {
    sizeFilterSelect.value = prevSize;
  } else {
    state.size = 'all';
    sizeFilterSelect.value = 'all';
  }
}

// Cumulative Multi-Criteria Filtering
function getFilteredProducts() {
  return PRODUCTS.filter((p) => {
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
    if (state.bestsellerOnly && !p.edits.includes('bestsellers')) return false;
    if (state.activeEdit && !p.edits.includes(state.activeEdit)) return false;

    if (state.search.trim()) {
      const q = state.search.trim().toLowerCase();
      const hay = `${p.name} ${p.category} ${p.subCategory} ${p.desc} ${p.colors.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

function getAvailabilityLabel(avail) {
  if (avail === 'limited') return { text: 'Limited Stock', cls: 'limited' };
  if (avail === 'sold-out') return { text: 'Sold Out', cls: 'sold-out' };
  return { text: 'In Stock', cls: 'in-stock' };
}

function renderCatalogue() {
  const matches = getFilteredProducts();
  resultCount.textContent = `Showing ${matches.length} of ${PRODUCTS.length} ${matches.length === 1 ? 'product' : 'products'}`;

  if (!matches.length) {
    productGrid.innerHTML = '';
    emptyCatalogue.hidden = false;
    return;
  }

  emptyCatalogue.hidden = true;
  productGrid.innerHTML = matches
    .map((p, idx) => {
      const avail = getAvailabilityLabel(p.availability);
      const isSoldOut = p.availability === 'sold-out';
      const spanCls = idx === 0 && p.featured && matches.length >= 4 ? 'featured-span' : '';
      const badgeCls = p.badgeType === 'oxide' ? 'badge-oxide' : p.badgeType === 'stone' ? 'badge-stone' : '';
      return `
        <article class="product-card ${spanCls}" data-product-id="${p.id}">
          <div class="product-media" data-open-detail="${p.id}">
            <img src="${p.images[0]}" alt="${p.name} — AETHER WEARS" loading="lazy" />
            ${p.badge ? `<span class="p-badge ${badgeCls}">${p.badge}</span>` : ''}
            <span class="placeholder-tag">Editorial Preview</span>
          </div>
          <div class="product-body">
            <div>
              <div class="product-meta-line">
                <span>${p.category} / ${p.subCategory}</span>
                <span class="avail-dot ${avail.cls}">${avail.text}</span>
              </div>
              <h3 class="product-title" data-open-detail="${p.id}">${p.name}</h3>
              <div class="product-price-row">
                <span class="product-price">${fmt(p.price)}</span>
                <span class="muted-xs">${p.colors[0]}</span>
              </div>
            </div>
            <div class="card-actions">
              <button type="button" class="quick-add-btn" data-quick-add="${p.id}" ${isSoldOut ? 'disabled' : ''}>
                ${isSoldOut ? 'Sold Out' : 'Quick Add'}
              </button>
              <button type="button" class="view-btn" data-open-detail="${p.id}">Details</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function resetAllFilters() {
  state.category = 'all';
  state.subCategory = 'all';
  state.size = 'all';
  state.priceRange = 'all';
  state.availability = 'all';
  state.newOnly = false;
  state.bestsellerOnly = false;
  state.activeEdit = null;
  state.search = '';

  searchInput.value = '';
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

function applyCollectionEdit(editKey) {
  resetAllFilters();
  if (editKey === 'new') {
    state.newOnly = true;
    document.getElementById('toggleNew').classList.add('active');
  } else if (editKey === 'bestsellers') {
    state.bestsellerOnly = true;
    document.getElementById('toggleBestseller').classList.add('active');
  } else if (editKey === 'trending-sneakers') {
    applyCategoryTab('sneakers');
    state.activeEdit = 'trending-sneakers';
  } else if (editKey === 'mens' || editKey === 'womens' || editKey === 'streetwear') {
    state.activeEdit = editKey;
    const chip = document.querySelector(`.chip-toggle[data-edit="${editKey}"]`);
    if (chip) chip.classList.add('active');
  }
  renderCatalogue();
  document.getElementById('shop').scrollIntoView({ behavior: 'smooth' });
}

// Wire Filter & Navigation Listeners
document.querySelectorAll('#primaryCategoryBar .tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyCategoryTab(btn.dataset.cat));
});

subCategorySelect.addEventListener('change', (e) => {
  state.subCategory = e.target.value;
  renderCatalogue();
});

sizeFilterSelect.addEventListener('change', (e) => {
  state.size = e.target.value;
  renderCatalogue();
});

priceFilterSelect.addEventListener('change', (e) => {
  state.priceRange = e.target.value;
  renderCatalogue();
});

availabilitySelect.addEventListener('change', (e) => {
  state.availability = e.target.value;
  renderCatalogue();
});

searchInput.addEventListener('input', (e) => {
  state.search = e.target.value;
  renderCatalogue();
});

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
    else if (act === 'clothing' || act === 'sneakers') {
      resetAllFilters();
      applyCategoryTab(act);
    } else if (act === 'new') {
      applyCollectionEdit('new');
    }
  });
});

document.querySelectorAll('[data-collection], [data-collection-link]').forEach((el) => {
  el.addEventListener('click', () => {
    applyCollectionEdit(el.dataset.collection || el.dataset.collectionLink);
  });
});

// Interactive 01–04 Hero Pillar Strip
const pillarItems = document.querySelectorAll('.pillar-item');
pillarItems.forEach((item) => {
  item.addEventListener('mouseenter', () => {
    pillarItems.forEach((p) => p.classList.toggle('active', p === item));
  });
  item.addEventListener('click', () => {
    pillarItems.forEach((p) => p.classList.toggle('active', p === item));
    const act = item.dataset.pillarAction;
    if (act === 'contact') {
      document.getElementById('contact').scrollIntoView({ behavior: 'smooth' });
    } else if (act === 'clothing' || act === 'sneakers') {
      resetAllFilters();
      applyCategoryTab(act);
      document.getElementById('shop').scrollIntoView({ behavior: 'smooth' });
    } else if (act === 'new') {
      applyCollectionEdit('new');
    }
  });
});

// Mobile Drawer
mobileMenuBtn.addEventListener('click', () => {
  mobileDrawer.hidden = false;
  mobileMenuBtn.setAttribute('aria-expanded', 'true');
});

function closeMobileDrawer() {
  mobileDrawer.hidden = true;
  mobileMenuBtn.setAttribute('aria-expanded', 'false');
}

mobileDrawerClose.addEventListener('click', closeMobileDrawer);
mobileDrawer.addEventListener('click', (e) => {
  if (e.target === mobileDrawer) closeMobileDrawer();
});

document.querySelectorAll('[data-mobile-close]').forEach((el) => {
  el.addEventListener('click', closeMobileDrawer);
});

document.querySelectorAll('[data-mobile-action]').forEach((el) => {
  el.addEventListener('click', () => {
    const act = el.dataset.mobileAction;
    closeMobileDrawer();
    if (act === 'all') resetAllFilters();
    else if (act === 'clothing' || act === 'sneakers') {
      resetAllFilters();
      applyCategoryTab(act);
    } else if (act === 'new') {
      applyCollectionEdit('new');
    }
  });
});

// Product Detail Modal
function openProductDetail(productId) {
  const product = PRODUCTS.find((p) => p.id === productId);
  if (!product) return;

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
  modalCategory.textContent = `${product.category} / ${product.subCategory}`;
  modalStockStatus.textContent = avail.text;
  modalStockStatus.className = `stock-pill avail-dot ${avail.cls}`;
  modalTitle.textContent = product.name;
  modalPrice.textContent = fmt(product.price);
  modalDesc.textContent = product.desc;

  selectedColorLabel.textContent = state.modalColor;
  modalColorOptions.innerHTML = product.colors
    .map(
      (c) => `<button type="button" class="color-pill ${c === state.modalColor ? 'active' : ''}" data-color="${c}">${c}</button>`
    )
    .join('');

  sizeSystemLabel.textContent = product.category === 'sneakers' ? 'EU Sizing (36–46)' : 'Standard Fit (XS–XXL)';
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

  productModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeProductDetail() {
  productModal.hidden = true;
  document.body.style.overflow = '';
}

productGrid.addEventListener('click', (e) => {
  const detailTrigger = e.target.closest('[data-open-detail]');
  const quickAddTrigger = e.target.closest('[data-quick-add]');
  if (quickAddTrigger) {
    const product = PRODUCTS.find((p) => p.id === quickAddTrigger.dataset.quickAdd);
    if (!product || product.availability === 'sold-out') return;
    // Open detail modal so customer selects their exact size (size-dependent product rule)
    openProductDetail(product.id);
    return;
  }
  if (detailTrigger) {
    openProductDetail(detailTrigger.dataset.openDetail);
  }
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
productModal.addEventListener('click', (e) => {
  if (e.target === productModal) closeProductDetail();
});

// Slide-Out Shopping Bag
function addToCart(product, size, color, qty) {
  const variantKey = `${product.id}__${size}__${color}`;
  const existing = state.cart.find((item) => item.key === variantKey);
  if (existing) {
    existing.qty += qty;
  } else {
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
  saveCart();
  renderCart();
  showToast(`Added ${product.name} (${size}, ${color}) to your bag.`);
}

function updateCartQty(key, delta) {
  const item = state.cart.find((i) => i.key === key);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    state.cart = state.cart.filter((i) => i.key !== key);
  }
  saveCart();
  renderCart();
}

function removeCartItem(key) {
  state.cart = state.cart.filter((i) => i.key !== key);
  saveCart();
  renderCart();
}

function calculateTotals() {
  const totalQty = state.cart.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = state.cart.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
  const freeDelivery = subtotal === 0 || subtotal >= STORE_CONFIG.freeDeliveryThreshold;
  const delivery = subtotal === 0 ? 0 : freeDelivery ? 0 : STORE_CONFIG.deliveryFee;
  const total = subtotal + delivery;
  return { totalQty, subtotal, freeDelivery, delivery, total };
}

function renderCart() {
  const { totalQty, subtotal, freeDelivery, delivery, total } = calculateTotals();

  bagCount.textContent = String(totalQty);
  bagHeaderCount.textContent = `${totalQty} ${totalQty === 1 ? 'item' : 'items'}`;

  const progress = Math.min(100, Math.round((subtotal / STORE_CONFIG.freeDeliveryThreshold) * 100));
  deliveryFill.style.width = `${progress}%`;
  if (subtotal === 0) {
    deliveryNote.textContent = `Complimentary express delivery on orders over ${fmt(STORE_CONFIG.freeDeliveryThreshold)}.`;
  } else if (freeDelivery) {
    deliveryNote.textContent = 'Complimentary express delivery unlocked.';
  } else {
    deliveryNote.textContent = `Add ${fmt(STORE_CONFIG.freeDeliveryThreshold - subtotal)} more for complimentary express delivery.`;
  }

  if (!state.cart.length) {
    bagItemsContainer.innerHTML = `
      <div class="bag-empty">
        <p>Your AETHER WEARS shopping bag is currently empty.</p>
        <button type="button" class="btn btn-outline-noir" id="emptyBagShopBtn">Explore Collection</button>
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
              <strong>${fmt(item.unitPrice * item.qty)}</strong>
            </div>
            <p class="bag-item-variant">Size: ${item.size} &middot; Colour: ${item.color}</p>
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
  summaryDelivery.textContent = subtotal === 0 ? fmt(0) : freeDelivery ? 'Complimentary' : fmt(delivery);
  summaryTotal.textContent = fmt(total);
  whatsappCheckoutBtn.disabled = state.cart.length === 0;
}

function openBag() {
  bagBackdrop.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeBag() {
  bagBackdrop.hidden = true;
  document.body.style.overflow = '';
}

bagTriggerBtn.addEventListener('click', openBag);
bagCloseBtn.addEventListener('click', closeBag);
continueShoppingBtn.addEventListener('click', closeBag);
bagBackdrop.addEventListener('click', (e) => {
  if (e.target === bagBackdrop) closeBag();
});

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
  saveCart();
  renderCart();
  showToast('Shopping bag cleared.');
});

// WhatsApp Checkout Message Generator
function buildWhatsAppOrderMessage() {
  const { totalQty, subtotal, freeDelivery, delivery, total } = calculateTotals();
  const lines = [
    `Hello ${STORE_CONFIG.brandName}, I would like to place an order.`,
    '',
    'ORDER SUMMARY',
    ''
  ];

  state.cart.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.name}`);
    lines.push(`   Size: ${item.size}`);
    lines.push(`   Colour: ${item.color}`);
    lines.push(`   Quantity: ${item.qty}`);
    lines.push(`   Unit Price: ${fmt(item.unitPrice)}`);
    lines.push(`   Item Total: ${fmt(item.unitPrice * item.qty)}`);
    lines.push('');
  });

  lines.push(`Total Quantity: ${totalQty}`);
  lines.push(`Subtotal: ${fmt(subtotal)}`);
  lines.push(`Delivery: ${freeDelivery ? 'Complimentary' : fmt(delivery)}`);
  lines.push(`ORDER TOTAL: ${fmt(total)}`);
  lines.push('');
  lines.push('Please confirm availability and payment details.');

  return lines.join('\n');
}

whatsappCheckoutBtn.addEventListener('click', () => {
  if (!state.cart.length) return;
  const message = buildWhatsAppOrderMessage();
  const waUrl = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
  showToast('Opening WhatsApp with your formatted AETHER WEARS order summary.');
});

// Keyboard Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!productModal.hidden) closeProductDetail();
    if (!bagBackdrop.hidden) closeBag();
    if (!mobileDrawer.hidden) closeMobileDrawer();
  }
});

// Initialise Storefront
syncFilterOptions();
renderCatalogue();
renderCart();
