// Activity Log page: chronological audit trail with category filtering, search, pagination, and export

import { ACTIVITY_CATEGORIES } from '../../config/constants.js';
import { formatDateTime, formatRelativeTime } from '../../utils/date.js';
import { debounce, downloadCsvFile, escapeHtml } from '../../utils/formatters.js';
import { bindPagination, paginate, renderPaginationControls } from '../components/pagination.js';
import { activityCategoryBadgeHtml, emptyStateHtml } from '../components/table.js';
import { toast } from '../components/toast.js';

export function renderActivityPage(container, ctx, pageState) {
  const { activityService, onViewOrder } = ctx;
  const state = pageState.activity;

  const renderFeedOnly = () => {
    const root = container.querySelector('[data-act-feed]');
    const badge = container.querySelector('[data-act-count]');
    if (!root) return;

    const all = activityService.getActivities({
      search: state.search,
      category: state.category,
    });
    const paged = paginate(all, state.page, 10);
    state.page = paged.page;

    if (badge) badge.textContent = `${all.length} events`;

    if (paged.items.length === 0) {
      root.innerHTML = emptyStateHtml({
        title: 'No matching activity logs',
        description: 'System events across products, inventory, and orders appear here.',
      });
      return;
    }

    root.innerHTML =
      `
      <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 shadow-xs">
        ${paged.items
          .map((act) => {
            const isOrder = act.entityId && act.entityId.startsWith('ORD-');
            return `
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2 mb-1">
                    ${activityCategoryBadgeHtml(act.category)}
                    <span class="font-mono text-[11px] text-slate-400">${escapeHtml(act.type)}</span>
                    ${
                      act.entityId
                        ? isOrder
                          ? `<button type="button" data-act-ord="${escapeHtml(act.entityId)}" class="font-mono text-[11px] font-semibold text-indigo-600 hover:underline">${escapeHtml(act.entityId)}</button>`
                          : `<span class="font-mono text-[11px] text-slate-500">${escapeHtml(act.entityId)}</span>`
                        : ''
                    }
                  </div>
                  <p class="text-sm text-slate-800 dark:text-slate-100">${escapeHtml(act.description)}</p>
                </div>
                <div class="sm:text-right shrink-0">
                  <div class="text-xs font-medium">${escapeHtml(formatRelativeTime(act.createdAt))}</div>
                  <div class="text-[11px] text-slate-400">${escapeHtml(formatDateTime(act.createdAt))}</div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    ` + renderPaginationControls(paged);

    bindPagination(root, (next) => {
      state.page = next;
      renderFeedOnly();
    });
    root.querySelectorAll('[data-act-ord]').forEach((btn) => {
      btn.addEventListener('click', () => onViewOrder(btn.getAttribute('data-act-ord')));
    });
  };

  container.innerHTML = `
    <div class="space-y-4 animate-sf-fade-in">
      <div class="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <h2 class="text-base sm:text-lg font-semibold">Activity Log</h2>
            <span data-act-count class="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-semibold"></span>
          </div>
          <button type="button" data-act-export class="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 self-start sm:self-auto">Export Log CSV</button>
        </div>

        <div class="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div class="flex flex-wrap gap-1.5">
            ${[
              { id: 'all', label: 'All Events' },
              { id: ACTIVITY_CATEGORIES.PRODUCT, label: 'Products' },
              { id: ACTIVITY_CATEGORIES.INVENTORY, label: 'Inventory' },
              { id: ACTIVITY_CATEGORIES.ORDER, label: 'Orders' },
              { id: ACTIVITY_CATEGORIES.SYSTEM, label: 'System' },
            ]
              .map(
                (t) =>
                  `<button type="button" data-act-cat="${t.id}" class="rounded-lg px-2.5 py-1.5 text-xs font-semibold ${state.category === t.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${t.label}</button>`
              )
              .join('')}
          </div>

          <input type="search" aria-label="Search activity logs" data-act-search value="${escapeHtml(state.search)}" placeholder="Search description or ID..." class="w-full md:w-72 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none" />
        </div>
      </div>

      <div data-act-feed></div>
    </div>
  `;

  container.querySelectorAll('[data-act-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.category = btn.getAttribute('data-act-cat');
      state.page = 1;
      renderActivityPage(container, ctx, pageState);
    });
  });

  const onSearch = debounce((val) => {
    state.search = val;
    state.page = 1;
    renderFeedOnly();
  });
  container.querySelector('[data-act-search]')?.addEventListener('input', (e) => onSearch(e.target.value));

  container.querySelector('[data-act-export]')?.addEventListener('click', () => {
    const rows = activityService.getActivities(state);
    downloadCsvFile(`stockflow-activity-${new Date().toISOString().slice(0, 10)}.csv`, activityService.exportCsv(rows));
    activityService.logExport('Activity Log', rows.length);
    toast.success('Exported CSV', `Downloaded ${rows.length} activity rows.`);
  });

  renderFeedOnly();
}
