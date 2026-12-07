import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { ACTIVITY_TYPES, STOCK_STATUS } from '../js/config/constants.js';
import { createEmptyState } from '../js/infrastructure/storage.migration.js';
import { MemoryStorageAdapter } from '../js/infrastructure/storage.adapter.js';
import { ActivityRepository } from '../js/repositories/activity.repository.js';
import { InventoryRepository } from '../js/repositories/inventory.repository.js';
import { ProductRepository } from '../js/repositories/product.repository.js';
import { ActivityService } from '../js/services/activity.service.js';
import { ProductService } from '../js/services/product.service.js';
import { AppState } from '../js/state/app-state.js';

function createFixture() {
  const storage = new MemoryStorageAdapter();
  const appState = new AppState({
    storage,
    storageKey: 'test_products',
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
  return { storage, appState, productService, activityService };
}

describe('ProductService', () => {
  let ctx;

  beforeEach(() => {
    ctx = createFixture();
  });

  it('adds, updates, searches, filters, sorts, and deletes products while logging activity', () => {
    const mouse = ctx.productService.addProduct({
      name: 'Wireless Mouse',
      sku: 'acc-ms-01',
      category: 'Accessories',
      price: 39.99,
      stock: 20,
      lowStockThreshold: 5,
    });
    assert.equal(mouse.sku, 'ACC-MS-01');

    const keyboard = ctx.productService.addProduct({
      name: 'Mechanical Keyboard',
      sku: 'ELC-KB-02',
      category: 'Electronics',
      price: 129.5,
      stock: 4,
      lowStockThreshold: 6,
    });

    assert.equal(ctx.productService.getProducts({ sortBy: 'price_desc' })[0].id, keyboard.id);
    assert.equal(ctx.productService.getProducts({ category: 'Accessories' }).length, 1);
    assert.equal(ctx.productService.getProducts({ search: 'kb-02' }).length, 1);
    assert.equal(
      ctx.productService.getProducts({ stockStatus: STOCK_STATUS.LOW_STOCK }).length,
      1
    );

    const updated = ctx.productService.updateProduct(mouse.id, {
      name: 'Wireless Mouse Pro',
      sku: 'ACC-MS-01',
      category: 'Accessories',
      price: 49.99,
      stock: 25,
      lowStockThreshold: 5,
    });
    assert.equal(updated.name, 'Wireless Mouse Pro');
    assert.equal(updated.stock, 25);

    ctx.productService.deleteProduct(keyboard.id);
    assert.equal(ctx.productService.getProducts().length, 1);

    const logs = ctx.activityService.getActivities();
    assert.ok(logs.some((l) => l.type === ACTIVITY_TYPES.PRODUCT_CREATED));
    assert.ok(logs.some((l) => l.type === ACTIVITY_TYPES.PRODUCT_UPDATED));
    assert.ok(logs.some((l) => l.type === ACTIVITY_TYPES.PRODUCT_DELETED));
  });

  it('rejects duplicate SKUs case-insensitively and invalid product fields', () => {
    ctx.productService.addProduct({
      name: 'USB Hub',
      sku: 'ACC-HUB-1',
      category: 'Accessories',
      price: 25,
      stock: 10,
      lowStockThreshold: 2,
    });

    assert.throws(
      () =>
        ctx.productService.addProduct({
          name: 'Another Hub',
          sku: 'acc-hub-1',
          category: 'Accessories',
          price: 30,
          stock: 5,
          lowStockThreshold: 2,
        }),
      /already exists|already used/
    );

    assert.throws(
      () =>
        ctx.productService.addProduct({
          name: 'A',
          sku: 'BAD SKU!',
          category: '',
          price: -5,
          stock: -1,
          lowStockThreshold: 1.5,
        }),
      /fix the highlighted fields/
    );
  });

  it('previews and imports CSV rows safely with skip and update modes', () => {
    ctx.productService.addProduct({
      name: 'Existing Mouse',
      sku: 'ACC-MS-01',
      category: 'Accessories',
      price: 25,
      stock: 10,
      lowStockThreshold: 5,
    });

    const csv = [
      'name,sku,category,price,stock,lowStockThreshold',
      'Existing Mouse Updated,ACC-MS-01,Accessories,29.99,15,5',
      'New Webcam,ELC-WC-01,Electronics,89.50,12,4',
      'Broken Item,BAD SKU,Electronics,-10,5,2',
    ].join('\n');

    const skipPreview = ctx.productService.previewCsvImport(csv, 'skip');
    assert.equal(skipPreview.summary.toCreate, 1);
    assert.equal(skipPreview.summary.skipped, 1);
    assert.equal(skipPreview.summary.invalid, 1);

    const res = ctx.productService.importFromCsv(csv, 'update');
    assert.equal(res.createdCount, 1);
    assert.equal(res.updatedCount, 1);
    assert.equal(ctx.productService.getProducts().length, 2);
  });
});
