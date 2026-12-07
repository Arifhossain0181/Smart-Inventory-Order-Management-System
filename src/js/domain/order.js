// Pure Order domain entity factory & status transition state machine

import { ALLOWED_ORDER_TRANSITIONS, ORDER_STATUS } from '../config/constants.js';
import { nowIso } from '../utils/date.js';

export function createOrderEntity({
  id,
  customerName,
  customerEmail = '',
  shippingAddress = '',
  notes = '',
  items,
  totalAmount,
  createdAt = nowIso(),
}) {
  return {
    id,
    customerName,
    customerEmail,
    shippingAddress,
    notes,
    status: ORDER_STATUS.PENDING,
    stockRestored: false,
    items,
    totalAmount,
    createdAt,
    updatedAt: createdAt,
    cancelledAt: null,
    statusHistory: [
      {
        status: ORDER_STATUS.PENDING,
        at: createdAt,
        note: 'Order placed and stock reserved',
      },
    ],
  };
}

export function getAllowedTransitions(currentStatus) {
  return ALLOWED_ORDER_TRANSITIONS[currentStatus]
    ? [...ALLOWED_ORDER_TRANSITIONS[currentStatus]]
    : [];
}

export function assertOrderTransition(currentStatus, nextStatus) {
  if (currentStatus === ORDER_STATUS.COMPLETED && nextStatus === ORDER_STATUS.PENDING) {
    throw new Error('A completed order cannot be moved back to Pending.');
  }

  if (currentStatus === ORDER_STATUS.COMPLETED) {
    throw new Error(`Completed orders are finalized and cannot move to ${nextStatus}.`);
  }

  if (currentStatus === ORDER_STATUS.CANCELLED) {
    throw new Error('Cancelled orders cannot be reopened or changed.');
  }

  const allowed = getAllowedTransitions(currentStatus);
  if (!allowed.includes(nextStatus)) {
    throw new Error(`Cannot change order status from ${currentStatus} to ${nextStatus}.`);
  }
}
