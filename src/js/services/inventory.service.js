// Business logic for Inventory stock adjustments, threshold configuration, and movement history

import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_TYPES,
  MOVEMENT_TYPES,
} from '../config/constants.js';
import { computeAdjustedStock, createStockMovement } from '../domain/inventory.js';
import { nowIso } from '../utils/date.js';
import { toCsv } from '../utils/formatters.js';
import { AppValidationError, parseNonNegativeInt } from '../utils/validators.js';

export class InventoryService {
  constructor(appState, productRepo, inventoryRepo, activityService) {
    this.appState = appState;
    this.productRepo = productRepo;
    this.inventoryRepo = inventoryRepo;
    this.activityService = activityService;
  }

  adjustStock({ productId, mode = 'increase', amount, reason = '' }) {
    const cleanReason = String(reason ?? '').trim();

    return this.appState.update((draft) => {
      const product = this.productRepo.findIn(draft, productId);
      if (!product) throw new Error(`Product (${productId}) not found.`);

      const previousStock = product.stock;
      const newStock = computeAdjustedStock(previousStock, mode, amount);
      const delta = newStock - previousStock;

      if (delta === 0) {
        throw new AppValidationError('New stock matches current stock; no adjustment needed.', {
          amount: 'Enter a value different from current stock.',
        });
      }

      const now = nowIso();
      const updated = { ...product, stock: newStock, updatedAt: now };
      this.productRepo.updateIn(draft, updated);

      const type =
        mode === 'increase'
          ? MOVEMENT_TYPES.RESTOCK
          : mode === 'decrease'
            ? MOVEMENT_TYPES.REDUCTION
            : MOVEMENT_TYPES.AUDIT_SET;

      const movement = createStockMovement({
        product: updated,
        type,
        delta,
        previousStock,
        newStock,
        reason: cleanReason || (delta > 0 ? `Added +${delta} units` : `Removed ${Math.abs(delta)} units`),
        createdAt: now,
      });

      this.inventoryRepo.addMovementIn(draft, movement);

      const signed = delta > 0 ? `+${delta}` : `${delta}`;
      this.activityService.recordIn(draft, {
        type: ACTIVITY_TYPES.STOCK_ADJUSTED,
        category: ACTIVITY_CATEGORIES.INVENTORY,
        description: `Adjusted stock for ${updated.name} (${updated.sku}): ${previousStock} -> ${newStock} (${signed}).`,
        entityId: updated.id,
        createdAt: now,
      });

      return { product: { ...updated }, movement };
    });
  }

  updateThreshold({ productId, threshold }) {
    const parsed = parseNonNegativeInt(threshold);
    if (Number.isNaN(parsed) || parsed > 100000) {
      throw new AppValidationError('Threshold must be a whole number of 0 or more.', {
        threshold: 'Enter a whole number between 0 and 100,000.',
      });
    }

    return this.appState.update((draft) => {
      const product = this.productRepo.findIn(draft, productId);
      if (!product) throw new Error(`Product (${productId}) not found.`);

      const prevThreshold = product.lowStockThreshold;
      if (prevThreshold === parsed) {
        return { product: { ...product }, changed: false };
      }

      const now = nowIso();
      const updated = { ...product, lowStockThreshold: parsed, updatedAt: now };
      this.productRepo.updateIn(draft, updated);

      this.inventoryRepo.addMovementIn(
        draft,
        createStockMovement({
          product: updated,
          type: MOVEMENT_TYPES.THRESHOLD_UPDATED,
          delta: 0,
          previousStock: updated.stock,
          newStock: updated.stock,
          reason: `Threshold updated from ${prevThreshold} to ${parsed}`,
          createdAt: now,
        })
      );

      this.activityService.recordIn(draft, {
        type: ACTIVITY_TYPES.THRESHOLD_UPDATED,
        category: ACTIVITY_CATEGORIES.INVENTORY,
        description: `Updated low-stock threshold for ${updated.name} (${updated.sku}) from ${prevThreshold} to ${parsed}.`,
        entityId: updated.id,
        createdAt: now,
      });

      return { product: { ...updated }, changed: true };
    });
  }

  getMovements({ search = '', type = 'all' } = {}) {
    const query = search.trim().toLowerCase();
    const list = this.inventoryRepo.findAllMovements().filter((m) => {
      if (type !== 'all' && m.type !== type) return false;
      if (!query) return true;
      return (
        m.productName.toLowerCase().includes(query) ||
        m.sku.toLowerCase().includes(query) ||
        (m.reason && m.reason.toLowerCase().includes(query)) ||
        (m.referenceId && m.referenceId.toLowerCase().includes(query))
      );
    });

    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  exportMovementsCsv(movements) {
    return toCsv(
      ['Movement ID', 'Product', 'SKU', 'Type', 'Delta', 'Previous', 'New', 'Reference', 'Reason', 'Timestamp'],
      movements.map((m) => [
        m.id,
        m.productName,
        m.sku,
        m.type,
        m.delta,
        m.previousStock,
        m.newStock,
        m.referenceId || '',
        m.reason || '',
        m.createdAt,
      ])
    );
  }
}
