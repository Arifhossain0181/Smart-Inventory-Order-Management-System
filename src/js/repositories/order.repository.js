// Data access layer for Customer Order entities

export class OrderRepository {
  constructor(appState) {
    this.appState = appState;
  }

  findAll() {
    return this.appState.getSnapshot().orders;
  }

  findById(id) {
    return this.findAll().find((o) => o.id === id) || null;
  }

  findIn(draft, id) {
    return draft.orders.find((o) => o.id === id) || null;
  }

  insertIn(draft, order) {
    draft.orders.unshift(order);
    return order;
  }

  updateIn(draft, order) {
    const idx = draft.orders.findIndex((o) => o.id === order.id);
    if (idx === -1) return null;
    draft.orders[idx] = order;
    return order;
  }
}
