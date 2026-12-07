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
import { OrderService } from '../js/services/order.service.js';
import { ProductService } from '../js/services/product.service.js';
import { AppState } from '../js/state/app-state.js';

function createFixture() {
  const storage = new MemoryStorageAdapter();
  const appState = new AppState({
    storage,
    storageKey: 'test_orders',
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
  return { productService, orderService };
}

describe('OrderService', () => {
  let ctx;

  beforeEach(() => {
    ctx = createFixture();
  });

  it('deducts stock atomically and rejects insufficient stock without partial mutation', () => {
    const p1 = ctx.productService.addProduct({
      name: 'Headphones',
      sku: 'AUD-HP-01',
      category: 'Audio & Wearables',
      price: 100,
      stock: 10,
      lowStockThreshold: 3,
    });
    const p2 = ctx.productService.addProduct({
      name: 'Charger',
      sku: 'ACC-CHG-01',
      category: 'Accessories',
      price: 25,
      stock: 2,
      lowStockThreshold: 2,
    });

    // Second line fails -> p1 stock must remain untouched (10)
    assert.throws(
      () =>
        ctx.orderService.createOrder({
          customerName: 'Alice',
          items: [
            { productId: p1.id, quantity: 3 },
            { productId: p2.id, quantity: 5 },
          ],
        }),
      /Insufficient stock/
    );
    assert.equal(ctx.productService.getProductById(p1.id).stock, 10);

    // Split duplicate lines exceeding stock must also be blocked
    assert.throws(
      () =>
        ctx.orderService.createOrder({
          customerName: 'Alice',
          items: [
            { productId: p2.id, quantity: 2 },
            { productId: p2.id, quantity: 1 },
          ],
        }),
      /Insufficient stock/
    );

    const order = ctx.orderService.createOrder({
      customerName: 'Alice',
      items: [
        { productId: p1.id, quantity: 4 },
        { productId: p2.id, quantity: 2 },
      ],
    });
    assert.equal(order.status, ORDER_STATUS.PENDING);
    assert.equal(order.totalAmount, 450);
    assert.equal(ctx.productService.getProductById(p1.id).stock, 6);
    assert.equal(ctx.productService.getProductById(p2.id).stock, 0);
  });

  it('restores stock on cancellation and prevents double restoration on repeated cancels', () => {
    const cam = ctx.productService.addProduct({
      name: 'Webcam 4K',
      sku: 'ELC-WC-4K',
      category: 'Electronics',
      price: 150,
      stock: 12,
      lowStockThreshold: 3,
    });

    const order = ctx.orderService.createOrder({
      customerName: 'Bob',
      items: [{ productId: cam.id, quantity: 5 }],
    });
    assert.equal(ctx.productService.getProductById(cam.id).stock, 7);

    const cancelled = ctx.orderService.cancelOrder(order.id);
    assert.equal(cancelled.status, ORDER_STATUS.CANCELLED);
    assert.equal(cancelled.stockRestored, true);
    assert.equal(ctx.productService.getProductById(cam.id).stock, 12);

    assert.throws(() => ctx.orderService.cancelOrder(order.id), /already cancelled/);
    assert.equal(ctx.productService.getProductById(cam.id).stock, 12);
  });

  it('prevents completed orders from moving back to Pending', () => {
    const cable = ctx.productService.addProduct({
      name: 'Cable',
      sku: 'ACC-CBL-1',
      category: 'Accessories',
      price: 15,
      stock: 20,
      lowStockThreshold: 5,
    });

    const order = ctx.orderService.createOrder({
      customerName: 'Charlie',
      items: [{ productId: cable.id, quantity: 2 }],
    });

    ctx.orderService.updateOrderStatus(order.id, ORDER_STATUS.PROCESSING);
    ctx.orderService.updateOrderStatus(order.id, ORDER_STATUS.COMPLETED);

    assert.throws(
      () => ctx.orderService.updateOrderStatus(order.id, ORDER_STATUS.PENDING),
      /cannot be moved back to Pending/
    );
    assert.throws(() => ctx.orderService.cancelOrder(order.id), /cannot be cancelled/);
  });

  it('filters and sorts orders by customer, status, and total amount', () => {
    const item = ctx.productService.addProduct({
      name: 'Dock',
      sku: 'ELC-DK-1',
      category: 'Electronics',
      price: 100,
      stock: 20,
      lowStockThreshold: 5,
    });

    const small = ctx.orderService.createOrder({
      customerName: 'Alpha Client',
      items: [{ productId: item.id, quantity: 1 }],
    });
    const large = ctx.orderService.createOrder({
      customerName: 'Beta Client',
      items: [{ productId: item.id, quantity: 4 }],
    });
    ctx.orderService.updateOrderStatus(large.id, ORDER_STATUS.PROCESSING);

    assert.equal(ctx.orderService.getOrders({ search: 'beta' }).length, 1);
    assert.equal(ctx.orderService.getOrders({ status: ORDER_STATUS.PROCESSING })[0].id, large.id);
    assert.equal(ctx.orderService.getOrders({ sortBy: 'total_desc' })[0].id, large.id);
    assert.equal(ctx.orderService.getOrders({ sortBy: 'total_asc' })[0].id, small.id);
  });
});
