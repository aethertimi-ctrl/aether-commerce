/* ==========================================================================
   AETHER WEARS — Admin NGN Currency Helper (admin-ngn.js)
   Displays and accepts Delivery Fees & Free Delivery Threshold directly in
   Nigerian Naira (₦), automatically syncing the underlying Supabase *_usd
   columns using the active NGN rate so zero schema migration is required.
   ========================================================================== */
(function () {
  const rateNgnEl = document.getElementById('rateNgn');
  const mapping = [
    { usdId: 'feeLocalUsd', ngnLabel: 'Local Express Fee (₦ NGN)' },
    { usdId: 'feeAfricaUsd', ngnLabel: 'Pan-African DHL Fee (₦ NGN)' },
    { usdId: 'feeIntlUsd', ngnLabel: 'International DHL Fee (₦ NGN)' },
    { usdId: 'freeThresholdUsd', ngnLabel: 'Free Delivery Over (₦ NGN)' }
  ];

  function getRate() {
    const r = Number(rateNgnEl && rateNgnEl.value);
    return Number.isFinite(r) && r > 0 ? r : 1600;
  }

  function setupField(item) {
    const usdInput = document.getElementById(item.usdId);
    if (!usdInput) return null;

    const field = usdInput.closest('.field');
    if (!field) return null;

    const label = field.querySelector('label');
    if (label) label.textContent = item.ngnLabel;

    // Keep underlying USD input hidden so admin.js saves cleanly to Supabase
    usdInput.style.display = 'none';

    const ngnInput = document.createElement('input');
    ngnInput.type = 'number';
    ngnInput.min = '0';
    ngnInput.step = '100';
    ngnInput.className = 'ngn-proxy-input';
    ngnInput.id = `${item.usdId}_ngnProxy`;
    ngnInput.placeholder = item.usdId === 'freeThresholdUsd' ? '300000' : '0';

    const syncFromUsd = () => {
      const rate = getRate();
      const usdVal = Number(usdInput.value) || 0;
      const ngnVal = item.usdId === 'freeThresholdUsd' && Math.round(usdVal * rate) === 0
        ? 300000
        : Math.round(usdVal * rate);
      ngnInput.value = String(ngnVal);
    };

    const syncToUsd = () => {
      const rate = getRate();
      const ngnVal = Number(ngnInput.value) || 0;
      usdInput.value = (ngnVal / rate).toFixed(4);
    };

    ngnInput.addEventListener('input', syncToUsd);
    usdInput.parentNode.insertBefore(ngnInput, usdInput);

    // Ensure initial sync after admin.js loads store_settings
    syncFromUsd();
    return { syncFromUsd, syncToUsd };
  }

  const controllers = mapping.map(setupField).filter(Boolean);

  // Sync after admin.js populates settings from Supabase
  setTimeout(() => controllers.forEach((c) => c.syncFromUsd()), 500);
  setTimeout(() => controllers.forEach((c) => c.syncFromUsd()), 1500);

  if (rateNgnEl) {
    rateNgnEl.addEventListener('input', () => {
      controllers.forEach((c) => c.syncToUsd());
    });
  }

  // Ensure underlying fields are converted before form submit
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
