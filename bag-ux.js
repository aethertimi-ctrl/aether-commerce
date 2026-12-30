/* ==========================================================================
   AETHER WEARS — Bag UX Enhancements
   1. Parabolic Bezier arc-to-bag animation when adding items
   2. Mobile back button + swipe-right gesture on Order Review & Bag Drawer
   3. Location-based delivery selector & live city/country label sync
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

  // 1. Parabolic Quadratic Bezier Arc Path ("Fly to Bag")
  function launchArcToBag(imgSrc, sourceEl) {
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!bagTriggerBtn || !sourceEl || !imgSrc || prefersReduced) return;

    const startRect = sourceEl.getBoundingClientRect();
    const endRect = bagTriggerBtn.getBoundingClientRect();
    if (!startRect.width && !startRect.height) return;

    const w = 54;
    const h = 70;
    const p0x = startRect.left + startRect.width / 2 - w / 2;
    const p0y = startRect.top + startRect.height / 2 - h / 2;
    const p2x = endRect.left + endRect.width / 2 - w / 2;
    const p2y = endRect.top + endRect.height / 2 - h / 2;

    // Control point arches high above both endpoints for a smooth parabolic path
    const p1x = (p0x + p2x) / 2 + (p0x < p2x ? -36 : 36);
    const p1y = Math.min(p0y, p2y) - Math.max(110, Math.min(230, Math.abs(p2x - p0x) * 0.35));

    const token = document.createElement('div');
    token.className = 'arc-fly-token';
    const img = document.createElement('img');
    img.src = imgSrc;
    img.alt = '';
    token.appendChild(img);
    document.body.appendChild(token);

    const duration = 640;
    const startTime = performance.now();

    function frame(now) {
      const raw = Math.min(1, (now - startTime) / duration);
      const t = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      const inv = 1 - t;
      const x = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
      const y = inv * inv * p0y + 2 * inv * t * p1y + t * t * p2y;
      const scale = 1 - 0.68 * t;
      const rot = (p2x >= p0x ? 1 : -1) * Math.sin(t * Math.PI) * 14;
      const opacity = raw > 0.8 ? Math.max(0, 1 - (raw - 0.8) / 0.2) : 1;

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
  }

  // Capture clicks before app.js handles add-to-bag so we have exact source coordinates
  document.addEventListener(
    'click',
    (e) => {
      const qsBtn = e.target.closest('[data-quick-add-id]');
      if (qsBtn && !qsBtn.disabled) {
        const media = qsBtn.closest('.product-media');
        const img = media ? media.querySelector('img') : null;
        if (img && img.src) launchArcToBag(img.currentSrc || img.src, media);
        return;
      }

      const modalAdd = e.target.closest('#modalAddBtn');
      if (modalAdd && !modalAdd.disabled && modalMainImg && modalMainImg.src) {
        // Ensure a size is actually selected before firing the arc
        const activeSize = document.querySelector('#modalSizeOptions .size-opt.active');
        if (activeSize) {
          const rect = modalMainImg.getBoundingClientRect();
          launchArcToBag(modalMainImg.currentSrc || modalMainImg.src, {
            getBoundingClientRect: () => rect
          });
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
  function computeLocationLabel() {
    const zone = (deliveryZoneSelect && deliveryZoneSelect.value) || 'local';
    const country = (custCountry && custCountry.value) || 'Nigeria';
    const cityRaw = (custCity && custCity.value.trim()) || '';
    const city = cityRaw ? cityRaw.split(/[,/]/)[0].trim() : '';

    if (zone === 'local') {
      if (/^(lagos|ibadan|abuja)\b/i.test(city)) return `${city} Express (1–3 days)`;
      if (city) return `Nigeria Express · ${city}`;
      return 'Local Express (Nigeria)';
    }
    if (zone === 'africa') return `${country} (DHL Africa)`;
    return `${country} (WhatsApp Quote)`;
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
    if (summaryDeliveryLabel) {
      summaryDeliveryLabel.textContent = `Delivery · ${computeLocationLabel()}`;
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
  setTimeout(syncBagLocationUI, 150);
  setTimeout(syncBagLocationUI, 600);
})();
