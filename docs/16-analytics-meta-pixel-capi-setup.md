# 16. Hybrid Analytics, Meta Pixel & Server-Side CAPI Setup Guide

> **Quick-Reference Runbook:** Hybrid GTM / Direct Pixel Architecture + Step-by-Step Meta Pixel & CAPI Credential Path.

---

## 1. What We Built
- **Server-Side CAPI & Events API:** `src/lib/analytics/capi.ts` (SHA-256 normalized phone/name hashing, `event_id = orderNumber` deduplication, 3000ms timeout) wired inside `src/services/order.service.ts` (`createOrder`).
- **Unified Client Facade:** `src/lib/analytics/tracker.ts` (cross-page `sessionStorage` UTM/`fbclid`/`ttclid` persistence + strict GTM vs Direct Fast Mode separation).
- **Hybrid Lazy Loader:** `src/components/analytics/AnalyticsProvider.tsx` mounted in `src/app/(storefront)/layout.tsx` (`strategy="lazyOnload"` to protect LCP).
- **Funnel Event Hooks:** `PageView`, `ViewContent` (`ProductDetailView.tsx`), `AddToCart` (`CartContext.tsx`), `InitiateCheckout` & `Purchase` (`CartDrawer.tsx` + `CheckoutClientView.tsx`), plus `tiktokPixelEnabled` switch in `FeaturesTab.tsx`.

---

## 2. Why We Built It (Senior Engineering Concept)
- **iOS 14.5+ & Ad Blocker Resilience:** Browser-only pixels lose 40–70% of mobile conversions. Sending `Purchase` from Node.js directly to Meta Graph API with `event_id` guarantees 100% attribution accuracy and automatic `Deduplicated` matching.
- **Zero Performance Penalty:** Loading third-party scripts via `strategy="lazyOnload"` after initial paint keeps Lighthouse Mobile Performance high, while queue stubs (`fbq`/`ttq`/`dataLayer`) ensure zero lost early clicks.

---

## 3. Quick-Path Checklist: How to Get Meta Pixel ID, CAPI Token & Test Code

### Meta Pixel ID & CAPI Token (`business.facebook.com`)
* **Pixel ID:** `business.facebook.com/select` --> Select Business Portfolio --> Left Menu: `Data Sources` --> `Datasets & pixels` --> Select/Add Dataset --> Copy **`ID`** (e.g. `462476976291872`)
* **CAPI Token:** Click **`Go to Events Manager`** *(Pause Ad Blocker if blank screen)* --> **`Settings`** tab --> Scroll to `Conversions API` (`Set up direct integration`) --> Click **`Generate access token`** --> Copy Token (`EAAB...`)
* **Test Event Code:** Events Manager --> **`Test events`** tab --> `Confirm your server's events are set up correctly` --> Copy **`TEST...`** code
* **Admin Panel (`/admin/settings`):**
  * `Tracking` Tab --> Paste `Meta Pixel ID`, `CAPI Token`, `Test Event Code` --> **Save**
  * `Features` Tab --> Set `Meta Conversions API (CAPI)` = **`Active`** --> **Save**
  * *(Before Live Paid Ads: Clear `Test Event Code` box and Save so real orders count in Ads Manager.)*

### Verification Path
* Events Manager --> `Test events` --> Enter Website URL --> Click `Test Events` --> Browse Product --> Add to Cart --> Place Test Order --> Confirm `Purchase` shows **Browser (`Processed`)** + **Server (`Deduplicated`)** with matching `AUR-XXXXX` Event ID.

---

## 4. Official Docs & Sources
- [Meta Conversions API Documentation](https://developers.facebook.com/docs/marketing-api/conversions-api)
- [Next.js Script Optimization (`lazyOnload`)](https://nextjs.org/docs/app/api-reference/components/script)
