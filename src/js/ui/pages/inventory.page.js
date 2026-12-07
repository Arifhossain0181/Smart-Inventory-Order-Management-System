// Inventory page: stock levels, +/- controls, threshold configuration, and stock movement history

import { MOVEMENT_TYPES, STOCK_STATUS } from '../../config/constants.js';
import { getProductStockStatus } from '../../domain/product.js';
import { formatDateTime, formatRelativeTime } from '../../utils/date.js';
import { debounce, downloadCsvFile, escapeHtml, formatNumber } from '../../utils/formatters.js';
import { modal } from '../components/modal.js';
import { bindPagination, paginate, renderPaginationControls } from '../components/pagination.js';
import {
  movementBadgeHtml,
  renderResponsiveTable,
  stockBadgeHtml,
} from '../components/table.js';
import { toast } from '../components/toast.js';

export function openAdjustStockModal({ productService, inventoryService, productId }) {
  const product = productService.getProductById(productId);

  modal.open({
    title: 'Adjust Stock',
    subtitle: `${product.name} (${product.sku}) — Current: ${product.stock} units`,
    size: 'sm',
    bodyHtml: `
      <form id="sf-adjust-form" class="space-y-4" novalidate>
        <div class="grid grid-cols-3 gap-2">
          <label class="cursor-pointer">
            <input type="radio" name="mode" value="increase" checked class="peer sr-only" />
            <div class="rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-center text-xs font-semibold peer-checked:border-emerald-500 peer-checked:bg-emerald-50 dark:peer-checked:bg-emerald-950/60 peer-checked:text-emerald-700">+ Add</div>
          </label>
          <label class="cursor-pointer">
            <input type="radio" name="mode" value="decrease" class="peer sr-only" />
            <div class="rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-center text-xs font-semibold peer-checked:border-rose-500 peer-checked:bg-rose-50 dark:peer-checked:bg-rose-950/60 peer-checked:text-rose-700">- Reduce</div>
          </label>
          <label class="cursor-pointer">
            <input type="radio" name="mode" value="set" class="peer sr-only" />
            <div class="rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-center text-xs font-semibold peer-checked:border-indigo-500 peer-checked:bg-indigo-50 dark:peer-checked:bg-indigo-950/60 peer-checked:text-indigo-700">= Set</div>
          </label>
        </div>

        <div>
          <label for="adj-qty" class="block text-xs font-semibold mb-1">Quantity *</label>
          <input id="adj-qty" name="amount" type="number" min="0" step="1" value="5" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums" />
          <p data-adj-preview class="mt-1 text-xs text-slate-500"></p>
          <p data-err="amount" class="mt-1 text-xs text-rose-600 hidden"></p>
        </div>

        <div>
          <label for="adj-reason" class="block text-xs font-semibold mb-1">Reason</label>
          <input id="adj-reason" name="reason" type="text" placeholder="e.g. Supplier delivery, damaged unit" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm" />
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" data-modal-close class="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium">Cancel</button>
      <button type="submit" form="sf-adjust-form" class="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white">Apply</button>
    `,
    onMount: (dialog, closeModal) => {
      const form = dialog.querySelector('#sf-adjust-form');
      const qtyEl = dialog.querySelector('#adj-qty');
      const previewEl = dialog.querySelector('[data-adj-preview]');
      const errEl = dialog.querySelector('[data-err="amount"]');

      const updatePreview = () => {
        const mode = form.querySelector('input[name="mode"]:checked')?.value || 'increase';
        const val = Number(qtyEl.value);
        if (!Number.isInteger(val) || val < 0 || qtyEl.value === '') {
          previewEl.textContent = 'Enter a whole number.';
          return;
        }
        const next = mode === 'increase' ? product.stock + val : mode === 'decrease' ? product.stock - val : val;
        previewEl.innerHTML =
          next < 0
            ? `<span class="text-rose-600 font-semibold">Blocked: stock cannot drop below 0</span>`
            : `New stock: <strong>${next} units</strong>`;
      };

      form?.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', updatePreview));
      qtyEl?.addEventListener('input', updatePreview);
      updatePreview();

      form?.addEventListener('submit', (e) => {
        e.preventDefault();
        errEl.classList.add('hidden');
        const fd = new FormData(form);
        try {
          const res = inventoryService.adjustStock({
            productId: product.id,
            mode: fd.get('mode'),
            amount: fd.get('amount'),
            reason: fd.get('reason'),
          });
          toast.success('Stock Updated', `${product.name} now has ${res.product.stock} units.`);
          closeModal();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
          toast.error('Adjustment Rejected', err.message);
        }
      });
    },
  });
}

function openThresholdModal({ productService, inventoryService, productId }) {
  const product = productService.getProductById(productId);
  modal.open({
    title: 'Configure Low-Stock Threshold',
    subtitle: `${product.name} (${product.sku})`,
    size: 'sm',
    bodyHtml: `
      <form id="sf-thr-form" class="space-y-3" novalidate>
        <div>
          <label for="thr-val" class="block text-xs font-semibold mb-1">Alert Threshold *</label>
          <input id="thr-val" name="threshold" type="number" min="0" step="1" value="${product.lowStockThreshold}" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums" />
          <p data-err="thr" class="mt-1 text-xs text-rose-600 hidden"></p>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" data-modal-close class="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium">Cancel</button>
      <button type="submit" form="sf-thr-form" class="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white">Save</button>
    `,
    onMount: (dialog, closeModal) => {
      const form = dialog.querySelector('#sf-thr-form');
      const errEl = dialog.querySelector('[data-err="thr"]');
      form?.addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          const val = new FormData(form).get('threshold');
          const res = inventoryService.updateThreshold({ productId: product.id, threshold: val });
          toast.success('Threshold Saved', `Low-stock alert set to ${res.product.lowStockThreshold}.`);
          closeModal();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      });
    },
  });
}

export function renderInventoryPage(container, ctx, pageState) {
  const { productService, inventoryService, activityService, onViewOrder } = ctx;
  const state = pageState.inventory;

  const allProducts = productService.getProducts();
  const outCount = allProducts.filter((p) => p.stock === 0).length;
  const lowCount = allProducts.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold).length;

  const renderPanel = () => {
    const panel = container.querySelector('[data-inv-panel]');
    if (!panel) return;

    if (state.tab === 'movements') {
      const movements = inventoryService.getMovements({
        search: state.search,
        type: state.movementType,
      });
      const paged = paginate(movements, state.page);
      state.page = paged.page;

      panel.innerHTML =
        renderResponsiveTable({
          columns: [
            { label: 'Timestamp' },
            { label: 'Product' },
            { label: 'Type' },
            { label: 'Delta', align: 'right' },
            { label: 'Change', align: 'right' },
            { label: 'Reason' },
          ],
          rows: paged.items,
          renderRowCells: (m) => {
            const deltaCls = m.delta > 0 ? 'text-emerald-600' : m.delta < 0 ? 'text-rose-600' : 'text-slate-400';
            const deltaText = m.delta > 0 ? `+${m.delta}` : `${m.delta}`;
            const hasOrderRef = m.referenceId && m.referenceId.startsWith('ORD-');
            return `
              <td class="px-4 py-3 text-xs whitespace-nowrap">
                <div class="font-medium">${escapeHtml(formatRelativeTime(m.createdAt))}</div>
                <div class="text-slate-400">${escapeHtml(formatDateTime(m.createdAt))}</div>
              </td>
              <td class="px-4 py-3">
                <div class="font-medium">${escapeHtml(m.productName)}</div>
                <div class="text-xs font-mono text-slate-400">${escapeHtml(m.sku)}</div>
              </td>
              <td class="px-4 py-3">${movementBadgeHtml(m.type)}</td>
              <td class="px-4 py-3 text-right font-mono font-bold tabular-nums ${deltaCls}">${escapeHtml(deltaText)}</td>
              <td class="px-4 py-3 text-right font-mono text-xs tabular-nums">${m.previousStock} &rarr; <strong>${m.newStock}</strong></td>
              <td class="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                ${escapeHtml(m.reason || '—')}
                ${hasOrderRef ? `<button type="button" data-inv-ord="${escapeHtml(m.referenceId)}" class="ml-1 font-mono font-semibold text-indigo-600 hover:underline">${escapeHtml(m.referenceId)}</button>` : ''}
              </td>
            `;
          },
          emptyState: {
            title: 'No stock movements recorded',
            description: 'Stock changes from restocks, orders, and cancellations appear here.',
          },
        }) + renderPaginationControls(paged);

      bindPagination(panel, (next) => {
        state.page = next;
        renderPanel();
      });
      panel.querySelectorAll('[data-inv-ord]').forEach((btn) => {
        btn.addEventListener('click', () => onViewOrder(btn.getAttribute('data-inv-ord')));
      });
      return;
    }

    const q = state.search.trim().toLowerCase();
    const filtered = allProducts.filter((p) => {
      const status = getProductStockStatus(p);
      if (state.stockFilter === 'alerts' && status === STOCK_STATUS.IN_STOCK) return false;
      if (state.stockFilter !== 'all' && state.stockFilter !== 'alerts' && status !== state.stockFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    });

    const paged = paginate(filtered, state.page);
    state.page = paged.page;

    panel.innerHTML =
      renderResponsiveTable({
        columns: [
          { label: 'Product' },
          { label: 'Stock Level' },
          { label: 'Threshold' },
          { label: 'Status' },
          { label: 'Quick Adjust', align: 'right' },
        ],
        rows: paged.items,
        renderRowCells: (p) => {
          const status = getProductStockStatus(p);
          const barMax = Math.max(p.lowStockThreshold * 2, p.stock, 10);
          const pct = Math.min(100, Math.round((p.stock / barMax) * 100));
          const barColor =
            status === STOCK_STATUS.OUT_OF_STOCK
              ? 'bg-rose-500'
              : status === STOCK_STATUS.LOW_STOCK
                ? 'bg-amber-500'
                : 'bg-emerald-500';
          return `
            <td class="px-4 py-3.5">
              <div class="font-semibold">${escapeHtml(p.name)}</div>
              <div class="text-xs font-mono text-slate-400">${escapeHtml(p.sku)} &middot; ${escapeHtml(p.category)}</div>
            </td>
            <td class="px-4 py-3.5 min-w-[150px]">
              <div class="text-xs font-bold mb-1 tabular-nums">${formatNumber(p.stock)} units</div>
              <div class="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div class="h-full rounded-full ${barColor}" style="width: ${pct}%"></div>
              </div>
            </td>
            <td class="px-4 py-3.5">
              <button type="button" data-inv-thr="${escapeHtml(p.id)}" class="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium tabular-nums hover:border-indigo-400">
                ${p.lowStockThreshold} min
              </button>
            </td>
            <td class="px-4 py-3.5">${stockBadgeHtml(status)}</td>
            <td class="px-4 py-3.5 text-right whitespace-nowrap">
              <div class="inline-flex items-center gap-1.5">
                <button type="button" data-inv-dec="${escapeHtml(p.id)}" ${p.stock <= 0 ? 'disabled' : ''} title="${p.stock <= 0 ? 'Stock cannot go below 0' : 'Decrease by 1'}" class="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:bg-rose-50 hover:text-rose-600 disabled:opacity-35 disabled:cursor-not-allowed">-</button>
                <button type="button" data-inv-inc="${escapeHtml(p.id)}" title="Increase by 1" class="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:bg-emerald-50 hover:text-emerald-600">+</button>
                <button type="button" data-inv-modal="${escapeHtml(p.id)}" class="rounded-lg bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">Adjust</button>
              </div>
            </td>
          `;
        },
        renderMobileCard: (p) => {
          const status = getProductStockStatus(p);
          return `
            <article class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="font-semibold text-sm truncate">${escapeHtml(p.name)}</h3>
                  <p class="text-xs font-mono text-slate-400">${escapeHtml(p.sku)}</p>
                </div>
                ${stockBadgeHtml(status)}
              </div>
              <div class="flex items-center justify-between text-xs">
                <span>Stock: <strong>${p.stock}</strong> (Min ${p.lowStockThreshold})</span>
                <div class="flex items-center gap-1.5">
                  <button type="button" data-inv-dec="${escapeHtml(p.id)}" ${p.stock <= 0 ? 'disabled' : ''} class="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-35">-</button>
                  <button type="button" data-inv-inc="${escapeHtml(p.id)}" class="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700">+</button>
                  <button type="button" data-inv-modal="${escapeHtml(p.id)}" class="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">Adjust</button>
                </div>
              </div>
            </article>
          `;
        },
        emptyState: {
          title: 'No inventory items match filter',
          description: 'Try clearing the search query or selecting All.',
        },
      }) + renderPaginationControls(paged);

    bindPagination(panel, (next) => {
      state.page = next;
      renderPanel();
    });

    panel.querySelectorAll('[data-inv-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        try {
          const res = inventoryService.adjustStock({
            productId: btn.getAttribute('data-inv-dec'),
            mode: 'decrease',
            amount: 1,
            reason: 'Quick -1 adjustment',
          });
          toast.info('Stock Reduced', `${res.product.name}: ${res.product.stock} remaining.`);
        } catch (err) {
          toast.error('Blocked', err.message);
        }
      });
    });

    panel.querySelectorAll('[data-inv-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = inventoryService.adjustStock({
          productId: btn.getAttribute('data-inv-inc'),
          mode: 'increase',
          amount: 1,
          reason: 'Quick +1 adjustment',
        });
        toast.success('Stock Increased', `${res.product.name}: ${res.product.stock} available.`);
      });
    });

    panel.querySelectorAll('[data-inv-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openAdjustStockModal({
          productService,
          inventoryService,
          productId: btn.getAttribute('data-inv-modal'),
        });
      });
    });

    panel.querySelectorAll('[data-inv-thr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openThresholdModal({
          productService,
          inventoryService,
          productId: btn.getAttribute('data-inv-thr'),
        });
      });
    });
  };

  container.innerHTML = `
    <div class="space-y-4 animate-sf-fade-in">
      <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 self-start">
            <button type="button" data-inv-tab="stock" class="rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold ${state.tab === 'stock' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-500'}">Stock Levels (${allProducts.length})</button>
            <button type="button" data-inv-tab="movements" class="rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold ${state.tab === 'movements' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-500'}">Adjustment History (${inventoryService.getMovements().length})</button>
          </div>
          <button type="button" data-inv-export class="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 self-start sm:self-auto">Export Movements CSV</button>
        </div>

        <div class="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <input type="search" data-inv-search value="${escapeHtml(state.search)}" placeholder="Search product, SKU, or reason..." class="w-full md:max-w-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none" />
          ${
            state.tab === 'stock'
              ? `<div class="flex flex-wrap gap-1.5">
                  ${[
                    { id: 'all', label: `All (${allProducts.length})` },
                    { id: 'alerts', label: `Alerts (${outCount + lowCount})` },
                    { id: STOCK_STATUS.LOW_STOCK, label: `Low (${lowCount})` },
                    { id: STOCK_STATUS.OUT_OF_STOCK, label: `Out (${outCount})` },
                    { id: STOCK_STATUS.IN_STOCK, label: 'Healthy' },
                  ]
                    .map(
                      (f) =>
                        `<button type="button" data-inv-filter="${f.id}" class="rounded-lg px-2.5 py-1.5 text-xs font-semibold ${state.stockFilter === f.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${f.label}</button>`
                    )
                    .join('')}
                </div>`
              : `<select data-inv-mtype class="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm">
                  <option value="all">All Movement Types</option>
                  ${Object.values(MOVEMENT_TYPES)
                    .map((t) => `<option value="${escapeHtml(t)}" ${state.movementType === t ? 'selected' : ''}>${escapeHtml(t)}</option>`)
                    .join('')}
                </select>`
          }
        </div>
      </div>

      <div data-inv-panel></div>
    </div>
  `;

  container.querySelectorAll('[data-inv-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.getAttribute('data-inv-tab');
      state.page = 1;
      renderInventoryPage(container, ctx, pageState);
    });
  });
  container.querySelectorAll('[data-inv-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.stockFilter = btn.getAttribute('data-inv-filter');
      state.page = 1;
      renderInventoryPage(container, ctx, pageState);
    });
  });
  container.querySelector('[data-inv-mtype]')?.addEventListener('change', (e) => {
    state.movementType = e.target.value;
    state.page = 1;
    renderPanel();
  });

  const onSearch = debounce((val) => {
    state.search = val;
    state.page = 1;
    renderPanel();
  });
  container.querySelector('[data-inv-search]')?.addEventListener('input', (e) => onSearch(e.target.value));

  container.querySelector('[data-inv-export]')?.addEventListener('click', () => {
    const rows = inventoryService.getMovements({ search: state.search, type: state.movementType });
    downloadCsvFile(`stockflow-movements-${new Date().toISOString().slice(0, 10)}.csv`, inventoryService.exportMovementsCsv(rows));
    activityService.logExport('Stock Movements', rows.length);
    toast.success('Exported CSV', `Downloaded ${rows.length} movement rows.`);
  });

  renderPanel();
}
