// Storage adapters decouple state persistence from browser LocalStorage for easy testing.

export class LocalStorageAdapter {
  constructor(storage = typeof window !== 'undefined' ? window.localStorage : null) {
    this.storage = storage;
  }

  read(key) {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  write(key, value) {
    if (!this.storage) return;
    this.storage.setItem(key, JSON.stringify(value));
  }

  remove(key) {
    if (!this.storage) return;
    this.storage.removeItem(key);
  }
}

export class MemoryStorageAdapter {
  constructor(initialData = {}) {
    this.store = new Map(Object.entries(initialData));
  }

  read(key) {
    if (!this.store.has(key)) return null;
    try {
      return JSON.parse(this.store.get(key));
    } catch {
      return null;
    }
  }

  write(key, value) {
    this.store.set(key, JSON.stringify(value));
  }

  remove(key) {
    this.store.delete(key);
  }
}
