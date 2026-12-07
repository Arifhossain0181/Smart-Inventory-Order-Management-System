// Orders page: order creation, stock reservation, details view, status transitions, and cancellation

import { ORDER_STATUS } from '../../config/constants.js';
import { formatDateTime, formatRelativeTime } from '../../utils/date.js';
import {
  debounce,
  downloadCsvFile,
  escapeHtml,
  formatCurrency,
  roundMoney,
} from '../../utils/formatters.js';
import { modal } from '../components/modal.js';
import { bindPagination, paginate, renderPaginationControls } from '../components/pagination.js';
import { orderBadgeHtml, renderResponsiveTable } from '../components/table.js';
import { toast } from '../components/toast.js';

export function openCreateOrderModal({ productService, orderService }) {
  const products = productService.getProducts({ sortBy: 'name_asc' });
  if (products.length === 0) {
    toast.warning('No Products', 'Add at least one product before creating an order.');
    return;
  }

  const defaultProduct = products.find((p) => p.stock > 0) || products[0];
  const lines = [{ productId: defaultProduct.id, quantity: 1 }];

  modal.open({
    title: 'Create Customer Order',
    subtitle: 'Product stock is checked atomically and deducted on order creation',
    size: 'lg',
    bodyHtml: `
      <form id="sf-order-form" class="space-y-4" novalidate>
        <div data-order-err class="hidden rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-4 py-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"></div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="ord-name" class="block text-xs font-semibold mb-1">Customer Name *</label>
            <input id="ord-name" name="customerName" type="text" placeholder="e.g. Jordan Patel" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label for="ord-email" class="block text-xs font-semibold mb-1">Customer Email</label>
            <input id="ord-email" name="customerEmail" type="email" placeholder="jordan@company.com" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm" />
          </div>
          <div class="sm:col-span-2">
            <label for="ord-addr" class="block text-xs font-semibold mb-1">Shipping Address</label>
            <input id="ord-addr" name="shippingAddress" type="text" placeholder="Street, City, State" class="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm" />
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase tracking-wider text-slate-500">Order Items *</span>
            <button type="button" data-add-line class="rounded-lg bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">+ Add Item</button>
          </div>
          <div data-order-lines class="space-y-2"></div>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-4 py-3">
          <input name="notes" type="text" placeholder="Optional note..." class="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs" />
          <div class="text-right tabular-nums">
            <span class="text-xs text-slate-500">Total:</span>
            <strong data-order-total class="ml-1.5 text-lg">$0.00</strong>
          </div>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" data-modal-close class="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium">Cancel</button>
      <button type="submit" form="sf-order-form" data-submit-order class="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white">Place Order</button>
    `,
    onMount: (dialog, closeModal) => {
      const form = dialog.querySelector('#sf-order-form');
      const linesRoot = dialog.querySelector('[data-order-lines]');
      const totalEl = dialog.querySelector('[data-order-total]');
      const errBox = dialog.querySelector('[data-order-err]');
      const byId = new Map(products.map((p) => [p.id, p]));

      const renderLines = () => {
        const totalsByProduct = new Map();
        for (const l of lines) {
          totalsByProduct.set(l.productId, (totalsByProduct.get(l.productId) || 0) + (Number(l.quantity) || 0));
        }

        let grandTotal = 0;
        linesRoot.innerHTML = lines
          .map((line, idx) => {
            const p = byId.get(line.productId);
            const qty = Math.max(1, Number(line.quantity) || 0);
            const subtotal = p ? roundMoney(p.price * qty) : 0;
            grandTotal = roundMoney(grandTotal + subtotal);

            const requestedAll = p ? totalsByProduct.get(p.id) || 0 : 0;
            const overStock = p && requestedAll > p.stock;

            return `
              <div class="rounded-xl border ${overStock ? 'border-rose-300 bg-rose-50/40 dark:bg-rose-950/20' : 'border-slate-200 dark:border-slate-800'} p-2.5">
                <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <select data-line-prd="${idx}" class="sm:col-span-7 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs sm:text-sm">
                    ${products
                      .map(
                        (item) =>
                          `<option value="${escapeHtml(item.id)}" ${item.id === line.productId ? 'selected' : ''}>${escapeHtml(item.name)} [${escapeHtml(item.sku)}] - ${escapeHtml(formatCurrency(item.price))} (${item.stock} avail)</option>`
                      )
                      .join('')}
                  </select>
                  <input type="number" min="1" step="1" data-line-qty="${idx}" value="${line.quantity}" class="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs sm:text-sm tabular-nums" />
                  <div class="sm:col-span-2 text-right font-semibold text-xs sm:text-sm tabular-nums">${escapeHtml(formatCurrency(subtotal))}</div>
                  <button type="button" data-line-del="${idx}" ${lines.length === 1 ? 'disabled' : ''} class="sm:col-span-1 text-center text-xs text-rose-600 disabled:opacity-30">Remove</button>
                </div>
                ${overStock ? `<p class="mt-1 text-[11px] font-medium text-rose-600">Insufficient stock: requested ${requestedAll}, only ${p.stock} available.</p>` : ''}
              </div>
            `;
          })
          .join('');

        totalEl.textContent = formatCurrency(grandTotal);

        linesRoot.querySelectorAll('[data-line-prd]').forEach((sel) => {
          sel.addEventListener('change', (e) => {
            lines[Number(sel.getAttribute('data-line-prd'))].productId = e.target.value;
            renderLines();
          });
        });
        linesRoot.querySelectorAll('[data-line-qty]').forEach((inp) => {
          inp.addEventListener('input', (e) => {
            lines[Number(inp.getAttribute('data-line-qty'))].quantity = e.target.value;
            renderLines();
          });
        });
        linesRoot.querySelectorAll('[data-line-del]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (lines.length > 1) {
              lines.splice(Number(btn.getAttribute('data-line-del')), 1);
              renderLines();
            }
          });
        });
      };

      dialog.querySelector('[data-add-line]')?.addEventListener('click', () => {
        lines.push({ productId: defaultProduct.id, quantity: 1 });
        renderLines();
      });

      renderLines();

      form?.addEventListener('submit', (e) => {
        e.preventDefault();
        errBox.classList.add('hidden');
        const fd = new FormData(form);
        try {
          const order = orderService.createOrder({
            customerName: fd.get('customerName'),
            customerEmail: fd.get('customerEmail'),
            shippingAddress: fd.get('shippingAddress'),
            notes: fd.get('notes'),
            items: lines,
          });
          toast.success('Order Created', `Order ${order.id} placed (${formatCurrency(order.totalAmount)}).`);
          closeModal();
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.remove('hidden');
          toast.error('Order Failed', err.message);
        }
      });
    },
  });
}

export function openOrderDetailsModal({ orderService, orderId }) {
  const showDialog = () => {
    const order = orderService.getOrderById(orderId);
    const allowed = orderService.getAllowedNextStatuses(order.status);

    modal.open({
      title: `Order ${order.id}`,
      subtitle: `Created ${formatDateTime(order.createdAt)}`,
      size: 'lg',
      bodyHtml: `
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5">
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold text-slate-500">Status:</span>
              ${orderBadgeHtml(order.status)}
              ${order.stockRestored ? '<span class="rounded bg-sky-100 dark:bg-sky-950 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">Stock Restored</span>' : ''}
            </div>
            <span class="text-xs text-slate-400">Updated ${escapeHtml(formatRelativeTime(order.updatedAt))}</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div class="text-xs font-semibold text-slate-400">Customer</div>
              <div class="font-semibold mt-0.5">${escapeHtml(order.customerName)}</div>
              <div class="text-slate-500">${escapeHtml(order.customerEmail || '—')}</div>
            </div>
            <div class="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div class="text-xs font-semibold text-slate-400">Shipping Address</div>
              <div class="mt-0.5">${escapeHtml(order.shippingAddress || 'No shipping address')}</div>
            </div>
          </div>

          <div class="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table class="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                  <th class="px-4 py-2.5">Item</th>
                  <th class="px-3 py-2.5 text-right">Qty</th>
                  <th class="px-3 py-2.5 text-right">Price</th>
                  <th class="px-4 py-2.5 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                ${order.items
                  .map(
                    (it) => `
                    <tr>
                      <td class="px-4 py-2.5">
                        <div class="font-medium">${escapeHtml(it.productName)}</div>
                        <div class="font-mono text-[11px] text-slate-400">${escapeHtml(it.sku)}</div>
                      </td>
                      <td class="px-3 py-2.5 text-right tabular-nums">${it.quantity}</td>
                      <td class="px-3 py-2.5 text-right tabular-nums">${escapeHtml(formatCurrency(it.unitPrice))}</td>
                      <td class="px-4 py-2.5 text-right font-semibold tabular-nums">${escapeHtml(formatCurrency(it.lineTotal))}</td>
                    </tr>
                  `
                  )
                  .join('')}
              </tbody>
              <tfoot>
                <tr class="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                  <td colspan="3" class="px-4 py-2.5 text-right font-semibold">Total</td>
                  <td class="px-4 py-2.5 text-right font-bold tabular-nums">${escapeHtml(formatCurrency(order.totalAmount))}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div class="space-y-1.5">
            <h4 class="text-xs font-semibold uppercase text-slate-500">Status History</h4>
            ${order.statusHistory
              .map(
                (h) => `
                <div class="flex justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 px-3 py-2 text-xs">
                  <span><strong>${escapeHtml(h.status)}</strong> &mdash; ${escapeHtml(h.note)}</span>
                  <span class="text-slate-400 shrink-0">${escapeHtml(formatDateTime(h.at))}</span>
                </div>
              `
              )
              .join('')}
          </div>

          ${
            order.status === ORDER_STATUS.COMPLETED
              ? '<p class="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 px-3.5 py-2 text-xs text-slate-500"><strong>Locked:</strong> Completed orders cannot be moved back to Pending or cancelled.</p>'
              : ''
          }
        </div>
      `,
      footerHtml: `
        <div class="flex flex-wrap items-center justify-between gap-2 w-full">
          <div class="flex flex-wrap gap-2">
            ${allowed.includes(ORDER_STATUS.PROCESSING) ? `<button type="button" data-ord-move="${ORDER_STATUS.PROCESSING}" class="rounded-xl bg-sky-600 hover:bg-sky-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white">Mark Processing</button>` : ''}
            ${allowed.includes(ORDER_STATUS.COMPLETED) ? `<button type="button" data-ord-move="${ORDER_STATUS.COMPLETED}" class="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white">Mark Completed</button>` : ''}
            ${allowed.includes(ORDER_STATUS.CANCELLED) ? '<button type="button" data-ord-cancel class="rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300">Cancel Order</button>' : ''}
          </div>
          <button type="button" data-modal-close class="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium">Close</button>
        </div>
      `,
      onMount: (dialog) => {
        dialog.querySelectorAll('[data-ord-move]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const next = btn.getAttribute('data-ord-move');
            try {
              orderService.updateOrderStatus(order.id, next);
              toast.success('Order Updated', `Order ${order.id} is now ${next}.`);
              showDialog();
            } catch (err) {
              toast.error('Blocked', err.message);
            }
          });
        });

        dialog.querySelector('[data-ord-cancel]')?.addEventListener('click', async () => {
          const ok = await modal.confirm({
            title: `Cancel ${order.id}?`,
            message: `Cancelling ${order.customerName}'s order will restore all item stock back to inventory.`,
            confirmLabel: 'Cancel & Restore Stock',
          });
          if (!ok) {
            showDialog();
            return;
          }
          try {
            orderService.cancelOrder(order.id);
            toast.success('Order Cancelled', `${order.id} cancelled and stock restored.`);
            showDialog();
          } catch (err) {
            toast.error('Blocked', err.message);
          }
        });
      },
    });
  };

  showDialog();
}

export function renderOrdersPage(container, ctx, pageState) {
  const { productService, orderService, activityService } = ctx;
  const state = pageState.orders;
  const allOrders = orderService.getOrders();

  const counts = {
    all: allOrders.length,
    [ORDER_STATUS.PENDING]: allOrders.filter((o) => o.status === ORDER_STATUS.PENDING).length,
    [ORDER_STATUS.PROCESSING]: allOrders.filter((o) => o.status === ORDER_STATUS.PROCESSING).length,
    [ORDER_STATUS.COMPLETED]: allOrders.filter((o) => o.status === ORDER_STATUS.COMPLETED).length,
    [ORDER_STATUS.CANCELLED]: allOrders.filter((o) => o.status === ORDER_STATUS.CANCELLED).length,
  };

  const renderTableOnly = () => {
    const root = container.querySelector('[data-orders-table]');
    if (!root) return;

    const filtered = orderService.getOrders({
      search: state.search,
      status: state.status,
      sortBy: state.sortBy,
    });
    const paged = paginate(filtered, state.page);
    state.page = paged.page;

    root.innerHTML =
      renderResponsiveTable({
        columns: [
          { label: 'Order ID' },
          { label: 'Customer' },
          { label: 'Items' },
          { label: 'Total', align: 'right' },
          { label: 'Status' },
          { label: 'Stage' },
          { label: 'Actions', align: 'right' },
        ],
        rows: paged.items,
        renderRowCells: (o) => {
          const units = o.items.reduce((s, it) => s + it.quantity, 0);
          const allowed = orderService.getAllowedNextStatuses(o.status);
          const forwardMoves = allowed.filter((s) => s !== ORDER_STATUS.CANCELLED);
          const canCancel = allowed.includes(ORDER_STATUS.CANCELLED);

          return `
            <td class="px-4 py-3.5">
              <button type="button" data-ord-view="${escapeHtml(o.id)}" class="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">${escapeHtml(o.id)}</button>
              <div class="text-[11px] text-slate-400">${escapeHtml(formatRelativeTime(o.createdAt))}</div>
            </td>
            <td class="px-4 py-3.5">
              <div class="font-semibold">${escapeHtml(o.customerName)}</div>
              <div class="text-xs text-slate-400">${escapeHtml(o.customerEmail || '—')}</div>
            </td>
            <td class="px-4 py-3.5 text-xs">${units} units</td>
            <td class="px-4 py-3.5 text-right font-semibold tabular-nums">${escapeHtml(formatCurrency(o.totalAmount))}</td>
            <td class="px-4 py-3.5">${orderBadgeHtml(o.status)}</td>
            <td class="px-4 py-3.5">
              ${
                forwardMoves.length === 0
                  ? `<span class="text-xs text-slate-400">${o.status === ORDER_STATUS.COMPLETED ? 'Locked' : 'Closed'}</span>`
                  : `<select data-ord-stage="${escapeHtml(o.id)}" class="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs">
                      <option value="${escapeHtml(o.status)}" selected>${escapeHtml(o.status)}</option>
                      ${forwardMoves.map((st) => `<option value="${escapeHtml(st)}">Move &rarr; ${escapeHtml(st)}</option>`).join('')}
                    </select>`
              }
            </td>
            <td class="px-4 py-3.5 text-right whitespace-nowrap">
              <button type="button" data-ord-view="${escapeHtml(o.id)}" class="rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400">View</button>
              <button type="button" data-ord-cancel-row="${escapeHtml(o.id)}" ${canCancel ? '' : 'disabled'} class="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed">Cancel</button>
            </td>
          `;
        },
        renderMobileCard: (o) => {
          const units = o.items.reduce((s, it) => s + it.quantity, 0);
          const canCancel = orderService.getAllowedNextStatuses(o.status).includes(ORDER_STATUS.CANCELLED);
          return `
            <article class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <button type="button" data-ord-view="${escapeHtml(o.id)}" class="font-mono text-xs font-bold text-indigo-600">${escapeHtml(o.id)}</button>
                  <h3 class="text-sm font-semibold">${escapeHtml(o.customerName)}</h3>
                </div>
                ${orderBadgeHtml(o.status)}
              </div>
              <div class="flex justify-between text-xs tabular-nums">
                <span class="text-slate-400">${units} units &middot; ${escapeHtml(formatRelativeTime(o.createdAt))}</span>
                <strong>${escapeHtml(formatCurrency(o.totalAmount))}</strong>
              </div>
              <div class="flex justify-end gap-2">
                <button type="button" data-ord-view="${escapeHtml(o.id)}" class="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-medium">Details</button>
                ${canCancel ? `<button type="button" data-ord-cancel-row="${escapeHtml(o.id)}" class="rounded-lg border border-rose-200 px-3 py-1 text-xs font-medium text-rose-600">Cancel</button>` : ''}
              </div>
            </article>
          `;
        },
        emptyState: {
          title: 'No orders found',
          description: 'Adjust your filters or place a new customer order.',
        },
      }) + renderPaginationControls(paged);

    bindPagination(root, (next) => {
      state.page = next;
      renderTableOnly();
    });

    root.querySelectorAll('[data-ord-view]').forEach((el) => {
      el.addEventListener('click', () =>
        openOrderDetailsModal({ orderService, orderId: el.getAttribute('data-ord-view') })
      );
    });
    root.querySelectorAll('[data-ord-stage]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const id = sel.getAttribute('data-ord-stage');
        try {
          orderService.updateOrderStatus(id, e.target.value);
          toast.success('Updated', `Order ${id} moved to ${e.target.value}.`);
        } catch (err) {
          toast.error('Blocked', err.message);
          renderTableOnly();
        }
      });
    });
    root.querySelectorAll('[data-ord-cancel-row]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-ord-cancel-row');
        const order = orderService.getOrderById(id);
        const ok = await modal.confirm({
          title: `Cancel Order ${order.id}?`,
          message: `Cancel order for ${order.customerName} and restore stock back into inventory?`,
          confirmLabel: 'Cancel & Restore Stock',
        });
        if (!ok) return;
        try {
          orderService.cancelOrder(id);
          toast.success('Cancelled', `Order ${id} cancelled and stock restored.`);
        } catch (err) {
          toast.error('Blocked', err.message);
        }
      });
    });
  };

  container.innerHTML = `
    <div class="space-y-4 animate-sf-fade-in">
      <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex flex-wrap gap-1.5">
            ${[
              { id: 'all', label: `All (${counts.all})` },
              { id: ORDER_STATUS.PENDING, label: `Pending (${counts[ORDER_STATUS.PENDING]})` },
              { id: ORDER_STATUS.PROCESSING, label: `Processing (${counts[ORDER_STATUS.PROCESSING]})` },
              { id: ORDER_STATUS.COMPLETED, label: `Completed (${counts[ORDER_STATUS.COMPLETED]})` },
              { id: ORDER_STATUS.CANCELLED, label: `Cancelled (${counts[ORDER_STATUS.CANCELLED]})` },
            ]
              .map(
                (t) =>
                  `<button type="button" data-ord-tab="${t.id}" class="rounded-lg px-2.5 py-1.5 text-xs font-semibold ${state.status === t.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${t.label}</button>`
              )
              .join('')}
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-ord-export class="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">Export CSV</button>
            <button type="button" data-ord-new class="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white">+ Create Order</button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input type="search" aria-label="Search orders" data-ord-search value="${escapeHtml(state.search)}" placeholder="Search order ID, customer, or SKU..." class="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none" />
          <select aria-label="Sort orders" data-ord-sort class="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm">
            <option value="date_desc" ${state.sortBy === 'date_desc' ? 'selected' : ''}>Newest First</option>
            <option value="date_asc" ${state.sortBy === 'date_asc' ? 'selected' : ''}>Oldest First</option>
            <option value="total_desc" ${state.sortBy === 'total_desc' ? 'selected' : ''}>Total: High to Low</option>
            <option value="total_asc" ${state.sortBy === 'total_asc' ? 'selected' : ''}>Total: Low to High</option>
          </select>
        </div>
      </div>

      <div data-orders-table></div>
    </div>
  `;

  container.querySelectorAll('[data-ord-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.status = btn.getAttribute('data-ord-tab');
      state.page = 1;
      renderOrdersPage(container, ctx, pageState);
    });
  });
  container.querySelector('[data-ord-new]')?.addEventListener('click', () => openCreateOrderModal({ productService, orderService }));
  container.querySelector('[data-ord-export]')?.addEventListener('click', () => {
    const rows = orderService.getOrders(state);
    downloadCsvFile(`stockflow-orders-${new Date().toISOString().slice(0, 10)}.csv`, orderService.exportCsv(rows));
    activityService.logExport('Orders', rows.length);
    toast.success('Exported CSV', `Downloaded ${rows.length} order rows.`);
  });

  const onSearch = debounce((val) => {
    state.search = val;
    state.page = 1;
    renderTableOnly();
  });
  container.querySelector('[data-ord-search]')?.addEventListener('input', (e) => onSearch(e.target.value));
  container.querySelector('[data-ord-sort]')?.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    state.page = 1;
    renderTableOnly();
  });

  renderTableOnly();
}
