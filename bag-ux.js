/* ==========================================================================
   AETHER WEARS — Bag UX Enhancements (v2)
   1. Visible parabolic Bezier arc-to-bag animation (defers drawer reveal
      until the thumbnail visibly lands & bounces the shopping bag icon)
   2. Mobile back button + swipe-right gesture on Order Review & Bag Drawer
   3. Location-based delivery selector & live city/country rate readout
      (delegates to app.js native change events for exact server-parity pricing)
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

  let delayOpenTimer = null;

  // 1. Parabolic Quadratic Bezier Arc Path ("Fly to Bag")
  function deferBagDrawerReveal(durationMs) {
    if (!bagBackdrop) return;
    if (delayOpenTimer) clearTimeout(delayOpenTimer);
    bagBackdrop.classList.add('arc-delaying-open');
    delayOpenTimer = setTimeout(() => {
      bagBackdrop.classList.remove('arc-delaying-open');
      delayOpenTimer = null;
    }, durationMs);
  }

  function launchArcToBag(imgSrc, sourceRect) {
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!bagTriggerBtn || !sourceRect || !imgSrc || prefersReduced) return false;
    if (!sourceRect.width && !sourceRect.height) return false;

    const endRect = bagTriggerBtn.getBoundingClientRect();
    if (!endRect.width && !endRect.height) return false;

    const w = 62;
    const h = 78;
    const p0x = sourceRect.left + sourceRect.width / 2 - w / 2;
    const p0y = sourceRect.top + sourceRect.height / 2 - h / 2;
    const p2x = endRect.left + endRect.width / 2 - w / 2;
    const p2y = endRect.top + endRect.height / 2 - h / 2;

    // High parabolic Bezier control point so the arc is unmistakable on desktop & mobile
    const dx = p2x - p0x;
    const p1x = p0x + dx * 0.42;
    const p1y = Math.max(12, Math.min(p0y, p2y) - Math.max(120, Math.min(240, Math.abs(dx) * 0.38)));

    const token = document.createElement('div');
    token.className = 'arc-fly-token';
    const img = document.createElement('img');
    img.src = imgSrc;
    img.alt = '';
    token.appendChild(img);
    document.body.appendChild(token);

    const flightMs = 680;
    deferBagDrawerReveal(flightMs + 220);

    const startTime = performance.now();

    function frame(now) {
      const raw = Math.min(1, (now - startTime) / flightMs);
      const t = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      const inv = 1 - t;
      const x = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
      const y = inv * inv * p0y + 2 * inv * t * p1y + t * t * p2y;
      const scale = 1 - 0.65 * t;
      const rot = (dx >= 0 ? 1 : -1) * Math.sin(t * Math.PI) * 16;
      const opacity = raw > 0.85 ? Math.max(0, 1 - (raw - 0.85) / 0.15) : 1;

      token.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
      token.style.opacity = opacity.toFixed(3);

      if (raw < 1) {
        requestAnimationFrame(frame);
      } else {
        token.remove();
        bagTriggerBtn.classList.remove('bag-landed');
        void bagTriggerBtn.offsetWidth;
        bagTriggerBtn.classList.add('bag-landed');
        setTimeout(() => bagTriggerBtn.classList.remove('bag-landed'), 420);
      }
    }

    requestAnimationFrame(frame);
    return true;
  }

  // Capture clicks BEFORE app.js runs closeProductDetail() / openBag()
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
        return;
      }

      const modalAdd = e.target.closest('#modalAddBtn');
      if (modalAdd && !modalAdd.disabled) {
        const activeSize = document.querySelector('#modalSizeOptions .size-opt.active');
        if (activeSize && modalMainImg && modalMainImg.src) {
          const rect = modalMainImg.getBoundingClientRect();
          launchArcToBag(modalMainImg.currentSrc || modalMainImg.src, rect);
        }
      }
    },
    true
  );

  // If the user explicitly taps the bag button in the header, reveal immediately
  if (bagTriggerBtn) {
    bagTriggerBtn.addEventListener('click', () => {
      if (delayOpenTimer) {
        clearTimeout(delayOpenTimer);
        delayOpenTimer = null;
      }
      if (bagBackdrop) bagBackdrop.classList.remove('arc-delaying-open');
    });
  }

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
    bagHeaderBackBtn.addEventListener('click', () => {
      backToBagBtn.click();
    });
  }

  // Swipe-Right Gesture on Mobile Order Review & Bag Drawer
  if (bagDrawer && bagBackdrop) {
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let tracking = false;

    bagDrawer.addEventListener(
      'touchstart',
      (e) => {
        if (bagBackdrop.hidden || e.touches.length !== 1) return;
        const target = e.target;
        if (target && target.closest('input, select, textarea, .spec-table-wrap')) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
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

  // 3. Location-Based Delivery Selector & Live City/Country Label
  function computeLocationMeta() {
    const zone = (deliveryZoneSelect && deliveryZoneSelect.value) || 'local';
    const country = (custCountry && custCountry.value) || 'Nigeria';
    const cityRaw = (custCity && custCity.value.trim()) || '';
    const city = cityRaw ? cityRaw.split(/[,/]/)[0].trim() : '';

    if (zone === 'local') {
      if (/^(lagos|ibadan|abuja)\b/i.test(city)) {
        return {
          label: `${city} Express (1–3 days)`,
          hint: `Express courier dispatch to ${city}, Nigeria (1–3 business days).`
        };
      }
      if (city) {
        return {
          label: `Nigeria Express · ${city}`,
          hint: `Nationwide courier dispatch to ${city}, Nigeria (2–5 business days).`
        };
      }
      return {
        label: 'Local Express (Nigeria)',
        hint: 'Local Express rate for Nigeria (1–3 business days in Lagos/Ibadan/Abuja).'
      };
    }

    if (zone === 'africa') {
      return {
        label: `${country} (DHL Africa)`,
        hint: `Tracked DHL Express air delivery to ${country} (3–6 business days).`
      };
    }

    return {
      label: `${country} (WhatsApp Quote)`,
      hint: `DHL Worldwide delivery to ${country} — final shipping quoted via WhatsApp Concierge.`
    };
  }

  function extractZoneRateForReview() {
    if (!deliveryZoneSelect) return '';
    const selectedOpt = deliveryZoneSelect.options[deliveryZoneSelect.selectedIndex];
    if (!selectedOpt) return '';
    const parts = selectedOpt.textContent.split('—');
    return parts.length > 1 ? parts[parts.length - 1].trim() : '';
  }

  function syncBagLocationUI() {
    if (bagCountrySelect && custCountry && custCountry.options.length > 0) {
      if (bagCountrySelect.innerHTML !== custCountry.innerHTML) {
        bagCountrySelect.innerHTML = custCountry.innerHTML;
      }
      if (bagCountrySelect.value !== custCountry.value) {
        bagCountrySelect.value = custCountry.value;
      }
    }

    const meta = computeLocationMeta();
    const rateTxt = extractZoneRateForReview();
    if (summaryDeliveryLabel) {
      summaryDeliveryLabel.textContent = `Delivery · ${meta.label}`;
    }
    if (locationHintEl) {
      locationHintEl.textContent = rateTxt ? `${meta.hint} Base rate: ${rateTxt}.` : meta.hint;
    }

    // Also keep Order Review totals line synced with city/country label
    const reviewTotals = document.getElementById('reviewTotalsBlock');
    if (reviewTotals) {
      const lines = reviewTotals.querySelectorAll('.summary-line');
      if (lines.length >= 2) {
        // Delivery line is the line right before .summary-total
        const deliveryLine = reviewTotals.querySelector('.summary-total')?.previousElementSibling;
        if (deliveryLine && deliveryLine.firstElementChild) {
          deliveryLine.firstElementChild.textContent = meta.label;
        }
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
  if (deliveryZoneSelect) {
    deliveryZoneSelect.addEventListener('change', syncBagLocationUI);
  }
  if (custCity) {
    custCity.addEventListener('input', syncBagLocationUI);
  }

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
