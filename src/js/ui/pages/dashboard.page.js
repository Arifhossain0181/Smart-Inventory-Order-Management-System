// Dashboard page: dynamic KPIs, 7-day SVG revenue chart, low-stock alerts, top sellers, and recent orders

import { ORDER_STATUS, STOCK_STATUS } from '../../config/constants.js';
import { formatRelativeTime } from '../../utils/date.js';
import {
  escapeHtml,
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
} from '../../utils/formatters.js';
import { modal } from '../components/modal.js';
import {
  activityCategoryBadgeHtml,
  emptyStateHtml,
  orderBadgeHtml,
} from '../components/table.js';
import { toast } from '../components/toast.js';

function renderRevenueChart(days) {
  const maxRevenue = Math.max(...days.map((d) => d.revenue), 100);
  const w = 540;
  const h = 180;
  const left = 46;
  const bottom = 28;
  const chartW = w - left - 12;
  const chartH = h - 18 - bottom;
  const slot = chartW / Math.max(days.length, 1);
  const barW = Math.min(32, slot * 0.56);

  const grid = [0, 0.5, 1]
    .map((ratio) => {
      const y = 18 + chartH * (1 - ratio);
      return `
        <line x1="${left}" y1="${y}" x2="${w - 12}" y2="${y}" stroke="currentColor" stroke-dasharray="3 3" class="text-slate-200 dark:text-slate-800" />
        <text x="${left - 8}" y="${y + 4}" text-anchor="end" class="fill-slate-400 text-[10px] font-mono">${escapeHtml(formatCompactCurrency(maxRevenue * ratio))}</text>
      `;
    })
    .join('');

  const bars = days
    .map((d, i) => {
      const barH = d.revenue > 0 ? Math.max(6, (d.revenue / maxRevenue) * chartH) : 3;
      const x = left + i * slot + (slot - barW) / 2;
      const y = 18 + chartH - barH;
      const color =
        d.revenue > 0
          ? i === days.length - 1
            ? 'fill-indigo-600 dark:fill-indigo-400'
            : 'fill-indigo-500/80 hover:fill-indigo-600'
          : 'fill-slate-200 dark:fill-slate-800';

      return `
        <g>
          <title>${escapeHtml(d.label)}: ${escapeHtml(formatCurrency(d.revenue))} (${d.orderCount} orders)</title>
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="6" class="${color} transition-colors" />
          <text x="${x + barW / 2}" y="${h - 8}" text-anchor="middle" class="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium">${escapeHtml(d.label)}</text>
        </g>
      `;
    })
    .join('');

  return `<svg viewBox="0 0 ${w} ${h}" class="w-full h-44" role="img" aria-label="7-day revenue chart">${grid}${bars}</svg>`;
}

export function openSmartAlertsModal({ dashboardService, inventoryService, onNavigate }) {
  const buildBody = () => {
    const { alertProducts, outOfStockCount, lowStockCount } = dashboardService.getSummary();
    if (alertProducts.length === 0) {
      return emptyStateHtml({
        title: 'All Stock Levels Healthy',
        description: 'Every product in your catalog is above its low-stock threshold.',
      });
    }

    return `
      <div class="mb-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
        <span><strong>${outOfStockCount}</strong> out of stock &middot; <strong>${lowStockCount}</strong> below threshold</span>
        <button type="button" data-go-inv class="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">Open Inventory &rarr;</button>
      </div>
      <div class="space-y-2.5 max-h-[55vh] overflow-y-auto">
        ${alertProducts
          .map((item) => {
            const isOut = item.stockStatus === STOCK_STATUS.OUT_OF_STOCK;
            return `
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">${escapeHtml(item.name)}</span>
                    <span class="rounded px-1.5 py-0.5 text-[10px] font-bold ${isOut ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}">${isOut ? 'OUT' : 'LOW'}</span>
                  </div>
                  <p class="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                    ${escapeHtml(item.sku)} &middot; Stock ${item.stock} / Min ${item.lowStockThreshold} &middot; ${item.recentDemand} sold
                  </p>
                </div>
                <button type="button" data-alert-restock="${escapeHtml(item.id)}" data-qty="${item.suggestedReorderQty}" data-name="${escapeHtml(item.name)}" class="shrink-0 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white">
                  + Restock ${item.suggestedReorderQty}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  };

  modal.open({
    title: 'Smart Low-Stock Alerts',
    subtitle: 'Suggested restock quantities based on thresholds and recent sales',
    size: 'lg',
    bodyHtml: `<div data-alerts-body>${buildBody()}</div>`,
    footerHtml: '<button type="button" data-modal-close class="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200">Close</button>',
    onMount: (dialog) => {
      const bind = () => {
        dialog.querySelector('[data-go-inv]')?.addEventListener('click', () => {
          modal.close();
          onNavigate('inventory');
        });
        dialog.querySelectorAll('[data-alert-restock]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const productId = btn.getAttribute('data-alert-restock');
            const qty = Number(btn.getAttribute('data-qty'));
            const name = btn.getAttribute('data-name');
            inventoryService.adjustStock({
              productId,
              mode: 'increase',
              amount: qty,
              reason: 'Smart Low-Stock Alert restock',
            });
            toast.success('Restocked', `Added +${qty} units to ${name}.`);
            const body = dialog.querySelector('[data-alerts-body]');
            if (body) {
              body.innerHTML = buildBody();
              bind();
            }
          });
        });
      };
      bind();
    },
  });
}

export function renderDashboardPage(container, ctx) {
  const { dashboardService, inventoryService, onNavigate, onAddProduct, onNewOrder, onOpenAlerts, onViewOrder } = ctx;
  const data = dashboardService.getSummary();

  const stages = [
    { label: ORDER_STATUS.PENDING, count: data.statusBreakdown[ORDER_STATUS.PENDING], color: 'bg-amber-500' },
    { label: ORDER_STATUS.PROCESSING, count: data.statusBreakdown[ORDER_STATUS.PROCESSING], color: 'bg-sky-500' },
    { label: ORDER_STATUS.COMPLETED, count: data.statusBreakdown[ORDER_STATUS.COMPLETED], color: 'bg-emerald-500' },
    { label: ORDER_STATUS.CANCELLED, count: data.statusBreakdown[ORDER_STATUS.CANCELLED], color: 'bg-slate-400' },
  ];

  container.innerHTML = `
    <div class="space-y-6 animate-sf-fade-in">
      <!-- Quick Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
        <div>
          <h2 class="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">Operations Overview</h2>
          <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Calculated live from ${formatNumber(data.totalProducts)} products and ${formatNumber(data.totalOrders)} orders.
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" data-dash-add-product class="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">+ Add Product</button>
          <button type="button" data-dash-new-order class="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs">+ Create Order</button>
        </div>
      </div>

      <!-- KPI Grid -->
      <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <article class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Products</span>
          <p class="mt-2 text-2xl sm:text-3xl font-bold tabular-nums">${formatNumber(data.totalProducts)}</p>
          <p class="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">${formatNumber(data.totalInventoryUnits)} units &middot; ${escapeHtml(formatCurrency(data.totalInventoryValue))} value</p>
        </article>

        <article class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Orders</span>
          <p class="mt-2 text-2xl sm:text-3xl font-bold tabular-nums">${formatNumber(data.totalOrders)}</p>
          <p class="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">${data.statusBreakdown.Pending} pending &middot; ${data.statusBreakdown.Processing} processing &middot; ${data.statusBreakdown.Completed} done</p>
        </article>

        <article class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Revenue</span>
          <p class="mt-2 text-2xl sm:text-3xl font-bold tabular-nums">${escapeHtml(formatCurrency(data.totalRevenue))}</p>
          <p class="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">Excl. cancelled &middot; Avg ${escapeHtml(formatCurrency(data.averageOrderValue))}</p>
        </article>

        <article class="rounded-2xl border ${data.alertCount > 0 ? 'border-amber-300 dark:border-amber-800' : 'border-slate-200/80 dark:border-slate-800'} bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Low-Stock Products</span>
            <button type="button" data-dash-open-alerts class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">Alerts</button>
          </div>
          <p class="mt-2 text-2xl sm:text-3xl font-bold tabular-nums ${data.alertCount > 0 ? 'text-amber-600 dark:text-amber-400' : ''}">${formatNumber(data.alertCount)}</p>
          <p class="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">${data.outOfStockCount} out of stock &middot; ${data.lowStockCount} low stock</p>
        </article>
      </section>

      <!-- Charts -->
      <section class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 class="text-sm sm:text-base font-semibold">7-Day Revenue Trend</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">Active order revenue per day</p>
            </div>
            <span class="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Completed: ${escapeHtml(formatCurrency(data.completedRevenue))}
            </span>
          </div>
          ${renderRevenueChart(data.revenueByDay)}
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
          <h3 class="text-sm sm:text-base font-semibold">Order Pipeline</h3>
          ${stages
            .map((s) => {
              const pct = data.totalOrders > 0 ? Math.round((s.count / data.totalOrders) * 100) : 0;
              return `
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="font-medium text-slate-700 dark:text-slate-300">${s.label}</span>
                    <span class="font-mono text-slate-500 tabular-nums">${s.count} (${pct}%)</span>
                  </div>
                  <div class="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div class="h-full rounded-full ${s.color}" style="width: ${pct}%"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
          <div class="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Categories</span>
            <strong class="text-slate-800 dark:text-slate-200">${data.categoryBreakdown.length}</strong>
          </div>
        </div>
      </section>

      <!-- Low-Stock Watchlist & Top Selling -->
      <section class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm sm:text-base font-semibold">Low-Stock Products</h3>
            <button type="button" data-dash-open-alerts class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">View All (${data.alertCount})</button>
          </div>
          ${
            data.alertProducts.length === 0
              ? emptyStateHtml({ title: 'No low-stock alerts', description: 'Inventory levels are healthy across all products.' })
              : `<div class="space-y-2.5">
                  ${data.alertProducts
                    .slice(0, 5)
                    .map((item) => {
                      const isOut = item.stockStatus === STOCK_STATUS.OUT_OF_STOCK;
                      return `
                        <div class="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5">
                          <div class="min-w-0">
                            <div class="flex items-center gap-2">
                              <span class="truncate text-sm font-medium">${escapeHtml(item.name)}</span>
                              <span class="rounded px-1.5 py-0.5 text-[10px] font-bold ${isOut ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}">${isOut ? 'OUT' : 'LOW'}</span>
                            </div>
                            <p class="text-xs text-slate-500 font-mono">${escapeHtml(item.sku)} &middot; ${item.stock} / ${item.lowStockThreshold} min</p>
                          </div>
                          <button type="button" data-dash-restock="${escapeHtml(item.id)}" data-qty="${item.suggestedReorderQty}" data-name="${escapeHtml(item.name)}" class="shrink-0 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                            +${item.suggestedReorderQty}
                          </button>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm sm:text-base font-semibold">Top-Selling Products</h3>
            <button type="button" data-dash-go="products" class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">Catalog &rarr;</button>
          </div>
          ${
            data.topSellingProducts.length === 0
              ? emptyStateHtml({ title: 'No sales yet', description: 'Create an order to view top-selling products.' })
              : `<div class="space-y-2.5">
                  ${data.topSellingProducts
                    .map(
                      (p, i) => `
                      <div class="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5">
                        <div class="flex items-center gap-3 min-w-0">
                          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950 text-xs font-bold text-indigo-700 dark:text-indigo-300">#${i + 1}</span>
                          <div class="min-w-0">
                            <p class="truncate text-sm font-medium">${escapeHtml(p.productName)}</p>
                            <p class="text-xs font-mono text-slate-400">${escapeHtml(p.sku)}</p>
                          </div>
                        </div>
                        <div class="text-right tabular-nums shrink-0">
                          <p class="text-sm font-semibold">${escapeHtml(formatCurrency(p.revenue))}</p>
                          <p class="text-xs text-slate-400">${p.unitsSold} sold</p>
                        </div>
                      </div>
                    `
                    )
                    .join('')}
                </div>`
          }
        </div>
      </section>

      <!-- Recent Orders & Recent Activity -->
      <section class="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div class="xl:col-span-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm sm:text-base font-semibold">Recent Orders</h3>
            <button type="button" data-dash-go="orders" class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">All Orders &rarr;</button>
          </div>
          ${
            data.recentOrders.length === 0
              ? emptyStateHtml({ title: 'No orders yet', description: 'Placed orders appear here.' })
              : `<div class="overflow-x-auto">
                  <table class="w-full text-left text-sm">
                    <thead>
                      <tr class="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
                        <th class="pb-2">Order</th>
                        <th class="pb-2">Customer</th>
                        <th class="pb-2">Total</th>
                        <th class="pb-2">Status</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                      ${data.recentOrders
                        .map(
                          (o) => `
                          <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer" data-dash-order="${escapeHtml(o.id)}">
                            <td class="py-2.5 pr-3">
                              <span class="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">${escapeHtml(o.id)}</span>
                              <div class="text-[11px] text-slate-400">${escapeHtml(formatRelativeTime(o.createdAt))}</div>
                            </td>
                            <td class="py-2.5 pr-3 font-medium">${escapeHtml(o.customerName)}</td>
                            <td class="py-2.5 pr-3 font-semibold tabular-nums">${escapeHtml(formatCurrency(o.totalAmount))}</td>
                            <td class="py-2.5">${orderBadgeHtml(o.status)}</td>
                          </tr>
                        `
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
          }
        </div>

        <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm sm:text-base font-semibold">Recent Activity</h3>
            <button type="button" data-dash-go="activity" class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">Full Log &rarr;</button>
          </div>
          ${
            data.recentActivities.length === 0
              ? emptyStateHtml({ title: 'No activity yet', description: 'Recent actions appear here.' })
              : `<div class="space-y-3">
                  ${data.recentActivities
                    .map(
                      (a) => `
                      <div class="space-y-1">
                        <div class="flex items-center justify-between gap-2">
                          ${activityCategoryBadgeHtml(a.category)}
                          <span class="text-[11px] text-slate-400">${escapeHtml(formatRelativeTime(a.createdAt))}</span>
                        </div>
                        <p class="text-xs text-slate-700 dark:text-slate-300">${escapeHtml(a.description)}</p>
                      </div>
                    `
                    )
                    .join('')}
                </div>`
          }
        </div>
      </section>
    </div>
  `;

  container.querySelector('[data-dash-add-product]')?.addEventListener('click', onAddProduct);
  container.querySelector('[data-dash-new-order]')?.addEventListener('click', onNewOrder);
  container.querySelectorAll('[data-dash-open-alerts]').forEach((el) => {
    el.addEventListener('click', onOpenAlerts);
  });
  container.querySelectorAll('[data-dash-go]').forEach((el) => {
    el.addEventListener('click', () => onNavigate(el.getAttribute('data-dash-go')));
  });
  container.querySelectorAll('[data-dash-order]').forEach((row) => {
    row.addEventListener('click', () => onViewOrder(row.getAttribute('data-dash-order')));
  });
  container.querySelectorAll('[data-dash-restock]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const productId = btn.getAttribute('data-dash-restock');
      const qty = Number(btn.getAttribute('data-qty'));
      const name = btn.getAttribute('data-name');
      inventoryService.adjustStock({
        productId,
        mode: 'increase',
        amount: qty,
        reason: 'Dashboard watchlist restock',
      });
      toast.success('Restocked', `Added +${qty} units to ${name}.`);
    });
  });
}
