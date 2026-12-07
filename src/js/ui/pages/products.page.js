// Products page: catalog management, search/filter/sort, pagination, and CSV import/export

import { STOCK_STATUS } from '../../config/constants.js';
import { getProductStockStatus } from '../../domain/product.js';
import { formatRelativeTime } from '../../utils/date.js';
import {
  debounce,
  downloadCsvFile,
  escapeHtml,
  formatCurrency,
  formatNumber,
} from '../../utils/formatters.js';
import { modal } from '../components/modal.js';
import { bindPagination, paginate, renderPaginationControls } from '../components/pagination.js';
import { renderResponsiveTable, stockBadgeHtml } from '../components/table.js';
import { toast } from '../components/toast.js';

export function openProductModal({ productService, product = null }) {
  const isEdit = Boolean(product);
  const categories = productService.getCategories();

  modal.open({
    title: isEdit ? 'Edit Product' : 'Add Product',
    subtitle: isEdit ? `Editing ${product.sku}` : 'Enter product details with unique SKU',
    size: 'md',
    bodyHtml: `
      <form id="sf-product-form" class="space-y-4" novalidate>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div class="sm:col-span-2">
            <label for="prd-name" class="block text-xs font-semibold mb-1">Product Name *</label>
            <input id="prd-name" name="name" type="text" value="${escapeHtml(product?.name ?? '')}" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
            <p class="mt-1 text-xs text-rose-600 hidden" data-err="name"></p>
          </div>

          <div>
            <label for="prd-sku" class="block text-xs font-semibold mb-1">SKU *</label>
            <input id="prd-sku" name="sku" type="text" value="${escapeHtml(product?.sku ?? '')}" placeholder="e.g. AUD-APX-01" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-mono uppercase focus:border-indigo-500 focus:outline-none" />
            <p class="mt-1 text-xs text-rose-600 hidden" data-err="sku"></p>
          </div>

          <div>
            <label for="prd-category" class="block text-xs font-semibold mb-1">Category *</label>
            <input id="prd-category" name="category" list="sf-cat-list" value="${escapeHtml(product?.category ?? '')}" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
            <datalist id="sf-cat-list">
              ${categories.map((c) => `<option value="${escapeHtml(c)}"></option>`).join('')}
            </datalist>
            <p class="mt-1 text-xs text-rose-600 hidden" data-err="category"></p>
          </div>

          <div>
            <label for="prd-price" class="block text-xs font-semibold mb-1">Price (USD) *</label>
            <input id="prd-price" name="price" type="number" step="0.01" min="0.01" value="${product ? product.price : ''}" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums focus:border-indigo-500 focus:outline-none" />
            <p class="mt-1 text-xs text-rose-600 hidden" data-err="price"></p>
          </div>

          <div>
            <label for="prd-stock" class="block text-xs font-semibold mb-1">Stock Quantity *</label>
            <input id="prd-stock" name="stock" type="number" step="1" min="0" value="${product ? product.stock : '0'}" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums focus:border-indigo-500 focus:outline-none" />
            <p class="mt-1 text-xs text-rose-600 hidden" data-err="stock"></p>
          </div>

          <div class="sm:col-span-2">
            <div class="flex items-center justify-between mb-1">
              <label for="prd-threshold" class="block text-xs font-semibold">Low-Stock Threshold *</label>
              <span data-prd-preview-badge></span>
            </div>
            <input id="prd-threshold" name="lowStockThreshold" type="number" step="1" min="0" value="${product ? product.lowStockThreshold : '10'}" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm tabular-nums focus:border-indigo-500 focus:outline-none" />
            <p class="mt-1 text-xs text-rose-600 hidden" data-err="lowStockThreshold"></p>
          </div>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" data-modal-close class="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium">Cancel</button>
      <button type="submit" form="sf-product-form" class="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white">${isEdit ? 'Save Changes' : 'Create Product'}</button>
    `,
    onMount: (dialog, closeModal) => {
      const form = dialog.querySelector('#sf-product-form');
      const skuInput = dialog.querySelector('#prd-sku');
      const stockInput = dialog.querySelector('#prd-stock');
      const thresholdInput = dialog.querySelector('#prd-threshold');
      const previewBadge = dialog.querySelector('[data-prd-preview-badge]');

      const updateStatusPreview = () => {
        if (!previewBadge) return;
        const stock = Number(stockInput?.value ?? 0);
        const lowStockThreshold = Number(thresholdInput?.value ?? 0);
        previewBadge.innerHTML = stockBadgeHtml(
          getProductStockStatus({ stock, lowStockThreshold })
        );
      };

      skuInput?.addEventListener('blur', () => {
        skuInput.value = skuInput.value.trim().toUpperCase().replace(/\s+/g, '-');
      });
      stockInput?.addEventListener('input', updateStatusPreview);
      thresholdInput?.addEventListener('input', updateStatusPreview);
      updateStatusPreview();

      form?.addEventListener('submit', (e) => {
        e.preventDefault();
        dialog.querySelectorAll('[data-err]').forEach((el) => el.classList.add('hidden'));

        const fd = new FormData(form);
        const payload = {
          name: fd.get('name'),
          sku: fd.get('sku'),
          category: fd.get('category'),
          price: fd.get('price'),
          stock: fd.get('stock'),
          lowStockThreshold: fd.get('lowStockThreshold'),
        };

        try {
          if (isEdit) {
            const updated = productService.updateProduct(product.id, payload);
            toast.success('Product Updated', `${updated.name} saved.`);
          } else {
            const created = productService.addProduct(payload);
            toast.success('Product Created', `${created.name} added.`);
          }
          closeModal();
        } catch (err) {
          if (err.fieldErrors) {
            for (const [key, msg] of Object.entries(err.fieldErrors)) {
              const errEl = dialog.querySelector(`[data-err="${key}"]`);
              if (errEl) {
                errEl.textContent = msg;
                errEl.classList.remove('hidden');
              }
            }
          }
          toast.error('Validation Error', err.message);
        }
      });
    },
  });
}

function openCsvImportModal(productService) {
  modal.open({
    title: 'CSV Product Import',
    subtitle: 'Columns: name, sku, category, price, stock, lowStockThreshold',
    size: 'lg',
    bodyHtml: `
      <div class="space-y-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
          <div class="flex items-center gap-2">
            <input type="file" accept=".csv,text/csv" data-csv-file class="text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700" />
          </div>
          <button type="button" data-csv-sample class="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold">Sample CSV</button>
        </div>

        <select data-csv-dup class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm">
          <option value="skip">Skip existing SKUs</option>
          <option value="update">Update matching SKUs</option>
        </select>

        <textarea data-csv-input rows="5" placeholder="name,sku,category,price,stock,lowStockThreshold" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 font-mono text-xs"></textarea>
        <div data-csv-preview class="hidden text-xs"></div>
      </div>
    `,
    footerHtml: `
      <button type="button" data-modal-close class="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium">Cancel</button>
      <button type="button" data-csv-preview-btn class="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700">Preview</button>
      <button type="button" data-csv-commit-btn disabled class="rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 px-4 py-2 text-sm font-semibold text-white">Import</button>
    `,
    onMount: (dialog, closeModal) => {
      const fileEl = dialog.querySelector('[data-csv-file]');
      const dupEl = dialog.querySelector('[data-csv-dup]');
      const textEl = dialog.querySelector('[data-csv-input]');
      const previewEl = dialog.querySelector('[data-csv-preview]');
      const commitBtn = dialog.querySelector('[data-csv-commit-btn]');

      dialog.querySelector('[data-csv-sample]')?.addEventListener('click', () => {
        downloadCsvFile('stockflow-sample.csv', productService.getSampleCsv());
      });

      const runPreview = () => {
        try {
          const p = productService.previewCsvImport(textEl.value, dupEl.value);
          previewEl.classList.remove('hidden');
          commitBtn.disabled = p.validRows.length === 0;
          previewEl.innerHTML = `
            <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
              <div><strong>New:</strong> ${p.summary.toCreate} &middot; <strong>Updates:</strong> ${p.summary.toUpdate} &middot; <strong>Skipped:</strong> ${p.summary.skipped} &middot; <strong>Errors:</strong> ${p.summary.invalid}</div>
              ${p.invalidRows.map((r) => `<div class="text-rose-600">Row ${r.rowNumber}: ${escapeHtml(r.error)}</div>`).join('')}
            </div>
          `;
        } catch (err) {
          commitBtn.disabled = true;
          previewEl.classList.remove('hidden');
          previewEl.innerHTML = `<div class="text-rose-600">${escapeHtml(err.message)}</div>`;
        }
      };

      fileEl?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        textEl.value = await file.text();
        runPreview();
      });
      dialog.querySelector('[data-csv-preview-btn]')?.addEventListener('click', runPreview);
      commitBtn?.addEventListener('click', () => {
        try {
          const res = productService.importFromCsv(textEl.value, dupEl.value);
          toast.success('CSV Imported', `${res.createdCount} added, ${res.updatedCount} updated.`);
          closeModal();
        } catch (err) {
          toast.error('Import Failed', err.message);
        }
      });
    },
  });
}

export function renderProductsPage(container, ctx, pageState) {
  const { productService, activityService, onOpenAdjustStock } = ctx;
  const filter = pageState.products;
  const categories = productService.getCategories();

  const renderTableOnly = () => {
    const root = container.querySelector('[data-products-table]');
    const badge = container.querySelector('[data-products-count]');
    if (!root) return;

    const filtered = productService.getProducts({
      search: filter.search,
      category: filter.category,
      stockStatus: filter.stockStatus,
      sortBy: filter.sortBy,
    });
    const paged = paginate(filtered, filter.page);
    filter.page = paged.page;

    if (badge) badge.textContent = `${filtered.length} products`;

    root.innerHTML =
      renderResponsiveTable({
        columns: [
          { label: 'Product' },
          { label: 'SKU' },
          { label: 'Category' },
          { label: 'Price', align: 'right' },
          { label: 'Stock', align: 'right' },
          { label: 'Status' },
          { label: 'Actions', align: 'right' },
        ],
        rows: paged.items,
        renderRowCells: (p) => `
          <td class="px-4 py-3.5">
            <div class="font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(p.name)}</div>
            <div class="text-xs font-mono text-slate-400">${escapeHtml(p.id)} &middot; ${escapeHtml(formatRelativeTime(p.updatedAt))}</div>
          </td>
          <td class="px-4 py-3.5 font-mono text-xs">${escapeHtml(p.sku)}</td>
          <td class="px-4 py-3.5 text-xs"><span class="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1">${escapeHtml(p.category)}</span></td>
          <td class="px-4 py-3.5 text-right font-semibold tabular-nums">${escapeHtml(formatCurrency(p.price))}</td>
          <td class="px-4 py-3.5 text-right tabular-nums">
            <strong>${formatNumber(p.stock)}</strong>
            <span class="block text-[11px] text-slate-400">Min ${p.lowStockThreshold}</span>
          </td>
          <td class="px-4 py-3.5">${stockBadgeHtml(getProductStockStatus(p))}</td>
          <td class="px-4 py-3.5 text-right whitespace-nowrap">
            <button type="button" data-prd-stock="${escapeHtml(p.id)}" class="rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60">Stock</button>
            <button type="button" data-prd-edit="${escapeHtml(p.id)}" class="rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">Edit</button>
            <button type="button" data-prd-del="${escapeHtml(p.id)}" class="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60">Delete</button>
          </td>
        `,
        renderMobileCard: (p) => `
          <article class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h3 class="font-semibold text-sm truncate">${escapeHtml(p.name)}</h3>
                <p class="text-xs font-mono text-slate-400">${escapeHtml(p.sku)} &middot; ${escapeHtml(p.category)}</p>
              </div>
              ${stockBadgeHtml(getProductStockStatus(p))}
            </div>
            <div class="flex justify-between text-xs tabular-nums">
              <span>Price: <strong>${escapeHtml(formatCurrency(p.price))}</strong></span>
              <span>Stock: <strong>${p.stock}</strong> (Min ${p.lowStockThreshold})</span>
            </div>
            <div class="flex justify-end gap-2">
              <button type="button" data-prd-stock="${escapeHtml(p.id)}" class="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-medium">Stock</button>
              <button type="button" data-prd-edit="${escapeHtml(p.id)}" class="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-medium">Edit</button>
              <button type="button" data-prd-del="${escapeHtml(p.id)}" class="rounded-lg border border-rose-200 dark:border-rose-900 px-3 py-1 text-xs font-medium text-rose-600">Delete</button>
            </div>
          </article>
        `,
        emptyState: {
          title: 'No products found',
          description: 'Adjust your search/filters or add a new product.',
        },
      }) + renderPaginationControls(paged);

    bindPagination(root, (nextPage) => {
      filter.page = nextPage;
      renderTableOnly();
    });

    root.querySelectorAll('[data-prd-stock]').forEach((btn) => {
      btn.addEventListener('click', () => onOpenAdjustStock(btn.getAttribute('data-prd-stock')));
    });
    root.querySelectorAll('[data-prd-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const product = productService.getProductById(btn.getAttribute('data-prd-edit'));
        openProductModal({ productService, product });
      });
    });
    root.querySelectorAll('[data-prd-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-prd-del');
        const product = productService.getProductById(id);
        const ok = await modal.confirm({
          title: 'Delete Product?',
          message: `Remove "${product.name}" (${product.sku}) from the catalog? Existing order history stays intact.`,
          confirmLabel: 'Delete Product',
        });
        if (!ok) return;
        productService.deleteProduct(id);
        toast.success('Deleted', `${product.name} removed.`);
      });
    });
  };

  container.innerHTML = `
    <div class="space-y-4 animate-sf-fade-in">
      <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <h2 class="text-base sm:text-lg font-semibold">Product Catalog</h2>
            <span data-products-count class="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-semibold"></span>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-prd-import class="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">Import CSV</button>
            <button type="button" data-prd-export class="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">Export CSV</button>
            <button type="button" data-prd-add class="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white">+ Add Product</button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input type="search" aria-label="Search products" data-prd-search value="${escapeHtml(filter.search)}" placeholder="Search name, SKU, ID..." class="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none" />
          <select aria-label="Filter products by category" data-prd-cat class="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm">
            <option value="all">All Categories</option>
            ${categories.map((c) => `<option value="${escapeHtml(c)}" ${filter.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
          </select>
          <select aria-label="Filter products by stock status" data-prd-status class="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm">
            <option value="all" ${filter.stockStatus === 'all' ? 'selected' : ''}>All Stock Statuses</option>
            <option value="${STOCK_STATUS.IN_STOCK}" ${filter.stockStatus === STOCK_STATUS.IN_STOCK ? 'selected' : ''}>In Stock</option>
            <option value="${STOCK_STATUS.LOW_STOCK}" ${filter.stockStatus === STOCK_STATUS.LOW_STOCK ? 'selected' : ''}>Low Stock</option>
            <option value="${STOCK_STATUS.OUT_OF_STOCK}" ${filter.stockStatus === STOCK_STATUS.OUT_OF_STOCK ? 'selected' : ''}>Out of Stock</option>
          </select>
          <select aria-label="Sort products" data-prd-sort class="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm">
            <option value="updated_desc" ${filter.sortBy === 'updated_desc' ? 'selected' : ''}>Recently Updated</option>
            <option value="name_asc" ${filter.sortBy === 'name_asc' ? 'selected' : ''}>Name (A-Z)</option>
            <option value="price_asc" ${filter.sortBy === 'price_asc' ? 'selected' : ''}>Price: Low to High</option>
            <option value="price_desc" ${filter.sortBy === 'price_desc' ? 'selected' : ''}>Price: High to Low</option>
            <option value="stock_asc" ${filter.sortBy === 'stock_asc' ? 'selected' : ''}>Stock: Low to High</option>
            <option value="stock_desc" ${filter.sortBy === 'stock_desc' ? 'selected' : ''}>Stock: High to Low</option>
          </select>
        </div>
      </div>

      <div data-products-table></div>
    </div>
  `;

  container.querySelector('[data-prd-add]')?.addEventListener('click', () => openProductModal({ productService }));
  container.querySelector('[data-prd-import]')?.addEventListener('click', () => openCsvImportModal(productService));
  container.querySelector('[data-prd-export]')?.addEventListener('click', () => {
    const rows = productService.getProducts(filter);
    downloadCsvFile(`stockflow-products-${new Date().toISOString().slice(0, 10)}.csv`, productService.exportCsv(rows));
    activityService.logExport('Products', rows.length);
    toast.success('Exported CSV', `Downloaded ${rows.length} product rows.`);
  });

  const onSearch = debounce((val) => {
    filter.search = val;
    filter.page = 1;
    renderTableOnly();
  });
  container.querySelector('[data-prd-search]')?.addEventListener('input', (e) => onSearch(e.target.value));
  container.querySelector('[data-prd-cat]')?.addEventListener('change', (e) => {
    filter.category = e.target.value;
    filter.page = 1;
    renderTableOnly();
  });
  container.querySelector('[data-prd-status]')?.addEventListener('change', (e) => {
    filter.stockStatus = e.target.value;
    filter.page = 1;
    renderTableOnly();
  });
  container.querySelector('[data-prd-sort]')?.addEventListener('change', (e) => {
    filter.sortBy = e.target.value;
    filter.page = 1;
    renderTableOnly();
  });

  renderTableOnly();
}
