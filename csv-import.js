/* ==========================================================================
   AETHER WEARS — CSV Bulk Import Engine (pure logic, no DOM, no network)
   Used by admin.js. Exposed as window.AetherCsv so it can be unit-tested.

   Rules:
   - Blank cell on an EXISTING product  -> keep the current value.
   - Blank cell on a NEW product        -> error if the field is required.
   - "CLEAR" in an optional cell        -> empty that field.
   - Values are only accepted from the same lists the Studio Admin form uses.
   - Duplicate ids/SKUs in one file     -> whole file rejected, rows reported.
   - Photos must be full https:// URLs or ./public/... paths in this repo.
   ========================================================================== */

(function (global) {
  'use strict';

  const CLOTHING_SUBS = ['T-shirts', 'Hoodies', 'Sweatshirts', 'Jeans', 'Trousers', 'Shorts', 'Jackets', 'Tracksuits'];
  const SNEAKER_SUBS = ['Lifestyle', 'Running', 'Basketball', 'Casual', 'High-top', 'Low-top'];
  const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  const SNEAKER_SIZES = ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'];
  const EDIT_TAGS = ['new', 'limited', 'bestsellers', 'outerwear', 'essentials', 'sneakers'];
  const AVAILABILITY = ['in-stock', 'limited', 'sold-out'];
  const BADGE_TONES = ['oxide', 'noir', 'stone'];
  const CLEAR_TOKEN = 'CLEAR';

  const HEADERS = [
    'id', 'sku', 'name', 'price_usd', 'category', 'sub_category', 'availability',
    'badge', 'badge_type', 'available_sizes', 'edits', 'colors', 'specs',
    'description', 'photo_1', 'photo_2', 'photo_3', 'lookbook', 'sort_order'
  ];
  const CLEARABLE = new Set(['badge', 'badge_type', 'edits', 'specs', 'description', 'photo_2', 'photo_3']);

  // ---------------------------------------------------------------------
  // RFC-4180 CSV parser (quoted commas, "" escapes, CRLF/LF, UTF-8 BOM)
  // Returns an array of rows; each row is an array of trimmed cell strings.
  // ---------------------------------------------------------------------
  function parseCsv(rawText) {
    const text = String(rawText == null ? '' : rawText).replace(/^\uFEFF/, '');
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
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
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
    return rows;
  }

  function splitList(val) {
    return String(val || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function slugFromSku(sku) {
    return String(sku || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function quote(v) {
    return `"${String(v)}"`;
  }

  // Photo rule: full https:// URL, or a ./public/... image path in this repo.
  function validatePhoto(value, col) {
    const v = String(value).trim();
    if (/^https:\/\//i.test(v)) {
      try {
        const u = new URL(v);
        if (u.protocol === 'https:' && u.hostname) return { ok: true, value: u.href };
      } catch (e) {
        // fall through
      }
      return { ok: false, error: `${col} ${quote(v)} is not a valid web address.` };
    }
    if (/^http:\/\//i.test(v)) {
      return { ok: false, error: `${col} ${quote(v)} must start with https:// (http:// images are blocked by browsers on the live site).` };
    }
    if (/^\.\/public\/[A-Za-z0-9._\-/]+\.(jpe?g|png|webp|avif|gif)$/i.test(v) && !v.includes('..')) {
      return { ok: true, value: v };
    }
    if (/^[^/\\:]+\.(jpe?g|png|webp|avif|gif|heic)$/i.test(v)) {
      return {
        ok: false,
        error: `${col} ${quote(v)} is just a file name, so the website cannot find it. Upload the photo in Studio Admin (Product Photos) or Supabase Storage, then paste its full public link (https://...).`
      };
    }
    return {
      ok: false,
      error: `${col} ${quote(v)} is not accepted. Use a full https:// image link or a ./public/... path from the website files.`
    };
  }

  function normalizeSize(raw, category) {
    const s = String(raw).trim().toUpperCase().replace(/\s+/g, ' ');
    if (category === 'sneakers') {
      const m = s.match(/^EU ?(\d{2})$/);
      return m ? `EU ${m[1]}` : s;
    }
    return s;
  }

  // Map a DB row to the editable field set (or null for new products).
  function baseFromExisting(p) {
    if (!p) return null;
    return {
      id: String(p.id),
      sku: p.sku == null ? '' : String(p.sku),
      name: p.name == null ? '' : String(p.name),
      price: p.price == null ? null : Number(p.price),
      category: p.category == null ? '' : String(p.category),
      sub_category: p.sub_category == null ? '' : String(p.sub_category),
      availability: p.availability == null ? '' : String(p.availability),
      badge: p.badge == null ? '' : String(p.badge),
      badge_type: p.badge_type == null ? '' : String(p.badge_type),
      available_sizes: Array.isArray(p.available_sizes) ? p.available_sizes.map(String) : [],
      edits: Array.isArray(p.edits) ? p.edits.map(String) : [],
      colors: Array.isArray(p.colors) ? p.colors.map(String) : [],
      specs: p.specs == null ? '' : String(p.specs),
      description: p.description == null ? '' : String(p.description),
      images: Array.isArray(p.images) ? p.images.map(String) : [],
      lookbook: Boolean(p.lookbook),
      sort_order: Number.isInteger(p.sort_order) ? p.sort_order : null
    };
  }

  // ---------------------------------------------------------------------
  // Main entry: validate a CSV against the current live products.
  // Returns:
  //   { fileErrors: [], duplicates: [], rowErrors: [{row, messages}],
  //     products: [{row, action, payload}], skippedBlank, dataRowCount }
  // ---------------------------------------------------------------------
  function buildImport(csvText, existingProducts) {
    const result = {
      fileErrors: [],
      duplicates: [],
      rowErrors: [],
      products: [],
      skippedBlank: 0,
      dataRowCount: 0
    };

    const rows = parseCsv(csvText);
    if (!rows.length || rows[0].every((c) => c === '')) {
      result.fileErrors.push('The file is empty. Download the CSV template and keep its header row.');
      return result;
    }

    // ----- Header checks -----
    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const unknown = headers.filter((h) => h && !HEADERS.includes(h));
    const seen = new Set();
    const repeated = [];
    headers.forEach((h) => {
      if (!h) return;
      if (seen.has(h)) repeated.push(h);
      seen.add(h);
    });
    if (unknown.length) {
      result.fileErrors.push(
        `Unknown column(s): ${unknown.map(quote).join(', ')}. Use the header row from the downloadable template (allowed: ${HEADERS.join(', ')}).`
      );
    }
    if (repeated.length) {
      result.fileErrors.push(`Column(s) appear more than once: ${repeated.map(quote).join(', ')}.`);
    }
    if (headers.some((h) => h === '')) {
      result.fileErrors.push('The header row has an empty column name. Remove empty columns or use the template header.');
    }
    if (!headers.includes('id') && !headers.includes('sku')) {
      result.fileErrors.push('The file needs an "id" or "sku" column so each row can be matched to a product.');
    }
    if (result.fileErrors.length) return result;

    const col = {};
    headers.forEach((h, i) => { col[h] = i; });
    const has = (name) => Object.prototype.hasOwnProperty.call(col, name);
    const cell = (r, name) => (has(name) && col[name] < r.length ? String(r[col[name]]).trim() : '');

    // ----- Existing products lookup -----
    const existingList = Array.isArray(existingProducts) ? existingProducts : [];
    const byId = new Map();
    const bySku = new Map();
    let maxSort = 0;
    existingList.forEach((p) => {
      if (!p || p.id == null) return;
      byId.set(String(p.id), p);
      if (p.sku) bySku.set(String(p.sku).trim().toLowerCase(), p);
      if (Number.isInteger(p.sort_order) && p.sort_order > maxSort) maxSort = p.sort_order;
    });

    // ----- Pass 1: resolve ids & detect duplicates BEFORE any validation -----
    const dataRows = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const rowNum = i + 1; // spreadsheet line number (header = line 1)
      if (r.every((c) => c === '')) {
        result.skippedBlank++;
        continue;
      }
      result.dataRowCount++;
      const idCell = cell(r, 'id');
      const skuCell = cell(r, 'sku');
      let resolvedId = '';
      if (idCell) resolvedId = idCell;
      else if (skuCell && bySku.has(skuCell.toLowerCase())) resolvedId = String(bySku.get(skuCell.toLowerCase()).id);
      else if (skuCell) resolvedId = slugFromSku(skuCell);
      dataRows.push({ r, rowNum, resolvedId, skuCell });
    }

    if (!dataRows.length) {
      result.fileErrors.push('No product rows found. Add at least one product below the header row.');
      return result;
    }

    const idRows = new Map();
    const skuRows = new Map();
    dataRows.forEach((d) => {
      if (d.resolvedId) {
        if (!idRows.has(d.resolvedId)) idRows.set(d.resolvedId, []);
        idRows.get(d.resolvedId).push(d.rowNum);
      }
      if (d.skuCell) {
        const k = d.skuCell.toLowerCase();
        if (!skuRows.has(k)) skuRows.set(k, []);
        skuRows.get(k).push(d.rowNum);
      }
    });
    idRows.forEach((rowNums, id) => {
      if (rowNums.length > 1) {
        result.duplicates.push({ kind: 'id', value: id, rows: rowNums });
      }
    });
    skuRows.forEach((rowNums, sku) => {
      if (rowNums.length > 1) {
        const sameAsIdDup = result.duplicates.some(
          (d) => d.kind === 'id' && d.rows.join(',') === rowNums.join(',')
        );
        if (!sameAsIdDup) result.duplicates.push({ kind: 'sku', value: sku.toUpperCase(), rows: rowNums });
      }
    });
    if (result.duplicates.length) return result;

    // ----- Pass 2: validate & merge each row -----
    let newCounter = 0;
    dataRows.forEach((d) => {
      const { r, rowNum, resolvedId } = d;
      const errs = [];

      if (r.length > headers.length) {
        errs.push(`has ${r.length} cells but the header has ${headers.length}. A value containing commas must be wrapped in double quotes.`);
      }

      if (!resolvedId) {
        errs.push('needs an id or sku.');
        result.rowErrors.push({ row: rowNum, messages: errs });
        return;
      }
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(resolvedId)) {
        errs.push(`id ${quote(resolvedId)} may only contain letters, numbers, "-" and "_".`);
      }

      const existing = byId.get(resolvedId) || null;
      const base = baseFromExisting(existing);
      const isNew = !base;
      const out = base
        ? { ...base, available_sizes: [...base.available_sizes], edits: [...base.edits], colors: [...base.colors], images: [...base.images] }
        : {
            id: resolvedId, sku: '', name: '', price: null, category: '', sub_category: '',
            availability: '', badge: '', badge_type: '', available_sizes: null, edits: [],
            colors: [], specs: '', description: '', images: [], lookbook: false, sort_order: null
          };
      out.id = resolvedId;

      // Returns: undefined = keep current, CLEAR_TOKEN = clear, string = new value
      const take = (name) => {
        const v = cell(r, name);
        if (v === '') return undefined;
        if (v.toUpperCase() === CLEAR_TOKEN) {
          if (CLEARABLE.has(name)) return CLEAR_TOKEN;
          errs.push(`${name} cannot be cleared (it is required).`);
          return undefined;
        }
        return v;
      };

      // Text fields
      const sku = take('sku');
      if (sku !== undefined) out.sku = sku;
      const name = take('name');
      if (name !== undefined) {
        if (name.length > 120) errs.push('name is longer than 120 characters.');
        out.name = name;
      }
      const badge = take('badge');
      if (badge === CLEAR_TOKEN) out.badge = '';
      else if (badge !== undefined) {
        if (badge.length > 24) errs.push('badge is longer than 24 characters.');
        out.badge = badge;
      }
      const specs = take('specs');
      if (specs === CLEAR_TOKEN) out.specs = '';
      else if (specs !== undefined) out.specs = specs;
      const desc = take('description');
      if (desc === CLEAR_TOKEN) out.description = '';
      else if (desc !== undefined) out.description = desc;

      // Price
      const priceRaw = take('price_usd');
      if (priceRaw !== undefined) {
        if (!/^\d+$/.test(priceRaw) || Number(priceRaw) <= 0) {
          errs.push(`price_usd ${quote(priceRaw)} must be a whole number above 0 (no $ sign, commas or decimals), e.g. 185.`);
        } else {
          out.price = Number(priceRaw);
        }
      }

      // Category
      const catRaw = take('category');
      if (catRaw !== undefined) {
        const c = catRaw.toLowerCase();
        if (c === 'clothing' || c === 'sneakers') out.category = c;
        else errs.push(`category ${quote(catRaw)} is not allowed. Use: clothing, sneakers.`);
      }

      // Availability
      const availRaw = take('availability');
      if (availRaw !== undefined) {
        const a = availRaw.toLowerCase();
        if (AVAILABILITY.includes(a)) out.availability = a;
        else errs.push(`availability ${quote(availRaw)} is not allowed. Use exactly one of: ${AVAILABILITY.join(', ')}.`);
      }

      // Badge tone
      const toneRaw = take('badge_type');
      if (toneRaw === CLEAR_TOKEN) out.badge_type = '';
      else if (toneRaw !== undefined) {
        const t = toneRaw.toLowerCase();
        if (BADGE_TONES.includes(t)) out.badge_type = t;
        else errs.push(`badge_type ${quote(toneRaw)} is not allowed. Use: ${BADGE_TONES.join(', ')} (or CLEAR for none).`);
      }

      // Edits / collection tags
      const editsRaw = take('edits');
      if (editsRaw === CLEAR_TOKEN) out.edits = [];
      else if (editsRaw !== undefined) {
        const tags = splitList(editsRaw).map((t) => t.toLowerCase());
        const bad = tags.filter((t) => !EDIT_TAGS.includes(t));
        if (bad.length) errs.push(`edits ${bad.map(quote).join(', ')} not allowed. Use: ${EDIT_TAGS.join(', ')}.`);
        else out.edits = Array.from(new Set(tags));
      }

      // Colours
      const colorsRaw = take('colors');
      if (colorsRaw !== undefined) {
        const list = splitList(colorsRaw);
        if (!list.length) errs.push('colors must list at least one colour.');
        else if (list.some((c) => c.length > 40)) errs.push('each colour must be 40 characters or fewer.');
        else out.colors = list;
      }

      // Lookbook
      const lookRaw = take('lookbook');
      if (lookRaw !== undefined) {
        const l = lookRaw.toLowerCase();
        if (['true', 'yes', '1'].includes(l)) out.lookbook = true;
        else if (['false', 'no', '0'].includes(l)) out.lookbook = false;
        else errs.push(`lookbook ${quote(lookRaw)} must be TRUE or FALSE.`);
      }

      // Sort order
      const sortRaw = take('sort_order');
      if (sortRaw !== undefined) {
        if (!/^\d+$/.test(sortRaw)) errs.push(`sort_order ${quote(sortRaw)} must be a whole number (0 or more).`);
        else out.sort_order = Number(sortRaw);
      }

      // Photos (positional merge: blank keeps the current photo in that slot)
      const currentImages = out.images;
      const merged = [];
      ['photo_1', 'photo_2', 'photo_3'].forEach((name, idx) => {
        const v = take(name);
        if (v === CLEAR_TOKEN) {
          merged[idx] = null;
        } else if (v !== undefined) {
          const check = validatePhoto(v, name);
          if (check.ok) merged[idx] = check.value;
          else {
            errs.push(check.error);
            merged[idx] = currentImages[idx] || null;
          }
        } else {
          merged[idx] = currentImages[idx] || null;
        }
      });
      out.images = merged.filter(Boolean).concat(currentImages.slice(3));

      // ----- Validation on the merged result (covers new & updated rows) -----
      const req = (cond, label) => {
        if (!cond) errs.push(isNew ? `${label} is required for a new product.` : `${label} is missing on this product; please fill it in.`);
      };
      req(out.sku, 'sku');
      req(out.name, 'name');
      req(out.price != null && out.price > 0, 'price_usd');
      req(out.category, 'category');
      req(out.availability, 'availability');
      req(out.colors.length > 0, 'colors');
      req(out.images.length > 0, 'photo_1');

      if (out.category) {
        const subs = out.category === 'sneakers' ? SNEAKER_SUBS : CLOTHING_SUBS;
        const subRaw = take('sub_category');
        const candidate = subRaw !== undefined ? subRaw : out.sub_category;
        if (!candidate) {
          req(false, 'sub_category');
        } else {
          const match = subs.find((s) => s.toLowerCase() === String(candidate).toLowerCase());
          if (match) out.sub_category = match;
          else {
            errs.push(
              `sub_category ${quote(candidate)} is not allowed for ${out.category}. Use: ${subs.join(', ')}.`
            );
          }
        }

        const allowedSizes = out.category === 'sneakers' ? SNEAKER_SIZES : CLOTHING_SIZES;
        const sizesRaw = take('available_sizes');
        if (out.availability === 'sold-out') {
          out.available_sizes = [];
        } else {
          let sizes = null;
          if (sizesRaw !== undefined) {
            sizes = splitList(sizesRaw).map((s) => normalizeSize(s, out.category));
          } else if (Array.isArray(out.available_sizes)) {
            sizes = out.available_sizes.map((s) => normalizeSize(s, out.category));
          }
          if (!sizes || !sizes.length) {
            errs.push(
              `available_sizes is required when availability is ${quote(out.availability || 'not sold-out')}. List the sizes in stock (e.g. ${out.category === 'sneakers' ? '"EU 40, EU 41"' : '"S, M, L"'}), or set availability to sold-out.`
            );
          } else {
            const bad = sizes.filter((s) => !allowedSizes.includes(s));
            if (bad.length) {
              errs.push(`available_sizes ${bad.map(quote).join(', ')} not allowed for ${out.category}. Use: ${allowedSizes.join(', ')}.`);
            } else {
              out.available_sizes = allowedSizes.filter((s) => sizes.includes(s));
            }
          }
        }
      }

      if (errs.length) {
        result.rowErrors.push({ row: rowNum, messages: errs });
        return;
      }

      if (out.sort_order == null) {
        newCounter++;
        out.sort_order = maxSort + newCounter;
      }

      const allSizes = out.category === 'sneakers' ? SNEAKER_SIZES : CLOTHING_SIZES;
      result.products.push({
        row: rowNum,
        action: isNew ? 'create' : 'update',
        payload: {
          id: out.id,
          sku: out.sku,
          name: out.name,
          category: out.category,
          sub_category: out.sub_category,
          edits: out.edits,
          price: out.price,
          badge: out.badge,
          badge_type: out.badge_type,
          availability: out.availability,
          colors: out.colors,
          all_sizes: allSizes.slice(),
          available_sizes: out.available_sizes,
          specs: out.specs,
          images: out.images,
          description: out.description,
          lookbook: out.lookbook,
          sort_order: out.sort_order
        }
      });
    });

    return result;
  }

  function formatReport(result, maxLines) {
    const limit = maxLines || 25;
    const lines = [];
    result.fileErrors.forEach((e) => lines.push(`• ${e}`));
    result.duplicates.forEach((d) => {
      lines.push(`• Duplicate ${d.kind} ${quote(d.value)} appears in rows ${d.rows.join(', ')}.`);
    });
    result.rowErrors.forEach((e) => {
      e.messages.forEach((m) => lines.push(`• Row ${e.row}: ${m}`));
    });
    if (lines.length > limit) {
      const extra = lines.length - limit;
      return lines.slice(0, limit).concat(`…and ${extra} more issue(s).`).join('\n');
    }
    return lines.join('\n');
  }

  global.AetherCsv = {
    HEADERS,
    CLOTHING_SUBS,
    SNEAKER_SUBS,
    CLOTHING_SIZES,
    SNEAKER_SIZES,
    EDIT_TAGS,
    AVAILABILITY,
    BADGE_TONES,
    parseCsv,
    validatePhoto,
    buildImport,
    formatReport
  };
})(typeof window !== 'undefined' ? window : globalThis);
