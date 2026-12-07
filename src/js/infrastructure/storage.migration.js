// Schema validation, initial demo seed data, and future schema migration hook.

import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_TYPES,
  MOVEMENT_TYPES,
  ORDER_STATUS,
  SCHEMA_VERSION,
} from '../config/constants.js';

function hoursAgo(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function daysAgo(days, hourOffset = 0) {
  return new Date(
    Date.now() - days * 24 * 60 * 60 * 1000 + hourOffset * 60 * 60 * 1000
  ).toISOString();
}

// Guarantees timestamp falls on today's local calendar date at any hour of the day
function todayMinutesAgo(minutes, fallbackOrderOffsetSeconds = 0) {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    1,
    fallbackOrderOffsetSeconds,
    0
  );
  const target = new Date(now.getTime() - minutes * 60 * 1000);
  return (target < startOfToday ? startOfToday : target).toISOString();
}

const SEED_ACTIVITY_OFFSETS = {
  'ACT-SF5006': { minutes: 18, sec: 60 },
  'ACT-SF5005': { minutes: 65, sec: 50 },
  'ACT-SF5004': { minutes: 135, sec: 40 },
  'ACT-SF5003': { minutes: 210, sec: 30 },
  'ACT-SF5002': { minutes: 300, sec: 20 },
  'ACT-SF5001': { minutes: 410, sec: 10 },
};

export function createEmptyState() {
  return {
    version: SCHEMA_VERSION,
    products: [],
    orders: [],
    stockMovements: [],
    activities: [],
    lastUpdatedAt: new Date().toISOString(),
  };
}

export function createSeedData() {
  const products = [
    {
      id: 'PRD-SF1001',
      name: 'AeroPulse ANC Wireless Headphones',
      sku: 'AUD-APX-01',
      category: 'Audio & Wearables',
      price: 189.99,
      stock: 42,
      lowStockThreshold: 12,
      createdAt: daysAgo(18),
      updatedAt: daysAgo(1),
    },
    {
      id: 'PRD-SF1002',
      name: 'KeyCraft Mechanical Keyboard 75%',
      sku: 'ELC-KCM-75',
      category: 'Electronics',
      price: 134.5,
      stock: 7,
      lowStockThreshold: 10,
      createdAt: daysAgo(16),
      updatedAt: hoursAgo(8),
    },
    {
      id: 'PRD-SF1003',
      name: 'Lumina USB-C 100W GaN Charger',
      sku: 'ACC-GAN-100',
      category: 'Accessories',
      price: 59.0,
      stock: 64,
      lowStockThreshold: 15,
      createdAt: daysAgo(15),
      updatedAt: daysAgo(2),
    },
    {
      id: 'PRD-SF1004',
      name: 'ErgoLift Aluminum Laptop Stand',
      sku: 'HOM-ERG-04',
      category: 'Home & Office',
      price: 49.95,
      stock: 28,
      lowStockThreshold: 10,
      createdAt: daysAgo(14),
      updatedAt: daysAgo(3),
    },
    {
      id: 'PRD-SF1005',
      name: 'PulseTrack Pro Smartwatch',
      sku: 'AUD-PTP-09',
      category: 'Audio & Wearables',
      price: 249.0,
      stock: 0,
      lowStockThreshold: 8,
      createdAt: daysAgo(13),
      updatedAt: hoursAgo(4),
    },
    {
      id: 'PRD-SF1006',
      name: 'VeloDock 11-in-1 Thunderbolt Hub',
      sku: 'ELC-VDK-11',
      category: 'Electronics',
      price: 119.0,
      stock: 19,
      lowStockThreshold: 8,
      createdAt: daysAgo(12),
      updatedAt: daysAgo(2),
    },
    {
      id: 'PRD-SF1007',
      name: 'AuraSense Smart Ambient Lamp',
      sku: 'SMH-AUR-22',
      category: 'Smart Home',
      price: 79.5,
      stock: 5,
      lowStockThreshold: 10,
      createdAt: daysAgo(11),
      updatedAt: hoursAgo(14),
    },
    {
      id: 'PRD-SF1008',
      name: 'NomadTech Water-Resistant Sleeve 16"',
      sku: 'ACC-NMD-16',
      category: 'Accessories',
      price: 38.0,
      stock: 51,
      lowStockThreshold: 12,
      createdAt: daysAgo(10),
      updatedAt: daysAgo(4),
    },
    {
      id: 'PRD-SF1009',
      name: 'ClearCast 4K Studio Webcam',
      sku: 'ELC-CLC-4K',
      category: 'Electronics',
      price: 159.0,
      stock: 14,
      lowStockThreshold: 6,
      createdAt: daysAgo(9),
      updatedAt: daysAgo(1),
    },
    {
      id: 'PRD-SF1010',
      name: 'ThermoBrew Insulated Smart Tumbler',
      sku: 'LIF-THB-12',
      category: 'Lifestyle',
      price: 44.0,
      stock: 33,
      lowStockThreshold: 10,
      createdAt: daysAgo(8),
      updatedAt: daysAgo(3),
    },
  ];

  const orders = [
    {
      id: 'ORD-SF9018',
      customerName: 'Maya Lin',
      customerEmail: 'maya.lin@northstar.io',
      shippingAddress: '412 Mercer St, Seattle, WA 98109',
      notes: 'Leave at concierge desk.',
      status: ORDER_STATUS.PENDING,
      stockRestored: false,
      items: [
        {
          productId: 'PRD-SF1001',
          productName: 'AeroPulse ANC Wireless Headphones',
          sku: 'AUD-APX-01',
          quantity: 2,
          unitPrice: 189.99,
          lineTotal: 379.98,
        },
        {
          productId: 'PRD-SF1003',
          productName: 'Lumina USB-C 100W GaN Charger',
          sku: 'ACC-GAN-100',
          quantity: 2,
          unitPrice: 59.0,
          lineTotal: 118.0,
        },
      ],
      totalAmount: 497.98,
      createdAt: hoursAgo(2),
      updatedAt: hoursAgo(2),
      cancelledAt: null,
      statusHistory: [
        { status: ORDER_STATUS.PENDING, at: hoursAgo(2), note: 'Order placed online' },
      ],
    },
    {
      id: 'ORD-SF9017',
      customerName: "Liam O'Connor",
      customerEmail: 'liam.oconnor@atelier.co',
      shippingAddress: '88 Brannan St, San Francisco, CA 94107',
      notes: 'Express shipping.',
      status: ORDER_STATUS.PROCESSING,
      stockRestored: false,
      items: [
        {
          productId: 'PRD-SF1002',
          productName: 'KeyCraft Mechanical Keyboard 75%',
          sku: 'ELC-KCM-75',
          quantity: 3,
          unitPrice: 134.5,
          lineTotal: 403.5,
        },
        {
          productId: 'PRD-SF1004',
          productName: 'ErgoLift Aluminum Laptop Stand',
          sku: 'HOM-ERG-04',
          quantity: 3,
          unitPrice: 49.95,
          lineTotal: 149.85,
        },
      ],
      totalAmount: 553.35,
      createdAt: hoursAgo(8),
      updatedAt: hoursAgo(5),
      cancelledAt: null,
      statusHistory: [
        { status: ORDER_STATUS.PENDING, at: hoursAgo(8), note: 'Order created' },
        { status: ORDER_STATUS.PROCESSING, at: hoursAgo(5), note: 'Packed at warehouse' },
      ],
    },
    {
      id: 'ORD-SF9016',
      customerName: 'Nadia Rahman',
      customerEmail: 'nadia.r@brightwave.dev',
      shippingAddress: '210 Congress Ave, Austin, TX 78701',
      notes: '',
      status: ORDER_STATUS.COMPLETED,
      stockRestored: false,
      items: [
        {
          productId: 'PRD-SF1005',
          productName: 'PulseTrack Pro Smartwatch',
          sku: 'AUD-PTP-09',
          quantity: 3,
          unitPrice: 249.0,
          lineTotal: 747.0,
        },
        {
          productId: 'PRD-SF1007',
          productName: 'AuraSense Smart Ambient Lamp',
          sku: 'SMH-AUR-22',
          quantity: 2,
          unitPrice: 79.5,
          lineTotal: 159.0,
        },
      ],
      totalAmount: 906.0,
      createdAt: daysAgo(1, -2),
      updatedAt: hoursAgo(12),
      cancelledAt: null,
      statusHistory: [
        { status: ORDER_STATUS.PENDING, at: daysAgo(1, -2), note: 'Order created' },
        { status: ORDER_STATUS.PROCESSING, at: daysAgo(1), note: 'Shipped via carrier' },
        { status: ORDER_STATUS.COMPLETED, at: hoursAgo(12), note: 'Delivered' },
      ],
    },
    {
      id: 'ORD-SF9015',
      customerName: 'Marcus Vance',
      customerEmail: 'mvance@cloudforge.com',
      shippingAddress: '701 Brickell Ave, Miami, FL 33131',
      notes: 'Cancelled prior to dispatch.',
      status: ORDER_STATUS.CANCELLED,
      stockRestored: true,
      items: [
        {
          productId: 'PRD-SF1006',
          productName: 'VeloDock 11-in-1 Thunderbolt Hub',
          sku: 'ELC-VDK-11',
          quantity: 2,
          unitPrice: 119.0,
          lineTotal: 238.0,
        },
      ],
      totalAmount: 238.0,
      createdAt: daysAgo(2, -4),
      updatedAt: daysAgo(2, -1),
      cancelledAt: daysAgo(2, -1),
      statusHistory: [
        { status: ORDER_STATUS.PENDING, at: daysAgo(2, -4), note: 'Order created' },
        {
          status: ORDER_STATUS.CANCELLED,
          at: daysAgo(2, -1),
          note: 'Cancelled by customer; 2 units restored',
        },
      ],
    },
    {
      id: 'ORD-SF9014',
      customerName: 'Elena Rostova',
      customerEmail: 'elena@studiokite.design',
      shippingAddress: '55 Water St, Brooklyn, NY 11201',
      notes: '',
      status: ORDER_STATUS.COMPLETED,
      stockRestored: false,
      items: [
        {
          productId: 'PRD-SF1009',
          productName: 'ClearCast 4K Studio Webcam',
          sku: 'ELC-CLC-4K',
          quantity: 4,
          unitPrice: 159.0,
          lineTotal: 636.0,
        },
        {
          productId: 'PRD-SF1001',
          productName: 'AeroPulse ANC Wireless Headphones',
          sku: 'AUD-APX-01',
          quantity: 4,
          unitPrice: 189.99,
          lineTotal: 759.96,
        },
      ],
      totalAmount: 1395.96,
      createdAt: daysAgo(3),
      updatedAt: daysAgo(2),
      cancelledAt: null,
      statusHistory: [
        { status: ORDER_STATUS.PENDING, at: daysAgo(3), note: 'Order created' },
        { status: ORDER_STATUS.COMPLETED, at: daysAgo(2), note: 'Delivered' },
      ],
    },
    {
      id: 'ORD-SF9013',
      customerName: 'Devon Brooks',
      customerEmail: 'dbrooks@pixelcraft.org',
      shippingAddress: '1200 17th St, Denver, CO 80202',
      notes: '',
      status: ORDER_STATUS.COMPLETED,
      stockRestored: false,
      items: [
        {
          productId: 'PRD-SF1003',
          productName: 'Lumina USB-C 100W GaN Charger',
          sku: 'ACC-GAN-100',
          quantity: 6,
          unitPrice: 59.0,
          lineTotal: 354.0,
        },
        {
          productId: 'PRD-SF1008',
          productName: 'NomadTech Water-Resistant Sleeve 16"',
          sku: 'ACC-NMD-16',
          quantity: 5,
          unitPrice: 38.0,
          lineTotal: 190.0,
        },
      ],
      totalAmount: 544.0,
      createdAt: daysAgo(4),
      updatedAt: daysAgo(3),
      cancelledAt: null,
      statusHistory: [
        { status: ORDER_STATUS.PENDING, at: daysAgo(4), note: 'Order created' },
        { status: ORDER_STATUS.COMPLETED, at: daysAgo(3), note: 'Delivered' },
      ],
    },
    {
      id: 'ORD-SF9012',
      customerName: 'Sora Takahashi',
      customerEmail: 'sora@kinetix.jp',
      shippingAddress: '900 Pine St, Portland, OR 97205',
      notes: '',
      status: ORDER_STATUS.COMPLETED,
      stockRestored: false,
      items: [
        {
          productId: 'PRD-SF1010',
          productName: 'ThermoBrew Insulated Smart Tumbler',
          sku: 'LIF-THB-12',
          quantity: 5,
          unitPrice: 44.0,
          lineTotal: 220.0,
        },
        {
          productId: 'PRD-SF1007',
          productName: 'AuraSense Smart Ambient Lamp',
          sku: 'SMH-AUR-22',
          quantity: 3,
          unitPrice: 79.5,
          lineTotal: 238.5,
        },
      ],
      totalAmount: 458.5,
      createdAt: daysAgo(5),
      updatedAt: daysAgo(4),
      cancelledAt: null,
      statusHistory: [
        { status: ORDER_STATUS.PENDING, at: daysAgo(5), note: 'Order created' },
        { status: ORDER_STATUS.COMPLETED, at: daysAgo(4), note: 'Delivered' },
      ],
    },
    {
      id: 'ORD-SF9011',
      customerName: 'Claire Bennett',
      customerEmail: 'claire.b@vervehealth.com',
      shippingAddress: '330 N Wabash Ave, Chicago, IL 60611',
      notes: '',
      status: ORDER_STATUS.COMPLETED,
      stockRestored: false,
      items: [
        {
          productId: 'PRD-SF1006',
          productName: 'VeloDock 11-in-1 Thunderbolt Hub',
          sku: 'ELC-VDK-11',
          quantity: 3,
          unitPrice: 119.0,
          lineTotal: 357.0,
        },
        {
          productId: 'PRD-SF1002',
          productName: 'KeyCraft Mechanical Keyboard 75%',
          sku: 'ELC-KCM-75',
          quantity: 2,
          unitPrice: 134.5,
          lineTotal: 269.0,
        },
      ],
      totalAmount: 626.0,
      createdAt: daysAgo(6),
      updatedAt: daysAgo(5),
      cancelledAt: null,
      statusHistory: [
        { status: ORDER_STATUS.PENDING, at: daysAgo(6), note: 'Order created' },
        { status: ORDER_STATUS.COMPLETED, at: daysAgo(5), note: 'Delivered' },
      ],
    },
  ];

  const stockMovements = [
    {
      id: 'MOV-SF3008',
      productId: 'PRD-SF1001',
      productName: 'AeroPulse ANC Wireless Headphones',
      sku: 'AUD-APX-01',
      type: MOVEMENT_TYPES.ORDER_PLACED,
      delta: -2,
      previousStock: 44,
      newStock: 42,
      reason: 'Order ORD-SF9018 created for Maya Lin',
      referenceId: 'ORD-SF9018',
      createdAt: hoursAgo(2),
    },
    {
      id: 'MOV-SF3007',
      productId: 'PRD-SF1003',
      productName: 'Lumina USB-C 100W GaN Charger',
      sku: 'ACC-GAN-100',
      type: MOVEMENT_TYPES.ORDER_PLACED,
      delta: -2,
      previousStock: 66,
      newStock: 64,
      reason: 'Order ORD-SF9018 created for Maya Lin',
      referenceId: 'ORD-SF9018',
      createdAt: hoursAgo(2),
    },
    {
      id: 'MOV-SF3006',
      productId: 'PRD-SF1002',
      productName: 'KeyCraft Mechanical Keyboard 75%',
      sku: 'ELC-KCM-75',
      type: MOVEMENT_TYPES.ORDER_PLACED,
      delta: -3,
      previousStock: 10,
      newStock: 7,
      reason: "Order ORD-SF9017 created for Liam O'Connor",
      referenceId: 'ORD-SF9017',
      createdAt: hoursAgo(8),
    },
    {
      id: 'MOV-SF3005',
      productId: 'PRD-SF1005',
      productName: 'PulseTrack Pro Smartwatch',
      sku: 'AUD-PTP-09',
      type: MOVEMENT_TYPES.ORDER_PLACED,
      delta: -3,
      previousStock: 3,
      newStock: 0,
      reason: 'Order ORD-SF9016 created for Nadia Rahman',
      referenceId: 'ORD-SF9016',
      createdAt: daysAgo(1, -2),
    },
    {
      id: 'MOV-SF3004',
      productId: 'PRD-SF1006',
      productName: 'VeloDock 11-in-1 Thunderbolt Hub',
      sku: 'ELC-VDK-11',
      type: MOVEMENT_TYPES.ORDER_CANCELLED,
      delta: 2,
      previousStock: 17,
      newStock: 19,
      reason: 'Stock restored from cancelled order ORD-SF9015',
      referenceId: 'ORD-SF9015',
      createdAt: daysAgo(2, -1),
    },
    {
      id: 'MOV-SF3003',
      productId: 'PRD-SF1001',
      productName: 'AeroPulse ANC Wireless Headphones',
      sku: 'AUD-APX-01',
      type: MOVEMENT_TYPES.RESTOCK,
      delta: 25,
      previousStock: 19,
      newStock: 44,
      reason: 'Weekly supplier shipment received (PO-442)',
      referenceId: null,
      createdAt: daysAgo(2, -8),
    },
  ];

  const activities = [
    {
      id: 'ACT-SF5006',
      type: ACTIVITY_TYPES.ORDER_CREATED,
      category: ACTIVITY_CATEGORIES.ORDER,
      description: 'Created order ORD-SF9018 for Maya Lin (4 items, $497.98).',
      entityId: 'ORD-SF9018',
      createdAt: todayMinutesAgo(18, 60),
    },
    {
      id: 'ACT-SF5005',
      type: ACTIVITY_TYPES.ORDER_STATUS_CHANGED,
      category: ACTIVITY_CATEGORIES.ORDER,
      description: 'Updated order ORD-SF9017 status from Pending to Processing.',
      entityId: 'ORD-SF9017',
      createdAt: todayMinutesAgo(65, 50),
    },
    {
      id: 'ACT-SF5004',
      type: ACTIVITY_TYPES.ORDER_STATUS_CHANGED,
      category: ACTIVITY_CATEGORIES.ORDER,
      description: 'Updated order ORD-SF9016 status from Processing to Completed.',
      entityId: 'ORD-SF9016',
      createdAt: todayMinutesAgo(135, 40),
    },
    {
      id: 'ACT-SF5003',
      type: ACTIVITY_TYPES.ORDER_CANCELLED,
      category: ACTIVITY_CATEGORIES.ORDER,
      description: 'Cancelled order ORD-SF9015 and restored 2 units to inventory.',
      entityId: 'ORD-SF9015',
      createdAt: todayMinutesAgo(210, 30),
    },
    {
      id: 'ACT-SF5002',
      type: ACTIVITY_TYPES.STOCK_ADJUSTED,
      category: ACTIVITY_CATEGORIES.INVENTORY,
      description: 'Restocked AeroPulse ANC Wireless Headphones (+25 units -> 44 total).',
      entityId: 'PRD-SF1001',
      createdAt: todayMinutesAgo(300, 20),
    },
    {
      id: 'ACT-SF5001',
      type: ACTIVITY_TYPES.PRODUCT_CREATED,
      category: ACTIVITY_CATEGORIES.PRODUCT,
      description: 'Added product ThermoBrew Insulated Smart Tumbler (LIF-THB-12).',
      entityId: 'PRD-SF1010',
      createdAt: todayMinutesAgo(410, 10),
    },
  ];

  return {
    version: SCHEMA_VERSION,
    products,
    orders,
    stockMovements,
    activities,
    lastUpdatedAt: new Date().toISOString(),
  };
}

export function migrateState(rawState, fallbackFactory = createSeedData) {
  const isValid =
    rawState &&
    typeof rawState === 'object' &&
    Array.isArray(rawState.products) &&
    Array.isArray(rawState.orders) &&
    Array.isArray(rawState.stockMovements) &&
    Array.isArray(rawState.activities);

  if (!isValid) {
    return fallbackFactory();
  }

  // Upgrade v1 LocalStorage state so initial seed activity logs reflect today's date
  const currentVersion = Number(rawState.version || 1);
  const migratedActivities =
    currentVersion < 2
      ? rawState.activities.map((entry) => {
          const offset = SEED_ACTIVITY_OFFSETS[entry.id];
          return offset
            ? { ...entry, createdAt: todayMinutesAgo(offset.minutes, offset.sec) }
            : entry;
        })
      : rawState.activities;

  return {
    version: SCHEMA_VERSION,
    products: rawState.products,
    orders: rawState.orders,
    stockMovements: rawState.stockMovements,
    activities: migratedActivities,
    lastUpdatedAt: rawState.lastUpdatedAt || new Date().toISOString(),
  };
}
