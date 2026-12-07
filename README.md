# StockFlow — Smart Inventory & Order Management System

StockFlow is a fast, responsive internal e-commerce operations platform built with **semantic HTML5**, **Tailwind CSS v4**, and **modular Vanilla JavaScript (ES6+)** backed by **LocalStorage** persistence.

The codebase follows a clean layered architecture (`domain/`, `repositories/`, `services/`, `infrastructure/`, `state/`, `ui/`) so every business rule is easy to read, understand, and unit test in Node.js without any frontend framework.

---

## Screenshots

| Dashboard (Light Mode) | Dashboard (Dark Mode) |
| :---: | :---: |
| ![StockFlow Dashboard Light](screenshots/dashboard-light.png) | ![StockFlow Dashboard Dark](screenshots/dashboard-dark.png) |

| Product Catalog | Inventory & Stock Controls |
| :---: | :---: |
| ![StockFlow Products](screenshots/products.png) | ![StockFlow Inventory](screenshots/inventory.png) |

| Order Pipeline | Mobile Responsive View |
| :---: | :---: |
| ![StockFlow Orders](screenshots/orders.png) | ![StockFlow Mobile Dashboard](screenshots/mobile-dashboard.png) |

---

## Core Modules & Business Rules

### 1. Dashboard (`src/js/ui/pages/dashboard.page.js`)
- Dynamically calculates **Total Products**, **Total Orders**, **Total Revenue** (excluding cancelled orders), **Average Order Value**, and **Low-Stock / Out-of-Stock** counts.
- Includes a 7-Day Revenue SVG bar chart, Order Pipeline distribution bars, Low-Stock Watchlist (with 1-click restock), Top-Selling Products, Recent Orders, and Recent Activity feed.

### 2. Product Management (`src/js/ui/pages/products.page.js`)
- Add, edit, and delete products with confirmation before deletion.
- Live search (name, SKU, ID), category filter, stock-status filter, sorting (price, stock, name, recent), and pagination.
- Validates required fields and enforces case-insensitive unique SKUs.
- Includes **CSV Product Import** (with sample CSV download and row preview) and **CSV Export**.

### 3. Inventory Management (`src/js/ui/pages/inventory.page.js`)
- View current stock levels with visual health bars (`In Stock`, `Low Stock`, `Out of Stock`).
- Quick `+1` / `-1` adjustments, full Adjust Stock modal (`+ Add`, `- Reduce`, `= Set`), and per-product **Low-Stock Threshold** configuration.
- Strictly prevents stock from becoming negative at both UI and domain levels (`src/js/domain/inventory.js`).
- Maintains a searchable, filterable **Adjustment History** ledger with timestamps, deltas, and order references.

### 4. Order Management (`src/js/ui/pages/orders.page.js`)
- Create multi-item customer orders with live line-item totals and aggregate stock checks.
- **Atomic Stock Deduction**: Validates all line items (combining duplicate product lines) before reserving stock; if any item lacks stock, no stock is deducted.
- **Status Workflow**: `Pending` → `Processing` → `Completed` (or `Cancelled`). Completed orders are locked and cannot move back to `Pending`.
- **Idempotent Cancellation**: Cancelling an order restores its stock once (`stockRestored: true` guard) and blocks duplicate cancellations.

### 5. Activity Log (`src/js/ui/pages/activity.page.js`)
- Tracks product creation/updates/deletions, inventory adjustments, threshold changes, order creation, status updates, and cancellations with timestamps and category filtering.

### 6. Bonus Features
- **Smart Low-Stock Alerts** modal with demand-aware suggested reorder quantities.
- **CSV Export** for Products, Inventory Movements, Orders, and Activity Logs.
- **CSV Product Import** with duplicate SKU handling (`skip` or `update`).
- **Dark Mode** persisted in `LocalStorage`.

---

## Project Structure

```text
├── index.html
├── package.json
├── README.md
├── AI_USAGE.md
├── .gitignore
├── screenshots/
└── src/
    ├── styles/
    │   ├── main.css
    │   ├── layout.css
    │   ├── components.css
    │   ├── responsive.css
    │   └── output.css          # Compiled Tailwind CSS v4 bundle
    ├── js/
    │   ├── app.js
    │   ├── config/constants.js
    │   ├── domain/
    │   │   ├── product.js
    │   │   ├── order.js
    │   │   └── inventory.js
    │   ├── services/
    │   │   ├── product.service.js
    │   │   ├── inventory.service.js
    │   │   ├── order.service.js
    │   │   ├── dashboard.service.js
    │   │   └── activity.service.js
    │   ├── repositories/
    │   │   ├── product.repository.js
    │   │   ├── order.repository.js
    │   │   ├── inventory.repository.js
    │   │   └── activity.repository.js
    │   ├── infrastructure/
    │   │   ├── storage.adapter.js
    │   │   └── storage.migration.js
    │   ├── state/app-state.js
    │   ├── utils/
    │   │   ├── validators.js
    │   │   ├── formatters.js
    │   │   ├── id.js
    │   │   └── date.js
    │   └── ui/
    │       ├── router.js
    │       ├── components/
    │       │   ├── modal.js
    │       │   ├── table.js
    │       │   ├── toast.js
    │       │   └── pagination.js
    │       └── pages/
    │           ├── dashboard.page.js
    │           ├── products.page.js
    │           ├── inventory.page.js
    │           ├── orders.page.js
    │           └── activity.page.js
    └── tests/
        ├── product.service.test.js
        ├── inventory.service.test.js
        ├── order.service.test.js
        └── dashboard.service.test.js
```

---

## Setup & Running Locally

Because StockFlow uses native ES6+ modules (`<script type="module">`), serve the folder over HTTP:

```bash
# Quick start (no install required)
npx serve .
```
Or open `index.html` with **VS Code Live Server**, then visit `http://localhost:4173` (or the Live Server port).

### Development Commands (Node.js 20+)
```bash
npm install         # Install Tailwind CSS v4 CLI dev dependency
npm test            # Run automated unit tests (src/tests/*.test.js)
npm run build:css   # Compile src/styles/main.css -> src/styles/output.css
npm run dev:css     # Watch & rebuild Tailwind CSS on edits
```

All **11 automated unit tests across 4 suites** (`product.service.test.js`, `inventory.service.test.js`, `order.service.test.js`, `dashboard.service.test.js`) pass via Node's built-in test runner (`npm test`).

## Repository & Deployment
- **GitHub Repository**: https://github.com/Arifhossain0181/Smart-Inventory-Order-Management-System
- **Static Hosting (GitHub Pages / Netlify / Vercel)**: `src/styles/output.css` is precompiled and committed, so deploying from `main` (`/root`) requires zero build configuration.
  1. Open **Settings → Pages** in the GitHub repository.
  2. Set **Source** to **Deploy from a branch** (`main`, `/ (root)`).
  3. Save to publish at `https://arifhossain0181.github.io/Smart-Inventory-Order-Management-System/`.
