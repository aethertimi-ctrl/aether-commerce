/* ==========================================================================
   AETHER WEARS — Admin NGN Currency Helper (v2 — Hardened)
   Displays and accepts Delivery Fees & Free Delivery Threshold directly in
   Nigerian Naira (₦), converting safely to Supabase's *_usd columns using
   rateNgn. Prevents accidental 1,600× double-multiplication!
   ========================================================================== */
(function () {
  const rateNgnEl = document.getElementById('rateNgn');
  const mapping = [
    { usdId: 'feeLocalUsd', ngnLabel: 'Local Express Fee (₦ NGN)', placeholder: '6000', sanityUsdMax: 100 },
    { usdId: 'feeAfricaUsd', ngnLabel: 'Pan-African DHL Fee (₦ NGN)', placeholder: '28000', sanityUsdMax: 300 },
    { usdId: 'feeIntlUsd', ngnLabel: 'International DHL Fee (₦ NGN)', placeholder: '55000', sanityUsdMax: 500 },
    { usdId: 'freeThresholdUsd', ngnLabel: 'Free Delivery Over (₦ NGN)', placeholder: '300000', sanityUsdMax: 2000 }
  ];

  function getRate() {
    const r = Number(rateNgnEl && rateNgnEl.value);
    return Number.isFinite(r) && r > 0 ? r : 1600;
  }

  function fmtNgn(n) {
    return `₦${Math.max(0, Math.round(Number(n) || 0)).toLocaleString('en-NG')}`;
  }

  function setupField(item) {
    const usdInput = document.getElementById(item.usdId);
    if (!usdInput) return null;

    const field = usdInput.closest('.field');
    if (!field) return null;

    const label = field.querySelector('label');
    if (label) label.textContent = item.ngnLabel;

    usdInput.style.display = 'none';

    const ngnInput = document.createElement('input');
    ngnInput.type = 'number';
    ngnInput.min = '0';
    ngnInput.step = '100';
    ngnInput.className = 'ngn-proxy-input';
    ngnInput.id = `${item.usdId}_ngnProxy`;
    ngnInput.placeholder = item.placeholder;

    const hint = document.createElement('p');
    hint.className = 'muted-xs';
    hint.style.marginTop = '4px';

    let userEdited = false;

    const updateHint = (ngnVal, usdVal, wasFixed) => {
      hint.textContent = wasFixed
        ? `Recovered from mis-scaled value → ${fmtNgn(ngnVal)} (save to fix in Supabase).`
        : `Charges ${fmtNgn(ngnVal)} (stored internally as $${usdVal.toFixed(4)} @ ₦${getRate().toLocaleString('en-NG')}).`;
    };

    const syncFromUsd = (force) => {
      if (userEdited && !force) return;
      const rate = getRate();
      const rawUsd = Number(usdInput.value) || 0;
      let ngnVal;
      let wasFixed = false;

      // Guard: if a NGN number was accidentally saved into a *_usd column, do NOT multiply by 1600!
      if (rawUsd > item.sanityUsdMax) {
        ngnVal = Math.round(rawUsd);
        usdInput.value = (ngnVal / rate).toFixed(4);
        wasFixed = true;
      } else if (item.usdId === 'freeThresholdUsd' && Math.round(rawUsd * rate) === 0) {
        ngnVal = 300000;
        usdInput.value = (ngnVal / rate).toFixed(4);
      } else {
        ngnVal = Math.round(rawUsd * rate);
      }

      ngnInput.value = String(ngnVal);
      updateHint(ngnVal, Number(usdInput.value) || 0, wasFixed);
    };

    const syncToUsd = () => {
      const rate = getRate();
      const ngnVal = Math.max(0, Number(ngnInput.value) || 0);
      const usdVal = ngnVal / rate;
      usdInput.value = usdVal.toFixed(4);
      updateHint(ngnVal, usdVal, false);
    };

    ngnInput.addEventListener('input', () => {
      userEdited = true;
      syncToUsd();
    });

    usdInput.parentNode.insertBefore(ngnInput, usdInput);
    usdInput.parentNode.insertBefore(hint, usdInput.nextSibling);

    syncFromUsd(true);
    return { syncFromUsd, syncToUsd };
  }

  const controllers = mapping.map(setupField).filter(Boolean);

  // Sync cleanly when admin.js finishes fetching store_settings, but never overwrite user edits
  setTimeout(() => controllers.forEach((c) => c.syncFromUsd(false)), 600);
  setTimeout(() => controllers.forEach((c) => c.syncFromUsd(false)), 1600);

  if (rateNgnEl) {
    rateNgnEl.addEventListener('input', () => {
      controllers.forEach((c) => c.syncToUsd());
    });
  }

  const settingsForm = document.getElementById('settingsForm');
  if (settingsForm) {
    settingsForm.addEventListener(
      'submit',
      () => {
        controllers.forEach((c) => c.syncToUsd());
      },
      true
    );
  }
})();
