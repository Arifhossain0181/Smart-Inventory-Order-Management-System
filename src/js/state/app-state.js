// Central reactive application state container with atomic transactions & LocalStorage persistence

import { STORAGE_KEY } from '../config/constants.js';
import { LocalStorageAdapter } from '../infrastructure/storage.adapter.js';
import { createSeedData, migrateState } from '../infrastructure/storage.migration.js';

function cloneData(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

export class AppState {
  constructor({
    storage = new LocalStorageAdapter(),
    storageKey = STORAGE_KEY,
    seedFactory = createSeedData,
  } = {}) {
    this.storage = storage;
    this.storageKey = storageKey;
    this.seedFactory = seedFactory;
    this.listeners = new Set();

    const stored = this.storage.read(this.storageKey);
    this.state = migrateState(stored, () => cloneData(this.seedFactory()));
    this.storage.write(this.storageKey, this.state);
  }

  getSnapshot() {
    return cloneData(this.state);
  }

  /**
   * Runs `mutator(draft)` on an isolated copy.
   * Only commits to LocalStorage and notifies UI if `mutator` succeeds without throwing.
   */
  update(mutator) {
    const draft = cloneData(this.state);
    const result = mutator(draft);
    draft.lastUpdatedAt = new Date().toISOString();
    this.storage.write(this.storageKey, draft);
    this.state = draft;
    this.#notify();
    return result;
  }

  reset(nextFactory = this.seedFactory) {
    const nextState = cloneData(nextFactory());
    nextState.lastUpdatedAt = new Date().toISOString();
    this.storage.write(this.storageKey, nextState);
    this.state = nextState;
    this.#notify();
    return this.getSnapshot();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  #notify() {
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
