// Business logic for Product CRUD, filtering, sorting, and CSV import/export

import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_TYPES,
  DEFAULT_CATEGORIES,
  MOVEMENT_TYPES,
} from '../config/constants.js';
import { createStockMovement } from '../domain/inventory.js';
import { createProductEntity, getProductStockStatus } from '../domain/product.js';
import { nowIso } from '../utils/date.js';
import { parseCsv, toCsv } from '../utils/formatters.js';
import { normalizeSku, validateProductInput } from '../utils/validators.js';

const CSV_HEADER_MAP = {
  name: 'name',
  productname: 'name',
  sku: 'sku',
  category: 'category',
  price: 'price',
  unitprice: 'price',
  stock: 'stock',
  stockquantity: 'stock',
  quantity: 'stock',
  lowstockthreshold: 'lowStockThreshold',
  threshold: 'lowStockThreshold',
};

export class ProductService {
  constructor(appState, productRepo, inventoryRepo, activityService) {
    this.appState = appState;
    this.productRepo = productRepo;
    this.inventoryRepo = inventoryRepo;
    this.activityService = activityService;
  }

  getCategories() {
    const set = new Set(DEFAULT_CATEGORIES);
    for (const p of this.productRepo.findAll()) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  getProductById(id) {
    const product = this.productRepo.findById(id);
    if (!product) throw new Error(`Product (${id}) not found.`);
    return product;
  }

  getProducts({
    search = '',
    category = 'all',
    stockStatus = 'all',
    sortBy = 'updated_desc',
  } = {}) {
    const query = search.trim().toLowerCase();
    const list = this.productRepo.findAll().filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (stockStatus !== 'all' && getProductStockStatus(p) !== stockStatus) return false;
      if (!query) return true;
      return (
        p.name.toLowerCase().includes(query) ||
        p.sku.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query) ||
        p.id.toLowerCase().includes(query)
      );
    });

    const sorters = {
      updated_desc: (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt),
      name_asc: (a, b) => a.name.localeCompare(b.name),
      price_asc: (a, b) => a.price - b.price,
      price_desc: (a, b) => b.price - a.price,
      stock_asc: (a, b) => a.stock - b.stock,
      stock_desc: (a, b) => b.stock - a.stock,
    };

    return list.sort(sorters[sortBy] || sorters.updated_desc);
  }

  addProduct(rawInput) {
    return this.appState.update((draft) => {
      const valid = validateProductInput(rawInput, draft.products);
      const product = createProductEntity(valid);

      this.productRepo.insertIn(draft, product);

      if (product.stock > 0) {
        this.inventoryRepo.addMovementIn(
          draft,
          createStockMovement({
            product,
            type: MOVEMENT_TYPES.INITIAL,
            delta: product.stock,
            previousStock: 0,
            newStock: product.stock,
            reason: 'Initial opening stock',
            referenceId: product.id,
            createdAt: product.createdAt,
          })
        );
      }

      this.activityService.recordIn(draft, {
        type: ACTIVITY_TYPES.PRODUCT_CREATED,
        category: ACTIVITY_CATEGORIES.PRODUCT,
        description: `Created product ${product.name} (${product.sku}) at $${product.price.toFixed(2)} with ${product.stock} units.`,
        entityId: product.id,
        createdAt: product.createdAt,
      });

      return { ...product };
    });
  }

  updateProduct(id, rawInput) {
    return this.appState.update((draft) => {
      const existing = this.productRepo.findIn(draft, id);
      if (!existing) throw new Error(`Product (${id}) not found.`);

      const valid = validateProductInput(rawInput, draft.products, id);
      const now = nowIso();
      const updated = { ...existing, ...valid, updatedAt: now };

      this.productRepo.updateIn(draft, updated);

      if (existing.stock !== updated.stock) {
        const delta = updated.stock - existing.stock;
        this.inventoryRepo.addMovementIn(
          draft,
          createStockMovement({
            product: updated,
            type: MOVEMENT_TYPES.AUDIT_SET,
            delta,
            previousStock: existing.stock,
            newStock: updated.stock,
            reason: `Edited in product form (${delta > 0 ? `+${delta}` : delta})`,
            referenceId: updated.id,
            createdAt: now,
          })
        );
      }

      this.activityService.recordIn(draft, {
        type: ACTIVITY_TYPES.PRODUCT_UPDATED,
        category: ACTIVITY_CATEGORIES.PRODUCT,
        description: `Updated product ${updated.name} (${updated.sku}) — Price: $${updated.price.toFixed(2)}, Stock: ${updated.stock}.`,
        entityId: updated.id,
        createdAt: now,
      });

      return { ...updated };
    });
  }

  deleteProduct(id) {
    return this.appState.update((draft) => {
      const removed = this.productRepo.removeIn(draft, id);
      if (!removed) throw new Error(`Product (${id}) not found.`);

      this.activityService.recordIn(draft, {
        type: ACTIVITY_TYPES.PRODUCT_DELETED,
        category: ACTIVITY_CATEGORIES.PRODUCT,
        description: `Deleted product ${removed.name} (${removed.sku}) from catalog.`,
        entityId: removed.id,
      });

      return { ...removed };
    });
  }

  exportCsv(products) {
    return toCsv(
      ['ID', 'Name', 'SKU', 'Category', 'Price', 'Stock', 'Low Stock Threshold', 'Status'],
      products.map((p) => [
        p.id,
        p.name,
        p.sku,
        p.category,
        p.price.toFixed(2),
        p.stock,
        p.lowStockThreshold,
        getProductStockStatus(p),
      ])
    );
  }

  getSampleCsv() {
    return toCsv(
      ['name', 'sku', 'category', 'price', 'stock', 'lowStockThreshold'],
      [
        ['Studio Desk Microphone', 'AUD-MIC-01', 'Audio & Wearables', '129.00', '24', '8'],
        ['MagCharge 3-in-1 Pad', 'ACC-MAG-03', 'Accessories', '64.50', '18', '6'],
      ]
    );
  }

  previewCsvImport(csvText, duplicateMode = 'skip') {
    const matrix = parseCsv(csvText);
    if (matrix.length < 2) {
      throw new Error('CSV must contain a header row and at least one product row.');
    }

    const colIndex = {};
    matrix[0].forEach((header, idx) => {
      const key = String(header).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const mapped = CSV_HEADER_MAP[key];
      if (mapped && colIndex[mapped] === undefined) colIndex[mapped] = idx;
    });

    const required = ['name', 'sku', 'category', 'price', 'stock', 'lowStockThreshold'];
    const missing = required.filter((col) => colIndex[col] === undefined);
    if (missing.length > 0) {
      throw new Error(`Missing CSV columns: ${missing.join(', ')}`);
    }

    const existingProducts = this.productRepo.findAll();
    const existingBySku = new Map(existingProducts.map((p) => [normalizeSku(p.sku), p]));
    const seenInFile = new Set();

    const validRows = [];
    const invalidRows = [];
    const skippedRows = [];

    for (let i = 1; i < matrix.length; i += 1) {
      const cells = matrix[i];
      const raw = {
        name: cells[colIndex.name] ?? '',
        sku: cells[colIndex.sku] ?? '',
        category: cells[colIndex.category] ?? '',
        price: cells[colIndex.price] ?? '',
        stock: cells[colIndex.stock] ?? '',
        lowStockThreshold: cells[colIndex.lowStockThreshold] ?? '',
      };

      const skuKey = normalizeSku(raw.sku);
      if (skuKey && seenInFile.has(skuKey)) {
        invalidRows.push({ rowNumber: i + 1, error: `Duplicate SKU "${skuKey}" in CSV.` });
        continue;
      }

      const match = existingBySku.get(skuKey);
      try {
        const clean = validateProductInput(raw, existingProducts, match ? match.id : null);
        seenInFile.add(clean.sku);

        if (match && duplicateMode === 'skip') {
          skippedRows.push({ rowNumber: i + 1, sku: clean.sku });
        } else {
          validRows.push({
            rowNumber: i + 1,
            action: match ? 'update' : 'create',
            existingId: match ? match.id : null,
            data: clean,
          });
        }
      } catch (err) {
        const detail = err.fieldErrors
          ? Object.values(err.fieldErrors).join(' ')
          : err.message;
        invalidRows.push({ rowNumber: i + 1, error: detail });
      }
    }

    return {
      validRows,
      invalidRows,
      skippedRows,
      summary: {
        toCreate: validRows.filter((r) => r.action === 'create').length,
        toUpdate: validRows.filter((r) => r.action === 'update').length,
        skipped: skippedRows.length,
        invalid: invalidRows.length,
      },
    };
  }

  importFromCsv(csvText, duplicateMode = 'skip') {
    const preview = this.previewCsvImport(csvText, duplicateMode);
    if (preview.validRows.length === 0) {
      throw new Error('No valid products available to import.');
    }

    return this.appState.update((draft) => {
      const now = nowIso();
      let createdCount = 0;
      let updatedCount = 0;

      for (const row of preview.validRows) {
        if (row.action === 'create') {
          const product = createProductEntity(row.data);
          this.productRepo.insertIn(draft, product);
          createdCount += 1;

          if (product.stock > 0) {
            this.inventoryRepo.addMovementIn(
              draft,
              createStockMovement({
                product,
                type: MOVEMENT_TYPES.CSV_IMPORT,
                delta: product.stock,
                previousStock: 0,
                newStock: product.stock,
                reason: 'Imported via CSV',
                referenceId: product.id,
                createdAt: now,
              })
            );
          }
        } else if (row.existingId) {
          const prev = this.productRepo.findIn(draft, row.existingId);
          if (!prev) continue;
          const updated = { ...prev, ...row.data, updatedAt: now };
          this.productRepo.updateIn(draft, updated);
          updatedCount += 1;

          if (prev.stock !== updated.stock) {
            this.inventoryRepo.addMovementIn(
              draft,
              createStockMovement({
                product: updated,
                type: MOVEMENT_TYPES.CSV_IMPORT,
                delta: updated.stock - prev.stock,
                previousStock: prev.stock,
                newStock: updated.stock,
                reason: 'Updated via CSV import',
                referenceId: updated.id,
                createdAt: now,
              })
            );
          }
        }
      }

      this.activityService.recordIn(draft, {
        type: ACTIVITY_TYPES.CSV_IMPORTED,
        category: ACTIVITY_CATEGORIES.PRODUCT,
        description: `CSV import: ${createdCount} added, ${updatedCount} updated, ${preview.skippedRows.length} skipped.`,
        createdAt: now,
      });

      return {
        createdCount,
        updatedCount,
        skippedCount: preview.skippedRows.length,
        invalidCount: preview.invalidRows.length,
      };
    });
  }
}
