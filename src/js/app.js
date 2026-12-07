// Application entry point: wires state, repositories, services, router, theme, and pages

import { ORDER_STATUS, THEME_STORAGE_KEY } from './config/constants.js';
import { LocalStorageAdapter } from './infrastructure/storage.adapter.js';
import { createSeedData } from './infrastructure/storage.migration.js';
import { ActivityRepository } from './repositories/activity.repository.js';
import { InventoryRepository } from './repositories/inventory.repository.js';
import { OrderRepository } from './repositories/order.repository.js';
import { ProductRepository } from './repositories/product.repository.js';
import { ActivityService } from './services/activity.service.js';
import { DashboardService } from './services/dashboard.service.js';
import { InventoryService } from './services/inventory.service.js';
import { OrderService } from './services/order.service.js';
import { ProductService } from './services/product.service.js';
import { AppState } from './state/app-state.js';
import { modal } from './ui/components/modal.js';
import { toast } from './ui/components/toast.js';
import { renderActivityPage } from './ui/pages/activity.page.js';
import { openSmartAlertsModal, renderDashboardPage } from './ui/pages/dashboard.page.js';
import { openAdjustStockModal, renderInventoryPage } from './ui/pages/inventory.page.js';
import {
  openCreateOrderModal,
  openOrderDetailsModal,
  renderOrdersPage,
} from './ui/pages/orders.page.js';
import { openProductModal, renderProductsPage } from './ui/pages/products.page.js';
import { Router } from './ui/router.js';

const ROUTES = {
  dashboard: { title: 'Dashboard', subtitle: 'Real-time store analytics & alerts' },
  products: { title: 'Products', subtitle: 'Catalog, SKUs, pricing & CSV import' },
  inventory: { title: 'Inventory', subtitle: 'Stock levels, thresholds & movement history' },
  orders: { title: 'Orders', subtitle: 'Customer orders, status workflow & stock sync' },
  activity: { title: 'Activity Log', subtitle: 'Chronological system audit trail' },
};

class StockFlowApp {
  constructor() {
    this.appState = new AppState({
      storage: new LocalStorageAdapter(),
      seedFactory: createSeedData,
    });

    const productRepo = new ProductRepository(this.appState);
    const inventoryRepo = new InventoryRepository(this.appState);
    const orderRepo = new OrderRepository(this.appState);
    const activityRepo = new ActivityRepository(this.appState);

    this.activityService = new ActivityService(this.appState, activityRepo);
    this.productService = new ProductService(
      this.appState,
      productRepo,
      inventoryRepo,
      this.activityService
    );
    this.inventoryService = new InventoryService(
      this.appState,
      productRepo,
      inventoryRepo,
      this.activityService
    );
    this.orderService = new OrderService(
      this.appState,
      productRepo,
      orderRepo,
      inventoryRepo,
      this.activityService
    );
    this.dashboardService = new DashboardService(productRepo, orderRepo, activityRepo);

    this.router = new Router(ROUTES, 'dashboard');
    this.pageState = {
      products: { search: '', category: 'all', stockStatus: 'all', sortBy: 'updated_desc', page: 1 },
      inventory: { tab: 'stock', search: '', stockFilter: 'all', movementType: 'all', page: 1 },
      orders: { search: '', status: 'all', sortBy: 'date_desc', page: 1 },
      activity: { search: '', category: 'all', page: 1 },
    };
  }

  init() {
    this.#syncThemeUI(document.documentElement.classList.contains('dark'));
    this.#bindNavigation();
    this.#updateNavBadges();

    this.appState.subscribe(() => {
      this.#updateNavBadges();
      this.#renderPage(this.router.currentRoute);
    });

    this.router.start((route, meta) => {
      this.#syncHeaderAndNav(route, meta);
      this.#renderPage(route);
    });
  }

  #bindNavigation() {
    document.querySelectorAll('[data-nav-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.router.navigate(btn.getAttribute('data-nav-target'));
        this.#setDrawerOpen(false);
      });
    });

    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextDark = !document.documentElement.classList.contains('dark');
        document.documentElement.classList.toggle('dark', nextDark);
        localStorage.setItem(THEME_STORAGE_KEY, nextDark ? 'dark' : 'light');
        this.#syncThemeUI(nextDark);
        toast.info(nextDark ? 'Dark Mode Enabled' : 'Light Mode Enabled');
      });
    });

    document.getElementById('mobile-menu-btn')?.addEventListener('click', () => this.#setDrawerOpen(true));
    document.getElementById('mobile-close-btn')?.addEventListener('click', () => this.#setDrawerOpen(false));
    document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', () => this.#setDrawerOpen(false));

    document.getElementById('header-alerts-btn')?.addEventListener('click', () => this.openAlerts());
    document.getElementById('header-quick-order-btn')?.addEventListener('click', () => this.openNewOrder());

    document.getElementById('reset-demo-btn')?.addEventListener('click', async () => {
      const ok = await modal.confirm({
        title: 'Reset Workspace?',
        message: 'Replace current LocalStorage data with the default demo dataset?',
        confirmLabel: 'Reset Demo Data',
        tone: 'warning',
      });
      if (!ok) return;
      this.appState.reset(createSeedData);
      this.activityService.logReset();
      toast.success('Workspace Reset', 'Demo data restored.');
      this.#setDrawerOpen(false);
    });
  }

  #setDrawerOpen(open) {
    const sidebar = document.getElementById('app-sidebar');
    const backdrop = document.getElementById('mobile-drawer-backdrop');
    sidebar?.classList.toggle('-translate-x-full', !open);
    backdrop?.classList.toggle('hidden', !open);
  }

  #syncThemeUI(isDark) {
    document.querySelectorAll('[data-theme-label]').forEach((el) => {
      el.textContent = isDark ? 'Light Mode' : 'Dark Mode';
    });
  }

  #syncHeaderAndNav(route, meta) {
    const titleEl = document.getElementById('header-page-title');
    const subtitleEl = document.getElementById('header-page-subtitle');
    if (titleEl) titleEl.textContent = meta.title;
    if (subtitleEl) subtitleEl.textContent = meta.subtitle;

    document.querySelectorAll('[data-nav-target]').forEach((btn) => {
      const active = btn.getAttribute('data-nav-target') === route;
      btn.setAttribute('aria-current', active ? 'page' : 'false');
      btn.className = active
        ? 'flex w-full items-center justify-between gap-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 px-3.5 py-2.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300 transition-colors'
        : 'flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors';
    });
  }

  #updateNavBadges() {
    const summary = this.dashboardService.getSummary();
    const pendingCount = summary.statusBreakdown[ORDER_STATUS.PENDING] || 0;

    const invBadge = document.getElementById('nav-badge-inventory');
    if (invBadge) {
      invBadge.textContent = String(summary.alertCount);
      invBadge.classList.toggle('hidden', summary.alertCount === 0);
    }

    const ordBadge = document.getElementById('nav-badge-orders');
    if (ordBadge) {
      ordBadge.textContent = String(pendingCount);
      ordBadge.classList.toggle('hidden', pendingCount === 0);
    }

    const headerBadge = document.getElementById('header-alerts-badge');
    if (headerBadge) {
      headerBadge.textContent = String(summary.alertCount);
      headerBadge.classList.toggle('hidden', summary.alertCount === 0);
    }
  }

  openNewOrder() {
    openCreateOrderModal({ productService: this.productService, orderService: this.orderService });
  }

  openAddProduct() {
    openProductModal({ productService: this.productService });
  }

  openAlerts() {
    openSmartAlertsModal({
      dashboardService: this.dashboardService,
      inventoryService: this.inventoryService,
      onNavigate: (r) => this.router.navigate(r),
    });
  }

  #renderPage(route) {
    const outlet = document.getElementById('view-outlet');
    if (!outlet) return;

    const ctx = {
      productService: this.productService,
      inventoryService: this.inventoryService,
      orderService: this.orderService,
      dashboardService: this.dashboardService,
      activityService: this.activityService,
      onNavigate: (r) => this.router.navigate(r),
      onAddProduct: () => this.openAddProduct(),
      onNewOrder: () => this.openNewOrder(),
      onOpenAlerts: () => this.openAlerts(),
      onOpenAdjustStock: (id) =>
        openAdjustStockModal({
          productService: this.productService,
          inventoryService: this.inventoryService,
          productId: id,
        }),
      onViewOrder: (id) => openOrderDetailsModal({ orderService: this.orderService, orderId: id }),
    };

    switch (route) {
      case 'products':
        renderProductsPage(outlet, ctx, this.pageState);
        break;
      case 'inventory':
        renderInventoryPage(outlet, ctx, this.pageState);
        break;
      case 'orders':
        renderOrdersPage(outlet, ctx, this.pageState);
        break;
      case 'activity':
        renderActivityPage(outlet, ctx, this.pageState);
        break;
      case 'dashboard':
      default:
        renderDashboardPage(outlet, ctx);
        break;
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new StockFlowApp();
  app.init();
});
