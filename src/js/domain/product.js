// Pure Product domain entity factory and stock-status rules

import { STOCK_STATUS } from '../config/constants.js';
import { nowIso } from '../utils/date.js';
import { generateId } from '../utils/id.js';

export function createProductEntity(fields) {
  const timestamp = nowIso();
  return {
    id: generateId('PRD'),
    name: fields.name,
    sku: fields.sku,
    category: fields.category,
    price: fields.price,
    stock: fields.stock,
    lowStockThreshold: fields.lowStockThreshold,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function getProductStockStatus(product) {
  if (!product || product.stock <= 0) return STOCK_STATUS.OUT_OF_STOCK;
  if (product.stock <= product.lowStockThreshold) return STOCK_STATUS.LOW_STOCK;
  return STOCK_STATUS.IN_STOCK;
}

export function calculateSuggestedReorder(product, recentSoldUnits = 0) {
  const target = Math.max(
    product.lowStockThreshold * 2,
    product.lowStockThreshold + recentSoldUnits,
    10
  );
  return Math.max(1, target - product.stock);
}
