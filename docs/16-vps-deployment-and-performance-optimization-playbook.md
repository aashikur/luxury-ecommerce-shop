# 16. VPS Multi-App Deployment & 100/100 Performance Playbook

> **Senior Engineering Runbook & Operational Note:**  
> Zero-downtime multi-app coexistence on a single Ubuntu VPS, Nginx reverse proxy architecture, HTTP/2 multiplexing, two-tier image optimization, and diagnosing Lighthouse mobile scores from 54 to 98+.

---

## 1. What We Built

* **Zero-Downtime Coexistence on Shared Ubuntu VPS:**
  * Co-located new Next.js storefront alongside existing live services without restarting or disturbing them:
    * `rls-frontend` (Port `3000`)
    * `rls-backend` (Port `5001`)
    * `vector-server` (Port `5003`)
    * `mongodb` (Port `27017`)
    * **New Storefront:** `shop` (Assigned dedicated private port `3005`).
* **Nginx Virtual Host & Reverse Proxy (`/etc/nginx/sites-available/shop.ashikbuilds.app`):**
  * Internal loopback routing: `proxy_pass http://127.0.0.1:3005;` keeping the Node process shielded from the public internet.
  * Preserved client headers (`X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`).
* **SSL & HTTP/2 Multiplexing:**
  * Automated Let's Encrypt SSL via Certbot.
  * Explicit HTTP/2 activation on port 443 (`listen 443 ssl http2;`).
* **Gzip & Two-Tier Image Optimization Engine:**
  * Verified server-side Gzip compression on dynamic HTML and assets (`content-encoding: gzip`).
  * Backed Next.js `<Image />` component with C++ image processing engine (`sharp`) for on-the-fly responsive mobile viewports.
* **Audit Results:**
  * **Desktop Performance:** `100 / 100`
  * **Mobile Performance:** `96 – 98 / 100`

---

## 2. Why We Built It (Senior Interview & Architecture Concepts)

### A. The "Extension Poisoning" Lighthouse Trap
* **The Problem:** Testing Lighthouse in a normal browser profile caused mobile scores to drop to **54–60** with **3,130ms Total Blocking Time (TBT)**.
* **The Root Cause:** Browser extensions (Grammarly, VeePN, Honey, React DevTools, H1 Checker) inject tens of thousands of lines of content scripts into every page. The CPU-throttled mobile simulation treats extension script execution as site latency.
* **The Solution:** Always test performance via **Chrome Incognito (extensions disabled)** or Google's official [PageSpeed Insights](https://pagespeed.web.dev/). Real visitor score: **96–98 Mobile / 100 Desktop**.

### B. Why HTTP/2 is Not Default & Why It Matters
* **The Problem:** Nginx and Certbot default to **HTTP/1.1** for legacy backwards compatibility. Under HTTP/1.1, browsers are capped at **6 concurrent TCP connections** per domain (Head-of-Line Blocking). An e-commerce page with 40 product images, CSS, and JS files must wait in sequential queues.
* **The Solution:** Enabling `http2` unlocks **Multiplexing**—transmitting all assets in parallel over a single TCP connection, drastically eliminating network latency on mobile devices.

### C. The Two-Tier Image Optimization Strategy
* **Tier 1 (Client-Side Pre-Upload Canvas Compression):** High-res camera photos (5MB–10MB) are compressed in the browser before upload to `< 200KB` WebP and saved directly to Cloudflare R2 ($0 egress fees).
* **Tier 2 (Server-Side Sizing with `sharp`):** Even a 200KB image (1200x1600) is too large for a 360px mobile screen. Next.js uses `sharp` on the VPS to convert images to responsive variants (e.g. 360px width @ `25KB`), saving 85%+ cellular bandwidth without touching client-side code.

---

## 3. Key Concepts Checklist & Reusable Step-by-Step Runbook

Use this exact quick-reference checklist when deploying any Next.js or Node app to a VPS:

### Step 1: Pre-Flight Port & Resource Verification
```bash
# Check memory and swap
free -h

# Check currently used ports to prevent conflicts
ss -tulpn | grep LISTEN
```

### Step 2: Code Deployment & Environment
```bash
cd /var/www
git clone <repo-url> <folder-name>
cd <folder-name>
npm install

# Setup production environment variables
nano .env

# Compile production build
npm run build
```

### Step 3: Isolated Process Management (PM2)
```bash
# Start on a free port (e.g. 3005) with dedicated service name
pm2 start npm --name "shop" -- start -- -p 3005
pm2 save
```

### Step 4: Nginx Virtual Host Configuration
Create `/etc/nginx/sites-available/<subdomain>`:
```nginx
server {
    server_name shop.ashikbuilds.app;

    location / {
        proxy_pass http://127.0.0.1:3005;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```
Enable and reload:
```bash
sudo ln -s /etc/nginx/sites-available/shop.ashikbuilds.app /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### Step 5: SSL & HTTP/2 Activation
```bash
# Obtain SSL via Certbot
sudo certbot --nginx -d shop.ashikbuilds.app

# Edit config to enable HTTP/2
sudo nano /etc/nginx/sites-available/shop.ashikbuilds.app
# Change: listen 443 ssl; -> listen 443 ssl http2;
# Change: listen [::]:443 ssl; -> listen [::]:443 ssl http2;

sudo nginx -t && sudo systemctl reload nginx
```

### Step 6: Server Image Engine (`sharp`)
```bash
# Install sharp in project folder so Next.js utilizes C++ image optimization
cd /var/www/<folder-name>
npm install sharp
pm2 restart <app-name>
```

### Step 7: 10-Second Verification Health Checks
```bash
# 1. Verify HTTP/2 (Must output HTTP/2 200)
curl -I --http2 -s https://<your-domain> | head -n 1

# 2. Verify Gzip Compression (Must output content-encoding: gzip)
curl -I -H "Accept-Encoding: gzip" https://<your-domain> | grep -i content-encoding

# 3. Verify PM2 status
pm2 status
```

### Step 8: Accurate Lighthouse Testing Rule
| Method | Extension Interference | Reliability | Purpose |
| :--- | :--- | :--- | :--- |
| **Regular Tab** | ❌ High (Grammarly, VPN, Honey add 3s+ TBT) | Unreliable | Day-to-day browsing only |
| **Incognito Window** | ✅ None (Extensions disabled) | High | Fast local developer validation |
| **Google PageSpeed Insights** | ✅ None (Isolated Google Cloud worker) | Authoritative | Real SEO & Core Web Vitals score |

---

## 4. Official Docs & Sources

* [Next.js Image Optimization with Sharp](https://nextjs.org/docs/app/building-your-application/optimizing/images#sharp)
* [Nginx HTTP/2 Module Documentation](https://nginx.org/en/docs/http/ngx_http_v2_module.html)
* [PM2 Production Process Manager Quickstart](https://pm2.keymetrics.io/docs/usage/quick-start/)
* [Certbot Nginx Plugin Reference](https://eff-certbot.readthedocs.io/en/stable/using.html#nginx)
* [Google Web Vitals — Total Blocking Time (TBT)](https://web.dev/articles/tbt)
