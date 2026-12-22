/* ==========================================================================
   AETHER WEARS — Studio Admin (Supabase Auth, Storage Upload & Product CRUD)
   ========================================================================== */

const CFG = window.AETHER_SUPABASE;
const SESSION_KEY = 'aether_admin_session_v1';

const CLOTHING_SUBS = ['T-shirts', 'Hoodies', 'Sweatshirts', 'Jeans', 'Trousers', 'Shorts', 'Jackets', 'Tracksuits'];
const SNEAKER_SUBS = ['Lifestyle', 'Running', 'Basketball', 'Casual', 'High-top', 'Low-top'];
const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SNEAKER_SIZES = ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'];

let session = loadSession();
let liveProducts = [];
let currentImages = [];
let selectedSizes = new Set(['S', 'M', 'L', 'XL']);

// DOM
const loginSection = document.getElementById('loginSection');
const dashboardSection = document.getElementById('dashboardSection');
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
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2800);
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
    saveSession({ access_token: data.access_token, user: data.user });
    loginPassword.value = '';
    enterDashboard();
  } catch (err) {
    loginMsg.textContent = err.message;
    loginMsg.className = 'form-msg err';
  } finally {
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.textContent = 'Sign In';
  }
});

signOutBtn.addEventListener('click', () => {
  saveSession(null);
  dashboardSection.hidden = true;
  signOutBtn.hidden = true;
  loginSection.hidden = false;
  showToast('Signed out.');
});

// Category -> Subcategory & Size Matrix Sync
function syncCategoryControls(defaultSelectAll = true) {
  const isSneaker = prodCategory.value === 'sneakers';
  const subs = isSneaker ? SNEAKER_SUBS : CLOTHING_SUBS;
  const sizes = isSneaker ? SNEAKER_SIZES : CLOTHING_SIZES;

  prodSubCategory.innerHTML = subs.map((s) => `<option value="${s}">${s}</option>`).join('');

  if (defaultSelectAll) {
    selectedSizes = new Set(isSneaker ? ['EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44'] : ['S', 'M', 'L', 'XL']);
  }
  renderSizeMatrix(sizes);
}

function renderSizeMatrix(sizes) {
  adminSizeMatrix.innerHTML = sizes
    .map(
      (sz) => `<button type="button" class="sz-toggle ${selectedSizes.has(sz) ? 'active' : ''}" data-sz="${sz}">${sz}</button>`
    )
    .join('');
}

prodCategory.addEventListener('change', () => syncCategoryControls(true));

adminSizeMatrix.addEventListener('click', (e) => {
  const btn = e.target.closest('.sz-toggle');
  if (!btn) return;
  const sz = btn.dataset.sz;
  if (selectedSizes.has(sz)) selectedSizes.delete(sz);
  else selectedSizes.add(sz);
  btn.classList.toggle('active', selectedSizes.has(sz));
});

selectAllSizesBtn.addEventListener('click', () => {
  const sizes = prodCategory.value === 'sneakers' ? SNEAKER_SIZES : CLOTHING_SIZES;
  selectedSizes = new Set(sizes);
  renderSizeMatrix(sizes);
});

// Photo Upload to Supabase Storage (`product-images`)
function renderThumbnails() {
  uploadedThumbs.innerHTML = currentImages
    .map(
      (url, i) => `
      <div class="thumb-item">
        <img src="${url}" alt="Product photo ${i + 1}" />
        <button type="button" class="thumb-remove" data-rm-img="${i}" aria-label="Remove photo">&times;</button>
      </div>
    `
    )
    .join('');
}

uploadedThumbs.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-rm-img]');
  if (!btn) return;
  currentImages.splice(Number(btn.dataset.rmImg), 1);
  renderThumbnails();
});

photoInput.addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []).slice(0, 3);
  if (!files.length) return;
  uploadStatus.textContent = `Uploading ${files.length} photo(s)...`;

  for (const file of files) {
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${Date.now()}-${cleanName}`;
    try {
      const res = await fetch(`${CFG.url}/storage/v1/object/${CFG.bucket}/${path}`, {
        method: 'POST',
        headers: authHeaders({
          'Content-Type': file.type || 'image/jpeg',
          'x-upsert': 'true'
        }),
        body: file
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || 'Upload failed');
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
  inventoryList.innerHTML = '<p class="muted-xs">Loading live products...</p>';
  try {
    const res = await fetch(`${CFG.url}/rest/v1/${CFG.table}?select=*&order=sort_order.asc,created_at.desc`, {
      headers: authHeaders({ Accept: 'application/json' })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${res.status}`);
    }
    liveProducts = await res.json();
    renderInventory();
  } catch (err) {
    inventoryList.innerHTML = `<p class="form-msg err">Could not load products: ${err.message}. Make sure you ran the SQL GRANT statements in Supabase.</p>`;
  }
}

function renderInventory() {
  const q = adminSearch.value.trim().toLowerCase();
  const list = q
    ? liveProducts.filter((p) => `${p.name} ${p.sku} ${p.category} ${p.sub_category}`.toLowerCase().includes(q))
    : liveProducts;

  liveCount.textContent = String(liveProducts.length);

  if (!list.length) {
    inventoryList.innerHTML = '<p class="muted-xs">No products in Supabase yet. Add your first piece on the left!</p>';
    return;
  }

  inventoryList.innerHTML = list
    .map(
      (p) => `
      <div class="inv-row">
        <img src="${(p.images && p.images[0]) || './public/brand/studio/aw01-obsidian.jpg'}" alt="${p.name}" />
        <div>
          <div class="inv-top">
            <span>${p.name}</span>
            <span>$${Number(p.price).toLocaleString()}</span>
          </div>
          <p class="inv-meta">${p.sku} &middot; ${p.category}/${p.sub_category} &middot; ${p.availability.toUpperCase()} &middot; ${(p.available_sizes || []).length} sizes</p>
          <div class="inv-actions">
            <button type="button" class="inv-btn" data-edit-id="${p.id}">Edit</button>
            <button type="button" class="inv-btn" data-toggle-stock="${p.id}">
              ${p.availability === 'sold-out' ? 'Mark In Stock' : 'Mark Sold Out'}
            </button>
            <button type="button" class="inv-btn danger" data-delete-id="${p.id}">Delete</button>
          </div>
        </div>
      </div>
    `
    )
    .join('');
}

adminSearch.addEventListener('input', renderInventory);
refreshBtn.addEventListener('click', fetchInventory);
newProductScrollBtn.addEventListener('click', () => {
  resetForm();
  document.getElementById('editorPanel').scrollIntoView({ behavior: 'smooth' });
  prodName.focus();
});

// Save (Create or Update) Product
productForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  productFormMsg.textContent = '';

  const isEdit = Boolean(prodId.value);
  const id = prodId.value || `aw-${Date.now()}`;
  const isSneaker = prodCategory.value === 'sneakers';
  const allSizes = isSneaker ? SNEAKER_SIZES : CLOTHING_SIZES;
  const edits = Array.from(adminEditTags.querySelectorAll('input:checked')).map((i) => i.value);
  const colors = prodColors.value
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);

  const payload = {
    id,
    sku: prodSku.value.trim(),
    name: prodName.value.trim(),
    category: prodCategory.value,
    sub_category: prodSubCategory.value,
    edits,
    price: Number(prodPrice.value),
    badge: prodBadge.value.trim(),
    badge_type: prodBadgeType.value,
    availability: prodAvailability.value,
    colors: colors.length ? colors : ['Noir'],
    all_sizes: allSizes,
    available_sizes: prodAvailability.value === 'sold-out' ? [] : Array.from(selectedSizes),
    specs: prodSpecs.value.trim(),
    images: currentImages.length ? currentImages : ['./public/brand/studio/aw01-obsidian.jpg'],
    description: prodDesc.value.trim(),
    lookbook: prodLookbook.checked
  };

  saveProductBtn.disabled = true;
  saveProductBtn.textContent = isEdit ? 'Updating...' : 'Publishing...';

  try {
    const url = isEdit
      ? `${CFG.url}/rest/v1/${CFG.table}?id=eq.${encodeURIComponent(id)}`
      : `${CFG.url}/rest/v1/${CFG.table}`;
    const res = await fetch(url, {
      method: isEdit ? 'PATCH' : 'POST',
      headers: authHeaders({
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${res.status}`);
    }
    showToast(isEdit ? 'Product updated live.' : 'Product published live.');
    resetForm();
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
  uploadStatus.textContent = 'Select photos to upload straight to Supabase Storage.';
  productFormMsg.textContent = '';
  syncCategoryControls(true);
}

cancelEditBtn.addEventListener('click', resetForm);

// Inventory Row Actions (Edit / Toggle Sold Out / Delete)
inventoryList.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('[data-edit-id]');
  const stockBtn = e.target.closest('[data-toggle-stock]');
  const delBtn = e.target.closest('[data-delete-id]');

  if (editBtn) {
    const p = liveProducts.find((item) => item.id === editBtn.dataset.editId);
    if (!p) return;
    prodId.value = p.id;
    prodName.value = p.name;
    prodSku.value = p.sku;
    prodPrice.value = p.price;
    prodCategory.value = p.category;
    syncCategoryControls(false);
    prodSubCategory.value = p.sub_category;
    prodAvailability.value = p.availability;
    prodBadge.value = p.badge || '';
    prodBadgeType.value = p.badge_type || '';
    prodColors.value = (p.colors || []).join(', ');
    prodSpecs.value = p.specs || '';
    prodDesc.value = p.description || '';
    prodLookbook.checked = Boolean(p.lookbook);

    selectedSizes = new Set(p.available_sizes || []);
    renderSizeMatrix(p.category === 'sneakers' ? SNEAKER_SIZES : CLOTHING_SIZES);

    adminEditTags.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.checked = (p.edits || []).includes(cb.value);
    });

    currentImages = [...(p.images || [])];
    renderThumbnails();

    formTitle.textContent = `Editing: ${p.name}`;
    saveProductBtn.textContent = 'Update Live Product';
    cancelEditBtn.hidden = false;
    document.getElementById('editorPanel').scrollIntoView({ behavior: 'smooth' });
  }

  if (stockBtn) {
    const p = liveProducts.find((item) => item.id === stockBtn.dataset.toggleStock);
    if (!p) return;
    const nextAvail = p.availability === 'sold-out' ? 'in-stock' : 'sold-out';
    const nextBadge = nextAvail === 'sold-out' ? 'SOLD OUT' : '';
    try {
      const res = await fetch(`${CFG.url}/rest/v1/${CFG.table}?id=eq.${encodeURIComponent(p.id)}`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ availability: nextAvail, badge: nextBadge })
      });
      if (!res.ok) throw new Error('Update failed');
      showToast(`${p.name} marked ${nextAvail.toUpperCase()}.`);
      fetchInventory();
    } catch (err) {
      showToast(err.message);
    }
  }

  if (delBtn) {
    const id = delBtn.dataset.deleteId;
    if (!window.confirm('Delete this product permanently from the live storefront?')) return;
    try {
      const res = await fetch(`${CFG.url}/rest/v1/${CFG.table}?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders()
      });
      if (!res.ok) throw new Error('Delete failed');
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
    const res = await fetch(`${CFG.url}/rest/v1/store_settings?id=eq.default&select=*`, {
      headers: authHeaders({ Accept: 'application/json' })
    });
    if (!res.ok) return;
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return;
    const s = rows[0];
    if (s.delivery_local_usd != null) feeLocalUsd.value = s.delivery_local_usd;
    if (s.delivery_africa_usd != null) feeAfricaUsd.value = s.delivery_africa_usd;
    if (s.delivery_intl_usd != null) feeIntlUsd.value = s.delivery_intl_usd;
    if (s.free_delivery_threshold_usd != null) freeThresholdUsd.value = s.free_delivery_threshold_usd;
    if (s.rate_ngn != null) rateNgn.value = s.rate_ngn;
    if (s.rate_gbp != null) rateGbp.value = s.rate_gbp;
    if (s.whatsapp_number) adminWhatsappNumber.value = s.whatsapp_number;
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
    const res = await fetch(`${CFG.url}/rest/v1/store_settings?on_conflict=id`, {
      method: 'POST',
      headers: authHeaders({
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation'
      }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${res.status}`);
    }
    settingsMsg.textContent = 'Live delivery fees, exchange rates, and WhatsApp number updated.';
    settingsMsg.className = 'form-msg ok';
    showToast('Delivery fees & rates saved live.');
  } catch (err) {
    settingsMsg.textContent = `Save failed: ${err.message}. Run the store_settings SQL snippet in Supabase first.`;
    settingsMsg.className = 'form-msg err';
  } finally {
    saveSettingsBtn.disabled = false;
    saveSettingsBtn.textContent = 'Save Live Delivery & Rates';
  }
});

function enterDashboard() {
  loginSection.hidden = true;
  dashboardSection.hidden = false;
  signOutBtn.hidden = false;
  syncCategoryControls(true);
  fetchStoreSettings();
  fetchInventory();
}

// Init
if (session && session.access_token) {
  enterDashboard();
}
