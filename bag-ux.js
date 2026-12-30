/* ==========================================================================
   AETHER WEARS — Bag UX Enhancements (v3 — Audited & Hardened)
   Fixes:
   - #1 Live delivery base rate computed immediately (no waiting for Review)
   - #2 Free delivery badge/copy for Nigeria (syncs with local=0 & server)
   - #3 No focus/scroll-lock race during arc flight
   - #4 Drawer stays closed on Add-to-Bag so arc lands cleanly without hijack
   - #5 Safe option-length check (never resets user's selected country)
   - #7 Guards iOS Safari left-edge back swipe (>= 24px from edge)
   - #12 Clean rapid-add bounce restarts
   ========================================================================== */
(function () {
  const bagTriggerBtn = document.getElementById('bagTriggerBtn');
  const bagBackdrop = document.getElementById('bagBackdrop');
  const bagDrawer = bagBackdrop ? bagBackdrop.querySelector('.bag-drawer') : null;
  const bagHeaderBackBtn = document.getElementById('bagHeaderBackBtn');
  const bagHeaderMonogram = document.getElementById('bagHeaderMonogram');
  const bagReviewView = document.getElementById('bagReviewView');
  const backToBagBtn = document.getElementById('backToBagBtn');
  const bagCloseBtn = document.getElementById('bagCloseBtn');
  const bagCountrySelect = document.getElementById('bagCountrySelect');
  const custCountry = document.getElementById('custCountry');
  const custCity = document.getElementById('custCity');
  const summaryDeliveryLabel = document.getElementById('summaryDeliveryLabel');
  const summaryDelivery = document.getElementById('summaryDelivery');
  const deliveryNote = document.getElementById('deliveryNote');
  const deliveryFill = document.getElementById('deliveryFill');
  const deliveryZoneSelect = document.getElementById('deliveryZoneSelect');
  const modalMainImg = document.getElementById('modalMainImg');

  // Inject live location rate hint line right under the "Deliver to" row
  let locationHintEl = document.getElementById('bagLocationHint');
  const locationRow = bagCountrySelect ? bagCountrySelect.closest('.summary-location-row') : null;
  if (locationRow && !locationHintEl) {
    locationHintEl = document.createElement('p');
    locationHintEl.id = 'bagLocationHint';
    locationHintEl.className = 'summary-location-hint';
    locationHintEl.setAttribute('aria-live', 'polite');
    locationRow.insertAdjacentElement('afterend', locationHintEl);
  }

  let bounceTimer = null;

  // Keep user on the gallery/modal-close view after Add-to-Bag so the arc visibly lands
  function keepBagClosedAfterAdd(restoreFocusEl) {
    const reopenGuard = () => {
      if (!bagBackdrop) return;
      if (!bagBackdrop.hidden) {
        bagBackdrop.hidden = true;
      }
      const anyModalOpen = ['productModal', 'sizeGuideModal', 'shippingModal', 'legalModal'].some((id) => {
        const el = document.getElementById(id);
        return el && !el.hidden;
      });
      if (!anyModalOpen) {
        document.body.style.overflow = '';
      }
      if (restoreFocusEl && typeof restoreFocusEl.focus === 'function' && restoreFocusEl.isConnected) {
        try { restoreFocusEl.focus({ preventScroll: true }); } catch (_) {}
      }
    };
    if (typeof queueMicrotask === 'function') queueMicrotask(reopenGuard);
    else setTimeout(reopenGuard, 0);
  }

  // 1. Parabolic Quadratic Bezier Arc Path ("Fly to Bag")
  function launchArcToBag(imgSrc, sourceRect) {
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!bagTriggerBtn || !sourceRect || !imgSrc || prefersReduced) return false;
    if (!sourceRect.width && !sourceRect.height) return false;

    const endRect = bagTriggerBtn.getBoundingClientRect();
    if (!endRect.width && !endRect.height) return false;

    const w = 60;
    const h = 76;
    const p0x = sourceRect.left + sourceRect.width / 2 - w / 2;
    const p0y = sourceRect.top + sourceRect.height / 2 - h / 2;
    const p2x = endRect.left + endRect.width / 2 - w / 2;
    const p2y = endRect.top + endRect.height / 2 - h / 2;

    const dx = p2x - p0x;
    const p1x = p0x + dx * 0.42;
    const p1y = Math.max(12, Math.min(p0y, p2y) - Math.max(110, Math.min(230, Math.abs(dx) * 0.36)));

    const token = document.createElement('div');
    token.className = 'arc-fly-token';
    const img = document.createElement('img');
    img.src = imgSrc;
    img.alt = '';
    token.appendChild(img);
    document.body.appendChild(token);

    const flightMs = 660;
    const startTime = performance.now();

    function frame(now) {
      const raw = Math.min(1, (now - startTime) / flightMs);
      const t = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      const inv = 1 - t;
      const x = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
      const y = inv * inv * p0y + 2 * inv * t * p1y + t * t * p2y;
      const scale = 1 - 0.65 * t;
      const rot = (dx >= 0 ? 1 : -1) * Math.sin(t * Math.PI) * 15;
      const opacity = raw > 0.85 ? Math.max(0, 1 - (raw - 0.85) / 0.15) : 1;

      token.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
      token.style.opacity = opacity.toFixed(3);

      if (raw < 1) {
        requestAnimationFrame(frame);
      } else {
        token.remove();
        if (bounceTimer) clearTimeout(bounceTimer);
        bagTriggerBtn.classList.remove('bag-landed');
        void bagTriggerBtn.offsetWidth;
        bagTriggerBtn.classList.add('bag-landed');
        bounceTimer = setTimeout(() => {
          bagTriggerBtn.classList.remove('bag-landed');
          bounceTimer = null;
        }, 420);
      }
    }

    requestAnimationFrame(frame);
    return true;
  }

  // Capture clicks BEFORE app.js handles add-to-bag so we have exact source coordinates
  document.addEventListener(
    'click',
    (e) => {
      const qsBtn = e.target.closest('[data-quick-add-id]');
      if (qsBtn && !qsBtn.disabled) {
        const media = qsBtn.closest('.product-media');
        const img = media ? media.querySelector('img') : null;
        if (img && img.src) {
          launchArcToBag(img.currentSrc || img.src, media.getBoundingClientRect());
        }
        keepBagClosedAfterAdd(qsBtn);
        return;
      }

      const modalAdd = e.target.closest('#modalAddBtn');
      if (modalAdd && !modalAdd.disabled) {
        const activeSize = document.querySelector('#modalSizeOptions .size-opt.active');
        if (activeSize && modalMainImg && modalMainImg.src) {
          const rect = modalMainImg.getBoundingClientRect();
          launchArcToBag(modalMainImg.currentSrc || modalMainImg.src, rect);
          keepBagClosedAfterAdd(bagTriggerBtn);
        }
      }
    },
    true
  );

  // 2. Mobile Return Button Sync (shows automatically in Order Review view)
  function syncHeaderBackButton() {
    if (!bagHeaderBackBtn || !bagReviewView) return;
    const isReview = !bagReviewView.hidden;
    bagHeaderBackBtn.hidden = !isReview;
    if (bagHeaderMonogram) bagHeaderMonogram.hidden = isReview;
  }

  if (bagReviewView && typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncHeaderBackButton).observe(bagReviewView, {
      attributes: true,
      attributeFilter: ['hidden']
    });
    syncHeaderBackButton();
  }

  if (bagHeaderBackBtn && backToBagBtn) {
    bagHeaderBackBtn.addEventListener('click', () => backToBagBtn.click());
  }

  // Swipe-Right Gesture on Mobile Order Review & Bag Drawer
  // Guards touches within 24px of left screen edge so iOS Safari edge-back never conflicts
  if (bagDrawer && bagBackdrop) {
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let tracking = false;

    bagDrawer.addEventListener(
      'touchstart',
      (e) => {
        if (bagBackdrop.hidden || e.touches.length !== 1) return;
        const t0 = e.touches[0];
        if (t0.clientX < 24) return;
        const target = e.target;
        if (target && target.closest('input, select, textarea, .spec-table-wrap')) return;
        startX = t0.clientX;
        startY = t0.clientY;
        dx = 0;
        tracking = true;
        bagDrawer.classList.remove('is-snap');
      },
      { passive: true }
    );

    bagDrawer.addEventListener(
      'touchmove',
      (e) => {
        if (!tracking || e.touches.length !== 1) return;
        const curDx = e.touches[0].clientX - startX;
        const curDy = e.touches[0].clientY - startY;
        if (Math.abs(curDy) > 28 && Math.abs(curDy) > Math.abs(curDx)) {
          tracking = false;
          bagDrawer.style.transform = '';
          return;
        }
        if (curDx > 8 && curDx > Math.abs(curDy) * 1.2) {
          dx = curDx;
          bagDrawer.classList.add('is-swiping');
          bagDrawer.style.transform = `translate3d(${Math.min(curDx, 220)}px, 0, 0)`;
        }
      },
      { passive: true }
    );

    const finishSwipe = () => {
      if (!tracking && dx === 0) return;
      bagDrawer.classList.remove('is-swiping');
      bagDrawer.classList.add('is-snap');
      bagDrawer.style.transform = '';
      const isReview = bagReviewView && !bagReviewView.hidden;
      if (isReview && dx > 68 && backToBagBtn) {
        backToBagBtn.click();
      } else if (!isReview && dx > 96 && bagCloseBtn) {
        bagCloseBtn.click();
      }
      tracking = false;
      dx = 0;
    };

    bagDrawer.addEventListener('touchend', finishSwipe, { passive: true });
    bagDrawer.addEventListener('touchcancel', finishSwipe, { passive: true });
  }

  // 3. Location-Based Delivery Selector & Free Nigeria Delivery Readout
  function computeLocationMeta() {
    const zone = (deliveryZoneSelect && deliveryZoneSelect.value) || 'local';
    const country = (custCountry && custCountry.value) || 'Nigeria';
    const cityRaw = (custCity && custCity.value.trim()) || '';
    const city = cityRaw ? cityRaw.split(/[,/]/)[0].trim() : '';

    if (zone === 'local') {
      if (/^(lagos|ibadan|abuja)\b/i.test(city)) {
        return {
          zone,
          label: `${city} Express (1–3 days)`,
          hint: `Free express delivery to ${city}, Nigeria (1–3 business days).`,
          rateFallback: 'Free'
        };
      }
      if (city) {
        return {
          zone,
          label: `Nigeria Express · ${city}`,
          hint: `Free nationwide delivery to ${city}, Nigeria (2–5 business days).`,
          rateFallback: 'Free'
        };
      }
      return {
        zone,
        label: 'Nigeria Delivery',
        hint: 'Free delivery across Nigeria (1–3 days in Lagos, Ibadan & Abuja).',
        rateFallback: 'Free'
      };
    }

    if (zone === 'africa') {
      return {
        zone,
        label: `${country} (DHL Africa)`,
        hint: `Tracked DHL Express air delivery to ${country} (3–6 business days).`,
        rateFallback: ''
      };
    }

    return {
      zone,
      label: `${country} (WhatsApp Quote)`,
      hint: `DHL Worldwide delivery to ${country} — final shipping quoted via WhatsApp Concierge.`,
      rateFallback: ''
    };
  }

  function extractZoneRate() {
    if (!deliveryZoneSelect) return '';
    const selectedOpt = deliveryZoneSelect.options[deliveryZoneSelect.selectedIndex];
    if (!selectedOpt) return '';
    const parts = selectedOpt.textContent.split('—');
    return parts.length > 1 ? parts[parts.length - 1].trim() : '';
  }

  function syncZoneFreeLabel() {
    if (!deliveryZoneSelect) return;
    Array.from(deliveryZoneSelect.options).forEach((opt) => {
      if (opt.value === 'local') {
        opt.textContent = 'Nigeria Local Express — Free';
      }
    });
  }

  function syncBagLocationUI() {
    // Bug #5 fix: compare option count, never innerHTML strings (prevents resetting selected country)
    if (bagCountrySelect && custCountry && custCountry.options.length > 0) {
      if (bagCountrySelect.options.length !== custCountry.options.length) {
        bagCountrySelect.innerHTML = custCountry.innerHTML;
      }
      if (bagCountrySelect.value !== custCountry.value) {
        bagCountrySelect.value = custCountry.value;
      }
    }

    syncZoneFreeLabel();

    const meta = computeLocationMeta();
    const rateTxt = meta.zone === 'local' ? 'Free' : extractZoneRate();

    if (summaryDeliveryLabel) {
      summaryDeliveryLabel.textContent = `Delivery · ${meta.label}`;
    }
    if (summaryDelivery && meta.zone === 'local') {
      summaryDelivery.textContent = 'Free';
    }
    if (deliveryNote && meta.zone === 'local') {
      deliveryNote.textContent = 'Free express delivery unlocked across Nigeria.';
    }
    if (deliveryFill && meta.zone === 'local') {
      deliveryFill.style.width = '100%';
    }
    if (locationHintEl) {
      locationHintEl.textContent =
        meta.zone === 'local'
          ? meta.hint
          : rateTxt
            ? `${meta.hint} Base rate: ${rateTxt}.`
            : meta.hint;
    }

    // Keep Order Review totals delivery line synced with live city/country label
    const reviewTotals = document.getElementById('reviewTotalsBlock');
    if (reviewTotals) {
      const deliveryLine = reviewTotals.querySelector('.summary-total')?.previousElementSibling;
      if (deliveryLine && deliveryLine.firstElementChild) {
        deliveryLine.firstElementChild.textContent = meta.label;
      }
      if (meta.zone === 'local' && deliveryLine && deliveryLine.lastElementChild) {
        deliveryLine.lastElementChild.textContent = 'Free';
      }
    }
  }

  if (bagCountrySelect && custCountry) {
    bagCountrySelect.addEventListener('change', () => {
      custCountry.value = bagCountrySelect.value;
      custCountry.dispatchEvent(new Event('change', { bubbles: true }));
      syncBagLocationUI();
    });
    custCountry.addEventListener('change', syncBagLocationUI);
  }
  if (deliveryZoneSelect) deliveryZoneSelect.addEventListener('change', syncBagLocationUI);
  if (custCity) custCity.addEventListener('input', syncBagLocationUI);

  if (bagBackdrop && typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncBagLocationUI).observe(bagBackdrop, {
      attributes: true,
      attributeFilter: ['hidden']
    });
  }
  if (custCountry && typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncBagLocationUI).observe(custCountry, { childList: true });
  }
  const reviewTotalsBlock = document.getElementById('reviewTotalsBlock');
  if (reviewTotalsBlock && typeof MutationObserver !== 'undefined') {
    let updatingTotals = false;
    new MutationObserver(() => {
      if (updatingTotals) return;
      updatingTotals = true;
      syncBagLocationUI();
      updatingTotals = false;
    }).observe(reviewTotalsBlock, { childList: true });
  }

  syncBagLocationUI();
  document.addEventListener('DOMContentLoaded', syncBagLocationUI);
  setTimeout(syncBagLocationUI, 200);
  setTimeout(syncBagLocationUI, 800);
})();
