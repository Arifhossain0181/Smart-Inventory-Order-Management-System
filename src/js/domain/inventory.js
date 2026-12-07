// Pure Inventory domain logic: non-negative stock guard & movement factory

import { nowIso } from '../utils/date.js';
import { generateId } from '../utils/id.js';
import { AppValidationError, parseNonNegativeInt, parsePositiveInt } from '../utils/validators.js';

export function computeAdjustedStock(currentStock, mode, rawAmount) {
  if (!['increase', 'decrease', 'set'].includes(mode)) {
    throw new AppValidationError('Invalid stock adjustment mode.');
  }

  const amount = mode === 'set' ? parseNonNegativeInt(rawAmount) : parsePositiveInt(rawAmount);
  if (Number.isNaN(amount)) {
    throw new AppValidationError(
      mode === 'set'
        ? 'Target stock must be a whole number of 0 or more.'
        : 'Adjustment quantity must be a whole number of 1 or more.',
      { amount: 'Enter a valid whole number.' }
    );
  }

  const newStock =
    mode === 'increase'
      ? currentStock + amount
      : mode === 'decrease'
        ? currentStock - amount
        : amount;

  if (newStock < 0) {
    throw new AppValidationError(
      `Stock cannot become negative (available: ${currentStock}, attempted reduction: ${amount}).`,
      { amount: `Cannot reduce below 0 (available: ${currentStock}).` }
    );
  }

  return newStock;
}

export function createStockMovement({
  product,
  type,
  delta,
  previousStock,
  newStock,
  reason = '',
  referenceId = null,
  createdAt = nowIso(),
}) {
  return {
    id: generateId('MOV'),
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    type,
    delta,
    previousStock,
    newStock,
    reason,
    referenceId,
    createdAt,
  };
}
