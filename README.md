# Aurem — Enterprise E-Commerce Platform

> **High-Performance, Config-Driven Single-Tenant E-Commerce Boilerplate**  
> Built with **Next.js 16 (App Router + Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **MongoDB Atlas (Mongoose)**, **Better Auth**, and **Cloudflare R2**.

**Live Performance Benchmark (Ubuntu VPS + Nginx HTTP/2 + Gzip + `sharp`):**
- **Desktop Lighthouse:** `100 / 100`
- **Mobile Lighthouse:** `96 – 98 / 100`

---

## Core Architecture & Features

* **4-Tier Clean Architecture:** Transport (`src/app/api/**`) $\rightarrow$ Domain Services (`src/services/**`) $\rightarrow$ Persistence (`src/models/**`) $\rightarrow$ Adapters (`src/lib/**`). Zero internal `fetch()` loops in Server Components.
* **Next.js 16 Split-Caching & `bf-cache`:** Tagged `unstable_cache` (`products`, `store-config`) for near-0ms storefront rendering, `force-dynamic` + `no-store` for `/admin/**`, `/checkout`, and `/account`, and dual `revalidateTag` + `revalidatePath` invalidation.
* **Bangladesh E-Commerce Engine:**
  * 3-field Guest COD Checkout (Name, 11-digit BD mobile, Delivery Address).
  * 3-Zone Delivery Logistics (`INSIDE_DHAKA` ৳70, `DHAKA_SUBURBS` ৳100, `OUTSIDE_DHAKA` ৳130) with free-shipping threshold support.
  * 1-Click Steadfast Courier consignment dispatch (`src/services/courier.service.ts`).
  * Server-authoritative pricing & atomic stock decrement (`{ 'variants.stock': { $gte: qty } }`).
* **Zero-Dep Media Pipeline:** Client-side HTML5 canvas compression (`< 200KB` WebP) $\rightarrow$ Cloudflare R2 (`$0` egress) $\rightarrow$ Server-side `sharp` responsive viewport sizing.
* **Admin Dashboard & RBAC:** Better Auth multi-role protection (`SUPER_ADMIN`, `ADMIN`, `MODERATOR`) with Edge middleware shielding `/admin/**`.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16.4.5 (App Router, Turbopack), React 19, TypeScript |
| **Styling** | Tailwind CSS v4, Lucide Icons |
| **Database** | MongoDB Atlas (Mongoose 9 singleton with `globalThis` pool) |
| **Authentication** | Better Auth (RBAC + Edge Middleware) |
| **Media Storage** | Cloudflare R2 (AWS S3 SDK) & Cloudinary |
| **Deployment** | Ubuntu VPS, PM2, Nginx Reverse Proxy (HTTP/2 + Gzip + SSL), `sharp` |

---

## Getting Started (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Create `.env` in the root directory with your MongoDB URI, Better Auth secret, Cloudflare R2 keys, and Steadfast Courier credentials.

3. **Seed database (optional):**
   ```bash
   npm run db:seed
   ```

4. **Run development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Documentation & Engineering Playbooks

All architecture specs, API contracts, and operational runbooks live in `docs/`:

* **Master Index & Protocol:** [docs/00-how-to-notes.md](docs/00-how-to-notes.md)
* **7-Step Pipeline & Scope:** [docs/pipeline/scope.md](docs/pipeline/scope.md)
* **Next.js 16 Caching & Revalidation:** [docs/11-nextjs-caching-ssg-dynamic-rendering-and-revalidation.md](docs/11-nextjs-caching-ssg-dynamic-rendering-and-revalidation.md)
* **Production Launch Audit:** [docs/15-aurem-production-launch-and-operational-readiness-checklist.md](docs/15-aurem-production-launch-and-operational-readiness-checklist.md)
* **VPS Deployment & 100/100 Performance Playbook:** [docs/16-vps-deployment-and-performance-optimization-playbook.md](docs/16-vps-deployment-and-performance-optimization-playbook.md)
