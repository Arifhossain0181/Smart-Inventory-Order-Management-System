// Input validation rules for products, stock quantities, and customer orders

import { roundMoney } from './formatters.js';

const SKU_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AppValidationError extends Error {
  constructor(message, fieldErrors = {}) {
    super(message);
    this.name = 'AppValidationError';
    this.fieldErrors = fieldErrors;
  }
}

export function normalizeSku(sku) {
  return String(sku ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-');
}

export function parseNonNegativeInt(raw) {
  if (raw === '' || raw === null || raw === undefined) return NaN;
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) return NaN;
  return num;
}

export function parsePositiveInt(raw) {
  const num = parseNonNegativeInt(raw);
  return Number.isNaN(num) || num <= 0 ? NaN : num;
}

export function parsePositivePrice(raw) {
  if (raw === '' || raw === null || raw === undefined) return NaN;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return NaN;
  return roundMoney(num);
}

export function validateProductInput(raw, existingProducts = [], excludeId = null) {
  const fieldErrors = {};

  const name = String(raw?.name ?? '').trim();
  const sku = normalizeSku(raw?.sku);
  const category = String(raw?.category ?? '').trim();
  const price = parsePositivePrice(raw?.price);
  const stock = parseNonNegativeInt(raw?.stock);
  const lowStockThreshold = parseNonNegativeInt(raw?.lowStockThreshold);

  if (name.length < 2 || name.length > 120) {
    fieldErrors.name = 'Product name must be 2 to 120 characters.';
  }

  if (!sku || !SKU_PATTERN.test(sku)) {
    fieldErrors.sku = 'SKU must be 2-40 characters (letters, numbers, - or _).';
  }

  if (category.length < 2 || category.length > 60) {
    fieldErrors.category = 'Category must be 2 to 60 characters.';
  }

  if (Number.isNaN(price) || price > 1000000) {
    fieldErrors.price = 'Price must be greater than $0.00.';
  }

  if (Number.isNaN(stock) || stock > 1000000) {
    fieldErrors.stock = 'Stock must be a whole number of 0 or more.';
  }

  if (Number.isNaN(lowStockThreshold) || lowStockThreshold > 100000) {
    fieldErrors.lowStockThreshold = 'Threshold must be a whole number of 0 or more.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new AppValidationError('Please fix the highlighted fields.', fieldErrors);
  }

  const duplicate = existingProducts.find(
    (item) => item.id !== excludeId && normalizeSku(item.sku) === sku
  );
  if (duplicate) {
    throw new AppValidationError(`SKU "${sku}" is already used by another product.`, {
      sku: `SKU "${sku}" already exists.`,
    });
  }

  return { name, sku, category, price, stock, lowStockThreshold };
}

export function validateOrderInput(raw) {
  const fieldErrors = {};
  const customerName = String(raw?.customerName ?? '').trim();
  const customerEmail = String(raw?.customerEmail ?? '').trim();
  const shippingAddress = String(raw?.shippingAddress ?? '').trim();
  const notes = String(raw?.notes ?? '').trim();
  const items = Array.isArray(raw?.items) ? raw.items : [];

  if (customerName.length < 2 || customerName.length > 100) {
    fieldErrors.customerName = 'Customer name must be 2 to 100 characters.';
  }

  if (customerEmail && !EMAIL_PATTERN.test(customerEmail)) {
    fieldErrors.customerEmail = 'Enter a valid email address.';
  }

  if (items.length === 0) {
    fieldErrors.items = 'Add at least one product to the order.';
  }

  const validItems = [];
  items.forEach((item, index) => {
    const productId = String(item?.productId ?? '').trim();
    const quantity = parsePositiveInt(item?.quantity);

    if (!productId) {
      fieldErrors[`item_${index}_productId`] = 'Select a product.';
    }
    if (Number.isNaN(quantity) || quantity > 100000) {
      fieldErrors[`item_${index}_quantity`] = 'Quantity must be at least 1.';
    }
    if (productId && !Number.isNaN(quantity)) {
      validItems.push({ productId, quantity });
    }
  });

  if (Object.keys(fieldErrors).length > 0) {
    throw new AppValidationError('Please fix the order form errors.', fieldErrors);
  }

  return { customerName, customerEmail, shippingAddress, notes, items: validItems };
}
