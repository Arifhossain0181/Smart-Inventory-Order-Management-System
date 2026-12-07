// Client-side pagination helper to keep large tables fast and responsive

import { DEFAULT_PAGE_SIZE } from '../../config/constants.js';

export function paginate(items, page = 1, pageSize = DEFAULT_PAGE_SIZE) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    pageSize,
    totalItems,
    totalPages,
    startIndex: totalItems === 0 ? 0 : start + 1,
    endIndex: Math.min(start + pageSize, totalItems),
  };
}

export function renderPaginationControls(meta) {
  if (meta.totalPages <= 1) return '';

  return `
    <div class="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs text-slate-500 dark:text-slate-400">
      <span>Showing <strong class="text-slate-800 dark:text-slate-200">${meta.startIndex}-${meta.endIndex}</strong> of <strong class="text-slate-800 dark:text-slate-200">${meta.totalItems}</strong></span>
      <div class="inline-flex items-center gap-1.5">
        <button type="button" data-page-btn="${meta.page - 1}" ${meta.page <= 1 ? 'disabled' : ''} class="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed">
          Previous
        </button>
        <span class="px-2 font-medium text-slate-700 dark:text-slate-300">Page ${meta.page} / ${meta.totalPages}</span>
        <button type="button" data-page-btn="${meta.page + 1}" ${meta.page >= meta.totalPages ? 'disabled' : ''} class="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed">
          Next
        </button>
      </div>
    </div>
  `;
}

export function bindPagination(container, onPageChange) {
  container.querySelectorAll('[data-page-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetPage = Number(btn.getAttribute('data-page-btn'));
      if (targetPage >= 1) onPageChange(targetPage);
    });
  });
}
