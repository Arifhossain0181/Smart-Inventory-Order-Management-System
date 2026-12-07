// Data access layer for Inventory stock adjustment history

export class InventoryRepository {
  constructor(appState) {
    this.appState = appState;
  }

  findAllMovements() {
    return this.appState.getSnapshot().stockMovements;
  }

  addMovementIn(draft, movement) {
    draft.stockMovements.unshift(movement);
    return movement;
  }
}
