// Business logic for atomic Order creation, status updates, and idempotent cancellation

import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_TYPES,
  MOVEMENT_TYPES,
  ORDER_STATUS,
} from '../config/constants.js';
import { createStockMovement } from '../domain/inventory.js';
import {
  assertOrderTransition,
  createOrderEntity,
  getAllowedTransitions,
} from '../domain/order.js';
import { nowIso } from '../utils/date.js';
import { roundMoney, toCsv } from '../utils/formatters.js';
import { generateId } from '../utils/id.js';
import { validateOrderInput } from '../utils/validators.js';

export class OrderService {
  constructor(appState, productRepo, orderRepo, inventoryRepo, activityService) {
    this.appState = appState;
    this.productRepo = productRepo;
    this.orderRepo = orderRepo;
    this.inventoryRepo = inventoryRepo;
    this.activityService = activityService;
  }

  getAllowedNextStatuses(status) {
    return getAllowedTransitions(status);
  }

  getOrderById(id) {
    const order = this.orderRepo.findById(id);
    if (!order) throw new Error(`Order (${id}) not found.`);
    return order;
  }

  getOrders({ search = '', status = 'all', sortBy = 'date_desc' } = {}) {
    const query = search.trim().toLowerCase();
    const filtered = this.orderRepo.findAll().filter((o) => {
      if (status !== 'all' && o.status !== status) return false;
      if (!query) return true;
      const itemMatch = o.items.some(
        (it) =>
          it.productName.toLowerCase().includes(query) ||
          it.sku.toLowerCase().includes(query)
      );
      return (
        o.id.toLowerCase().includes(query) ||
        o.customerName.toLowerCase().includes(query) ||
        (o.customerEmail && o.customerEmail.toLowerCase().includes(query)) ||
        itemMatch
      );
    });

    const sorters = {
      date_desc: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
      date_asc: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
      total_desc: (a, b) => b.totalAmount - a.totalAmount,
      total_asc: (a, b) => a.totalAmount - b.totalAmount,
    };

    return filtered.sort(sorters[sortBy] || sorters.date_desc);
  }

  createOrder(rawInput) {
    const valid = validateOrderInput(rawInput);

    return this.appState.update((draft) => {
      // Combine duplicate product rows so stock availability is checked accurately per product
      const qtyByProductId = new Map();
      for (const item of valid.items) {
        qtyByProductId.set(
          item.productId,
          (qtyByProductId.get(item.productId) || 0) + item.quantity
        );
      }

      const shortages = [];
      const resolvedProducts = new Map();

      for (const [productId, totalQty] of qtyByProductId.entries()) {
        const product = this.productRepo.findIn(draft, productId);
        if (!product) throw new Error(`Product (${productId}) not found.`);
        resolvedProducts.set(productId, product);
        if (product.stock < totalQty) {
          shortages.push(`${product.name} (requested ${totalQty}, available ${product.stock})`);
        }
      }

      if (shortages.length > 0) {
        throw new Error(`Insufficient stock: ${shortages.join('; ')}`);
      }

      const now = nowIso();
      const orderId = generateId('ORD');
      const orderItems = [];
      let totalAmount = 0;
      let totalUnits = 0;

      for (const [productId, qty] of qtyByProductId.entries()) {
        const product = resolvedProducts.get(productId);
        const prevStock = product.stock;
        const nextStock = prevStock - qty;

        this.productRepo.updateIn(draft, { ...product, stock: nextStock, updatedAt: now });

        const lineTotal = roundMoney(product.price * qty);
        totalAmount = roundMoney(totalAmount + lineTotal);
        totalUnits += qty;

        orderItems.push({
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          quantity: qty,
          unitPrice: product.price,
          lineTotal,
        });

        this.inventoryRepo.addMovementIn(
          draft,
          createStockMovement({
            product,
            type: MOVEMENT_TYPES.ORDER_PLACED,
            delta: -qty,
            previousStock: prevStock,
            newStock: nextStock,
            reason: `Order ${orderId} created for ${valid.customerName}`,
            referenceId: orderId,
            createdAt: now,
          })
        );
      }

      const order = createOrderEntity({
        id: orderId,
        customerName: valid.customerName,
        customerEmail: valid.customerEmail,
        shippingAddress: valid.shippingAddress,
        notes: valid.notes,
        items: orderItems,
        totalAmount,
        createdAt: now,
      });

      this.orderRepo.insertIn(draft, order);

      this.activityService.recordIn(draft, {
        type: ACTIVITY_TYPES.ORDER_CREATED,
        category: ACTIVITY_CATEGORIES.ORDER,
        description: `Created order ${order.id} for ${order.customerName} (${totalUnits} units, $${order.totalAmount.toFixed(2)}).`,
        entityId: order.id,
        createdAt: now,
      });

      return { ...order };
    });
  }

  updateOrderStatus(orderId, nextStatus, note = '') {
    if (nextStatus === ORDER_STATUS.CANCELLED) {
      return this.cancelOrder(orderId, note || 'Cancelled by administrator');
    }

    return this.appState.update((draft) => {
      const order = this.orderRepo.findIn(draft, orderId);
      if (!order) throw new Error(`Order (${orderId}) not found.`);
      if (order.status === nextStatus) return { ...order };

      assertOrderTransition(order.status, nextStatus);

      const now = nowIso();
      const prevStatus = order.status;
      const updated = {
        ...order,
        status: nextStatus,
        updatedAt: now,
        statusHistory: [
          ...order.statusHistory,
          {
            status: nextStatus,
            at: now,
            note: note || `Moved from ${prevStatus} to ${nextStatus}`,
          },
        ],
      };

      this.orderRepo.updateIn(draft, updated);

      this.activityService.recordIn(draft, {
        type: ACTIVITY_TYPES.ORDER_STATUS_CHANGED,
        category: ACTIVITY_CATEGORIES.ORDER,
        description: `Updated order ${order.id} (${order.customerName}) from ${prevStatus} to ${nextStatus}.`,
        entityId: order.id,
        createdAt: now,
      });

      return { ...updated };
    });
  }

  cancelOrder(orderId, reason = 'Cancelled by administrator') {
    return this.appState.update((draft) => {
      const order = this.orderRepo.findIn(draft, orderId);
      if (!order) throw new Error(`Order (${orderId}) not found.`);

      // Idempotency guard: cancelling the same order twice must never restore stock twice
      if (order.status === ORDER_STATUS.CANCELLED || order.stockRestored) {
        throw new Error(`Order ${order.id} is already cancelled; stock was already restored.`);
      }

      if (order.status === ORDER_STATUS.COMPLETED) {
        throw new Error('Completed orders cannot be cancelled.');
      }

      const now = nowIso();
      let restoredUnits = 0;

      for (const item of order.items) {
        const product = this.productRepo.findIn(draft, item.productId);
        if (!product) continue;

        const prevStock = product.stock;
        const nextStock = prevStock + item.quantity;
        restoredUnits += item.quantity;

        this.productRepo.updateIn(draft, { ...product, stock: nextStock, updatedAt: now });

        this.inventoryRepo.addMovementIn(
          draft,
          createStockMovement({
            product,
            type: MOVEMENT_TYPES.ORDER_CANCELLED,
            delta: item.quantity,
            previousStock: prevStock,
            newStock: nextStock,
            reason: `Stock restored from cancelled order ${order.id}`,
            referenceId: order.id,
            createdAt: now,
          })
        );
      }

      const updated = {
        ...order,
        status: ORDER_STATUS.CANCELLED,
        stockRestored: true,
        cancelledAt: now,
        updatedAt: now,
        statusHistory: [
          ...order.statusHistory,
          {
            status: ORDER_STATUS.CANCELLED,
            at: now,
            note: `${reason} (${restoredUnits} units restored)`,
          },
        ],
      };

      this.orderRepo.updateIn(draft, updated);

      this.activityService.recordIn(draft, {
        type: ACTIVITY_TYPES.ORDER_CANCELLED,
        category: ACTIVITY_CATEGORIES.ORDER,
        description: `Cancelled order ${order.id} (${order.customerName}) and restored ${restoredUnits} units to stock.`,
        entityId: order.id,
        createdAt: now,
      });

      return { ...updated };
    });
  }

  exportCsv(orders) {
    return toCsv(
      ['Order ID', 'Customer', 'Email', 'Status', 'Units', 'Items', 'Total Amount', 'Created At'],
      orders.map((o) => [
        o.id,
        o.customerName,
        o.customerEmail || '',
        o.status,
        o.items.reduce((sum, it) => sum + it.quantity, 0),
        o.items.map((it) => `${it.sku} x${it.quantity}`).join('; '),
        o.totalAmount.toFixed(2),
        o.createdAt,
      ])
    );
  }
}
