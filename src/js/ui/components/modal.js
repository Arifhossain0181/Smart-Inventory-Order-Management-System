// Accessible modal dialog and promise-based confirmation prompt

import { escapeHtml } from '../../utils/formatters.js';

const WIDTHS = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
};

class ModalController {
  constructor() {
    this.cleanup = null;
  }

  close() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    this.cleanup?.();
    this.cleanup = null;
    root.innerHTML = '';
    root.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
  }

  open({
    title,
    subtitle = '',
    bodyHtml = '',
    footerHtml = '',
    size = 'md',
    onMount = null,
    onClose = null,
  }) {
    this.close();
    const root = document.getElementById('modal-root');
    if (!root) return;

    root.classList.remove('hidden');
    document.body.classList.add('overflow-hidden');

    root.innerHTML = `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto" data-modal-backdrop>
        <div role="dialog" aria-modal="true" aria-labelledby="sf-modal-title" class="animate-sf-scale-in w-full ${WIDTHS[size] || WIDTHS.md} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[90vh]" data-modal-dialog>
          <div class="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
            <div class="min-w-0">
              <h2 id="sf-modal-title" class="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">${escapeHtml(title)}</h2>
              ${subtitle ? `<p class="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">${escapeHtml(subtitle)}</p>` : ''}
            </div>
            <button type="button" data-modal-close class="rounded-lg px-2 py-1 text-lg leading-none text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close">&times;</button>
          </div>
          <div class="overflow-y-auto px-5 py-4 flex-1">${bodyHtml}</div>
          ${footerHtml ? `<div class="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 px-5 py-3.5 rounded-b-2xl flex items-center justify-end gap-2">${footerHtml}</div>` : ''}
        </div>
      </div>
    `;

    const backdrop = root.querySelector('[data-modal-backdrop]');
    const dialog = root.querySelector('[data-modal-dialog]');

    const handleClose = () => {
      onClose?.();
      this.close();
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleClose();
    };

    const onBackdropClick = (e) => {
      if (e.target === backdrop) handleClose();
    };

    root.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', handleClose);
    });
    backdrop?.addEventListener('click', onBackdropClick);
    document.addEventListener('keydown', onKeyDown);

    this.cleanup = () => {
      document.removeEventListener('keydown', onKeyDown);
      backdrop?.removeEventListener('click', onBackdropClick);
    };

    onMount?.(dialog, () => this.close());
  }

  confirm({
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'danger',
  }) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (answer) => {
        if (settled) return;
        settled = true;
        this.close();
        resolve(answer);
      };

      const confirmCls =
        tone === 'danger'
          ? 'bg-rose-600 hover:bg-rose-700 text-white'
          : 'bg-indigo-600 hover:bg-indigo-700 text-white';

      this.open({
        title,
        size: 'sm',
        bodyHtml: `<p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(message)}</p>`,
        footerHtml: `
          <button type="button" data-confirm-no class="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200">${escapeHtml(cancelLabel)}</button>
          <button type="button" data-confirm-yes class="rounded-xl px-4 py-2 text-sm font-semibold ${confirmCls}">${escapeHtml(confirmLabel)}</button>
        `,
        onMount: (dialog) => {
          dialog.querySelector('[data-confirm-no]')?.addEventListener('click', () => done(false));
          dialog.querySelector('[data-confirm-yes]')?.addEventListener('click', () => done(true));
        },
        onClose: () => {
          if (!settled) {
            settled = true;
            resolve(false);
          }
        },
      });
    });
  }
}

export const modal = new ModalController();
