// Reusable responsive table, mobile card list, empty state, and status badges

import {
  ACTIVITY_CATEGORIES,
  MOVEMENT_TYPES,
  ORDER_STATUS,
  STOCK_STATUS,
} from '../../config/constants.js';
import { escapeHtml } from '../../utils/formatters.js';

export function stockBadgeHtml(status) {
  if (status === STOCK_STATUS.OUT_OF_STOCK) {
    return '<span class="inline-flex items-center gap-1.5 rounded-full border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300"><span class="h-1.5 w-1.5 rounded-full bg-rose-500"></span>Out of Stock</span>';
  }
  if (status === STOCK_STATUS.LOW_STOCK) {
    return '<span class="inline-flex items-center gap-1.5 rounded-full border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><span class="h-1.5 w-1.5 rounded-full bg-amber-500"></span>Low Stock</span>';
  }
  return '<span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>In Stock</span>';
}

export function orderBadgeHtml(status) {
  const styles = {
    [ORDER_STATUS.PENDING]:
      'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300',
    [ORDER_STATUS.PROCESSING]:
      'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300',
    [ORDER_STATUS.COMPLETED]:
      'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
    [ORDER_STATUS.CANCELLED]:
      'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
  };
  return `<span class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status] || styles[ORDER_STATUS.PENDING]}">${escapeHtml(status)}</span>`;
}

export function movementBadgeHtml(type) {
  const styles = {
    [MOVEMENT_TYPES.RESTOCK]:
      'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
    [MOVEMENT_TYPES.ORDER_CANCELLED]:
      'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300',
    [MOVEMENT_TYPES.ORDER_PLACED]:
      'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300',
    [MOVEMENT_TYPES.REDUCTION]:
      'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300',
  };
  const cls =
    styles[type] ||
    'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
  return `<span class="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${cls}">${escapeHtml(type)}</span>`;
}

export function activityCategoryBadgeHtml(category) {
  const styles = {
    [ACTIVITY_CATEGORIES.PRODUCT]:
      'border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300',
    [ACTIVITY_CATEGORIES.INVENTORY]:
      'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300',
    [ACTIVITY_CATEGORIES.ORDER]:
      'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
    [ACTIVITY_CATEGORIES.SYSTEM]:
      'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  };
  return `<span class="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${styles[category] || styles[ACTIVITY_CATEGORIES.SYSTEM]}">${escapeHtml(category)}</span>`;
}

export function emptyStateHtml({ title, description, actionHtml = '' }) {
  return `
    <div class="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 px-6 py-10 text-center">
      <h3 class="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(title)}</h3>
      <p class="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">${escapeHtml(description)}</p>
      ${actionHtml ? `<div class="mt-4 flex justify-center gap-2">${actionHtml}</div>` : ''}
    </div>
  `;
}

/**
 * Renders a desktop table and optional mobile card view cleanly from one config.
 */
export function renderResponsiveTable({
  columns,
  rows,
  renderRowCells,
  renderMobileCard = null,
  emptyState,
}) {
  if (rows.length === 0) {
    return emptyStateHtml(emptyState);
  }

  const desktopTable = `
    <div class="${renderMobileCard ? 'hidden md:block' : ''} overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
      <table class="w-full text-left text-sm">
        <thead>
          <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            ${columns
              .map(
                (col) =>
                  `<th class="px-4 py-3.5 ${col.align === 'right' ? 'text-right' : ''}">${escapeHtml(col.label)}</th>`
              )
              .join('')}
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 dark:divide-slate-800/80">
          ${rows
            .map(
              (row) =>
                `<tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">${renderRowCells(row)}</tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  if (!renderMobileCard) return desktopTable;

  const mobileCards = `
    <div class="sf-mobile-stack md:hidden">
      ${rows.map((row) => renderMobileCard(row)).join('')}
    </div>
  `;

  return `${desktopTable}${mobileCards}`;
}
