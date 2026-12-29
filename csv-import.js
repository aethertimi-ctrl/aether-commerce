/* ==========================================================================
   AETHER WEARS — CSV Bulk Import & Export Engine (pure logic, no DOM, no network)
   Matches the official 27-column NGN Merchandising Template while preserving
   backward compatibility with legacy 19-column price_usd sheets.

   Rules:
   - Blank cell on an EXISTING product  -> keep the current value.
   - Blank cell on a NEW product        -> error if the field is required.
   - "CLEAR" in an optional cell        -> empty that field.
   - Supports Clothing & Footwear (Sneakers), pipe (|) or comma (,) lists,
     in_stock / limited / sold_out, Alpha / Waist (inches) / UK / EU size
     systems, range shorthands (e.g. "32-40", "UK 7-11", "S-XL"), and
     auto-matching bare photo filenames uploaded to Supabase Storage.
   ========================================================================== */

(function (global) {
  'use strict';

  const CLOTHING_SUBS = [
    'Jackets', 'Shirts', 'T-shirts', 'Hoodies', 'Sweatshirts',
    'Jeans', 'Trousers', 'Shorts', 'Tracksuits'
  ];
  const FOOTWEAR_SUBS = [
    'Sneakers', 'Lifestyle', 'Running', 'Basketball', 'Casual',
    'High-top', 'Low-top', 'Skate', 'Slides', 'Boots'
  ];
  const SNEAKER_SUBS = FOOTWEAR_SUBS;

  const ALPHA_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  const WAIST_SIZES = ['28', '29', '30', '31', '32', '33', '34', '36', '38', '40', '42'];
  const UK_SIZES = [
    'UK 3.5', 'UK 4', 'UK 4.5', 'UK 5', 'UK 5.5', 'UK 6', 'UK 6.5',
    'UK 7', 'UK 7.5', 'UK 8', 'UK 8.5', 'UK 9', 'UK 9.5', 'UK 10',
    'UK 10.5', 'UK 11', 'UK 11.5', 'UK 12', 'UK 13'
  ];
  const EU_SIZES = ['EU 36', 'EU 37', 'EU 38', 'EU 39', 'EU 40', 'EU 41', 'EU 42', 'EU 43', 'EU 44', 'EU 45', 'EU 46'];
  const ONE_SIZES = ['ONE SIZE'];

  const CLOTHING_SIZES = ALPHA_SIZES;
  const SNEAKER_SIZES = EU_SIZES;

  const SIZE_SYSTEMS = {
    Alpha: ALPHA_SIZES,
    'Waist (inches)': WAIST_SIZES,
    UK: UK_SIZES,
    EU: EU_SIZES,
    'One Size': ONE_SIZES
  };

  const EDIT_TAGS = ['new', 'limited', 'bestsellers', 'outerwear', 'essentials', 'sneakers'];
  const AVAILABILITY = ['in-stock', 'limited', 'sold-out'];
  const BADGE_TONES = ['oxide', 'noir', 'stone'];
  const CLEAR_TOKEN = 'CLEAR';

  // Official 27-column AETHER WEARS NGN template header
  const HEADERS = [
    'id', 'sku', 'name', 'price_ngn', 'category', 'sub_category', 'availability',
    'badge', 'badge_type', 'available_sizes', 'edits', 'colors', 'specs',
    'description', 'photo_1', 'photo_2', 'photo_3', 'lookbook', 'sort_order',
    'compare_at_price_ngn', 'vat_included', 'stock_qty', 'size_system',
    'material', 'care_instructions', 'country_of_origin', 'return_policy'
  ];
  const ALLOWED_HEADERS = HEADERS.concat(['price_usd']);

  const CLEARABLE = new Set([
    'badge', 'badge_type', 'edits', 'specs', 'description', 'photo_2', 'photo_3',
    'compare_at_price_ngn', 'stock_qty', 'material', 'care_instructions',
    'country_of_origin', 'return_policy'
  ]);

  function isFootwearCategory(cat) {
    const c = String(cat || '').toLowerCase();
    return c === 'footwear' || c === 'sneakers';
  }

  function normalizeCategory(raw) {
    const c = String(raw || '').trim().toLowerCase();
    if (c === 'clothing') return 'clothing';
    if (c === 'footwear') return 'footwear';
    if (c === 'sneakers') return 'sneakers';
    return null;
  }

  function normalizeAvailability(raw) {
    const a = String(raw || '').trim().toLowerCase();
    if (a === 'in-stock' || a === 'in_stock') return 'in-stock';
    if (a === 'limited' || a === 'low-stock' || a === 'low_stock') return 'limited';
    if (a === 'sold-out' || a === 'sold_out') return 'sold-out';
    return null;
  }

  function normalizeSizeSystem(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!s) return null;
    if (s === 'alpha' || s === 'letter' || s === 'apparel') return 'Alpha';
    if (s === 'waist' || s === 'waist (inches)' || s === 'waist_inches' || s === 'waist (in)' || s === 'inches') return 'Waist (inches)';
    if (s === 'uk' || s === 'uk footwear') return 'UK';
    if (s === 'eu' || s === 'eu footwear') return 'EU';
    if (s === 'one size' || s === 'onesize' || s === 'os') return 'One Size';
    return null;
  }

  // RFC-4180 CSV parser (quoted commas, "" escapes, CRLF/LF, UTF-8 BOM)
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

  // Supports BOTH pipe (|) and comma (,) list separators (e.g. "Black|Light blue|White" or "Noir, Bone")
  function splitList(val) {
    return String(val || '')
      .split(/[|,]/)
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

  function validatePhoto(value, col, storageMap) {
    const v = String(value).trim();
    if (/^https:\/\//i.test(v)) {
      try {
        const u = new URL(v);
        if (u.protocol === 'https:' && u.hostname) return { ok: true, value: u.href };
      } catch {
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
      const cleanLower = v.replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase();
      const rawLower = v.toLowerCase();
      if (storageMap && typeof storageMap.get === 'function') {
        const matchedUrl = storageMap.get(rawLower) || storageMap.get(cleanLower);
        if (matchedUrl) return { ok: true, value: matchedUrl };
      }
      return {
        ok: false,
        error: `${col} ${quote(v)} is just a file name and has not been uploaded to Supabase Storage yet. Upload your photos first in Studio Admin -> Bulk CSV ("Step 1: Batch Upload Product Photos"), or paste a full https:// image link.`
      };
    }
    return {
      ok: false,
      error: `${col} ${quote(v)} is not accepted. Use a full https:// image link or a ./public/... path from the website files.`
    };
  }

  function normalizeSingleSizeToken(raw, sizeSystem) {
    const s = String(raw).trim().toUpperCase().replace(/\s+/g, ' ');
    if (sizeSystem === 'UK') {
      const m = s.match(/^(?:UK ?)?(\d{1,2}(?:\.5)?)$/);
      return m ? `UK ${m[1]}` : s;
    }
    if (sizeSystem === 'EU') {
      const m = s.match(/^(?:EU ?)?(\d{2})$/);
      return m ? `EU ${m[1]}` : s;
    }
    if (sizeSystem === 'Waist (inches)') {
      const m = s.match(/^W?(\d{2})(?: ?(?:IN|"))?$/);
      return m ? m[1] : s;
    }
    if (sizeSystem === 'One Size') {
      if (['ONE SIZE', 'ONESIZE', 'OS', 'FREE', 'FREE SIZE'].includes(s)) return 'ONE SIZE';
      return s;
    }
    return s;
  }

  // Expand range tokens such as "32-40", "UK 7-11", "EU 40-44", or "S-XL"
  function expandSizeTokens(rawCell, sizeSystem) {
    const tokens = splitList(rawCell);
    const expanded = [];

    for (const tok of tokens) {
      const clean = tok.trim().toUpperCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ');
      if (sizeSystem === 'Alpha') {
        const m = clean.match(/^(XS|S|M|L|XL|XXL)\s*-\s*(XS|S|M|L|XL|XXL)$/);
        if (m) {
          const i1 = ALPHA_SIZES.indexOf(m[1]);
          const i2 = ALPHA_SIZES.indexOf(m[2]);
          if (i1 !== -1 && i2 !== -1 && i1 <= i2) {
            for (let i = i1; i <= i2; i++) expanded.push(ALPHA_SIZES[i]);
            continue;
          }
        }
      } else if (sizeSystem === 'Waist (inches)') {
        const m = clean.match(/^W?(\d{2})\s*-\s*W?(\d{2})$/);
        if (m) {
          const n1 = Number(m[1]);
          const n2 = Number(m[2]);
          if (n1 <= n2 && n1 >= 26 && n2 <= 44) {
            const step = n1 % 2 === 0 && n2 % 2 === 0 ? 2 : 1;
            for (let n = n1; n <= n2; n += step) {
              if (WAIST_SIZES.includes(String(n))) expanded.push(String(n));
            }
            continue;
          }
        }
      } else if (sizeSystem === 'UK') {
        const m = clean.match(/^(?:UK ?)?(\d{1,2})\s*-\s*(?:UK ?)?(\d{1,2})$/);
        if (m) {
          const n1 = Number(m[1]);
          const n2 = Number(m[2]);
          if (n1 <= n2 && n1 >= 3 && n2 <= 13) {
            for (let n = n1; n <= n2; n += 1) expanded.push(`UK ${n}`);
            continue;
          }
        }
      } else if (sizeSystem === 'EU') {
        const m = clean.match(/^(?:EU ?)?(\d{2})\s*-\s*(?:EU ?)?(\d{2})$/);
        if (m) {
          const n1 = Number(m[1]);
          const n2 = Number(m[2]);
          if (n1 <= n2 && n1 >= 36 && n2 <= 46) {
            for (let n = n1; n <= n2; n += 1) expanded.push(`EU ${n}`);
            continue;
          }
        }
      }

      expanded.push(normalizeSingleSizeToken(tok, sizeSystem));
    }
    return expanded;
  }

  function inferSizeSystem(category, sizesArr, existingSystem) {
    const normExisting = normalizeSizeSystem(existingSystem);
    const isFoot = isFootwearCategory(category);
    if (normExisting) {
      const existingIsFoot = normExisting === 'UK' || normExisting === 'EU';
      if (isFoot === existingIsFoot || normExisting === 'One Size') return normExisting;
    }
    if (Array.isArray(sizesArr) && sizesArr.length) {
      const first = String(sizesArr[0]).trim().toUpperCase();
      if (isFoot) {
        if (/^UK\b/.test(first)) return 'UK';
        return 'EU';
      }
      if (/^\d{2}(\s*-\s*\d{2})?$/.test(first)) return 'Waist (inches)';
    }
    return isFoot ? 'EU' : 'Alpha';
  }

  function allSizesForSystem(sizeSystem) {
    if (sizeSystem === 'Waist (inches)') return ['28', '30', '32', '34', '36', '38', '40'];
    if (sizeSystem === 'UK') return ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11', 'UK 12'];
    if (sizeSystem === 'EU') return EU_SIZES.slice();
    if (sizeSystem === 'One Size') return ONE_SIZES.slice();
    return ALPHA_SIZES.slice();
  }

  function baseFromExisting(p, rateNgn) {
    if (!p) return null;
    const rawPriceUsd = p.price == null ? null : Number(p.price);
    const rawPriceNgn = p.price_ngn != null ? Number(p.price_ngn) : (rawPriceUsd != null && rawPriceUsd > 0 ? Math.round(rawPriceUsd * rateNgn) : null);
    const cat = normalizeCategory(p.category) || String(p.category || '');
    const availNorm = normalizeAvailability(p.availability) || String(p.availability || '');
    const availSizes = Array.isArray(p.available_sizes) ? p.available_sizes.map(String) : [];

    return {
      id: String(p.id),
      sku: p.sku == null ? '' : String(p.sku),
      name: p.name == null ? '' : String(p.name),
      price: rawPriceUsd,
      price_ngn: rawPriceNgn,
      compare_at_price_ngn: p.compare_at_price_ngn != null ? Number(p.compare_at_price_ngn) : null,
      vat_included: p.vat_included == null ? true : Boolean(p.vat_included),
      stock_qty: p.stock_qty != null && p.stock_qty !== '' ? Number(p.stock_qty) : null,
      size_system: inferSizeSystem(cat, availSizes, p.size_system),
      material: p.material == null ? '' : String(p.material),
      care_instructions: p.care_instructions == null ? '' : String(p.care_instructions),
      country_of_origin: p.country_of_origin == null ? '' : String(p.country_of_origin),
      return_policy: p.return_policy == null ? '' : String(p.return_policy),
      category: cat,
      sub_category: p.sub_category == null ? '' : String(p.sub_category),
      availability: availNorm,
      badge: p.badge == null ? '' : String(p.badge),
      badge_type: p.badge_type == null ? '' : String(p.badge_type),
      available_sizes: availSizes,
      edits: Array.isArray(p.edits) ? p.edits.map(String) : [],
      colors: Array.isArray(p.colors) ? p.colors.map(String) : [],
      specs: p.specs == null ? '' : String(p.specs),
      description: p.description == null ? '' : String(p.description),
      images: Array.isArray(p.images) ? p.images.map(String) : [],
      lookbook: Boolean(p.lookbook),
      sort_order: Number.isInteger(p.sort_order) ? p.sort_order : null
    };
  }

  function buildImport(csvText, existingProducts, options) {
    const opts = options || {};
    const rateNgn = Number(opts.rateNgn) > 0 ? Number(opts.rateNgn) : 1600;
    const storageMap = opts.storageFiles || null;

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
    const unknown = headers.filter((h) => h && !ALLOWED_HEADERS.includes(h));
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

    const usesPriceNgnHeader = headers.includes('price_ngn');
    const usesLegacyUsdOnly = !usesPriceNgnHeader && headers.includes('price_usd');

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
      const rowNum = i + 1;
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
      if (rowNums.length > 1) result.duplicates.push({ kind: 'id', value: id, rows: rowNums });
    });
    skuRows.forEach((rowNums, sku) => {
      if (rowNums.length > 1) {
        const sameAsIdDup = result.duplicates.some((d) => d.kind === 'id' && d.rows.join(',') === rowNums.join(','));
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
        errs.push(`has ${r.length} cells but the header has ${headers.length}. A value containing commas must be wrapped in double quotes (or separate multiple items with |).`);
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
      const base = baseFromExisting(existing, rateNgn);
      const isNew = !base;
      const out = base
        ? { ...base, available_sizes: [...base.available_sizes], edits: [...base.edits], colors: [...base.colors], images: [...base.images] }
        : {
            id: resolvedId, sku: '', name: '', price: null, price_ngn: null,
            compare_at_price_ngn: null, vat_included: true, stock_qty: null,
            size_system: '', material: '', care_instructions: '', country_of_origin: '', return_policy: '',
            category: '', sub_category: '', availability: '', badge: '', badge_type: '',
            available_sizes: null, edits: [], colors: [], specs: '', description: '',
            images: [], lookbook: false, sort_order: null
          };
      out.id = resolvedId;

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

      const material = take('material');
      if (material === CLEAR_TOKEN) out.material = '';
      else if (material !== undefined) {
        if (material.length > 160) errs.push('material is longer than 160 characters.');
        out.material = material;
      }

      const care = take('care_instructions');
      if (care === CLEAR_TOKEN) out.care_instructions = '';
      else if (care !== undefined) {
        if (care.length > 260) errs.push('care_instructions is longer than 260 characters.');
        out.care_instructions = care;
      }

      const origin = take('country_of_origin');
      if (origin === CLEAR_TOKEN) out.country_of_origin = '';
      else if (origin !== undefined) {
        if (origin.length > 80) errs.push('country_of_origin is longer than 80 characters.');
        out.country_of_origin = origin;
      }

      const retPol = take('return_policy');
      if (retPol === CLEAR_TOKEN) out.return_policy = '';
      else if (retPol !== undefined) {
        if (retPol.length > 260) errs.push('return_policy is longer than 260 characters.');
        out.return_policy = retPol;
      }

      // Price (primary: price_ngn; legacy fallback: price_usd)
      const priceNgnRaw = take('price_ngn');
      const priceUsdRaw = take('price_usd');

      if (priceNgnRaw !== undefined) {
        if (!/^\d+(?:\.0+)?$/.test(priceNgnRaw) || Number(priceNgnRaw) <= 0) {
          errs.push(`price_ngn ${quote(priceNgnRaw)} must be a whole Naira amount above 0 (no ₦ sign or commas), e.g. 65000.`);
        } else {
          out.price_ngn = Math.round(Number(priceNgnRaw));
          out.price = Math.max(0.01, Math.round((out.price_ngn / rateNgn) * 100) / 100);
        }
      } else if (priceUsdRaw !== undefined) {
        if (!/^\d+$/.test(priceUsdRaw) || Number(priceUsdRaw) <= 0) {
          errs.push(`price_usd ${quote(priceUsdRaw)} must be a whole number above 0 (no $ sign, commas or decimals), e.g. 185.`);
        } else {
          out.price = Number(priceUsdRaw);
          out.price_ngn = Math.round(out.price * rateNgn);
        }
      }

      // Compare-at Price (NGN)
      const cmpRaw = take('compare_at_price_ngn');
      if (cmpRaw === CLEAR_TOKEN) {
        out.compare_at_price_ngn = null;
      } else if (cmpRaw !== undefined) {
        if (!/^\d+(?:\.0+)?$/.test(cmpRaw) || Number(cmpRaw) <= 0) {
          errs.push(`compare_at_price_ngn ${quote(cmpRaw)} must be a whole Naira amount above 0 (or CLEAR to remove).`);
        } else {
          out.compare_at_price_ngn = Math.round(Number(cmpRaw));
        }
      }

      // VAT Included
      const vatRaw = take('vat_included');
      if (vatRaw !== undefined) {
        const v = vatRaw.toLowerCase();
        if (['true', 'yes', '1'].includes(v)) out.vat_included = true;
        else if (['false', 'no', '0'].includes(v)) out.vat_included = false;
        else errs.push(`vat_included ${quote(vatRaw)} must be TRUE or FALSE.`);
      }

      // Stock Quantity
      const stockRaw = take('stock_qty');
      if (stockRaw === CLEAR_TOKEN) {
        out.stock_qty = null;
      } else if (stockRaw !== undefined) {
        if (!/^\d+$/.test(stockRaw)) {
          errs.push(`stock_qty ${quote(stockRaw)} must be a whole number (0 or more), or CLEAR.`);
        } else {
          out.stock_qty = Number(stockRaw);
        }
      }

      // Category (Clothing | Footwear | Sneakers)
      const catRaw = take('category');
      if (catRaw !== undefined) {
        const normCat = normalizeCategory(catRaw);
        if (normCat) out.category = normCat;
        else errs.push(`category ${quote(catRaw)} is not allowed. Use: Clothing, Footwear (or sneakers).`);
      }

      // Availability (in_stock / in-stock | limited | sold_out / sold-out)
      const availRaw = take('availability');
      if (availRaw !== undefined) {
        const normAvail = normalizeAvailability(availRaw);
        if (normAvail) out.availability = normAvail;
        else errs.push(`availability ${quote(availRaw)} is not allowed. Use exactly one of: in_stock, limited, sold_out (or in-stock, sold-out).`);
      }

      if (out.stock_qty === 0 && out.availability && out.availability !== 'sold-out') {
        errs.push('stock_qty is 0 while availability is in stock. Set availability to sold_out or enter a positive stock_qty.');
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

      // Colours (supports Black|Light blue|White or "Noir, Bone")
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

      // Size system
      const sizeSysRaw = take('size_system');
      let explicitSizeSystem = null;
      if (sizeSysRaw !== undefined) {
        explicitSizeSystem = normalizeSizeSystem(sizeSysRaw);
        if (!explicitSizeSystem) {
          errs.push(`size_system ${quote(sizeSysRaw)} is not allowed. Use: Alpha, Waist (inches), UK, EU (or One Size).`);
        }
      }

      // Photos (positional merge)
      const currentImages = out.images;
      const merged = [];
      ['photo_1', 'photo_2', 'photo_3'].forEach((nameCol, idx) => {
        const v = take(nameCol);
        if (v === CLEAR_TOKEN) {
          merged[idx] = null;
        } else if (v !== undefined) {
          const check = validatePhoto(v, nameCol, storageMap);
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

      // ----- Validation on the merged result -----
      const req = (cond, label) => {
        if (!cond) errs.push(isNew ? `${label} is required for a new product.` : `${label} is missing on this product; please fill it in.`);
      };
      req(out.sku, 'sku');
      req(out.name, 'name');
      const priceLabel = usesLegacyUsdOnly ? 'price_usd' : 'price_ngn';
      req((out.price_ngn != null && out.price_ngn > 0) || (out.price != null && out.price > 0), priceLabel);
      req(out.category, 'category');
      req(out.availability, 'availability');
      req(out.colors.length > 0, 'colors');
      req(out.images.length > 0, 'photo_1');

      if (out.compare_at_price_ngn != null && out.price_ngn != null && out.compare_at_price_ngn <= out.price_ngn) {
        errs.push(`compare_at_price_ngn (${out.compare_at_price_ngn}) must be greater than price_ngn (${out.price_ngn}), or use CLEAR.`);
      }

      if (out.category) {
        const isFoot = isFootwearCategory(out.category);
        const subs = isFoot ? FOOTWEAR_SUBS : CLOTHING_SUBS;
        const subRaw = take('sub_category');
        const candidate = subRaw !== undefined ? subRaw : out.sub_category;
        if (!candidate) {
          req(false, 'sub_category');
        } else {
          const match = subs.find((s) => s.toLowerCase() === String(candidate).toLowerCase());
          if (match) out.sub_category = match;
          else {
            errs.push(`sub_category ${quote(candidate)} is not allowed for ${out.category}. Use: ${subs.join(', ')}.`);
          }
        }

        const sizesRaw = take('available_sizes');
        const probeTokens = sizesRaw !== undefined ? splitList(sizesRaw) : out.available_sizes;
        const resolvedSys = explicitSizeSystem || inferSizeSystem(out.category, probeTokens, out.size_system);

        // Validate size_system matches category
        if (isFoot && (resolvedSys === 'Alpha' || resolvedSys === 'Waist (inches)')) {
          errs.push(`size_system ${quote(resolvedSys)} cannot be used on ${out.category}. Use UK or EU.`);
        } else if (!isFoot && (resolvedSys === 'UK' || resolvedSys === 'EU')) {
          errs.push(`size_system ${quote(resolvedSys)} cannot be used on Clothing. Use Alpha or Waist (inches).`);
        }
        out.size_system = resolvedSys;

        const allowedSizes = SIZE_SYSTEMS[resolvedSys] || ALPHA_SIZES;
        if (out.availability === 'sold-out') {
          out.available_sizes = [];
        } else {
          let sizes = null;
          if (sizesRaw !== undefined) {
            sizes = expandSizeTokens(sizesRaw, resolvedSys);
          } else if (Array.isArray(out.available_sizes)) {
            sizes = out.available_sizes.map((s) => normalizeSingleSizeToken(s, resolvedSys));
          }

          if (!sizes || !sizes.length) {
            const exHint = resolvedSys === 'UK'
              ? '"UK 7|UK 8|UK 9"'
              : resolvedSys === 'EU'
                ? '"EU 40|EU 41|EU 42"'
                : resolvedSys === 'Waist (inches)'
                  ? '"32-40" or "30|32|34"'
                  : '"S|M|L|XL"';
            errs.push(
              `available_sizes is required when availability is ${quote(out.availability || 'in_stock')}. List the sizes in stock (e.g. ${exHint}), or set availability to sold_out.`
            );
          } else {
            const bad = sizes.filter((s) => !allowedSizes.includes(s));
            if (bad.length) {
              errs.push(`available_sizes ${bad.map(quote).join(', ')} not allowed for ${out.category} (${resolvedSys}). Use: ${allowedSizes.join(', ')}.`);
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

      const baseGridSizes = allSizesForSystem(out.size_system);
      // Include any valid odd waist / half-UK sizes present in available_sizes in canonical order
      const canonicalAllowed = SIZE_SYSTEMS[out.size_system] || baseGridSizes;
      const allSizes = canonicalAllowed.filter((sz) => baseGridSizes.includes(sz) || out.available_sizes.includes(sz));

      const payload = {
        id: out.id,
        sku: out.sku,
        name: out.name,
        category: out.category,
        sub_category: out.sub_category,
        edits: out.edits,
        price: out.price,
        price_ngn: out.price_ngn,
        compare_at_price_ngn: out.compare_at_price_ngn,
        vat_included: out.vat_included,
        stock_qty: out.stock_qty,
        size_system: out.size_system,
        material: out.material,
        care_instructions: out.care_instructions,
        country_of_origin: out.country_of_origin,
        return_policy: out.return_policy,
        badge: out.badge,
        badge_type: out.badge_type,
        availability: out.availability,
        colors: out.colors,
        all_sizes: allSizes,
        available_sizes: out.available_sizes,
        specs: out.specs,
        images: out.images,
        description: out.description,
        lookbook: out.lookbook,
        sort_order: out.sort_order
      };

      result.products.push({
        row: rowNum,
        action: isNew ? 'create' : 'update',
        payload
      });
    });

    return result;
  }

  function escapeCsvCell(val) {
    const s = String(val == null ? '' : val);
    if (/[",\r\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  // Export live products array in the exact 27-column AETHER WEARS NGN CSV format
  function exportProductsToCsv(products, rateNgn) {
    const rate = Number(rateNgn) > 0 ? Number(rateNgn) : 1600;
    const lines = [HEADERS.join(',')];
    (Array.isArray(products) ? products : []).forEach((p) => {
      const catDisplay = isFootwearCategory(p.category) ? 'Footwear' : 'Clothing';
      const availNorm = normalizeAvailability(p.availability) || 'in-stock';
      const availDisplay = availNorm.replace(/-/g, '_');
      const priceNgn = p.price_ngn != null && Number(p.price_ngn) > 0
        ? Math.round(Number(p.price_ngn))
        : (p.price != null ? Math.round(Number(p.price) * rate) : '');
      const imgs = Array.isArray(p.images) ? p.images : [];
      const sys = normalizeSizeSystem(p.size_system) || inferSizeSystem(p.category, p.available_sizes, '');

      const row = [
        p.id || '',
        p.sku || '',
        p.name || '',
        priceNgn,
        catDisplay,
        p.sub_category || '',
        availDisplay,
        p.badge || '',
        p.badge_type || '',
        Array.isArray(p.available_sizes) ? p.available_sizes.join('|') : '',
        Array.isArray(p.edits) ? p.edits.join('|') : '',
        Array.isArray(p.colors) ? p.colors.join('|') : '',
        p.specs || '',
        p.description || '',
        imgs[0] || '',
        imgs[1] || '',
        imgs[2] || '',
        p.lookbook ? 'TRUE' : 'FALSE',
        p.sort_order != null ? p.sort_order : '',
        p.compare_at_price_ngn != null ? Math.round(Number(p.compare_at_price_ngn)) : '',
        p.vat_included == null ? 'TRUE' : (p.vat_included ? 'TRUE' : 'FALSE'),
        p.stock_qty != null ? p.stock_qty : '',
        sys,
        p.material || '',
        p.care_instructions || '',
        p.country_of_origin || '',
        p.return_policy || ''
      ];
      lines.push(row.map(escapeCsvCell).join(','));
    });
    return lines.join('\r\n') + '\r\n';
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
    ALLOWED_HEADERS,
    CLOTHING_SUBS,
    FOOTWEAR_SUBS,
    SNEAKER_SUBS,
    CLOTHING_SIZES,
    SNEAKER_SIZES,
    ALPHA_SIZES,
    WAIST_SIZES,
    UK_SIZES,
    EU_SIZES,
    SIZE_SYSTEMS,
    EDIT_TAGS,
    AVAILABILITY,
    BADGE_TONES,
    isFootwearCategory,
    normalizeSizeSystem,
    allSizesForSystem,
    parseCsv,
    validatePhoto,
    buildImport,
    exportProductsToCsv,
    formatReport
  };
})(typeof window !== 'undefined' ? window : globalThis);
