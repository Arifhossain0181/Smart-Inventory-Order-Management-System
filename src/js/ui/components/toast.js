// Lightweight toast notification helper (capped at 3 visible toasts to keep UI clean)

import { escapeHtml } from '../../utils/formatters.js';

const MAX_TOASTS = 3;

const TONES = {
  success:
    'border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100',
  error:
    'border-rose-200 dark:border-rose-800/70 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100',
  warning:
    'border-amber-200 dark:border-amber-800/70 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100',
  info:
    'border-indigo-200 dark:border-indigo-800/70 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100',
};

const DOT_COLOR = {
  success: 'bg-emerald-500',
  error: 'bg-rose-500',
  warning: 'bg-amber-500',
  info: 'bg-indigo-500',
};

export const toast = {
  show({ title, message = '', tone = 'info', duration = 3200 }) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    while (container.children.length >= MAX_TOASTS) {
      container.firstElementChild?.remove();
    }

    const item = document.createElement('div');
    item.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    item.className = `animate-sf-slide-in pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg shadow-slate-900/10 dark:shadow-black/40 ${TONES[tone] || TONES.info}`;

    item.innerHTML = `
      <span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT_COLOR[tone] || DOT_COLOR.info}"></span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-semibold leading-tight">${escapeHtml(title)}</p>
        ${message ? `<p class="mt-1 text-xs text-slate-600 dark:text-slate-400">${escapeHtml(message)}</p>` : ''}
      </div>
      <button type="button" data-close-toast class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Dismiss">&times;</button>
    `;

    const dismiss = () => {
      item.remove();
    };

    item.querySelector('[data-close-toast]')?.addEventListener('click', dismiss);
    container.appendChild(item);

    if (duration > 0) {
      setTimeout(dismiss, duration);
    }
  },

  success(title, message = '') {
    this.show({ title, message, tone: 'success' });
  },

  error(title, message = '') {
    this.show({ title, message, tone: 'error', duration: 5000 });
  },

  warning(title, message = '') {
    this.show({ title, message, tone: 'warning', duration: 4200 });
  },

  info(title, message = '') {
    this.show({ title, message, tone: 'info' });
  },
};
