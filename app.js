/* ==========================================================================
   AETHER WEARS — Storefront Interactivity, Catalogue & Shopping Bag
   ========================================================================== */

const PRODUCTS = [
  {
    id: 'aw-01-obsidian',
    name: 'AW-01 Obsidian Low',
    category: 'sneakers',
    limited: true,
    badge: 'LIMITED DROP',
    price: 340,
    color: 'Obsidian / Bone Sole',
    image: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=900&q=85',
    sizes: ['US 7', 'US 8', 'US 9', 'US 10', 'US 11', 'US 12'],
    spec: 'Italian matte calfskin · Custom Vibram-profile cupsole · Embossed AW heel counter',
    desc: 'Our signature low-top silhouette engineered with tonal paneling, waxed cotton laces, and sculpted heel geometry.',
    order: 1
  },
  {
    id: 'aw-boxy-hoodie',
    name: 'Architectural Boxy Hoodie',
    category: 'essentials',
    limited: false,
    badge: 'BESTSELLER',
    price: 210,
    color: 'Washed Charcoal',
    image: 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    spec: '520 GSM organic heavyweight French terry · Dropped shoulder · Tonal AW woven neck label',
    desc: 'Cut in a structured, cropped boxy fit with double-lined structured hood and clean hidden side pockets.',
    order: 2
  },
  {
    id: 'aw-04-runner',
    name: 'AW-04 Bone Runner',
    category: 'sneakers',
    limited: true,
    badge: 'NEW SEASON',
    price: 365,
    color: 'Chalk / Concrete',
    image: 'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=900&q=85',
    sizes: ['US 7', 'US 8', 'US 9', 'US 10', 'US 11', 'US 12'],
    spec: 'Breathable ballistic mesh · Brushed suede overlays · Dual-density EVA midsole',
    desc: 'A contemporary performance-inspired runner blending sharp architectural lines with all-day street cushioning.',
    order: 3
  },
  {
    id: 'aw-tech-bomber',
    name: 'Modular Technical Bomber',
    category: 'outerwear',
    limited: true,
    badge: 'LIMITED DROP',
    price: 420,
    color: 'Matte Obsidian',
    image: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=85',
    sizes: ['S', 'M', 'L', 'XL'],
    spec: 'Water-repellent Japanese nylon twill · Two-way brushed metal zip · Quilted satin lining',
    desc: 'Cropped outerwear silhouette engineered with articulated sleeves, storm welt pockets, and subtle matte hardware.',
    order: 4
  },
  {
    id: 'aw-heavy-tee',
    name: 'AW Monogram Heavyweight Tee',
    category: 'essentials',
    limited: false,
    badge: '',
    price: 95,
    color: 'Pure Chalk',
    image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    spec: '310 GSM combed cotton jersey · High-density mock collar · Minimal chest AW mark',
    desc: 'Relaxed studio-grade essential jersey built to hold a clean, structured drape wash after wash.',
    order: 5
  },
  {
    id: 'aw-court-high',
    name: 'Aether Court Hi-Top',
    category: 'sneakers',
    limited: false,
    badge: 'ARCHIVE',
    price: 385,
    color: 'Triple Monochrome',
    image: 'https://images.unsplash.com/photo-1560769629-975ec94e6a86?auto=format&fit=crop&w=900&q=85',
    sizes: ['US 7', 'US 8', 'US 9', 'US 10', 'US 11', 'US 12'],
    spec: 'Full-grain tumbled leather · Padded ankle collar · Contrast stitched outsole',
    desc: 'Rooted in heritage basketball proportions and refined through AETHER WEARS minimalist monochrome craftsmanship.',
    order: 6
  },
  {
    id: 'aw-cargo-trouser',
    name: 'Structured Nylon Cargo',
    category: 'outerwear',
    limited: false,
    badge: '',
    price: 260,
    color: 'Slate Obsidian',
    image: 'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=900&q=85',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    spec: 'Ripstop cotton-nylon blend · Articulated knee pleats · Toggle cinch hems',
    desc: 'Tailored wide-leg utility trouser with clean concealed bellow pockets designed to stack effortlessly over sneakers.',
    order: 7
  },
  {
    id: 'aw-overcoat',
    name: 'Wool-Blend Studio Overcoat',
    category: 'outerwear',
    limited: true,
    badge: 'LIMITED DROP',
    price: 540,
    color: 'Warm Limestone',
    image: 'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=900&q=85',
    sizes: ['S', 'M', 'L', 'XL'],
    spec: 'Double-faced Italian wool blend · Minimal horn buttons · Full cupro lining',
    desc: 'An elongated, sharp-shouldered overcoat bridging contemporary tailoring and elevated streetwear layering.',
    order: 8
  }
];

const FREE_SHIPPING_THRESHOLD = 250;
const STORAGE_KEY = 'aether_wears_bag_v1';

let state = {
  filter: 'all',
  sort: 'featured',
  search: '',
  bag: loadBag(),
  promoApplied: false,
  activeProduct: null,
  selectedSize: null
};

function loadBag() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveBag() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.bag));
  } catch {
    // ignore storage errors
  }
}

// DOM References
const header = document.getElementById('siteHeader');
const productGrid = document.getElementById('productGrid');
const emptyState = document.getElementById('emptyState');
const sortSelect = document.getElementById('sortSelect');
const searchToggleBtn = document.getElementById('searchToggleBtn');
const searchDrawer = document.getElementById('searchDrawer');
const searchInput = document.getElementById('searchInput');
const searchClearBtn = document.getElementById('searchClearBtn');
const searchCloseBtn = document.getElementById('searchCloseBtn');
const resetFiltersBtn = document.getElementById('resetFiltersBtn');

const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const mobileNavOverlay = document.getElementById('mobileNavOverlay');
const mobileNavClose = document.getElementById('mobileNavClose');

const productModal = document.getElementById('productModal');
const modalCloseBtn = document.getElementById('modalCloseBtn');
const modalImage = document.getElementById('modalImage');
const modalBadge = document.getElementById('modalBadge');
const modalCategory = document.getElementById('modalCategory');
const modalTitle = document.getElementById('modalTitle');
const modalPrice = document.getElementById('modalPrice');
const modalDesc = document.getElementById('modalDesc');
const modalSpec = document.getElementById('modalSpec');
const modalSizeGrid = document.getElementById('modalSizeGrid');
const modalAddBtn = document.getElementById('modalAddBtn');

const bagTriggerBtn = document.getElementById('bagTriggerBtn');
const bagBackdrop = document.getElementById('bagBackdrop');
const bagCloseBtn = document.getElementById('bagCloseBtn');
const bagCount = document.getElementById('bagCount');
const bagItemSummary = document.getElementById('bagItemSummary');
const bagItems = document.getElementById('bagItems');
const bagSubtotal = document.getElementById('bagSubtotal');
const bagDiscount = document.getElementById('bagDiscount');
const discountRow = document.getElementById('discountRow');
const bagShipping = document.getElementById('bagShipping');
const bagTotal = document.getElementById('bagTotal');
const shippingText = document.getElementById('shippingText');
const shippingFill = document.getElementById('shippingFill');
const promoInput = document.getElementById('promoInput');
const promoApplyBtn = document.getElementById('promoApplyBtn');
const promoMsg = document.getElementById('promoMsg');
const checkoutBtn = document.getElementById('checkoutBtn');

const newsletterForm = document.getElementById('newsletterForm');
const newsletterEmail = document.getElementById('newsletterEmail');
const newsletterStatus = document.getElementById('newsletterStatus');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2800);
}

// Sticky Header Scroll State
function handleScroll() {
  if (window.scrollY > 40) {
    header.classList.add('scrolled');
  } else {
    header.classList.remove('scrolled');
  }
}
window.addEventListener('scroll', handleScroll, { passive: true });
handleScroll();

// Render Products
function getFilteredProducts() {
  let list = [...PRODUCTS];

  if (state.filter === 'limited') {
    list = list.filter((p) => p.limited);
  } else if (state.filter !== 'all') {
    list = list.filter((p) => p.category === state.filter);
  }

  if (state.search.trim()) {
    const q = state.search.trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.color.toLowerCase().includes(q) ||
        p.desc.toLowerCase().includes(q)
    );
  }

  if (state.sort === 'price-asc') list.sort((a, b) => a.price - b.price);
  if (state.sort === 'price-desc') list.sort((a, b) => b.price - a.price);
  if (state.sort === 'newest') list.sort((a, b) => b.order - a.order);
  if (state.sort === 'featured') list.sort((a, b) => a.order - b.order);

  return list;
}

function renderProducts() {
  const items = getFilteredProducts();
  if (!items.length) {
    productGrid.innerHTML = '';
    emptyState.hidden = false;
    return;
  }

  emptyState.hidden = true;
  productGrid.innerHTML = items
    .map(
      (p) => `
      <article class="product-card" data-id="${p.id}">
        <div class="product-media" data-open-modal="${p.id}">
          <img src="${p.image}" alt="${p.name} — AETHER WEARS" loading="lazy" />
          ${p.badge ? `<span class="product-badge ${p.limited ? 'limited' : ''}">${p.badge}</span>` : ''}
          <button type="button" class="quick-add-bar" data-open-modal="${p.id}">Quick View &amp; Select Size</button>
        </div>
        <div class="product-info">
          <div>
            <p class="product-cat">${p.category}</p>
            <h3 class="product-name" data-open-modal="${p.id}">${p.name}</h3>
            <p class="product-color">${p.color}</p>
          </div>
          <span class="product-price">$${p.price}</span>
        </div>
      </article>
    `
    )
    .join('');
}

function setFilter(filterName) {
  state.filter = filterName;
  document.querySelectorAll('.filter-pill').forEach((btn) => {
    const isActive = btn.dataset.filter === filterName;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
  renderProducts();
}

// Filter & Navigation Events
document.querySelectorAll('.filter-pill').forEach((btn) => {
  btn.addEventListener('click', () => setFilter(btn.dataset.filter));
});

document.querySelectorAll('[data-nav-filter]').forEach((link) => {
  link.addEventListener('click', () => setFilter(link.dataset.navFilter));
});

document.querySelectorAll('[data-quick-filter]').forEach((tile) => {
  tile.addEventListener('click', () => {
    setFilter(tile.dataset.quickFilter);
    document.getElementById('catalogue').scrollIntoView({ behavior: 'smooth' });
  });
});

document.querySelectorAll('[data-mobile-filter]').forEach((link) => {
  link.addEventListener('click', () => {
    setFilter(link.dataset.mobileFilter);
    mobileNavOverlay.hidden = true;
  });
});

sortSelect.addEventListener('change', (e) => {
  state.sort = e.target.value;
  renderProducts();
});

resetFiltersBtn.addEventListener('click', () => {
  state.search = '';
  searchInput.value = '';
  setFilter('all');
});

// Search Drawer
searchToggleBtn.addEventListener('click', () => {
  searchDrawer.hidden = !searchDrawer.hidden;
  if (!searchDrawer.hidden) {
    header.classList.add('scrolled');
    searchInput.focus();
  }
});

searchCloseBtn.addEventListener('click', () => {
  searchDrawer.hidden = true;
});

searchClearBtn.addEventListener('click', () => {
  searchInput.value = '';
  state.search = '';
  renderProducts();
  searchInput.focus();
});

searchInput.addEventListener('input', (e) => {
  state.search = e.target.value;
  renderProducts();
});

// Mobile Navigation
mobileMenuBtn.addEventListener('click', () => {
  mobileNavOverlay.hidden = false;
  mobileMenuBtn.setAttribute('aria-expanded', 'true');
});

mobileNavClose.addEventListener('click', () => {
  mobileNavOverlay.hidden = true;
  mobileMenuBtn.setAttribute('aria-expanded', 'false');
});

mobileNavOverlay.addEventListener('click', (e) => {
  if (e.target === mobileNavOverlay) {
    mobileNavOverlay.hidden = true;
    mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }
});

// Product Quick-View Modal
function openProductModal(productId) {
  const product = PRODUCTS.find((p) => p.id === productId);
  if (!product) return;

  state.activeProduct = product;
  state.selectedSize = product.sizes[Math.min(2, product.sizes.length - 1)];

  modalImage.src = product.image;
  modalImage.alt = `${product.name} — AETHER WEARS`;
  modalCategory.textContent = `AETHER WEARS · ${product.category.toUpperCase()}`;
  modalTitle.textContent = product.name;
  modalPrice.textContent = `$${product.price}`;
  modalDesc.textContent = product.desc;
  modalSpec.textContent = product.spec;

  if (product.badge) {
    modalBadge.textContent = product.badge;
    modalBadge.className = `product-badge ${product.limited ? 'limited' : ''}`;
    modalBadge.hidden = false;
  } else {
    modalBadge.hidden = true;
  }

  modalSizeGrid.innerHTML = product.sizes
    .map(
      (sz) =>
        `<button type="button" class="size-btn ${sz === state.selectedSize ? 'active' : ''}" data-size="${sz}">${sz}</button>`
    )
    .join('');

  productModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeProductModal() {
  productModal.hidden = true;
  document.body.style.overflow = '';
}

productGrid.addEventListener('click', (e) => {
  const trigger = e.target.closest('[data-open-modal]');
  if (trigger) openProductModal(trigger.dataset.openModal);
});

modalSizeGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.size-btn');
  if (!btn) return;
  state.selectedSize = btn.dataset.size;
  modalSizeGrid.querySelectorAll('.size-btn').forEach((b) => b.classList.toggle('active', b === btn));
});

modalAddBtn.addEventListener('click', () => {
  if (!state.activeProduct || !state.selectedSize) return;
  addToBag(state.activeProduct, state.selectedSize);
  closeProductModal();
  openBag();
});

modalCloseBtn.addEventListener('click', closeProductModal);
productModal.addEventListener('click', (e) => {
  if (e.target === productModal) closeProductModal();
});

// Shopping Bag Logic
function addToBag(product, size) {
  const key = `${product.id}__${size}`;
  const existing = state.bag.find((item) => item.key === key);
  if (existing) {
    existing.qty += 1;
  } else {
    state.bag.push({
      key,
      id: product.id,
      name: product.name,
      color: product.color,
      price: product.price,
      image: product.image,
      size,
      qty: 1
    });
  }
  saveBag();
  renderBag();
  showToast(`Added ${product.name} (${size}) to your bag`);
}

function updateQty(key, delta) {
  const item = state.bag.find((i) => i.key === key);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    state.bag = state.bag.filter((i) => i.key !== key);
  }
  saveBag();
  renderBag();
}

function removeFromBag(key) {
  state.bag = state.bag.filter((i) => i.key !== key);
  saveBag();
  renderBag();
}

function renderBag() {
  const totalCount = state.bag.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = state.bag.reduce((sum, i) => sum + i.price * i.qty, 0);
  const discount = state.promoApplied ? Math.round(subtotal * 0.1) : 0;
  const afterDiscount = subtotal - discount;
  const freeShipping = afterDiscount >= FREE_SHIPPING_THRESHOLD || subtotal === 0;
  const shippingCost = subtotal === 0 ? 0 : freeShipping ? 0 : 18;
  const grandTotal = afterDiscount + shippingCost;

  bagCount.textContent = String(totalCount);
  bagItemSummary.textContent = `${totalCount} ${totalCount === 1 ? 'item' : 'items'}`;

  // Shipping progress bar
  const progress = Math.min(100, Math.round((afterDiscount / FREE_SHIPPING_THRESHOLD) * 100));
  shippingFill.style.width = `${progress}%`;
  if (subtotal === 0) {
    shippingText.textContent = `Complimentary express shipping on orders over $${FREE_SHIPPING_THRESHOLD}.`;
  } else if (freeShipping) {
    shippingText.textContent = 'You have unlocked complimentary express shipping.';
  } else {
    shippingText.textContent = `Add $${FREE_SHIPPING_THRESHOLD - afterDiscount} more for complimentary express shipping.`;
  }

  if (!state.bag.length) {
    bagItems.innerHTML = `<div class="bag-empty"><p>Your AETHER WEARS bag is empty.</p></div>`;
  } else {
    bagItems.innerHTML = state.bag
      .map(
        (item) => `
        <div class="bag-item">
          <img src="${item.image}" alt="${item.name}" />
          <div>
            <div class="bag-item-top">
              <span class="bag-item-title">${item.name}</span>
              <span>$${item.price * item.qty}</span>
            </div>
            <p class="bag-item-meta">${item.color} · Size ${item.size}</p>
            <div class="bag-item-actions">
              <div class="qty-box">
                <button type="button" data-qty-dec="${item.key}" aria-label="Decrease quantity">&minus;</button>
                <span>${item.qty}</span>
                <button type="button" data-qty-inc="${item.key}" aria-label="Increase quantity">+</button>
              </div>
              <button type="button" class="remove-btn" data-remove="${item.key}">Remove</button>
            </div>
          </div>
        </div>
      `
      )
      .join('');
  }

  bagSubtotal.textContent = `$${subtotal}`;
  discountRow.hidden = !state.promoApplied || subtotal === 0;
  bagDiscount.textContent = `-$${discount}`;
  bagShipping.textContent = subtotal === 0 ? '$0' : freeShipping ? 'Complimentary' : `$${shippingCost}`;
  bagTotal.textContent = `$${grandTotal}`;
  checkoutBtn.disabled = state.bag.length === 0;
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
bagBackdrop.addEventListener('click', (e) => {
  if (e.target === bagBackdrop) closeBag();
});

bagItems.addEventListener('click', (e) => {
  const inc = e.target.closest('[data-qty-inc]');
  const dec = e.target.closest('[data-qty-dec]');
  const rem = e.target.closest('[data-remove]');
  if (inc) updateQty(inc.dataset.qtyInc, 1);
  if (dec) updateQty(dec.dataset.qtyDec, -1);
  if (rem) removeFromBag(rem.dataset.remove);
});

promoApplyBtn.addEventListener('click', () => {
  const code = promoInput.value.trim().toUpperCase();
  if (code === 'AETHER10') {
    state.promoApplied = true;
    promoMsg.textContent = 'Code AETHER10 applied — 10% off your order.';
    renderBag();
  } else {
    state.promoApplied = false;
    promoMsg.textContent = 'Invalid code. Try AETHER10 for 10% off.';
    renderBag();
  }
});

checkoutBtn.addEventListener('click', () => {
  if (!state.bag.length) return;
  const orderRef = `AW-${Math.floor(100000 + Math.random() * 900000)}`;
  state.bag = [];
  state.promoApplied = false;
  promoInput.value = '';
  promoMsg.textContent = '';
  saveBag();
  renderBag();
  closeBag();
  showToast(`Order ${orderRef} confirmed — thank you for shopping AETHER WEARS.`);
});

// Newsletter
newsletterForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const email = newsletterEmail.value.trim();
  if (!email) return;
  newsletterStatus.textContent = `Confirmed — ${email} is registered for AETHER WEARS private drop access.`;
  newsletterEmail.value = '';
});

// Keyboard Escape Support
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!productModal.hidden) closeProductModal();
    if (!bagBackdrop.hidden) closeBag();
    if (!mobileNavOverlay.hidden) mobileNavOverlay.hidden = true;
  }
});

// Initial Render
renderProducts();
renderBag();
