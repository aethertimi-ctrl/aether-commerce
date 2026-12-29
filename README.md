# AETHER WEARS

Official storefront, Stockroom Ledger admin, and Supabase + Paystack payment backend for **AETHER WEARS** — contemporary fashion, architectural streetwear, and curated sneaker retail.

## Brand Identity & Assets
All official web logo and monogram assets live in [`public/brand/`](./public/brand/) and are documented in [`BRAND_IDENTITY.md`](./BRAND_IDENTITY.md) (excluded from the public GitHub Pages artifact):

- **Primary Wordmark (`AETHER WEARS` — Atelier Stencil):** `public/brand/aether-wears-logo-dark-web.png` & `aether-wears-logo-light-web.png`
- **Brand Monogram (`AW` — Atelier Ribbon Stencil):** `public/brand/aw-monogram-dark-web.png`, `aw-monogram-light-web.png` & `favicon.png`

## Architecture & Security Highlights
- **Storefront (`index.html`, `app.js`, `tokens.css`, `styles.css`):** Live Supabase catalogue, responsive navigation with wordmark & `AW` monogram, filterable/searchable archive (`All`, `Sneakers`, `Outerwear`, `Essentials`, `Limited`), quick-view modal, Size & Fit guide, Shipping & Exchanges modal, NDPR Privacy Policy & Terms modal, and persistent bag reconciliation.
- **Payments (`supabase/functions/`):** Server-authoritative Paystack NGN checkout (`paystack-initialize`), server verification (`paystack-verify`), HMAC-SHA512 idempotent webhook handling (`paystack-webhook`), strict `test` vs `live` domain isolation, allowlisted `callback_url` origin checks, first-order `AETHER10` verification, and DoS-resistant rate limiting. International orders outside Africa route exclusively to WhatsApp Concierge (`+234 813 934 2375`).
- **Stockroom Ledger (`admin.html`, `admin.js`, `csv-import.js`):** Role-gated (`app_metadata.role = "admin"`) dashboard with Live vs. Test revenue isolation, pre-live `$1` test-pricing alerts, 5 MB JPEG/PNG/WebP photo upload validation, validated Bulk CSV import, non-overwriting sample import, server-side logout revocation, and 30-minute idle timeout.
- **Clean Static Deployment (`.github/workflows/deploy-pages.yml`):** Stages only public runtime files into `_site/`, keeping `/supabase`, `/tests`, and internal `.md` runbooks out of the public web root.

## Running Locally & Tests
1. Serve the repository root with any static HTTP server (e.g., `npx serve .`).
2. Open `tests/csv-import.test.html` and `tests/sample-import.test.html` in a browser to run the automated admin import test suites.
3. Follow [`PAYSTACK_SETUP.md`](./PAYSTACK_SETUP.md) for full Supabase SQL migration, admin role setup, Edge Function deployment, and Test → Live cutover steps.
