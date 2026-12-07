// Data access layer for Product entities

import { normalizeSku } from '../utils/validators.js';

export class ProductRepository {
  constructor(appState) {
    this.appState = appState;
  }

  findAll() {
    return this.appState.getSnapshot().products;
  }

  findById(id) {
    return this.findAll().find((p) => p.id === id) || null;
  }

  findBySku(sku) {
    const clean = normalizeSku(sku);
    return this.findAll().find((p) => normalizeSku(p.sku) === clean) || null;
  }

  findIn(draft, id) {
    return draft.products.find((p) => p.id === id) || null;
  }

  insertIn(draft, product) {
    draft.products.unshift(product);
    return product;
  }

  updateIn(draft, updatedProduct) {
    const idx = draft.products.findIndex((p) => p.id === updatedProduct.id);
    if (idx === -1) return null;
    draft.products[idx] = updatedProduct;
    return updatedProduct;
  }

  removeIn(draft, id) {
    const idx = draft.products.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const [removed] = draft.products.splice(idx, 1);
    return removed;
  }
}
