/* ==========================================================================
   AETHER WEARS — Studio Admin (Supabase Auth, Storage, Product CRUD & Orders)
   ========================================================================== */

const CFG = window.AETHER_SUPABASE;
const SESSION_KEY = 'aether_admin_session_v1';

const CLOTHING_SUBS = ['T-shirts', 'Hoodies', 'Sweatshirts', 'Jeans', 'Trousers', 'Shorts', 'Jackets', 'Tracksuits'];
const SNEAKER_SUBS = ['Lifestyle', 'Running', 'Basketball', 'Casual', 'High-top', 'Low-top'];
const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const SNEAKER_SIZES = ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'];
const FALLBACK_IMG = './public/brand/studio/aw01-obsidian.jpg';

// XSS & URL Sanitization Helpers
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
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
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

function setEmptyMessage(container, text, isError = false) {
  container.textContent = '';
  const p = document.createElement('p');
  p.className = isError ? 'form-msg err' : 'muted-xs';
  p.textContent = text;
  container.appendChild(p);
}

let session = loadSession();
let liveProducts = [];
let liveOrders = [];
let currentImages = [];
let selectedSizes = new Set(['S', 'M', 'L', 'XL']);

// DOM
const loginSection = document.getElementById('loginSection');
const dashboardSection = document.getElementById('dashboardSection');
const adminRoleWarning = document.getElementById('adminRoleWarning');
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
const orderStatusFilter = document.getElementById('orderStatusFilter');
const orderSearch = document.getElementById('orderSearch');
const refreshOrdersBtn = document.getElementById('refreshOrdersBtn');
const ordersList = document.getElementById('ordersList');

const toastEl = document.getElementById('toast');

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
    saveSession({ access_token: data.access_token, user: data.user });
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
      return `<button type="button" class="sz-toggle ${selectedSizes.has(sz) ? 'active' : ''}" data-sz="${safe}">${safe}</button>`;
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
    .map((url, i) => {
      const safeUrl = escapeHtml(sanitizeUrl(url));
      return `
      <div class="thumb-item">
        <img src="${safeUrl}" alt="Product photo ${i + 1}" />
        <button type="button" class="thumb-remove" data-rm-img="${i}" aria-label="Remove photo">&times;</button>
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
    setEmptyMessage(inventoryList, `Could not load products: ${err.message}.`, true);
  }
}

function renderInventory() {
  const q = adminSearch.value.trim().toLowerCase();
  const list = q
    ? liveProducts.filter((p) => `${p.name} ${p.sku} ${p.category} ${p.sub_category}`.toLowerCase().includes(q))
    : liveProducts;

  liveCount.textContent = String(liveProducts.length);

  if (!list.length) {
    setEmptyMessage(
      inventoryList,
      liveProducts.length
        ? 'No products match your filter.'
        : 'No products in Supabase yet. Add a piece on the left or click "Import Sample Products".'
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
      const avail = escapeHtml((p.availability || 'in-stock').toUpperCase());
      const id = escapeHtml(p.id);
      const sizeCount = Array.isArray(p.available_sizes) ? p.available_sizes.length : 0;
      const priceStr = `$${Number(p.price || 0).toLocaleString()}`;
      return `
      <div class="inv-row">
        <img src="${imgUrl}" alt="${name}" />
        <div>
          <div class="inv-top">
            <span>${name}</span>
            <span>${escapeHtml(priceStr)}</span>
          </div>
          <p class="inv-meta">${sku} &middot; ${cat}/${sub} &middot; ${avail} &middot; ${sizeCount} sizes</p>
          <div class="inv-actions">
            <button type="button" class="inv-btn" data-edit-id="${id}">Edit</button>
            <button type="button" class="inv-btn" data-toggle-stock="${id}">
              ${p.availability === 'sold-out' ? 'Mark In Stock' : 'Mark Sold Out'}
            </button>
            <button type="button" class="inv-btn danger" data-delete-id="${id}">Delete</button>
          </div>
        </div>
      </div>
    `;
    })
    .join('');
}

adminSearch.addEventListener('input', renderInventory);
refreshBtn.addEventListener('click', () => {
  fetchInventory();
  fetchOrders();
});

newProductScrollBtn.addEventListener('click', () => {
  resetForm();
  document.getElementById('editorPanel').scrollIntoView({ behavior: 'smooth' });
  prodName.focus();
});

// RFC-4180 CSV Parser (supports quoted commas, escaped quotes, CRLF/LF, UTF-8 BOM)
function parseCsvText(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell !== ''));
}

function splitList(val) {
  return String(val || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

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

if (bulkUploadCsvBtn && csvUploadInput) {
  bulkUploadCsvBtn.addEventListener('click', () => {
    csvUploadInput.value = '';
    csvUploadInput.click();
  });

  csvUploadInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setCsvStatus('Reading CSV file...');

    try {
      const text = await file.text();
      const rows = parseCsvText(text);
      if (rows.length < 2) {
        throw new Error('CSV file must include a header row and at least one product row.');
      }

      const headers = rows[0].map((h) => h.toLowerCase().trim());
      const idxOf = (col) => headers.indexOf(col);
      const getVal = (r, col) => {
        const idx = idxOf(col);
        return idx >= 0 && idx < r.length ? r[idx].trim() : '';
      };

      const validPayloads = [];
      const rowErrors = [];
      let skippedBlank = 0;

      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const lineNum = i + 1;
        const name = getVal(r, 'name');
        const priceRaw = getVal(r, 'price_usd') || getVal(r, 'price');

        // Skip unfilled template rows cleanly
        if (!name && !priceRaw) {
          skippedBlank++;
          continue;
        }

        const sku = getVal(r, 'sku');
        const price = Number(priceRaw);
        const categoryRaw = getVal(r, 'category').toLowerCase();
        const category = categoryRaw === 'sneakers' ? 'sneakers' : categoryRaw === 'clothing' ? 'clothing' : '';
        const subCategory = getVal(r, 'sub_category');

        if (!name || !sku || !Number.isFinite(price) || price <= 0 || !category || !subCategory) {
          rowErrors.push(`Row ${lineNum}: requires valid sku, name, price_usd (>0), category (clothing/sneakers), and sub_category.`);
          continue;
        }

        const validSubs = category === 'sneakers' ? SNEAKER_SUBS : CLOTHING_SUBS;
        const matchedSub = validSubs.find((s) => s.toLowerCase() === subCategory.toLowerCase()) || subCategory;

        const availRaw = getVal(r, 'availability').toLowerCase();
        const availability = ['in-stock', 'limited', 'sold-out'].includes(availRaw) ? availRaw : 'in-stock';

        const badgeToneRaw = getVal(r, 'badge_type').toLowerCase();
        const badgeType = ['oxide', 'noir', 'stone'].includes(badgeToneRaw) ? badgeToneRaw : '';

        const allSizes = category === 'sneakers' ? SNEAKER_SIZES : CLOTHING_SIZES;
        const parsedAvailSizes = splitList(getVal(r, 'available_sizes'));
        const defaultSizes = category === 'sneakers'
          ? ['EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44']
          : ['S', 'M', 'L', 'XL'];
        const availableSizes =
          availability === 'sold-out'
            ? []
            : parsedAvailSizes.length
              ? parsedAvailSizes
              : defaultSizes;

        const edits = splitList(getVal(r, 'edits')).map((t) => t.toLowerCase());
        const colors = splitList(getVal(r, 'colors'));
        const rawPhotos = [
          getVal(r, 'photo_1'),
          getVal(r, 'photo_2'),
          getVal(r, 'photo_3'),
          ...splitList(getVal(r, 'images'))
        ].filter(Boolean);
        const images = rawPhotos.length
          ? rawPhotos.map((u) => sanitizeUrl(u))
          : [FALLBACK_IMG];

        const lookbookRaw = getVal(r, 'lookbook').toLowerCase();
        const lookbook = ['true', '1', 'yes', 'y'].includes(lookbookRaw);
        const sortOrderRaw = Number(getVal(r, 'sort_order'));
        const sortOrder = Number.isInteger(sortOrderRaw) && sortOrderRaw >= 0 ? sortOrderRaw : i;

        const rawId = getVal(r, 'id');
        const id = rawId || `aw-${sku.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `${Date.now()}-${i}`}`;

        validPayloads.push({
          id,
          sku,
          name,
          category,
          sub_category: matchedSub,
          edits,
          price: Math.round(price),
          badge: getVal(r, 'badge'),
          badge_type: badgeType,
          availability,
          colors: colors.length ? colors : ['Noir'],
          all_sizes: allSizes,
          available_sizes: availableSizes,
          specs: getVal(r, 'specs'),
          images,
          description: getVal(r, 'description'),
          lookbook,
          sort_order: sortOrder
        });
      }

      if (!validPayloads.length) {
        throw new Error(
          rowErrors.length
            ? rowErrors.slice(0, 3).join(' ')
            : 'No completed product rows found in the CSV. Fill in at least name, sku, and price_usd.'
        );
      }

      const confirmMsg =
        `Upload ${validPayloads.length} product(s) from "${file.name}" to your live Supabase store?` +
        (skippedBlank ? `\n(${skippedBlank} empty template row(s) will be skipped.)` : '') +
        (rowErrors.length ? `\n(${rowErrors.length} invalid row(s) will be skipped.)` : '') +
        '\nExisting product IDs will be updated.';

      if (!window.confirm(confirmMsg)) {
        setCsvStatus('');
        return;
      }

      bulkUploadCsvBtn.disabled = true;
      bulkUploadCsvBtn.textContent = 'Uploading CSV...';
      setCsvStatus(`Uploading ${validPayloads.length} product(s) to Supabase...`);

      const res = await fetch(`${CFG.url}/rest/v1/${CFG.table}?on_conflict=id`, {
        method: 'POST',
        headers: authHeaders({
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=representation'
        }),
        body: JSON.stringify(validPayloads)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(res.status === 403 ? 'Admin role required to bulk-upload products.' : (err.message || `HTTP ${res.status}`));
      }

      const summary =
        `Uploaded ${validPayloads.length} product(s) live from "${file.name}".` +
        (skippedBlank ? ` Skipped ${skippedBlank} blank row(s).` : '') +
        (rowErrors.length ? ` Skipped ${rowErrors.length} invalid row(s): ${rowErrors.slice(0, 2).join(' ')}` : '');

      setCsvStatus(summary, 'ok');
      showToast(`Bulk uploaded ${validPayloads.length} product(s).`);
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

// Admin-Only Sample Product Importer
importSamplesBtn.addEventListener('click', async () => {
  const samples = Array.isArray(window.AETHER_SAMPLE_PRODUCTS) ? window.AETHER_SAMPLE_PRODUCTS : [];
  if (!samples.length) {
    showToast('Sample catalogue file not loaded.');
    return;
  }
  if (!window.confirm(`Import ${samples.length} sample products into your live Supabase catalogue? Existing IDs will be updated.`)) {
    return;
  }

  importSamplesBtn.disabled = true;
  importSamplesBtn.textContent = 'Importing...';
  try {
    const res = await fetch(`${CFG.url}/rest/v1/${CFG.table}?on_conflict=id`, {
      method: 'POST',
      headers: authHeaders({
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation'
      }),
      body: JSON.stringify(samples)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(res.status === 403 ? 'Admin role required to import products.' : (err.message || `HTTP ${res.status}`));
    }
    showToast(`Imported ${samples.length} sample products.`);
    fetchInventory();
  } catch (err) {
    showToast(`Import failed: ${err.message}`);
  } finally {
    importSamplesBtn.disabled = false;
    importSamplesBtn.textContent = 'Import Sample Products';
  }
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
  const cleanImages = currentImages.map((u) => sanitizeUrl(u)).filter(Boolean);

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
      throw new Error(res.status === 403 ? 'Admin role required to modify products.' : (err.message || `HTTP ${res.status}`));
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

    currentImages = [...(p.images || [])].map((u) => sanitizeUrl(u));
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
      if (!res.ok) throw new Error(res.status === 403 ? 'Admin role required.' : 'Update failed');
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
      if (!res.ok) throw new Error(res.status === 403 ? 'Admin role required.' : 'Delete failed');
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
      throw new Error(res.status === 403 ? 'Admin role required to save settings.' : (err.message || `HTTP ${res.status}`));
    }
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

// Read-Only Orders List
async function fetchOrders() {
  setEmptyMessage(ordersList, 'Loading orders from Supabase...');
  try {
    const res = await fetch(`${CFG.url}/rest/v1/orders?select=*&order=created_at.desc&limit=100`, {
      headers: authHeaders({ Accept: 'application/json' })
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('Access denied. Admin role (app_metadata.role = "admin") is required to view orders.');
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${res.status}`);
    }
    const rows = await res.json();
    liveOrders = Array.isArray(rows) ? rows : [];
    renderOrders();
  } catch (err) {
    ordersCount.textContent = '0';
    setEmptyMessage(ordersList, `Could not load orders: ${err.message}`, true);
  }
}

function renderOrders() {
  const statusFilter = orderStatusFilter.value;
  const q = orderSearch.value.trim().toLowerCase();

  const filtered = liveOrders.filter((o) => {
    if (statusFilter !== 'all' && (o.payment_status || 'pending') !== statusFilter) return false;
    if (q) {
      const hay = `${o.reference || ''} ${o.customer_name || ''} ${o.customer_email || ''} ${o.city || ''} ${o.country || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  ordersCount.textContent = String(filtered.length);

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
      const statusClass = ['paid', 'pending', 'failed', 'abandoned'].includes(statusRaw)
        ? `status-${statusRaw}`
        : 'status-pending';
      const env = escapeHtml((o.environment || 'test').toUpperCase());
      const items = Array.isArray(o.items) ? o.items : [];
      const itemsHtml = items.length
        ? items
            .map((it) => {
              const qty = Number(it.qty || 1);
              const name = escapeHtml(it.name || it.id || 'Item');
              const meta = [it.size, it.color].filter(Boolean).map(escapeHtml).join(' · ');
              const line = it.line_total_ngn != null
                ? ` — ${escapeHtml(formatNgn(it.line_total_ngn))}`
                : it.price != null
                  ? ` — $${Number(it.price).toLocaleString()}`
                  : '';
              return `<li>${qty}&times; ${name}${meta ? ` (${meta})` : ''}${line}</li>`;
            })
            .join('')
        : '<li>No item breakdown stored</li>';

      const zoneLabel =
        o.delivery_zone === 'local'
          ? 'Nigeria Local'
          : o.delivery_zone === 'africa'
            ? 'Pan-African DHL'
            : escapeHtml(o.delivery_zone || '—');

      const discountRow =
        Number(o.discount_ngn) > 0
          ? `<span>Discount${o.promo_code ? ` (${escapeHtml(o.promo_code)})` : ''}: -${escapeHtml(formatNgn(o.discount_ngn))}</span>`
          : '';

      return `
      <article class="order-card">
        <div class="order-card-top">
          <div class="order-ref-group">
            <span class="order-ref">${escapeHtml(o.reference || '—')}</span>
            <span class="order-date">${escapeHtml(formatDate(o.created_at))}${o.paid_at ? ` · Paid ${escapeHtml(formatDate(o.paid_at))}` : ''}</span>
          </div>
          <div class="order-badges">
            <span class="env-pill">${env}</span>
            <span class="status-pill ${statusClass}">${escapeHtml(statusRaw)}</span>
          </div>
        </div>
        <div class="order-grid">
          <div>
            <p class="order-block-label">Customer</p>
            <p><strong>${escapeHtml(o.customer_name || '—')}</strong></p>
            <p class="muted-xs">${escapeHtml(o.customer_email || '—')}</p>
            <p class="muted-xs">${escapeHtml(o.customer_phone || '—')}</p>
          </div>
          <div>
            <p class="order-block-label">Delivery (${zoneLabel})</p>
            <p>${escapeHtml(o.address || '—')}</p>
            <p class="muted-xs">${escapeHtml([o.city, o.country].filter(Boolean).join(', ') || '—')}</p>
          </div>
          <div>
            <p class="order-block-label">Totals (${escapeHtml(o.currency || 'NGN')})</p>
            <div class="order-totals">
              <span>Subtotal: ${escapeHtml(formatNgn(o.subtotal_ngn))}</span>
              ${discountRow}
              <span>Delivery: ${Number(o.delivery_ngn) === 0 ? 'Complimentary' : escapeHtml(formatNgn(o.delivery_ngn))}</span>
              <span class="order-total-main">Total: ${escapeHtml(formatNgn(o.total_ngn))}</span>
            </div>
          </div>
        </div>
        <div>
          <p class="order-block-label">Items (${items.length})</p>
          <ul class="order-items-list">${itemsHtml}</ul>
        </div>
      </article>
    `;
    })
    .join('');
}

orderStatusFilter.addEventListener('change', renderOrders);
orderSearch.addEventListener('input', renderOrders);
refreshOrdersBtn.addEventListener('click', fetchOrders);

function enterDashboard() {
  loginSection.hidden = true;
  dashboardSection.hidden = false;
  signOutBtn.hidden = false;
  updateRoleWarning();
  syncCategoryControls(true);
  fetchStoreSettings();
  fetchInventory();
  fetchOrders();
}

// Init
if (session && session.access_token) {
  enterDashboard();
}
