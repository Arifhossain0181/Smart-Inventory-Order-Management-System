# AI Assistant Usage Documentation

This document summarizes how AI assistance was used to design, simplify, test, and refine **StockFlow – Smart Inventory & Order Management System**.

---

## 1. Meaningful Prompts Used

1. **Clean Layered Architecture (`domain`, `repositories`, `services`, `state`)**
   > *"Organize a Vanilla ES6+ JavaScript Inventory & Order Management app into `domain/`, `repositories/`, `services/`, `infrastructure/`, `state/`, and `ui/pages/` so business rules are easy to understand and testable in Node without a browser."*

2. **Atomic Order Creation & Idempotent Cancellation (`src/js/services/order.service.js`)**
   > *"Write `OrderService` with atomic stock deduction on order creation, split-line product quantity aggregation, forward-only status rules (`Completed` cannot move back to `Pending`), and idempotent order cancellation so repeated cancels cannot restore stock twice."*

3. **Non-Negative Stock Guard (`src/js/domain/inventory.js`)**
   > *"Write a pure `computeAdjustedStock(currentStock, mode, amount)` helper that supports increase, decrease, and exact set modes while rejecting negative resulting stock and non-integer inputs."*

4. **Responsive Tailwind CSS v4 UI & Pagination (`src/js/ui/components/table.js`, `pagination.js`)**
   > *"Create a reusable responsive table and mobile card component plus client-side pagination in Vanilla JS and Tailwind CSS so tables stay fast and usable on mobile 390px screens."*

5. **Unit Testing with `node:test` (`src/tests/*.test.js`)**
   > *"Create clean unit test suites for ProductService, InventoryService, OrderService, and DashboardService using `node:test` and `MemoryStorageAdapter`."*

---

## 2. Examples of AI-Generated Code Used

### Atomic State Transactions (`src/js/state/app-state.js`)
```javascript
update(mutator) {
  const draft = cloneData(this.state);
  const result = mutator(draft);
  draft.lastUpdatedAt = new Date().toISOString();
  this.storage.write(this.storageKey, draft);
  this.state = draft;
  this.#notify();
  return result;
}
```

### Order Lifecycle Guard (`src/js/domain/order.js`)
```javascript
export function assertOrderTransition(currentStatus, nextStatus) {
  if (currentStatus === ORDER_STATUS.COMPLETED && nextStatus === ORDER_STATUS.PENDING) {
    throw new Error('A completed order cannot be moved back to Pending.');
  }
  if (currentStatus === ORDER_STATUS.COMPLETED) {
    throw new Error(`Completed orders are finalized and cannot move to ${nextStatus}.`);
  }
  if (currentStatus === ORDER_STATUS.CANCELLED) {
    throw new Error('Cancelled orders cannot be reopened or changed.');
  }
  const allowed = getAllowedTransitions(currentStatus);
  if (!allowed.includes(nextStatus)) {
    throw new Error(`Cannot change order status from ${currentStatus} to ${nextStatus}.`);
  }
}
```

---

## 3. Modifications Made to AI-Generated Code

1. **Simplified Code Structure for Readability & Speed**
   - Removed unnecessary custom error hierarchies and artificial loading delays (`setTimeout` boot screens) so pages switch instantaneously and every service method can be read end-to-end quickly.
   - Added client-side pagination (`src/js/ui/components/pagination.js`) so large product, movement, order, and activity lists render only 8–10 rows at a time.

2. **Preserved Search Input Focus (`products.page.js`, `inventory.page.js`, `orders.page.js`, `activity.page.js`)**
   - Updated filterable pages to re-render only the inner table container instead of replacing the search `<input>`, keeping typing smooth without losing cursor focus.

3. **Mobile Header & Toast Stack Polish (`index.html`, `src/js/ui/components/toast.js`)**
   - Visual inspection of rendered 390px mobile screenshots revealed the page title `"Dashboard"` truncated to `"D."` due to wide header buttons. Shortened mobile button labels (`+ Order`, compact theme icon) so the full title displays cleanly.
   - Capped visible toasts to `MAX_TOASTS = 3` and pinned the desktop sidebar (`lg:sticky lg:h-screen`) so table actions remain unobstructed.

---

## 4. How the Generated Code Was Tested

- **Automated Unit Tests (`npm test`)**:
  Executed `node --test src/tests/*.test.js` covering **10 tests across 4 suites** (`product.service.test.js`, `inventory.service.test.js`, `order.service.test.js`, `dashboard.service.test.js`) — all **10/10 passing**.
- **Headless Browser Verification**:
  Verified the served app (`127.0.0.1:4173`) across desktop (`1440x900`) and mobile (`390x844`) viewports via Microsoft Edge DevTools Protocol, confirming **0 runtime exceptions**, **0 console/network errors**, and working CRUD, inventory adjustment, oversell protection, order cancellation, dark mode, and responsive layout behavior.

---

## 5. Example of an Incorrect AI Suggestion & How It Was Handled

- **Issue**: In `ProductService.previewCsvImport(csvText, duplicateMode)` (`src/js/services/product.service.js`), passing `excludeId = null` when `duplicateMode === 'skip'` caused `validateProductInput()` to throw a duplicate-SKU validation error before the explicit `'skip'` branch could classify the row as skipped. As a result, existing SKUs were incorrectly counted as CSV errors instead of skipped rows.
- **Fix**: Passed `match ? match.id : null` to `validateProductInput()` so field validation runs cleanly while letting the `if (match && duplicateMode === 'skip')` branch categorize existing catalog SKUs into `skippedRows` (and keeping intra-CSV duplicate detection via `seenInFile`). Added a regression test in `src/tests/product.service.test.js` verifying both `'skip'` and `'update'` import modes.
