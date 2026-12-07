import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { ORDER_STATUS } from '../js/config/constants.js';
import { createEmptyState } from '../js/infrastructure/storage.migration.js';
import { MemoryStorageAdapter } from '../js/infrastructure/storage.adapter.js';
import { ActivityRepository } from '../js/repositories/activity.repository.js';
import { InventoryRepository } from '../js/repositories/inventory.repository.js';
import { OrderRepository } from '../js/repositories/order.repository.js';
import { ProductRepository } from '../js/repositories/product.repository.js';
import { ActivityService } from '../js/services/activity.service.js';
import { DashboardService } from '../js/services/dashboard.service.js';
import { OrderService } from '../js/services/order.service.js';
import { ProductService } from '../js/services/product.service.js';
import { AppState } from '../js/state/app-state.js';

function createFixture() {
  const storage = new MemoryStorageAdapter();
  const appState = new AppState({
    storage,
    storageKey: 'test_dashboard',
    seedFactory: createEmptyState,
  });
  const productRepo = new ProductRepository(appState);
  const orderRepo = new OrderRepository(appState);
  const inventoryRepo = new InventoryRepository(appState);
  const activityRepo = new ActivityRepository(appState);
  const activityService = new ActivityService(appState, activityRepo);
  const productService = new ProductService(
    appState,
    productRepo,
    inventoryRepo,
    activityService
  );
  const orderService = new OrderService(
    appState,
    productRepo,
    orderRepo,
    inventoryRepo,
    activityService
  );
  const dashboardService = new DashboardService(productRepo, orderRepo, activityRepo);
  return { storage, productService, orderService, dashboardService };
}

describe('DashboardService', () => {
  let ctx;

  beforeEach(() => {
    ctx = createFixture();
  });

  it('calculates totals, revenue excluding cancelled orders, low-stock alerts, and top sellers dynamically', () => {
    const kb = ctx.productService.addProduct({
      name: 'Keyboard',
      sku: 'KB-1',
      category: 'Electronics',
      price: 100,
      stock: 10,
      lowStockThreshold: 5,
    });
    const mouse = ctx.productService.addProduct({
      name: 'Mouse',
      sku: 'MS-1',
      category: 'Accessories',
      price: 50,
      stock: 4,
      lowStockThreshold: 4,
    });

    const o1 = ctx.orderService.createOrder({
      customerName: 'User One',
      items: [
        { productId: kb.id, quantity: 3 },
        { productId: mouse.id, quantity: 4 },
      ],
    });
    ctx.orderService.updateOrderStatus(o1.id, ORDER_STATUS.COMPLETED);

    const o2 = ctx.orderService.createOrder({
      customerName: 'User Two',
      items: [{ productId: kb.id, quantity: 2 }],
    });
    ctx.orderService.cancelOrder(o2.id);

    const summary = ctx.dashboardService.getSummary();
    assert.equal(summary.totalProducts, 2);
    assert.equal(summary.totalOrders, 2);
    assert.equal(summary.totalRevenue, 500); // Only o1 counts; cancelled o2 is excluded
    assert.equal(summary.outOfStockCount, 1); // Mouse stock became 0
    assert.equal(summary.lowStockCount, 0); // Keyboard stock is 7 (> 5)
    assert.equal(summary.topSellingProducts[0].productId, mouse.id);
    assert.equal(summary.topSellingProducts[0].unitsSold, 4);
    assert.equal(summary.categoryBreakdown.length, 2);
    assert.equal(summary.categoryBreakdown[0].category, 'Electronics');
    assert.equal(summary.categoryBreakdown[0].value, 700);
  });

  it('rehydrates state cleanly from storage across AppState restarts', () => {
    ctx.productService.addProduct({
      name: 'Laptop Stand',
      sku: 'HOM-STD-1',
      category: 'Home & Office',
      price: 60,
      stock: 8,
      lowStockThreshold: 3,
    });

    const reloaded = new AppState({
      storage: ctx.storage,
      storageKey: 'test_dashboard',
      seedFactory: createEmptyState,
    });
    assert.equal(reloaded.getSnapshot().products.length, 1);
    assert.equal(reloaded.getSnapshot().products[0].sku, 'HOM-STD-1');
  });
});
