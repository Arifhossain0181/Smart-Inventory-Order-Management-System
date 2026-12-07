// Central app constants, order status lifecycle, and default configuration

export const APP_NAME = 'StockFlow';
export const STORAGE_KEY = 'stockflow_oms_state_v1';
export const THEME_STORAGE_KEY = 'stockflow_theme_v1';
export const SCHEMA_VERSION = 2;
export const DEFAULT_PAGE_SIZE = 8;

export const ORDER_STATUS = Object.freeze({
  PENDING: 'Pending',
  PROCESSING: 'Processing',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
});

// Allowed forward status transitions. Completed & Cancelled are locked final states.
export const ALLOWED_ORDER_TRANSITIONS = Object.freeze({
  [ORDER_STATUS.PENDING]: [
    ORDER_STATUS.PROCESSING,
    ORDER_STATUS.COMPLETED,
    ORDER_STATUS.CANCELLED,
  ],
  [ORDER_STATUS.PROCESSING]: [
    ORDER_STATUS.COMPLETED,
    ORDER_STATUS.CANCELLED,
  ],
  [ORDER_STATUS.COMPLETED]: [],
  [ORDER_STATUS.CANCELLED]: [],
});

export const STOCK_STATUS = Object.freeze({
  IN_STOCK: 'in_stock',
  LOW_STOCK: 'low_stock',
  OUT_OF_STOCK: 'out_of_stock',
});

export const MOVEMENT_TYPES = Object.freeze({
  INITIAL: 'Initial Stock',
  RESTOCK: 'Manual Restock',
  REDUCTION: 'Manual Reduction',
  AUDIT_SET: 'Audit Adjustment',
  ORDER_PLACED: 'Order Placed',
  ORDER_CANCELLED: 'Order Cancelled',
  THRESHOLD_UPDATED: 'Threshold Updated',
  CSV_IMPORT: 'CSV Import',
});

export const ACTIVITY_CATEGORIES = Object.freeze({
  PRODUCT: 'Product',
  INVENTORY: 'Inventory',
  ORDER: 'Order',
  SYSTEM: 'System',
});

export const ACTIVITY_TYPES = Object.freeze({
  PRODUCT_CREATED: 'PRODUCT_CREATED',
  PRODUCT_UPDATED: 'PRODUCT_UPDATED',
  PRODUCT_DELETED: 'PRODUCT_DELETED',
  STOCK_ADJUSTED: 'STOCK_ADJUSTED',
  THRESHOLD_UPDATED: 'THRESHOLD_UPDATED',
  ORDER_CREATED: 'ORDER_CREATED',
  ORDER_STATUS_CHANGED: 'ORDER_STATUS_CHANGED',
  ORDER_CANCELLED: 'ORDER_CANCELLED',
  CSV_IMPORTED: 'CSV_IMPORTED',
  CSV_EXPORTED: 'CSV_EXPORTED',
  SYSTEM_RESET: 'SYSTEM_RESET',
});

export const DEFAULT_CATEGORIES = Object.freeze([
  'Electronics',
  'Audio & Wearables',
  'Home & Office',
  'Accessories',
  'Smart Home',
  'Lifestyle',
]);
