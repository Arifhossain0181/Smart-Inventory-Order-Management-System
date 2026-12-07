import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { MOVEMENT_TYPES, STOCK_STATUS } from '../js/config/constants.js';
import { getProductStockStatus } from '../js/domain/product.js';
import { createEmptyState } from '../js/infrastructure/storage.migration.js';
import { MemoryStorageAdapter } from '../js/infrastructure/storage.adapter.js';
import { ActivityRepository } from '../js/repositories/activity.repository.js';
import { InventoryRepository } from '../js/repositories/inventory.repository.js';
import { ProductRepository } from '../js/repositories/product.repository.js';
import { ActivityService } from '../js/services/activity.service.js';
import { InventoryService } from '../js/services/inventory.service.js';
import { ProductService } from '../js/services/product.service.js';
import { AppState } from '../js/state/app-state.js';

function createFixture() {
  const storage = new MemoryStorageAdapter();
  const appState = new AppState({
    storage,
    storageKey: 'test_inventory',
    seedFactory: createEmptyState,
  });
  const productRepo = new ProductRepository(appState);
  const inventoryRepo = new InventoryRepository(appState);
  const activityRepo = new ActivityRepository(appState);
  const activityService = new ActivityService(appState, activityRepo);
  const productService = new ProductService(
    appState,
    productRepo,
    inventoryRepo,
    activityService
  );
  const inventoryService = new InventoryService(
    appState,
    productRepo,
    inventoryRepo,
    activityService
  );
  return { productService, inventoryService };
}

describe('InventoryService', () => {
  let ctx;

  beforeEach(() => {
    ctx = createFixture();
  });

  it('adjusts stock upward and downward, updates thresholds, and records movement history', () => {
    const lamp = ctx.productService.addProduct({
      name: 'Desk Lamp',
      sku: 'HOM-LMP-01',
      category: 'Home & Office',
      price: 45,
      stock: 5,
      lowStockThreshold: 3,
    });

    const restocked = ctx.inventoryService.adjustStock({
      productId: lamp.id,
      mode: 'increase',
      amount: 10,
      reason: 'Supplier PO #102',
    });
    assert.equal(restocked.product.stock, 15);
    assert.equal(restocked.movement.delta, 10);

    const reduced = ctx.inventoryService.adjustStock({
      productId: lamp.id,
      mode: 'decrease',
      amount: 12,
      reason: 'Damaged batch',
    });
    assert.equal(reduced.product.stock, 3);
    assert.equal(getProductStockStatus(reduced.product), STOCK_STATUS.LOW_STOCK);

    ctx.inventoryService.updateThreshold({ productId: lamp.id, threshold: 8 });
    assert.equal(ctx.productService.getProductById(lamp.id).lowStockThreshold, 8);

    const movements = ctx.inventoryService.getMovements();
    assert.equal(movements.length, 4);
    assert.equal(movements[0].type, MOVEMENT_TYPES.THRESHOLD_UPDATED);
  });

  it('prevents stock from ever becoming negative', () => {
    const cable = ctx.productService.addProduct({
      name: 'USB-C Cable',
      sku: 'ACC-CBL-01',
      category: 'Accessories',
      price: 15,
      stock: 3,
      lowStockThreshold: 2,
    });

    assert.throws(
      () =>
        ctx.inventoryService.adjustStock({
          productId: cable.id,
          mode: 'decrease',
          amount: 4,
          reason: 'Should fail',
        }),
      /cannot become negative/
    );

    assert.equal(ctx.productService.getProductById(cable.id).stock, 3);
  });
});
